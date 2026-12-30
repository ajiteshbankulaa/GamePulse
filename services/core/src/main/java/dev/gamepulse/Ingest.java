package dev.gamepulse;

import java.io.IOException;
import java.time.Instant;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

@RestController
class Ingest {
    static final String CITY = "demo/city/synthetic";
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final String city, other;
    private final Catalog catalog;
    @Value("${BATCHES_PER_MINUTE:0}") private int budget;
    @Value("${BYTES_PER_DAY:0}") private long bytesPerDay;

    Ingest(JdbcTemplate db, ObjectMapper json, @Value("${WRITE_KEY:}") String city,
           @Value("${OTHER_KEY:}") String other, Catalog catalog) {
        this.catalog = catalog;
        this.db = db;
        this.json = json;
        this.city = city;
        this.other = other;
    }

    @PostMapping(value="/v1/batches", consumes="application/json")
    @Transactional
    ResponseEntity<Void> accept(HttpServletRequest request) throws IOException {
        String key = request.getHeader("Authorization");
        String scope = !city.isBlank() && ("Bearer " + city).equals(key) ? CITY :
                !other.isBlank() && ("Bearer " + other).equals(key) ? "demo/other/synthetic" : catalog.writer(key);
        if (scope == null) return ResponseEntity.status(401).build();
        byte[] bytes = request.getInputStream().readNBytes(65537);
        if (bytes.length > 65536) return ResponseEntity.status(413).build();
        String body;
        java.util.UUID batch;
        var definitions = catalog.definitions(scope);
        try {
            var node = json.readTree(bytes);
            Contract.validate(node, Instant.now(), scope, definitions);
            body = node.toString();
            batch = Contract.id(node,"batch_id");
        } catch (RuntimeException invalid) {
            return ResponseEntity.badRequest().build();
        }

        // Serialize admission per scope, including the pending limit.
        db.queryForList("select pg_advisory_xact_lock(hashtext(?))",scope);
        if (scope.startsWith("local/") && !scope.equals(catalog.writer(key)))
            return ResponseEntity.status(401).build();
        var prior = db.queryForList("select body=?::jsonb from inbox where scope=? and batch=?",
                Boolean.class,body,scope,batch);
        if (!prior.isEmpty()) return ResponseEntity.status(prior.getFirst() ? 202 : 409).build();
        if (db.queryForObject("select count(*) from inbox where scope=? and processed is null",
                Long.class,scope) >= 2000)
            return ResponseEntity.status(429).header("Retry-After","15").build();
        // Apply storage limits to new work only. Durable retries must remain recognizable.
        if (budget > 0 && db.queryForObject("""
            select count(*) from inbox where scope=? and received >= now()-interval '1 minute'
            """,Long.class,scope) >= budget)
            return ResponseEntity.status(429).header("Retry-After","60").build();
        if (bytesPerDay > 0 && db.queryForObject("""
            select coalesce(sum(encoded_bytes),0) from inbox
            where scope=? and received >= now()-interval '24 hours'
            """,Long.class,scope) + bytes.length > bytesPerDay)
            return ResponseEntity.status(429).header("Retry-After","300").build();
        db.update("insert into inbox(scope,batch,body,encoded_bytes) values(?,?,?::jsonb,?)",
                scope,batch,body,bytes.length);
        return ResponseEntity.accepted().build();
    }
}
