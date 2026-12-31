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
        else if (auth.startsWith("Bearer gp_") && current.getMethod().equals("POST")
                && current.getAttribute(org.springframework.web.servlet.HandlerMapping.BEST_MATCHING_HANDLER_ATTRIBUTE)
                    instanceof org.springframework.web.method.HandlerMethod handler
                && handler.getMethod().getName().equals("snapshot")) {
            String writer=catalog.writer(auth);
            if (writer==null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
            current.setAttribute("snapshotWriter",writer);
        } else catalog.authenticate(auth);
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
    @PostMapping("/{slug}/cohorts")
    @Transactional
    void snapshot(@PathVariable String slug, HttpServletRequest request) throws IOException {
        var key = scope(slug);
        var writer=request.getAttribute("snapshotWriter");
        if (writer!=null && !key.equals(writer)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var bytes = request.getInputStream().readNBytes(16385);
        try {
            Contract.require(bytes.length <= 16384);
            var body = json.readTree(bytes);
            Contract.fields(body,"day","revision","observed","groups");
            int today = (int)java.time.LocalDate.now(java.time.ZoneOffset.UTC).toEpochDay();
            for (String k : List.of("day","observed","revision"))
                Contract.require(body.path(k).isInt());
            int day = body.path("day").asInt(), observed = body.path("observed").asInt();
            int revision = body.path("revision").asInt();
            Contract.require(day <= observed && observed <= today && day >= today-35 && revision>0);
            var groups = body.path("groups");
            Contract.require(groups.isArray() && groups.size()<=48);
            var seen = new HashSet<String>();
            for (var g : groups) {
                var fields=new ArrayList<>(List.of("build","path","n","d1","d3","d7","d14","d30","seconds","city","lab","coins","attacks"));
                String arm="off";
                if (g.has("arm")) {
                    arm=g.path("arm").asString("");
                    Contract.require(arm.matches("off|[a-z][a-z0-9_]{0,23}:[AB]"));
                    var extra=List.of("tracked","joins","rejoined","capped","measured","earned","spent","upgrades","buyers");
                    fields.add("arm");
                    fields.addAll(extra);
                    for (var k:extra)
                        Contract.require(g.path(k).isIntegralNumber() && g.path(k).canConvertToLong() &&
                            g.path(k).asLong()>=0 && g.path(k).asLong()<=100000000000000L);
                    long tracked=g.path("tracked").asLong(), measured=g.path("measured").asLong();
                    long repeat=g.path("rejoined").asLong(), capped=g.path("capped").asLong();
                    long joins=g.path("joins").asLong(), buyers=g.path("buyers").asLong();
                    Contract.require(tracked<=g.path("n").asLong() && measured<=g.path("n").asLong()
                        && capped<=repeat && repeat<=tracked && joins>=tracked+repeat+6*capped
                        && joins<=tracked+6*repeat+capped && buyers<=measured && buyers<=g.path("upgrades").asLong());
                }
                Contract.fields(g,fields.toArray(String[]::new));
                String build=g.path("build").asString(""), path=g.path("path").asString("");
                Contract.require(build.matches("v[0-9]{1,10}") &&
                    Set.of("none","one","repeat","unknown").contains(path) && seen.add(build+":"+path+":"+arm));
                for (String k : List.of("n","d1","d3","d7","d14","d30","seconds","city","lab","coins","attacks"))
                    Contract.require(g.path(k).isIntegralNumber() && g.path(k).canConvertToLong() && g.path(k).asLong()>=0 && g.path(k).asLong()<=100000000000000L);
                long n=g.path("n").asLong();
                Contract.require(n>0 && n<=5000 && g.path("city").asLong()+g.path("lab").asLong()<=g.path("seconds").asLong());
                for (String k : List.of("d1","d3","d7","d14","d30"))
                    Contract.require(g.path(k).asLong()<=n);
            }
            db.update("""
                insert into cohort_days(scope,day,revision,observed,summary) values(?,?,?,?,?::jsonb)
                on conflict(scope,day) do update set revision=excluded.revision,observed=excluded.observed,
                summary=excluded.summary,synced=now()
                where excluded.revision>cohort_days.revision or
                  (excluded.revision=cohort_days.revision and excluded.observed>cohort_days.observed)
                """,key,day,revision,observed,groups.toString());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }

    @GetMapping("/{slug}/cohorts")
    @Transactional(readOnly=true)
    Map<String,Object> review(@PathVariable String slug) {
        var key=scope(slug);
        db.execute("set local statement_timeout='3000ms'");
        var rows=db.queryForList("""
            select day,observed, g.* from cohort_days c
            cross join lateral jsonb_to_recordset(summary) as g(build text,path text,n int,
              d1 int,d3 int,d7 int,d14 int,d30 int,seconds bigint,city bigint,lab bigint,coins bigint,attacks bigint,
              arm text,tracked int,joins int,rejoined int,capped int,measured int,earned bigint,spent bigint,upgrades bigint,buyers int)
            where scope=? order by day desc,build desc
            """,key);
        var fun=db.queryForList("""
            select properties->>'kind' as kind,count(*) as attacks,
              sum((properties->>'coins')::numeric) coins,max((properties->>'lots')::int) lots
            from events where scope=? and name='city_attack' and version=1
              and occurred>=now()-interval '7 days' group by 1 order by 2 desc limit 10
            """,key);
        return Map.of("rows",rows,"records",fun);
    }

    @GetMapping("/{slug}/settings")
    JsonNode settings(@PathVariable String slug) {
        var values=db.queryForList("select config::text from review_settings where scope=?",String.class,scope(slug));
        return json.readTree(values.isEmpty() ? "{\"revision\":0,\"reports\":[],\"notes\":[]}" : values.getFirst());
    }

    @PostMapping("/{slug}/settings")
    @Transactional
    JsonNode save(@PathVariable String slug, HttpServletRequest request) throws IOException {
        var key=scope(slug);
        var bytes=request.getInputStream().readNBytes(16385);
        try {
            Contract.require(bytes.length<=16384);
            var body=json.readTree(bytes);
            Contract.fields(body,"revision","reports","notes");
            var reports=body.path("reports");
            var notes=body.path("notes");
            var rev=body.path("revision");
            Contract.require(rev.isInt() && rev.asInt()>=0 && rev.asInt()<Integer.MAX_VALUE);
            Contract.require(reports.isArray() && reports.size()<=24 && notes.isArray() && notes.size()<=40);
            var names=new HashSet<String>();
            for(var r:reports) {
                Contract.fields(r,"name","metric","by","match","filters","pin");
                var name=r.path("name").asString("");
                Contract.require(r.path("name").isString() && !name.isBlank() && name.length()<=48 && names.add(name));
                Contract.require(Set.of("n","d1","d3","d7","d14","d30","seconds","net","buyers","joins").contains(r.path("metric").asString("")));
                Contract.require(Set.of("build","path","arm","day").contains(r.path("by").asString("")));
                Contract.require(Set.of("all","any").contains(r.path("match").asString("")) && r.path("pin").isBoolean());
                var filters=r.path("filters");
                Contract.require(filters.isArray() && filters.size()<=8);
                for(var f:filters) {
                    Contract.fields(f,"field","op","value");
                    var field=f.path("field").asString("");
                    var value=f.path("value").asString("");
                    Contract.require(f.path("value").isString() && Set.of("is","except").contains(f.path("op").asString("")));
                    Contract.require(switch(field) {
                        case "build" -> value.matches("v[0-9]{1,10}");
                        case "path" -> Set.of("none","one","repeat","unknown").contains(value);
                        case "arm" -> value.matches("off|[a-z][a-z0-9_]{0,23}:[AB]");
                        case "since","until" -> value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}");
                        default -> false;
                    });
                }
            }
            var builds=new HashSet<String>();
            for(var note:notes) {
                Contract.fields(note,"build","text");
                var build=note.path("build").asString("");
                Contract.require(build.matches("v[0-9]{1,10}") && builds.add(build) && note.path("text").isString()
                    && note.path("text").asString().length()<=200);
            }
            var next=json.createObjectNode().put("revision",rev.asInt()+1);
            next.set("reports",reports);
            next.set("notes",notes);
            int saved=rev.asInt()==0 ?
                db.update("insert into review_settings(scope,config) values(?,?::jsonb) on conflict do nothing",key,next.toString()) :
                db.update("update review_settings set config=?::jsonb where scope=? and (config->>'revision')::int=?",next.toString(),key,rev.asInt());
            if(saved!=1) throw new ResponseStatusException(HttpStatus.CONFLICT);
            return next;
        } catch(IllegalArgumentException | tools.jackson.core.JacksonException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
