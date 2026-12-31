# GamePulse

Define events for any game, explore distributions and build conversion funnels. GamePulse accepts versioned schemas through a browser editor or JSON. Its local pipeline uses Spring Boot, PostgreSQL, Kafka and a separate Python analysis.

**[Open the interactive sandbox](https://ajiteshbankulaa.github.io/GamePulse/)** · [Build a custom report](docs/CUSTOM.md) · [Mobile preview](output/playwright/explorer-mobile.png)

![Custom event explorer](output/playwright/explorer.png)

The public sandbox generates data in the browser. Try Schemas → New event → Register schema. Change the measure, group or filter, then open Funnels. Refreshing the tab clears changes. The demo has no connection to a game server or private API.

[Architecture and roadmap](PLAN.md) · [Evidence](STATUS.md) · [Metric definitions](contracts/README.md) · [Costs and security](docs/OPERATIONS.md) · [SDK](sdk/roblox/README.md)

## Windows desktop and hosting

Run [the Windows launcher](desktop/GamePulse.ps1) in PowerShell after the local setup below. It opens GamePulse in an Edge app window. See the [deployment plan](docs/DEPLOYMENT.md), [AWS cost report](docs/AWS.md), [cost calculator](benchmarks/aws_cost.py) and [isolated rehearsal](infra/stage/README.md). Real telemetry and cloud provisioning are disabled. GitHub device login requires a separately configured application.

## Self-host a private test workspace

Use Python 3.11+ and Docker Compose on Windows PowerShell or Linux. From the repository root run

```sh
python tools/setup.py
docker compose up -d --build
```

Open [the local workspace](http://127.0.0.1:3000) and sign in using the owner key generated in your private .env file. Create a test project, register a schema and send a sample batch using [the quickstart](docs/CUSTOM.md). The owner key controls all local test projects. Each project gets a separate revocable write key. Keep services on loopback. No live integration or license grant yet.

## Optional onboarding example

From the repository root in PowerShell or a Linux shell, with Docker Compose v2+ and Linux containers running, use the following command. The first build needs internet access for public images and dependencies.

```sh
docker compose --profile demo up -d --build
docker compose --profile demo logs seed compare
```

Open [the onboarding dashboard](http://127.0.0.1:3000/demo). The simulator sends 48 batches across two releases and checks invalid input, replay and permissions. Expect 760 mature joins and 380 successes on a fresh volume. Historical data deliberately shows as stale. A connected feed reports transport availability separately. Refreshes use SSE with full replacement snapshots, hash cursors and polling on interruption. The API listens on 127.0.0.1 port 18080. PostgreSQL and Kafka stay internal.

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

## Local analyst

See [Ask GamePulse and Model checks](docs/ASK.md) for optional local language models, hybrid retrieval, privacy boundaries and forecast evaluation.
