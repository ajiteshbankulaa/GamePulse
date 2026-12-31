package dev.gamepulse;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
class Catalog {
    private final String owner;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();

    Catalog(@Value("${WORKSPACE_OWNER:}") String owner, JdbcTemplate db, ObjectMapper json) {
        this.owner = owner;
        this.db = db;
        this.json = json;
    }

    void authenticate(String auth) {
        if (owner.length() < 32 || !MessageDigest.isEqual(("Bearer "+owner).getBytes(StandardCharsets.UTF_8),
                auth.getBytes(StandardCharsets.UTF_8)))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    private String digest(String secret) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(secret.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    String writer(String auth) {
        if (auth == null || !auth.matches("Bearer gp_[a-f0-9]{64}")) return null;
        var scopes = db.queryForList("select scope from projects where write_digest=?",
                String.class,digest(auth.substring(7)));
        return scopes.isEmpty() ? null : scopes.getFirst();
    }

    String issue(String slug, boolean rotate) {
        if (!Definition.identifier(slug)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String scope = "local/" + slug + (slug.equals("city_live") ? "/live" : "/test");
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = "gp_" + HexFormat.of().formatHex(bytes);
        db.queryForList("select pg_advisory_xact_lock(947201)");
        db.queryForList("select pg_advisory_xact_lock(hashtext(?))",scope);
        if (rotate) {
            if (db.update("update projects set write_digest=? where scope=?",digest(token),scope) == 0)
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        } else {
            if (db.queryForObject("select count(*) from projects",Long.class) >= 20)
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
            if (db.update("insert into projects(scope,slug,write_digest) values(?,?,?) on conflict do nothing",
                    scope,slug,digest(token)) == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        audit(scope,rotate ? "rotate" : "create");
        return token;
    }

    void audit(String scope, String action) {
        db.update("insert into project_audit(scope,action) values(?,?)",scope,action);
    }

    Map<String,JsonNode> definitions(String scope) {
        Map<String,JsonNode> result = new LinkedHashMap<>();
        for (String value : db.queryForList("""
            select definition::text from definitions where scope=? order by name,version
            """,String.class,scope)) {
            var def = json.readTree(value);
            result.put(def.path("name").asString()+":"+def.path("version").asInt(),def);
        }
        return result;
    }

    void register(String scope, JsonNode def) {
        try {
            Definition.check(def);
        } catch (IllegalArgumentException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        db.queryForList("select pg_advisory_xact_lock(hashtext(?))",scope);
        if (!db.queryForObject("select exists(select 1 from projects where scope=?)",Boolean.class,scope))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var defs = definitions(scope);
        String name = def.path("name").asString();
        int version = def.path("version").asInt();
        if (defs.size() >= 100) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        if (defs.containsKey(name+":"+version) || (version>1 && !defs.containsKey(name+":"+(version-1))))
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        db.update("insert into definitions(scope,name,version,definition) values(?,?,?,?::jsonb)",
                scope,name,version,def.toString());
        audit(scope,"register");
    }
}
