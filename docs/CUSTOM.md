# Custom analytics

## Choose a question

Define an observation at the point where the game confirms an outcome. For example, to compare quest duration by difficulty, register [quest_completed](../contracts/quest.json). The unit is seconds. Each event represents one completed quest. The average excludes abandoned quests. To measure abandonment too, register quest_started and use a session funnel, or add an explicit abandonment outcome. Repeated attempts need a different attempt-level analysis.

The [public playground](https://ajiteshbankulaa.github.io/GamePulse/) generates sample events in memory. No API receives them. Registering a schema adds 240 generated events. Explore by a categorical property, filter, select a numeric measure, switch time ranges, export the aggregates, or compare two events under Funnels. Reloading resets the tab. Do not enter real game or player data.

## Local owner workspace

Run from the repository root in PowerShell or Linux with Docker Compose and Python 3.11+.

```sh
python tools/setup.py
docker compose up -d --build
```

Use python3 on Linux if necessary. Open [the workspace](http://127.0.0.1:3000). Copy the value after WORKSPACE_OWNER= from the ignored .env file into the local sign-in field. Never send this file to another person or include it in a screenshot. There is no default owner key. The server disables private access when the variable is absent or shorter than 32 characters. After changing the value, recreate core with `docker compose up -d --force-recreate core`. Owner access applies to every local test project.

1. Create a project such as arcade_lab. Record the generated write key privately. Only its SHA-256 digest is stored. Rotate from Projects if lost. Rotation invalidates the old key. In-flight accepted batches can still finish.
2. Choose Schemas → New event. Build a definition or import one JSON object. Start at version 1. Every field is required. Changing any unit, meaning or type requires a new version. Old definitions remain queryable.
3. Download a Sample batch. Submit within 24 hours, refreshing timestamps and UUIDs for new observations. Use the test key for the correct project. The included [local sender](../tools/send.py) prompts privately without echo and will send only to loopback.
4. Explore the new event. Reports refresh every 15 seconds, with manual refresh. Compare counts and percentiles or select two schema versions under Funnels. Use CSV for aggregate data only.
5. Projects → Delete requires the exact slug. This removes the local catalog, key digest, project audit rows, inbox, conflicts and normalized events. Retained backups and exported copies require separate deletion. Kafka pointers contain no event body but may retain the slug for 24 hours. Use non-sensitive slugs.

```sh
python tools/send.py path/to/quest_completed.batch.json
python tools/simulator/custom.py
```

The second command creates two temporary local projects, tests their API boundaries and deletes those projects in a finally block.

## Protocol

Use bearer authentication, JSON bodies, and a fresh v4 session ID for each join. Test batches require environment test. The original public example keys remain restricted to the dedicated synthetic scopes. The local control endpoints require the owner key. The project slug is resolved in the local organization. No client may choose an arbitrary tenant scope in a batch.

|Method|Route|Purpose|
|---|---|---|
|POST|/v1/batches|Submit 1–100 registered events with the write key. HTTP 202 is durable inbox acceptance.|
|GET|/v1/workspace|List local projects.|
|POST|/v1/workspace/{slug}/keys|Create a project and return its write key once. Use ?rotate=true to replace it.|
|GET, POST|/v1/workspace/{slug}/schemas|List or register one immutable definition.|
|GET|/v1/workspace/{slug}/report?name=quest_completed&version=1&hours=24&dimension=difficulty&measure=duration_s&filter=bonus&value=true|Return aggregate rows. Omit dimension, measure or the filter pair when unused.|
|GET|/v1/workspace/{slug}/funnel?start=quest_started:1&end=quest_completed:1&hours=24&minutes=10|Count mature sessions and sessions reaching the goal. Both definitions must exist.|
|DELETE|/v1/workspace/{slug}|Erase the project. Requires X-Confirm-Delete equal to slug.|

Limits are 20 projects, 100 definitions per project, 16 fields per event, 16 KiB definitions and 64 KiB batches. Use lowercase ASCII identifiers up to 40 characters, starting with a letter. Integers and numbers require min and max within ±1 billion. Booleans are strict. An enum has 1–24 distinct identifier values. Arbitrary strings, nested objects and unknown fields are rejected. Name checks alone cannot prevent covert identifiers. Review producers before enabling telemetry.

## Metric interpretation

Reports use event time UTC over 1, 6, 24 or 168 hours. Each response contains a grand total, rows per category and rows per observed time bucket. Null category and bucket designate the grand total. Empty intervals are omitted. Never sum different grouping sets. Distinct sessions are counted independently in each group. Numeric sums, means and continuous percentiles weight events equally. Funnel start is the earliest retained matching event in the session. The first qualifying goal at or after the start within 5, 10 or 30 minutes converts the session once. Immature sessions are excluded. Late data can revise results.

The public simulator uses the same definitions and controls with generated, correlated samples. It illustrates the interface and cannot validate database throughput, experiment causality, or actual game performance.
