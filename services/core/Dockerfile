FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp test
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp package
FROM eclipse-temurin:21-jre
COPY --from=build /src/target/core-0.1.0.jar /app.jar
USER 10001
ENTRYPOINT ["java","-Xmx256m","-jar","/app.jar"]
