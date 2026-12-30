# Local evidence • 2026-12-30
Application revision 8a8ba3b, Windows Docker Desktop WSL2, i7-1355U, 12 logical processors, about 32 GiB RAM. Run `python benchmarks/batching.py` with a local default stack. One sequential HTTP connection per case, 20 warm-up requests, synthetic joins, 500 events in each case. No deliberate wait to form batches. Byte counts are JSON request bodies, excluding HTTP headers.

|events/request|duration s|req/s|events/s|bytes|p50/p95/p99 receipt ms|failed|unique stored|
|---:|---:|---:|---:|---:|---|---:|---:|
|1|7.745|64.6|64.6|225000|14.33 / 21.61 / 28.21|0|500|
|10|0.604|82.7|827.3|121050|11.29 / 14.15 / 36.39|0|500|

Ten-event batches saved 90% of requests and 46.2% of body bytes. This run had higher p99 per batch and only 50 samples in the batched case. At a 10 s flush interval with uniform arrivals, expect another 5 s mean wait before sending. Database reconciliation finished 1.59 s and 1.43 s after the receipt loops including docker exec overhead. This does not measure browser freshness or sustained capacity.

An independent idle snapshot after the initial seed showed 257.5 MiB core, 413.2 MiB broker, 64.79 MiB dashboard and 71.35 MiB PostgreSQL. CPU observations were 0.89%, 2.80%, 0% and 0%. Kafka partition 1 consumed 50 of 50 records with zero lag. The other partitions were empty. This skew is why a load test needs many more distinct servers. No peak resource or concurrent play claim.

Recovery test used a distinct second-project batch. PostgreSQL held one pending receipt after SIGKILL with Kafka offline, then one unique normalized event after restart and forced requeue. Independent pg_dump -Fc and pg_restore --exit-on-error into a disposable database recovered 1,900 city and 24 other events before subsequent load tests.
