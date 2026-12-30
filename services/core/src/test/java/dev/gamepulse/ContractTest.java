package dev.gamepulse;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class ContractTest {
    @Test void rejectsUnknownFieldsAndNonRandomIds() {
        var mapper = new ObjectMapper();
        var props = mapper.readTree("{\"step\":1,\"chat\":\"bad\"}");
        assertThrows(IllegalArgumentException.class, () -> Contract.fields(props,"step"));
        assertThrows(IllegalArgumentException.class, () -> Contract.id(props,"step"));
    }
}
