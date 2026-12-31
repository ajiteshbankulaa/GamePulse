# Personal GamePulse

Run Docker Desktop and open PowerShell in this repository. Use the private stack. The public demo is separate.

~~~powershell
if (!(Test-Path infra/stage/.env.stage)) { python infra/stage/bootstrap.py }
docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage up -d --build
.\desktop\GamePulse.ps1 -Stage
~~~

On subsequent launches use just the last command. Use STAGE_OWNER from the ignored env file locally. Keep that credential out of Roblox. Create a test project and register matching schemas. Run python infra/stage/smoke.py for a disposable synthetic test. To stop without removing volumes run docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage stop.

## Integration order

1. Local test fixtures first. Restrict the dashboard to loopback 13100 and batch gateway to loopback 18100. No public listener by default.
2. In a separate Studio test after approval, use the server-only SDK with independent session UUIDs and a project writer. Verify a single completed attack yields one event even if it damages many targets. Reconcile counts against server logs. Keep all calls off gameplay and save paths.
3. For live servers, first review policy, retention, schemas and US routing. After separate approval connect a stable HTTPS hostname only to the batch gateway. Give Roblox a separate domain-scoped secret. Never expose the dashboard or database. While the PC sleeps expect losses after bounded SDK retries. No hosted buffer planned.
4. Measure first successful attack within ten minutes of joining and random mutation outcomes per eligible opportunity by weather. Exclude guaranteed outcomes. Treat incomplete observation windows separately. Avoid sending names, account IDs, chat or positions.

Portfolio evidence covers synthetic tests only. Cloud hosting, Terraform, multi-user features and billing are out of scope.
