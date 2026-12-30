# GamePulse

How many sessions reach a successful attack within ten minutes of joining? GamePulse follows a batch from a game server through a durable receipt, Kafka and SQL to a live chart and a separate Python analysis.

**Local synthetic preview.** No Roblox account, cloud account or private game code required. Demo keys are public constants. Keep both ports on loopback. No license has been granted yet.

![Onboarding and release comparison](output/playwright/desktop.png)

[Mobile preview](output/playwright/mobile.png) · [Roadmap and architecture](PLAN.md) · [Evidence](STATUS.md) · [Metric definitions](contracts/README.md) · [Cost and security](docs/OPERATIONS.md) · [SDK](sdk/roblox/README.md)

## Quickstart

From the repository root in PowerShell or a Linux shell, with Docker Compose v2+ and Linux containers running, use the following command. The first build needs internet access for public images and dependencies.

```sh
docker compose --profile demo up -d --build
docker compose --profile demo logs seed compare
```

Open [the dashboard](http://127.0.0.1:3000). The simulator sends 48 batches across two releases and checks invalid input, replay and permissions. Expect 760 mature joins and 380 successes on a fresh volume. Historical data deliberately shows as stale. A connected feed reports transport availability separately. Refreshes use SSE with full replacement snapshots, hash cursors and polling on interruption. The API listens on 127.0.0.1 port 18080. PostgreSQL and Kafka stay internal.

```sh
docker compose run --rm --no-deps seed
docker compose run --rm --no-deps compare
docker compose --profile demo down
```

The replay check expects the original 24-hour window. Run within 45 minutes of seeding. For an older demo, start a fresh isolated project with `docker compose -p freshpulse --profile demo up -d --build` after stopping the first stack. Use the same -p option for its subsequent commands. The default down preserves data. Adding -v permanently deletes that project's volumes.

## Verify

The core build runs JUnit. The following extra checks assume the default Compose stack is running, Python 3.13, pytest and Node 24. The recovery test intentionally interrupts only the local demo. Do not target a shared environment.

```sh
python -m pytest services/analytics
python benchmarks/sizing.py
python benchmarks/recovery.py
python benchmarks/batching.py
npm ci --prefix sdk/roblox
npm test --prefix sdk/roblox
cd apps/dashboard
npm ci
npx playwright install chromium
npm test
```

The worker profile runs alongside the API for the demo. POST 202 means PostgreSQL committed an inbox row or recognized the same receipt. Kafka sends a reference keyed by server. A lease permits retries until the worker commits unique events and the processed timestamp together. There is no end-to-end exactly-once guarantee. Server crashes can lose buffered events.

## Development
Read [the walkthrough](docs/DEMO.md) and [contribution guide](CONTRIBUTING.md). Keep data synthetic. No hosted service, SDK release or live integration is enabled.
