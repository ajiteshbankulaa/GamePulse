package dev.gamepulse;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AnalystTest {
    @Test void analystCannotMutateOrReadOutsideCurrentInvitation() {
        var session = mock(Sessions.class);
        var db = mock(JdbcTemplate.class);
        var catalog = mock(Catalog.class);
        var req = new MockHttpServletRequest();
        var workspace = new Workspace(catalog,db,new ObjectMapper(),session,req);
        String token = "Bearer gps_fixture";
        when(session.principal(token)).thenReturn(42L);
        for (String method : List.of("POST","DELETE","PUT","PATCH")) {
            req.setMethod(method);
            assertEquals(403,assertThrows(ResponseStatusException.class,()->workspace.authorize(token))
                .getStatusCode().value());
        }
        req.setMethod("GET");
        workspace.authorize(token);
        when(db.queryForList(anyString(),eq(String.class),eq(42L))).thenReturn(List.of("alpha"));
        assertEquals(List.of("alpha"),workspace.list());
        when(db.queryForObject(anyString(),eq(Boolean.class),eq("alpha"),eq(42L))).thenReturn(true,false);
        when(db.queryForList(anyString(),eq(String.class),eq("alpha"))).thenReturn(List.of("local/alpha/test"));
        workspace.schemas("alpha");
        verify(catalog).definitions("local/alpha/test");
        assertThrows(ResponseStatusException.class,()->workspace.schemas("beta"));
        assertThrows(ResponseStatusException.class,()->workspace.schemas("alpha"));
        assertThrows(ResponseStatusException.class,()->workspace.analysts("alpha"));
        verifyNoMoreInteractions(catalog);
    }
}
