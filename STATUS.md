# GamePulse status • 2026-12-30
First synthetic slice verified locally. No live Roblox or provider deployment. Repository publication authorized separately from licensing. [Plan](PLAN.md) · [Measured evidence](benchmarks/RESULTS.md) · [Interview walkthrough](docs/DEMO.md)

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
1. Add deterministic failpoints after Kafka publish and before offset commit. Exercise DB downtime, saturation and rebuild from retained inbox with Testcontainers. Strengthen conflicting event and tenant assertions. Suppress producer exception logging of pseudonymous references before any real traffic.
2. Make demo clock renewal explicit for long-lived volumes. Current replay assertion is valid for the initial 45 minutes. Add sustained traffic, client freshness, lag and peak measurements. Test SSE interruptions. Pin remaining base image digests. Add monitoring profile.
3. Add weather eligibility events and simulation with bursts, intentional skew, late data, crashes and anomalies. Expand SDK test coverage and validate the lease protocol against a local Worker/D1 emulator. Studio and policy review still pending.
4. Block live use until owner login, revocable credentials, rate limiting, deletion, audit and redaction are tested. Review [threats](docs/OPERATIONS.md) before any integration.

Next sessions should record commands, results, tradeoffs and review requirements here. Source was developed with AI assistance against the owner's architecture and product choices.
