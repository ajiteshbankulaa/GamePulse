package dev.gamepulse;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class Pulse {
    public static void main(String[] args) {
        SpringApplication.run(Pulse.class, args);
    }
}
