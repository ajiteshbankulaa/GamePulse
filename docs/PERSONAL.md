# Personal analytics launch

Read the [release review pilot checklist](RELEASE_REVIEW.md) before publishing. The separate retention channel uses persistent Roblox-only first-observation records.

Run Docker Desktop with Linux containers. On the prepared Windows PC double-click GamePulse.cmd in this repository. It starts the private stack when stopped and opens an Edge app window. Keep the terminal open to collect events. For a fresh checkout first run the following from PowerShell.

~~~powershell
if (!(Test-Path infra/stage/.env.stage)) { python infra/stage/bootstrap.py }
docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage up -d --build
.\desktop\Play.ps1
~~~

## One-time connection

1. Publish the updated server scripts via the game's normal sync and publication workflow. Private gameplay source lives outside this repository. The local integration puts GamePulse, PulseSchema and Pulse.server under ServerScriptService/Services. Old running servers will not emit events until replaced. Studio prints dry-run counts only. For a published test set the ServerStorage boolean attribute GamePulseTest and use -TestPlace. GamePulseDisabled disables collection on server start.
2. Under [Creator Dashboard](https://create.roblox.com/dashboard/credentials) create a new Open Cloud key restricted to this experience, with only memory-store.sorted-map:read. Revoke exposed keys. This permission can read other sorted maps in that universe. No write access, game HTTP setting, public listener, tunnel or cloud VM is required.
3. Enter the numeric universe ID and new key at the Windows prompts. The launcher saves the credential via Windows Export-Clixml under %LOCALAPPDATA%/GamePulse. Reconfigure using .\desktop\Play.ps1 -Configure. Never put the key in source, screenshots, chat or Roblox scripts.
4. The separate dashboard login uses STAGE_OWNER from infra/stage/.env.stage on this PC. Select city_live (default) or city_studio for the published test channel. Logging into the dashboard is optional for collection.
5. Join a new published server and place a core. Wait about 15-45 seconds and check for a new receipt in the terminal and session_started in Explore. No receipts with a successful poll can mean idle players, an old server, wrong universe, or expiry. HTTP 401/403 requires checking key, IP and permission. Keep Docker and the collector running. Ctrl+C stops polling.

## Measurements

The game uses a fresh random ID per session. No account IDs, player names or chat are sent to the desktop. Each server tries to write up to 7,000 encoded bytes every 15-16 seconds to GamePulseLiveV1. The desktop lists the map every five seconds, skips accepted IDs and relies on scoped database deduplication after restarts. No application acknowledgment goes back to the game. Entries expire after 90 seconds. Lost connectivity, high activity, shutdown or shared experience quotas can cause gaps. This pilot targets one server. Roblox controls temporary data location. The worker prunes local rows older than seven days hourly when running.

- Funnels defaults to session_started then city_attack within ten minutes. Recent joins are excluded until mature. Each successful city cast with paid reward and affected lots counts once. Practice ticks are excluded.
- Explore city_attack by kind with coins, level or lots. Filter mutated or weather. These are associations.
- Explore mutation_roll by weather. random_success averages to the observed probability. Bench fallback follows a failed random roll. weather_infusion bypasses that roll. Check sample size and boosts before tuning.
- Explore session_ended duration_s for completed sessions. Missing exits bias this estimate.

## Verification

~~~powershell
.\desktop\Play.ps1 -CheckOnly
npm.cmd ci --prefix apps/dashboard
$env:BROWSER_CHANNEL='msedge'
python infra/stage/check_bridge.py --browser
~~~

The test supplies synthetic paginated map responses to the real local services and checks disposable reports in Edge. It does not exercise live Roblox permissions. See [Roblox sorted maps](https://create.roblox.com/docs/cloud/guides/memory-stores/sorted-map), [limits](https://create.roblox.com/docs/cloud-services/memory-stores) and [Open Cloud access](https://create.roblox.com/docs/cloud/guides/memory-stores).
