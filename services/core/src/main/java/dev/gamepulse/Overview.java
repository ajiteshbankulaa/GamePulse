package dev.gamepulse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
class Overview {
    private final JdbcTemplate db;
    private final String owner;

    Overview(JdbcTemplate db, @Value("${OWNER_KEY:}") String owner) {
        this.db = db;
        this.owner = owner;
    }

    @GetMapping("/v1/overview")
    ResponseEntity<?> read(@RequestHeader(value="Authorization",defaultValue="") String token,
            @RequestParam(defaultValue="24") int hours) {
        if (owner.isBlank() || !token.equals("Bearer " + owner)) return ResponseEntity.status(401).build();
        if (hours != 24 && hours != 6 && hours != 1) return ResponseEntity.badRequest().build();
        var totals = db.queryForMap("""
            select count(*) as events, max(received) as received, max(occurred) as latest
            from events where scope=?
            """,Ingest.CITY);
        var series = db.queryForList("""
            with joins as (
              select distinct on(session_id) session_id,build,occurred as start_at
              from events where scope=? and name='session_started'
              order by session_id,occurred,id
            ), sessions as (
              select j.*, min(e.occurred) filter(where e.name='attack_resolved'
                and e.properties->>'success'='true') as attack,
                min(e.occurred) filter(where e.name='tutorial_step_completed') as tutorial
              from joins j left join events e on e.scope=? and e.session_id=j.session_id
                and e.occurred between j.start_at and j.start_at+interval '10 minutes'
              where j.start_at between now()-make_interval(hours=>?) and now()-interval '10 minutes'
              group by j.session_id,j.build,j.start_at
            )
            select date_bin(make_interval(mins=>?),start_at,'2000-01-01'::timestamptz) as bucket,
              build,count(*) as joins,count(tutorial) as tutorials,count(attack) as attacks,
              count(*) filter(where tutorial<=attack) as ordered
            from sessions group by 1,2 order by 1,2
            """,Ingest.CITY,Ingest.CITY,hours,hours==24 ? 60 : hours==6 ? 15 : 5);
        return ResponseEntity.ok(Map.of("totals",totals,"series",series,"environment","synthetic"));
    }
}
