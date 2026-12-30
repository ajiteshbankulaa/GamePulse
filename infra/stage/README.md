# Private staging rehearsal

This is a distinct synthetic stack. From the repository root use Docker Compose with Linux containers and Python 3.11+.

```sh
cd infra/stage
python bootstrap.py
docker compose --env-file .env.stage up -d --build
python smoke.py
python restore.py
docker compose --env-file .env.stage stop
```

Owner window at http://127.0.0.1:13100. Gateway at http://127.0.0.1:18100 accepts only POST /v1/batches. No TLS here, no remote listener. Do not forward either port publicly. Calling the local launcher with -Stage targets the private staging stack. Hold onto the ignored .env.stage and keep it out of logs and source control. Changing database passwords in this file will not rotate existing database roles. Do not print resolved Compose configuration. Use config --quiet for validation.

The database bootstrap creates a schema migrator, a restricted runtime role and a disabled analyst login. The new migration process exits before application start. A separate grants task restricts application DML to known tables. Core receives no bootstrap or migrator secret. Its demo owner and demo writer keys are absent. Nginx limits the full gateway to 5 requests per second with burst 12, before application admission checks. Staging allows 120 new batches/minute and 150 million encoded bytes per rolling day per scope plus the existing 2,000 pending batch limit. Duplicate receipts can still succeed at the application quota. The gateway may rate limit retries earlier. Aggregate machine disk headroom must still be monitored. Application throttles are not a provider bill cap.

For a quota check set STAGE_RPM=1 for both compose and smoke.py, recreate core using `docker compose --env-file .env.stage up -d --no-deps core`, and run the smoke test. Remove that override and recreate core afterward. The restore exercise makes a local custom-format database dump, restores to a unique database, checks one known event under the limited role and removes just that temporary copy. It assumes the original roles exist. It does not establish off-host backup or key recovery.

Measured on Windows/WSL2 with x86-64 containers after one test. Core 197.6 MiB, Kafka 411.7 MiB, PostgreSQL 57.4 MiB, dashboard 69.64 MiB, proxy 2.71 MiB. About 739 MiB combined, excluding Docker, WSL, OS, filesystem cache and build activity. This is a snapshot, not peak sizing or an ARM benchmark.
