# Offline buffer experiment
Run `python -m pytest infra/edge`. A single synthetic project owns one SQLite file. The inbox treats payloads as opaque bytes after a minimal header check. It tests admission, competing pulls, an expired lease, a lost ACK, payload accounting and 18-hour expiry. Only acknowledge after a successful local durable receipt. Replay after deletion relies on the core's idempotency window.

Run `npm ci --prefix infra/edge` and `npm test --prefix infra/edge` for the local Miniflare D1 experiment. A synthetic payload passed concurrent pull, offline, expiry, stale ACK and capacity checks. One normal cycle measured 8 written rows and 10 read rows including indexes and usage triggers. This is emulator metadata, not a usage guarantee. Admission alone cost four writes, a claim two, and an acknowledgment two.

No deployed Worker. The synthetic desktop client below requires a compatible relay. Require full schema validation, scoped secrets, authenticated requests, indexed expiry and poison-item handling before considering deployment. The US-only policy requires a separate review of actual data location. Do not assume a placement hint is a residency guarantee.


## Desktop recovery

Run `python -m pytest infra/edge infra/aws -qs` from the repository root. The importer uses Python standard library HTTP, refuses redirects and bypasses system proxies. For an approved synthetic endpoint only, supply GP_INBOX_READER locally and run python infra/edge/importer.py https://your-approved-host. The destination is fixed to the local demo project. Never point at a real telemetry source. This is a foreground process, separate from the launcher.

POST /pull with {} returns 204 when empty or 200 with JSON fields batch (UUID), token (lease) and body (original UTF-8 JSON string). POST /ack with batch and token returns 204 only for a current lease. Both use the reader bearer. Only a local 202 allows acknowledgment. Temporary failures back off to 60 seconds. Permanent errors stop the client for review. A lost ACK can cause redelivery. Keep deduplication longer than the lease and retention windows.

The simulated 12-hour outage persisted 720 one-minute batches, 8 sessions x 3 events/minute, 4,377,384 payload bytes. After reopening SQLite, one throttled POST and one lost ACK yielded 722 attempts, 17,280 unique IDs, no missing IDs and zero queued bytes. Virtual time advances 31 seconds for lease expiry and one second per successful retry or import. This tests a finite backlog against a SQLite receiver. The separate loopback test checks HTTP ordering and credentials. Neither measures live cloud speed, concurrent arrivals or the Java-to-Kafka projection.

## Provider decision

- [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) plus [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) caps usage. At 8 modeled writes per batch, 1,440 batches/day need 11,520 of 100,000 writes. Add retries, expiry and account-wide activity. At 30-second idle polling allow 2,880 empty polls plus 4,320 normal requests per day. [US jurisdiction](https://developers.cloudflare.com/d1/configuration/data-location/) constrains D1 but does not pin Worker execution. Synthetic candidate only pending residency review.
- [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) in a US home region on an unupgraded tenancy, A1 VM with local SQLite and HTTPS reverse proxy. Verify capacity, TLS hostname, image updates, disk quota and reclamation recovery first.
- [AWS Free account plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) Lambda URL and SQS require separate adapter bindings. Protected period ends within six months or at credit exhaustion. Reject paid plans under the hard zero policy.

No automatic failover or linked billing. Verify plan and region before any provisioning.
