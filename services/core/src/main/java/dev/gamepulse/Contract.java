package dev.gamepulse;

import java.time.Instant;
import java.util.*;
import tools.jackson.databind.JsonNode;

final class Contract {
    static void require(boolean ok) {
        if (!ok) throw new IllegalArgumentException();
    }

    static void fields(JsonNode node, String... keys) {
        require(node.isObject() && node.size() == keys.length);
        for (String key : keys) require(node.hasNonNull(key));
    }

    static UUID id(JsonNode node, String key) {
        var value = node.path(key).asString("");
        var uuid = UUID.fromString(value);
        require(uuid.toString().equals(value) && uuid.version() == 4);
        return uuid;
    }

    static Instant time(JsonNode node, String key, Instant now) {
        var at = Instant.parse(node.path(key).asString(""));
        require(!at.isAfter(now.plusSeconds(60)) && !at.isBefore(now.minusSeconds(86400)));
        return at;
    }

    static void validate(JsonNode batch, Instant now) {
        fields(batch,"schema_version","batch_id","sent_at","game_build","environment","server_session_id","events");
        require(batch.path("schema_version").isInt() && batch.path("schema_version").asInt() == 1);
        id(batch,"batch_id");
        id(batch,"server_session_id");
        time(batch,"sent_at",now);
        require(batch.path("environment").asString("").equals("synthetic"));
        require(batch.path("game_build").asString("").matches("v[0-9]{1,4}\\.[0-9]{1,4}"));
        var events = batch.path("events");
        require(events.isArray() && events.size() > 0 && events.size() <= 100);
        var seen = new HashSet<UUID>();
        for (var event : events) {
            fields(event,"event_id","session_id","sequence","occurred_at","name","version","properties");
            require(seen.add(id(event,"event_id")));
            id(event,"session_id");
            time(event,"occurred_at",now);
            require(event.path("version").isInt() && event.path("version").asInt() == 1);
            require(event.path("sequence").isInt() && event.path("sequence").asInt() > 0);
            var props = event.path("properties");
            switch (event.path("name").asString("")) {
                case "session_started", "tutorial_skipped" -> fields(props);
                case "tutorial_step_completed" -> {
                    fields(props,"step");
                    require(props.path("step").isInt() && props.path("step").asInt() == 1);
                }
                case "attack_resolved" -> {
                    fields(props,"success");
                    require(props.path("success").isBoolean());
                }
                default -> throw new IllegalArgumentException();
            }
        }
    }
}
