package dev.gamepulse;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/v1/workspace")
class Workspace {
    private final Catalog catalog;
    private final JdbcTemplate db;
    private final ObjectMapper json;

    private final Sessions sessions;
    private final HttpServletRequest current;

    Workspace(Catalog catalog, JdbcTemplate db, ObjectMapper json, Sessions sessions, HttpServletRequest current) {
        this.sessions = sessions;
        this.current = current;
        this.catalog = catalog;
        this.db = db;
        this.json = json;
    }

    // No role supplied by the browser is trusted. Resolve membership on each request.
    @ModelAttribute
    void authorize(@RequestHeader(value="Authorization",defaultValue="") String auth) {
        long id = 0;
        if (auth.startsWith("Bearer gps_")) id = sessions.principal(auth);
        else catalog.authenticate(auth);
        if (id!=0 && !current.getMethod().equals("GET"))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        current.setAttribute("analyst", id);
    }

    private long analyst() { return (long)current.getAttribute("analyst"); }

    private String scope(String slug) {
        if (analyst()!=0 && !Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from projects p join analyst_access a using(scope)
            where p.slug=? and a.github_id=?)
            """,Boolean.class,slug,analyst()))) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var rows = db.queryForList("select scope from projects where slug=?",String.class,slug);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return rows.getFirst();
    }

    @GetMapping
    List<String> list() {
        if (analyst()!=0) return db.queryForList("""
            select slug from projects join analyst_access using(scope)
            where github_id=? order by created_at
            """,String.class,analyst());
        return db.queryForList("select slug from projects order by created_at",String.class);
    }

    @PostMapping("/{slug}/keys")
    @Transactional
    Map<String,String> key(@PathVariable String slug,@RequestParam(defaultValue="false") boolean rotate) {
        return Map.of("key",catalog.issue(slug,rotate));
    }

    @GetMapping("/{slug}/schemas")
    Collection<JsonNode> schemas(@PathVariable String slug) {
        return catalog.definitions(scope(slug)).values();
    }

    @PostMapping("/{slug}/schemas")
    @Transactional
    void create(@PathVariable String slug,HttpServletRequest request) throws IOException {
        var bytes = request.getInputStream().readNBytes(16385);
        if (bytes.length>16384) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        JsonNode def;
        try { def = json.readTree(bytes); }
        catch (RuntimeException error) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST); }
        catalog.register(scope(slug),def);
    }

    @DeleteMapping("/{slug}")
    @Transactional
    void erase(@PathVariable String slug, @RequestHeader("X-Confirm-Delete") String confirmation) {
        if (!slug.equals(confirmation)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String scope = scope(slug);
        db.queryForList("select pg_advisory_xact_lock(hashtext(?))",scope);
        db.update("delete from projects where scope=?",scope);
        db.update("delete from inbox where scope=?",scope);
        db.update("delete from events where scope=?",scope);
        db.update("delete from definitions where scope=?",scope);
        db.update("delete from conflicts where scope=?",scope);
        db.update("delete from project_audit where scope=?",scope);
    }

    @GetMapping("/{slug}/analysts")
    List<String> analysts(@PathVariable String slug) {
        if (analyst()!=0) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return db.queryForList("select github_id::text from analyst_access where scope=? order by github_id",
            String.class,scope(slug));
    }

    @PostMapping("/{slug}/analysts")
    @Transactional
    void invite(@PathVariable String slug,@RequestParam long account,
                @RequestParam(defaultValue="false") boolean revoke) {
        if (account<=0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String scope = scope(slug);
        if (revoke) db.update("delete from analyst_access where scope=? and github_id=?",scope,account);
        else db.update("insert into analyst_access(scope,github_id) values(?,?) on conflict do nothing",scope,account);
        catalog.audit(scope,revoke?"revoke analyst":"grant analyst");
    }

    @GetMapping("/{slug}/health")
    @Transactional(readOnly=true)
    Map<String,Object> health(@PathVariable String slug) {
        String scope = scope(slug);
        return db.queryForMap("""
            select count(*) filter (where processed is null) as pending,
              coalesce(extract(epoch from now()-min(received) filter (where processed is null)),0)::bigint
                as oldest_pending_seconds,
              count(*) filter(where received >= now()-interval '1 minute') as receipts_minute,
              coalesce(sum(encoded_bytes) filter(where received >= now()-interval '24 hours'),0) as bytes_day,
              max(processed) as last_processed,
              (select count(*) from conflicts where scope=?) as conflicting_ids
            from inbox where scope=?
            """,scope,scope);
    }

    @GetMapping("/{slug}/report")
    @Transactional(readOnly=true)
    Map<String,Object> report(@PathVariable String slug, @RequestParam String name, @RequestParam int version,
            @RequestParam(defaultValue="24") int hours, @RequestParam(defaultValue="") String dimension,
            @RequestParam(defaultValue="") String measure, @RequestParam(defaultValue="") String filter,
            @RequestParam(defaultValue="") String value) {
        String scope = scope(slug);
        var def = catalog.definitions(scope).get(name+":"+version);
        if (def == null || !Set.of(1,6,24,168).contains(hours))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var props = def.path("properties");
        for (String field : List.of(dimension,filter)) {
            if (!field.isEmpty() && !Set.of("enum","boolean").contains(props.path(field).path("type").asString("")))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (!measure.isEmpty() && !Set.of("integer","number").contains(props.path(measure).path("type").asString("")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (value.length()>40) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.execute("set local statement_timeout='2500ms'");
        // Bind all JSON keys as values. Grouping sets keep distinct session totals correct.
        var rows = db.queryForList("""
            with matches as (
              select session_id, occurred,
                case when ?='' then 'all' else properties->>? end as category,
                (properties->>nullif(?,''))::double precision as amount,
                date_bin(make_interval(mins=>?),occurred,'2000-01-01'::timestamptz) as bucket
              from events where scope=? and name=? and version=?
                and occurred between now()-make_interval(hours=>?) and now()
                and (?='' or properties->>? = ?)
            )
            select category, bucket, count(*) as events, count(distinct session_id) as sessions,
              max(occurred) as latest, sum(amount) as total, avg(amount) as average,
              percentile_cont(0.5) within group(order by amount) as median,
              percentile_cont(0.95) within group(order by amount) as p95
            from matches group by grouping sets ((), (category), (bucket))
            order by category nulls first, bucket nulls first
            """,dimension,dimension,measure,hours==1?5:hours==6?15:hours==24?60:360,
            scope,name,version,hours,filter,filter,value);
        return Map.of("rows",rows);
    }

    @GetMapping("/{slug}/funnel")
    @Transactional(readOnly=true)
    Map<String,Object> funnel(@PathVariable String slug,@RequestParam String start,@RequestParam String end,
                             @RequestParam int hours,@RequestParam int minutes) {
        String scope = scope(slug);
        var defs = catalog.definitions(scope);
        if (!defs.containsKey(start) || !defs.containsKey(end) || start.equals(end)
                || !Set.of(1,6,24,168).contains(hours) || !Set.of(5,10,30).contains(minutes))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var first = defs.get(start);
        var last = defs.get(end);
        db.execute("set local statement_timeout='2500ms'");
        return db.queryForMap("""
            with starts as (
              select session_id, min(occurred) t from events
              where scope=? and name=? and version=? group by session_id
            )
            select count(*) as started, count(*) filter(where exists(
                select 1 from events e where e.scope=? and e.name=? and e.version=?
                  and e.session_id=s.session_id and e.occurred between s.t and s.t+make_interval(mins=>?)
              )) as converted
            from starts s where t between now()-make_interval(hours=>?) and now()-make_interval(mins=>?)
            """,scope,first.path("name").asString(),first.path("version").asInt(),
            scope,last.path("name").asString(),last.path("version").asInt(),minutes,hours,minutes);
    }
}
