# Offline buffer experiment
Run `python -m pytest infra/edge`. A single synthetic project owns one SQLite file. The inbox treats payloads as opaque bytes after a minimal header check. It tests admission, competing pulls, an expired lease, a lost ACK, payload accounting and 18-hour expiry. Only acknowledge after a successful local durable receipt. Replay after deletion relies on the core's idempotency window.

Run `npm ci --prefix infra/edge` and `npm test --prefix infra/edge` for the local Miniflare D1 experiment. A synthetic payload passed concurrent pull, offline, expiry, stale ACK and capacity checks. One normal cycle measured 8 written rows and 10 read rows including indexes and usage triggers. This is emulator metadata, not a usage guarantee. Admission alone cost four writes, a claim two, and an acknowledgment two.

No deployed Worker or network importer. Require full schema validation, scoped secrets, authenticated requests, indexed expiry and poison-item handling before considering deployment. The US-only policy requires a separate review of actual data location. Do not assume a placement hint is a residency guarantee.
