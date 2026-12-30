package dev.gamepulse;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
class GithubIdentity {
    private final String client;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER).build();

    GithubIdentity(@Value("${GP_GITHUB_CLIENT_ID:}") String client, ObjectMapper json) {
        this.client = client;
        this.json = json;
    }

    boolean enabled() { return !client.isBlank(); }

    private JsonNode send(HttpRequest.Builder request) {
        try {
            var response = http.send(request.header("Accept","application/json")
                .timeout(Duration.ofSeconds(6)).build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new IllegalStateException();
            return json.readTree(response.body());
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException();
        } catch (IOException failure) {
            throw new IllegalStateException();
        }
    }

    private JsonNode post(String route,String args) {
        String data = "client_id=" + URLEncoder.encode(client,StandardCharsets.UTF_8) + args;
        return send(HttpRequest.newBuilder(URI.create("https://github.com/login/"+route))
            .header("Content-Type","application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(data)));
    }

    JsonNode start() { return post("device/code",""); }

    JsonNode poll(String code) {
        return post("oauth/access_token","&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code&device_code="
            + URLEncoder.encode(code,StandardCharsets.UTF_8));
    }

    long identify(String accessToken) {
        var result = send(HttpRequest.newBuilder(URI.create("https://api.github.com/user"))
                .header("Authorization","Bearer "+accessToken).GET());
        return result.path("id").asLong(0);
    }
}
