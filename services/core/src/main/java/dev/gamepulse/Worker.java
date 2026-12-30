package dev.gamepulse;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("worker")
class Worker {
    private final JdbcTemplate db;
    private final KafkaTemplate<String,String> kafka;

    Worker(JdbcTemplate db, KafkaTemplate<String,String> kafka) {
        this.db = db;
        this.kafka = kafka;
    }

    // A lease expires even if the process dies before send or loses a broker ACK.
    @Scheduled(fixedDelay=500)
    void relay() {
        var rows = db.queryForList("""
            with ready as (
              select scope,batch from inbox where processed is null and retry_at <= now()
              order by retry_at limit 32 for update skip locked
            )
            update inbox i set retry_at=now()+interval '20 seconds'
            from ready r where i.scope=r.scope and i.batch=r.batch
            returning i.scope || ':' || i.batch as ref, i.body->>'server_session_id' as server
            """);
        for (var row : rows)
            kafka.send("batches",row.get("server").toString(),row.get("ref").toString());
    }

    @KafkaListener(topics="batches")
    @Transactional
    public void normalize(String ref) {
        String[] key = ref.split(":");
        var batch = java.util.UUID.fromString(key[1]);
        if (db.update("""
            update inbox set processed=now() where scope=? and batch=? and processed is null
            """,key[0],batch) == 0) return;

        db.update("""
            with incoming as (
              select scope,(e->>'event_id')::uuid id,(e->>'session_id')::uuid session_id,
                (body->>'server_session_id')::uuid server_id,body->>'game_build' build,
                (e->>'sequence')::int seq,(e->>'occurred_at')::timestamptz occurred,
                received,e->>'name' as name,e->'properties' as properties,(e->>'version')::int as version
              from inbox cross join lateral jsonb_array_elements(body->'events') e
              where scope=? and batch=?
            ), inserted as (
              insert into events select * from incoming on conflict do nothing
            )
            insert into conflicts
            select i.scope,?,i.id,now() from incoming i join events e using(scope,id)
            where (to_jsonb(i)-'received') <> (to_jsonb(e)-'received')
            on conflict do nothing
            """,key[0],batch,batch);
    }

    @Scheduled(fixedDelay=3600000)
    @Transactional
    public void prune() {
        db.update("delete from inbox where received < now()-interval '7 days'");
        db.update("delete from events where received < now()-interval '7 days'");
        db.update("delete from conflicts where detected < now()-interval '7 days'");
        db.update("delete from project_audit where created_at < now()-interval '7 days'");
    }
}
