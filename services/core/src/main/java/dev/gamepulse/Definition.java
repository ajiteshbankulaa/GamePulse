package dev.gamepulse;

import java.util.HashSet;
import tools.jackson.databind.JsonNode;
import static dev.gamepulse.Contract.*;

final class Definition {
    static boolean identifier(String name) {
        return name.matches("[a-z][a-z0-9_]{0,39}") &&
            !name.matches(".*(username|user_id|userid|player_id|account_id|email|chat|password|fingerprint|latitude|longitude|ip_address).*") &&
            !name.equals("constructor") && !name.equals("prototype");
    }

    static double number(JsonNode value) {
        require(value.isNumber() && Math.abs(value.asDouble()) <= 1_000_000_000);
        return value.asDouble();
    }

    static void check(JsonNode def) {
        fields(def,"name","version","properties");
        require(identifier(def.path("name").asString("")));
        var version = def.path("version");
        require(version.isInt() && version.asInt() >= 1 && version.asInt() <= 100);
        var props = def.path("properties");
        require(props.isObject() && props.size() <= 16);
        for (var key : props.propertyNames()) {
            require(identifier(key));
            var spec = props.path(key);
            switch (spec.path("type").asString("")) {
                case "boolean" -> fields(spec,"type");
                case "integer", "number" -> {
                    fields(spec,"type","min","max");
                    require(number(spec.path("min")) <= number(spec.path("max")));
                    if (spec.path("type").asString().equals("integer"))
                        require(spec.path("min").isInt() && spec.path("max").isInt());
                }
                case "enum" -> {
                    fields(spec,"type","values");
                    var choices = spec.path("values");
                    require(choices.isArray() && choices.size() > 0 && choices.size() <= 24);
                    var seen = new HashSet<String>();
                    for (var choice : choices)
                        require(choice.isString() && identifier(choice.asString()) && seen.add(choice.asString()));
                }
                default -> throw new IllegalArgumentException();
            }
        }
    }

    static void match(JsonNode def, JsonNode props) {
        require(def != null && props.isObject());
        var specs = def.path("properties");
        require(props.size() == specs.size());
        for (String key : specs.propertyNames()) {
            var value = props.path(key);
            var spec = specs.path(key);
            switch (spec.path("type").asString()) {
                case "boolean" -> require(value.isBoolean());
                case "integer", "number" -> {
                    if (spec.path("type").asString().equals("integer")) require(value.isInt());
                    double x = number(value);
                    require(x >= spec.path("min").asDouble() && x <= spec.path("max").asDouble());
                }
                case "enum" -> {
                    require(value.isString());
                    boolean found = false;
                    for (var option : spec.path("values")) found |= option.equals(value);
                    require(found);
                }
                default -> throw new IllegalArgumentException();
            }
        }
    }
}
