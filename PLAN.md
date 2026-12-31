# GamePulse development plan
Owner decisions are the stack and objectives in the brief. Implementation, tests and initial estimates are AI-assisted. Review each diff before relying on it. See STATUS.md for executed checks.

```mermaid
flowchart LR
  Simulator --> Java
  Luau -. HTTPS after review .-> Java
  Luau -. optional .-> Edge
  Edge -. outbound pull .-> Java
  Java --> Inbox[(Postgres inbox)]
  Inbox --> Relay --> Kafka --> Worker --> Events[(Postgres events)]
  Events --> SQL --> Java --> Next --> ECharts
  Events --> Python
```

## Product scope update • 2026-12-30
Custom analytics is the main product. Move individual games into optional examples. The owner chose both dashboard schema registration and JSON import. A public static playground may use only synthetic browser data. Never point public assets at a local or production API. Hosted ingestion, live game connections, paid services and external data transfers remain outside that approval.

The generic local control plane supports a private owner, separate test projects, write-key rotation, immutable event versions, fixed aggregate queries, two-event funnels and aggregate CSV. The editor and analytics interface are shared with the public sandbox. The original onboarding example remains available at /demo. The Three.js decoration responds to report changes but never defines a metric. Respect reduced motion and retain the SVG fallback.

## Hosting and identity decisions • 2026-12-30
- Windows-first, local storage and compute by default. Hard $0 before paying users. One game server pilot with 60-second batches and measurable loss preferred to unexpected spend. No production resources provisioned.
- Invite-only GitHub accounts. Owner controls projects and keys. Analysts can read invited aggregates with no game-control path. No second mandatory GamePulse MFA prompt. Keep cloud identity and secrets protected.
- US only. Approval is required for hosting, backup duration, OAuth registration and real data. The latest preference favors an optional temporary relay over a full-time cloud VM. AWS Lambda + SQS is modeled and mock-tested. Use only if a billing-safe plan is confirmed. Oracle Always Free remains the alternative when live reports must continue while the PC sleeps.
- [Hosting plan](docs/DEPLOYMENT.md) and [AWS comparison](docs/AWS.md) are the current deployment decision records.

## Milestones and exit gates
1. Local synthetic slice. Contract, authenticated transactional inbox, bounded relay, KRaft, normalized storage, fixed SQL, deterministic release fixtures and Python comparison. Replaying identical input must preserve counts. Invalid and conflicting batches must fail. Render real data and capture desktop/mobile evidence.
2. Prove failure boundaries. Inject exits after commit, publish and persistence. Stop broker, database and worker. Restore into a disposable database. Reconcile unique IDs across backlog, rejects and events. Add two-project adversarial tests, JUnit/Testcontainers, CI and dependency review. Benchmark sustained and burst load with resource and lag sampling. Add OTel, Prometheus and Grafana in a monitoring profile. Gate on measured freshness and bounded memory.
3. Transport lab. Implement and test Luau queue, budgets, shedding, retries, jitter, shutdown and fake clock. Verify Studio separately with scoped secrets. Compare native funnel. Prototype Worker/D1 locally, test leases, concurrent pulls, lost ACK, expiry and full inbox. Review policy, region, retention, keys, audit and deletion before any tunnel or live trial.
4. Decision dashboards. Add heartbeats and duration censoring, onboarding steps, skips, recovery, latency percentiles and build filters. Add eligibility and exposure before weather comparisons. Measure damage and payout per cost, economy sources/sinks, pets and upgrade affordability. Require fixtures with missing, late and reordered events. Add scoped CSV and constrained explorer, saved filters, custom dashboards and flow diagrams. Test isolation for exports, streams and caches.
5. Operate cheaply. Evaluate VPS and optional budgeted Terraform AWS example with restore, alerts and teardown. Add read-only server inspection and synthetic cell heatmaps. Gate 3D and aggregated journeys on privacy and useful resolution. Gate retention and experiments on reviewed identifiers, stable assignment, exposure, sample ratios, guardrails and intervals.
6. Extend after evidence. Transparent anomaly baselines before segmentation, churn or forecasts. Require dataset/version registry, temporal holdouts, leakage checks, calibration, drift and rollback. Deterministic aggregate analyst answers with definitions, windows, sample sizes and caveats before optional provider support. No raw records to models. Weekly reports and Discord adapters disabled until authorized.
7. Release review. SDK extension points and packaging, API references, contributor and security policies, changelog, isolated synthetic demo, signed release workflow and license decision. Keep hosting, collaboration, portfolio comparisons and premium reports separable. No billing or publication yet.

## Decision log
- PostgreSQL commit is the receipt. Kafka decouples consumers and provides replay practice at a real RAM and operational cost. Use durable inbox pointers so a broker loss can be repaired from pending work. At least once after acceptance within storage durability limits. Unsent server memory can disappear.
- Keep organization, project and environment together in a credential-selected scope. Session IDs must be random per join. No cohort claims. No user names, chats, precise positions, Roblox IDs or device data.
- Use explicit SQL until indexed representative 7-day and 30-day groupings at target load exceed 500 ms p95 repeatedly. Compare identical results, ingest overhead, RAM and restore complexity with ClickHouse then. Defer Redis until heartbeat or summary cost is measured. Flush must only affect speed or temporary presence. No Kubernetes.
- License undecided. Permissive terms allow closed redistribution with required notices. AGPL places source obligations on covered modifications including network use. Open core needs clean boundaries and contributor rights for future relicensing. Keep export, deletion, security and self-hosting in core.

Next relay gate is an isolated synthetic HTTPS lease service with full validation and a disposable Java/Kafka/PostgreSQL recovery run. Confirm free plan and US processing before provisioning.

Oracle selected for the US pilot. Follow [free account and capacity checks](docs/ORACLE.md) before any provisioning.

Current scope supersedes cloud plans. [Personal local analytics](docs/PERSONAL.md) only. No provisioning, paid hosting or product expansion. Next gate is a separate Studio test after owner approval.

Personal launch uses a read-only Roblox sorted-map bridge and local Compose. Cloud alternatives are plan tests only. Next gate is a published private play session with a rotated key. See [launch](docs/PERSONAL.md).

Product priority is [release reviews and player behavior](docs/RELEASE_REVIEW.md). Validate longitudinal measurement before claiming retention.

Implemented release review pilot. Next gate is private server reconciliation, erasure and shared budget checks in docs/RELEASE_REVIEW.md. No additional Open Cloud permissions.

## Personal analytics workbench

Implemented the seven release analysis tools. Next gate is a private published Roblox test of coin flow, repeat joins, cross-build return, erasure and DataStore budget. Keep experiments disabled until a real treatment is reviewed.

## Return risk and collector security

Next verify real quota headroom, credential rotation and point-in-time accuracy on a private place. No active treatment. Future Python jobs can train more complex models if they beat the smoothed baseline.

## Local analyst

Next collect an independent retrieval benchmark with release-note paraphrases and unsupported questions. Freeze prediction-time features before evaluating real releases. Defer automated model promotion, player-level clustering and persistent vector indexing until data coverage and accuracy warrant them.
