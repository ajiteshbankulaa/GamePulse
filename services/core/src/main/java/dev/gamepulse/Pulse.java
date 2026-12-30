package dev.gamepulse;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class Pulse {
    public static void main(String[] args) {
        // The one-shot migrator has its own database role and never starts an HTTP listener.
        if ("true".equals(System.getenv("MIGRATE_ONLY"))) {
            org.flywaydb.core.Flyway.configure()
                .dataSource(System.getenv("SPRING_DATASOURCE_URL"),
                        System.getenv("SPRING_DATASOURCE_USERNAME"), System.getenv("DB_PASSWORD"))
                .load().migrate();
            return;
        }
        SpringApplication.run(Pulse.class, args);
    }
}
