# Example v1 event and metric dictionary

This describes the onboarding example. [Custom projects](../docs/CUSTOM.md) use the test environment and a separate versioned registry.
See [producer fixture](../tools/simulator/run.py), [validator](../services/core/src/main/java/dev/gamepulse/Contract.java) and [query](../services/core/src/main/java/dev/gamepulse/Overview.java). POST /v1/batches with JSON and a bearer write key. GET /v1/overview?hours=24 with owner key. Hours allow 1, 6 and 24. No client SQL. Loopback demo only.

Envelope contains schema_version 1, random v4 batch_id and server_session_id, ISO UTC sent_at, synthetic environment, vN.N game_build, and 1–100 events. Max 65,536 bytes. Each event has v4 event_id and session_id, positive integer sequence, occurred_at, name, version 1 and properties. Reject unrecognized fields or versions. Timestamps limited to 24 h late and 60 s future. Replay identical JSON values within that window. Same batch ID with changed content returns 409. Across batches, first event ID wins within scope, subsequent differences are recorded in conflicts. Do not reuse session IDs, even across reconnects.

|Accepted event|Emission point and cardinality|Properties|Metric|
|---|---|---|---|
|session_started|once on authoritative join|empty object|denominator|
|tutorial_step_completed|once on first committed step|step integer 1|ordered path|
|tutorial_skipped|once on confirmed skip|empty object|alternate path|
|attack_resolved|once per resolved launch|boolean success|first successful launch|

SQL uses the earliest join per session and UTC event time. Include mature joins with at least ten minutes of observation and count at most one successful resolution in the closed ten-minute window. Ordered path requires step 1 at or before first success. Ties count. Missing starts exclude a session. Missing attacks count as non-conversions, so loss can bias results. Server receipt time measures pipeline arrival and retention. Stale means newest event older than five minutes. Bins with no joins are omitted. Reconnects count as separate sessions. Late arrivals revise results. No unique-player retention inference.

Hand check for five mature joins with four steps, one skip and two successes after steps gives 80% step completion and 40% overall conversion. A third successful session yields 60%. The simulator repeats each pattern 76 times with shuffled events. Treat fewer than 30 sessions per release as exploratory and use power analysis for actual decisions. Python Wilson intervals assume independent observations, which shared servers can violate.

## Proposed events, rejected until versioned
Use bounded catalog enums, no free text. Session-scoped unless marked server. Emit only on committed changes.

|Event|Moment / unit|Question|
|---|---|---|
|core_equipped, disaster_grown, city_entered, recovery_completed|once per transition, catalog ID or level|Where does progression stall?|
|weather_started|once per server cycle, weather enum|How often is each condition active?|
|weather_exposed|once per session per cycle, weather enum|Who had the opportunity to participate?|
|mutation_roll, mutation_obtained|once per eligible opportunity and grant, guaranteed flag, weather and outcome enum|Random grants divided by eligible random rolls in the same weather. Exclude guarantees from both.|
|currency_changed|one reconciled delta in integer units per reason per interval|Which sources exceed sinks?|
|pet_hatched, upgrade_bought|one committed item, tier and cost units|Where does affordability fall?|
|session_ended|once on exit, elapsed seconds|Report duration with missing exits censored.|
|server_heartbeat|server every 30 seconds, concurrent session count|Sum latest per server within 90 seconds.|
|spatial_cell|sampled coarse cell visits per interval, sample probability|Aggregate density only after minimum-count suppression.|
