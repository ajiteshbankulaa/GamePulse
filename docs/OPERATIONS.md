# Cost and safety review • 2026-12-29

## Published limits vs our budgets
|Source|Documented|Design budget|
|---|---|---|
|[Roblox HTTP](https://create.roblox.com/docs/cloud-services/http-service)|500 generic requests/min/server. Separate 2,500 Open Cloud limit.|20 rolling including retries. One in flight. 10 s interactive or 60 s economy.|
|[Roblox secrets](https://create.roblox.com/docs/cloud-services/secrets)|500 secrets per game, domain restrictions available|one exact HTTPS host, separate Studio/live write keys|
|[Workers](https://developers.cloudflare.com/workers/platform/limits/)|100k free requests/day, 10 ms CPU per invocation|measure p95 under 5 ms, alert at 70% daily usage|
|[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [limits](https://developers.cloudflare.com/d1/platform/limits/)|5M reads and 100k row writes/day, 5 GB total, 500 MB per free DB|400 MB payload ceiling before overhead, stop earlier on measured storage|

Run `python benchmarks/sizing.py`. Assume 240 bytes/event + 200 per batch, uniform traffic, 100 events max. Each batch costs an estimated seven writes (insert with two indexes, lease update with index maintenance, deletion with index costs amortized). Actual billing depends on D1 query metadata, measure before approval. Estimate four rows read per batch plus one empty probe per minute. Add 1,440 pull requests/day and up to one ACK per nonempty pull when draining 100 at a time. Bandwidth roughly doubles on download, excluding headers, retries, TLS and replication.

|servers × players × events/min|10s requests/day|writes/day|avg bytes|MB/day inbound|400 MB hours|60s writes/day|
|---|---:|---:|---:|---:|---:|---:|
|1 × 8 × 3|8,640|60,480|1,160|10.02|958|10,080|
|5 × 12 × 5|43,200|302,400|2,600|112.32|85|50,400|
|25 × 20 × 10|216,000|1,512,000|8,200|1771.2|5.4|504,000|

Local incremental service fee $0/month excluding electricity, ISP and equipment. Free edge $0 only within quotas. Five servers need economy mode. Burst cannot meet 12 hours offline even at 60 s (over 864 MB in events alone). At 20 requests/min × 100 events, 2,000 events/min/server is a theoretical ceiling before retries or bytes. Shed counters first. Moving 10 s to 60 s reduces medium requests 6× but increases mean wait from 5 to 30 seconds for uniform arrivals and increases crash loss.

Review migration at 70% of any quota or predicted runway under 18 hours. [Lightsail](https://aws.amazon.com/lightsail/pricing/) example Linux IPv4 4 GB $24/month before tax, snapshots and overages. Benchmark before sizing. Future Terraform demo should set $5/$20 notifications first (no hard cap), encrypt daily off-host backups, test restore, destroy instance and review retained disks, IPs and snapshots. No resources provisioned.

## Edge design pending review
POST only to a stable authenticated HTTPS ingestion route. A Roblox cloud server's localhost is itself. A home tunnel only forwards while the PC is up. Deny every other path and port. Never tunnel the demo stack. Optional edge stores a unique scope/batch and digest, TTL, payload and lease token. Atomically reserve bytes and insert, refuse saturated writes with 429. Outbound importer uses separate credentials and an atomic conditional lease update, commits locally before token-checked deletion. Lost ACK permits redelivery. Edge 202 means edge storage only. Measure oldest age, lease churn, CPU, read/write metadata and offline runway. Free plans offer no uptime assurance.

## Trust boundaries
- The GitHub Pages playground uses generated in-memory events and a browser policy that disables fetch connections. No local credentials or databases are deployed. Hosting infrastructure still sees normal page requests. Desktop and mobile tests verify only static asset requests.
- Local projects use a separate workspace owner key, hashed per-project write credentials, immediate rotation and scope-bound access. The Next proxy handles the legacy demo with its fixed demo owner. Loopback ports still trust local processes. Before any shared use add hardened sessions, host checks, rate limits, least-privilege roles, TLS, rotation overlap, audit review and redaction tests. Never log request bodies or headers.
- Forged rewards and spam corrupt metrics. Emit only on authoritative server transitions. Reject unknown fields and oversized bodies. UUIDs and timestamps could still encode identifiers. Review producers. Do not connect real traffic.
- Single broker can lose its log on container replacement. Pending rows retry after 20 s, including after publish-before-crash. Event insert and processed marker commit together before offset acknowledgment. Redelivery after commit is a no-op. PostgreSQL volume loss can destroy accepted work. Seven-day hourly purge by receipt includes expired pending batches. Alert at 60 s oldest pending, 70% backlog, any conflicts or rising rejection rate.
- Before live use review [Creator Terms](https://en.help.roblox.com/hc/en-us/articles/115004647846-Roblox-Terms-of-Use), [deletion obligations](https://create.roblox.com/docs/production/publishing/RTBF-and-creators) and [native funnels](https://create.roblox.com/docs/production/analytics/funnel-events). No legal clearance implied. Region undecided. Keep session-only random IDs, no linkage. Design deletion by scope across inbox, events, conflicts, derived tables, edge, caches and exports. Reapply deletions after restore before reopening. Review backup expiry and requests with the owner. No personal data to providers.
