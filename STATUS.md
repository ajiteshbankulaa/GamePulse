# GamePulse status • 2026-12-30
[Public sandbox](https://ajiteshbankulaa.github.io/GamePulse/) deployed on GitHub Pages. The backend remains local. No hosted ingestion or real Roblox traffic. [Custom analytics](docs/CUSTOM.md) · [Plan](PLAN.md) · [Measured evidence](benchmarks/RESULTS.md) · [Interview walkthrough](docs/DEMO.md)

## Desktop and hosting checkpoint
- Local PC upgraded through Flyway V4. Windows Edge app launcher readiness probe passed. Three JUnit tests passed, including mocked GitHub device authorization, polling limits, session expiry, analyst restrictions and revoked membership. Browser test created a temporary project, ingested three rows, verified the chart and health, granted and revoked an analyst invitation, signed out and deleted the project.
- Separate staging stack passed an ingestion-only gateway rehearsal, one-batch quota with replay, PostgreSQL restore under restricted runtime privileges, and key rotation. Staging containers stopped after verification. Default loopback developer services remain available. Tested on Windows/WSL2 x86-64. ARM64 image manifests verified, no ARM runtime test.
- Local Miniflare D1 measured eight writes and ten reads for one normal cycle. AWS Lambda/SQS protocol adapter passed simulated refusal and acknowledgment-loss cases. No live cloud database, queue, identity provider registration or game data used.
- Read the [cost report](docs/AWS.md) and [review checkpoint](docs/DEPLOYMENT.md). No provider provisioning without additional approval. Real GitHub sign-in, host eligibility, private network membership and backups outside the machine remain unverified.

## Custom analytics milestone
- Public authorization is for free synthetic data only. [Pages workflow](https://github.com/ajiteshbankulaa/GamePulse/actions/runs/52779949536) passed. Desktop and mobile Edge checked the deployed URL, WebGL rendering, reduced-motion SVG fallback, schema registration through the form and JSON, filters, generated samples, funnel, theme and CSV download. Three static asset requests per test. Changes reset on reload. GitHub flagged a Node runtime migration warning in the deployment actions.
- [Local pipeline CI](https://github.com/ajiteshbankulaa/GamePulse/actions/runs/52779949709) passed at cf48976. V2 migrated the running PostgreSQL instance with 1,900 city events intact. Two temporary projects exercised schema isolation, invalid values, versioned reports, key rotation and deletion. Four mature sessions yielded one conversion. A separate browser test created a project, registered an event, sent three observations through Kafka, displayed their mean of 30 and removed the temporary project.
- The main dashboard at / serves private test projects. The legacy synthetic example moved to /demo. The SDK accepts imported definitions under config.schemas. The dashboard stores its owner bearer token in tab memory. Throttling, least-privilege production roles, hosted authentication and approval for real data are still outstanding.
- [Desktop](output/playwright/explorer.png) · [Mobile](output/playwright/explorer-mobile.png) · [Developer guide](docs/CUSTOM.md)

## Decisions confirmed
- Model 1×8×3, 5×12×5 and 25×20×10 servers × players per server × events per player per minute. Target 12 hours offline. Consider a free hosted buffer after review only. Burst fails that budget.
- Session-only, seven days locally, synthetic cross-session experiments only, no region selected. Permissive core and paid hosting under consideration. No license choice yet.
- Primary outcomes are successful first attack within ten minutes and random mutations per eligible opportunity by weather. Only the first is implemented.

## Passed locally
- Java 21 container, Spring Boot 4.2.0, Kafka 4.2.0 KRaft, PostgreSQL 16.16, Flyway empty migration and restart validation, one JUnit test, one pytest and Luau mock assertions. Node 24 with Next.js 16.5.3, ECharts 6.1.0 and TypeScript. Production dependency npm audit returned zero known vulnerabilities at check time.
- 48 valid batches totaling 428,752 JSON bytes. Malformed, oversized, unauthorized, conflicting, duplicate and cross-project cases checked. Complete replay and separate batch with repeated IDs kept 1,900 unique city events. Independent Python results v1.0 152/380, v1.1 228/380. Injected +20 percentage points.
- Desktop and mobile Edge via Playwright, both theme toggle and range controls, data table and no horizontal overflow. Fixed SVG gradient and reran against Docker. [Desktop](output/playwright/desktop.png) · [Mobile](output/playwright/mobile.png)
- Offline acceptance, worker SIGKILL, restart, forced requeue, local backup restore and batching comparison. See benchmark notes. Port 18080 avoids an existing host service.

- [Linux CI](https://github.com/ajiteshbankulaa/GamePulse/actions/runs/52774003494) passed on 197638a, including fresh Compose build, simulator replay and Playwright Chromium.
- [SQLite edge lab](infra/edge/README.md) passed locally for a 12-hour offline interval, concurrent claims, lost acknowledgment, quota refusal and expiry. This is a lease experiment only.

## Next
1. Add deterministic failpoints after Kafka publish and before offset commit. Exercise DB downtime, saturation and rebuild from retained inbox with Testcontainers. Strengthen conflicting event and tenant assertions. Verify redaction across all logging paths.
2. Make demo clock renewal explicit for long-lived volumes. Current replay assertion is valid for the initial 45 minutes. Add sustained traffic, client freshness, lag and peak measurements. Test SSE interruptions. Pin remaining base image digests. Add monitoring profile.
3. Add optional weather eligibility example schemas and simulation with bursts, intentional skew, late data, crashes and anomalies. Expand SDK test coverage. Studio and policy review still pending.
4. Keep hosted and live use disabled pending privacy, hosting, auth and cost review. Test rate limiting, backup deletion, audit and redaction. Review [threats](docs/OPERATIONS.md). Extend generic reports with saved filters and configurable dashboards.

Next sessions should record commands, results, tradeoffs and review requirements here. Source was developed with AI assistance against the owner's architecture and product choices.

Desktop importer passed simulated 12-hour SQLite recovery and loopback HTTP checks. See [results](infra/edge/README.md). No provider deployed.

Oracle rehearsal on local x86 passed broker metadata persistence across replacement, gateway smoke before and after, and restricted-role restore. ARM, cloud capacity and billing remain unverified. See [Oracle checklist](docs/ORACLE.md).

Current scope supersedes cloud plans. [Personal local analytics](docs/PERSONAL.md) only. No provisioning, paid hosting or product expansion. Next gate is a separate Studio test after owner approval.

Private browser tests passed at widths 1360 and 390 against disposable data through local gateway, Kafka and PostgreSQL. Three Terraform plan tests passed. No cloud instances or tunnel. Game scripts were installed locally and Rojo built. Live authentication, game publication and the first live receipt remain unverified.

Release review prototype verified in Edge across two update selections and three tabs. Synthetic design only. No cross-session tracking enabled.

Release review now runs in the private dashboard. Flyway V5 applied locally. Three JUnit tests, SDK and simulated cohort restart/erasure, Rojo build, gateway smoke, SQL revision replay and Edge browser checks at 1360 and 390 passed. Live key profile absent. No publication or real DataStore verification.

## Personal analytics workbench

Local V6 project reports, notes, filters, dashboard, frequency, first session economy and experiment analysis implemented. Local Java, bridge, Edge, Luau and Rojo checks passed. No live profile or published game verification. See docs/RELEASE_REVIEW.md for verification and limitations.

## Return risk and collector security

Implemented D7 absence estimates, chronological Brier evaluation, rule segments, D1 outliers, Newcombe differences, writer isolation, rolling bridge budget and token compaction. Local tests passed. Windows launcher syntax checked only. See docs/INTERVIEW_ANALYTICS.md.

## Local analyst

Ask GamePulse and Model checks are running in the optional local AI profile. MiniLM, pgvector hybrid retrieval, Qwen generation, isolated notes, denied writers and desktop/mobile tests passed. The preview walk-forward Brier scores were 0.120430 overall, 0.117813 by attack group and 0.117720 with D1 bands. No live Roblox validation or external inference. See docs/ASK.md.
