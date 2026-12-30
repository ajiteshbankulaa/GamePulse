package dev.gamepulse;

import java.time.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SessionTest {
    @Test void invitationPollingAndExpiry() {
        var github = mock(GithubIdentity.class);
        var db = mock(JdbcTemplate.class);
        var json = new ObjectMapper();
        var sessions = new Sessions(github,db,1);
        sessions.clock = Clock.fixed(Instant.EPOCH,ZoneOffset.UTC);
        when(github.enabled()).thenReturn(true);
        when(github.start()).thenReturn(json.readTree("""
            {"device_code":"device","user_code":"TEST","interval":5,"expires_in":900}
            """));
        when(github.poll("device")).thenReturn(json.readTree("{\"error\":\"slow_down\"}"),
            json.readTree("{\"access_token\":\"synthetic\"}"));
        when(github.identify("synthetic")).thenReturn(23L,23L,1L);
        var challenge = sessions.start().get("challenge").toString();
        assertEquals(5L,sessions.poll(challenge).get("interval"));
        verify(github,never()).poll(anyString());
        sessions.clock = Clock.offset(sessions.clock,Duration.ofSeconds(6));
        assertEquals(10,sessions.poll(challenge).get("interval"));
        sessions.clock = Clock.offset(sessions.clock,Duration.ofSeconds(11));
        assertThrows(ResponseStatusException.class,()->sessions.poll(challenge));
        when(db.queryForObject(anyString(),eq(Boolean.class),eq(23L))).thenReturn(true);
        var next = sessions.start().get("challenge").toString();
        sessions.clock = Clock.offset(sessions.clock,Duration.ofSeconds(6));
        var token = "Bearer "+sessions.poll(next).get("session");
        assertEquals(23L,sessions.principal(token));
        assertThrows(ResponseStatusException.class,()->sessions.poll(next));
        sessions.logout(token);
        assertThrows(ResponseStatusException.class,()->sessions.principal(token));
        var last = sessions.start().get("challenge").toString();
        sessions.clock = Clock.offset(sessions.clock,Duration.ofSeconds(6));
        var owner = "Bearer "+sessions.poll(last).get("session");
        assertEquals(0L,sessions.principal(owner));
        sessions.clock = Clock.offset(sessions.clock,Duration.ofHours(1));
        assertThrows(ResponseStatusException.class,()->sessions.principal(owner));
    }
}
