package dev.gamepulse;

import java.security.SecureRandom;
import java.time.Clock;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/v1/login")
class Sessions {
    record Challenge(String code,long expires,int interval,long next) {}
    record Login(long id,long expires) {}
    private final Map<String,Challenge> challenges = new ConcurrentHashMap<>();
    private final Map<String,Login> logins = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final Semaphore slots = new Semaphore(4);
    private final JdbcTemplate db;
    private final GithubIdentity github;
    private final long ownerId;
    Clock clock = Clock.systemUTC();

    Sessions(GithubIdentity github,JdbcTemplate db,@Value("${GP_GITHUB_OWNER_ID:0}") long ownerId) {
        this.github = github;
        this.db = db;
        this.ownerId = ownerId;
    }

    private String token() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private long now() { return clock.instant().getEpochSecond(); }

    @GetMapping
    Map<String,Boolean> status() { return Map.of("enabled",github.enabled() && ownerId>0); }

    @PostMapping("/start")
    Map<String,Object> start() {
        if (!github.enabled() || ownerId<=0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        challenges.values().removeIf(item -> item.expires<=now());
        logins.values().removeIf(item -> item.expires<=now());
        if (challenges.size()>=12 || logins.size()>=100 || !slots.tryAcquire())
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        try {
            var response = github.start();
            String code = response.path("device_code").asString("");
            String user = response.path("user_code").asString("");
            if (code.isEmpty() || user.isEmpty()) throw new IllegalStateException();
            int delay = Math.max(5,response.path("interval").asInt(5));
            String challenge = token();
            challenges.put(challenge,new Challenge(code,now()+Math.min(900,response.path("expires_in").asInt(900)),delay,now()+delay));
            return Map.of("challenge",challenge,"code",user,"interval",delay);
        } catch (RuntimeException unavailable) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
        } finally { slots.release(); }
    }

    @PostMapping("/poll")
    Map<String,Object> poll(@RequestHeader("X-Challenge") String challenge) {
        var item = challenges.remove(challenge);
        if (item==null || item.expires<=now()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (now()<item.next) {
            challenges.put(challenge,item);
            return Map.of("interval",item.next-now());
        }
        try {
            var response = github.poll(item.code);
            String error = response.path("error").asString("");
            if (error.equals("authorization_pending") || error.equals("slow_down")) {
                int delay = item.interval + (error.equals("slow_down")?5:0);
                challenges.put(challenge,new Challenge(item.code,item.expires,delay,now()+delay));
                return Map.of("interval",delay);
            }
            String access = response.path("access_token").asString("");
            if (access.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            long id = github.identify(access);
            if (id<=0 || (id!=ownerId && !Boolean.TRUE.equals(db.queryForObject(
                    "select exists(select 1 from analyst_access where github_id=?)",Boolean.class,id))))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            String session = "gps_"+token();
            logins.put(session,new Login(id,now()+3600));
            return Map.of("session",session,"owner",id==ownerId);
        } catch (ResponseStatusException denied) { throw denied; }
        catch (RuntimeException unavailable) { throw new ResponseStatusException(HttpStatus.BAD_GATEWAY); }
    }

    @PostMapping("/logout")
    void logout(@RequestHeader("Authorization") String auth) {
        if (auth.startsWith("Bearer gps_")) logins.remove(auth.substring(7));
    }

    long principal(String auth) {
        if (!auth.startsWith("Bearer gps_")) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var session = logins.get(auth.substring(7));
        if (session==null || session.expires<=now()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return session.id==ownerId ? 0 : session.id;
    }
}
