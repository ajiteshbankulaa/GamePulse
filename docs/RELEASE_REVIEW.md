# Release review pilot

**Private test first.** The game server measures first-observed cohorts without a running desktop. The release page reads from PostgreSQL. No extra API key, public listener, paid host or player-save permission is needed. The collector retains its existing MemoryStore sorted-map read permission for the experience, which can also see unrelated sorted maps. Use a dedicated universe for validation.

## Checklist

1. Revoke previously exposed keys. Use a fresh read-only key and universe ID following [personal setup](PERSONAL.md). A local Windows profile is required. Re-run desktop/Play.ps1 -Configure to replace one. Open the private dashboard with STAGE_OWNER from infra/stage/.env.stage. Never put owner credentials in Roblox.
2. Sync the updated Rojo source into the intended private test place, preserving your existing Studio edits. Verify the server Services folder contains Pulse, PulseSchema, PulseCohorts, PulseExperiment and GamePulse and the instrumented services. Set ServerStorage.GamePulseTest (boolean) true in the test place before publishing. Start desktop/Play.ps1 -TestPlace with the test universe key. Pick city_studio through Event explorer. Studio Play alone does not exercise cloud storage.
3. With the PC collector stopped, join a fresh published private server, place a core, attack twice and exit. Reconnect to a new server with the same account on the same UTC day. Start the collector. Keep the server running for five minutes. Expect one cohort member, one completed first session under two or more attacks and no counted return. An exit missing from the source appears under unknown. Check the server log for Pulse warnings.
4. Publish a changed build. On the next UTC day rejoin from the same account. After that day closes allow one full sync. D1 belongs to the original build. Test another first-time account on the new build. Check deletion in the test universe. Confirm acceptable DataStore and MemoryStore headroom under gameplay and save traffic. Stop if writes throttle. Only then consider enabling the live channel without GamePulseTest. Set ServerStorage.GamePulseDisabled true and restart servers to disable all collection.
5. Re-run Windows checks from the repo root with Docker Desktop started.

~~~powershell
npm.cmd test --prefix sdk/roblox
.\desktop\Play.ps1 -CheckOnly
$env:BROWSER_CHANNEL='msedge'
python infra/stage/check_bridge.py --browser
~~~

## Interpretation

- A player belongs to the first **observed** place build and UTC day. Historical players entering after installation are included. Place versions are meaningful within a place. Use one universe and one tracked place per local project. Never switch universes under the same project because the day keys would collide.
- For N = 1, 3, 7, 14, 30, a distinct join on UTC date first + N counts once, on any build. A session spanning midnight alone does not count. Eligibility requires a source observation strictly after that whole date. Missing writes can bias rates. No causal claims or automatic significance label. Compare acquisition mix, weekdays and existing versus new audiences before acting.
- First-session city and lab times assign up to 15 seconds after each paid attack or core placement until the next action or exit. Remaining seconds are unclassified. No movement stream, idle detection or screen tracking. Unfinished sessions are excluded from duration averages. Player paths use first-session attack counts only. City records and the event explorer use the separate seven-day session stream and miss PC downtime after its 90-second buffer expires.
- The game sweeps one of 36 daily slots every seven seconds. Each summary is republished to MemoryStore for 24 seconds. The PC reads every five seconds. Reconnect while a server is active for at least 252 seconds, plus retry time. No guarantee for offline periods over 35 days. D30 closes on day 31, leaving only five days to catch that mature result. For reliable historical comparisons run weekly and again on days 31–35.
- This is a small-server pilot. Shared Roblox [DataStore](https://create.roblox.com/docs/cloud-services/data-stores/error-codes-and-limits) and [MemoryStore](https://create.roblox.com/docs/cloud-services/memory-stores) budgets apply. Two updates on join and up to two at exit plus periodic reads can contend with saves despite separate stores. The code limits rows per day to 5000, summaries to 14000 bytes and the API to 48 groups. These are safety bounds, not demonstrated capacity. Missed writes and crashes can cause gaps.

## Data handling and erasure

The dedicated PulseFirstV1Live or PulseFirstV1Test store indexes first day, first build and a random token by account key. It stays until erasure to prevent recounting. PulseDaysV1Live or PulseDaysV1Test has 36 reusable slots keyed by day modulo 36 with token-indexed returns and first-session totals. Slots are overwritten on reuse, not time-deleted. Treat these as sensitive records. Aggregate day snapshots persist on the PC until local project deletion. Only the cohort channel is aggregate-only. The separate event stream uses random session IDs and has a seven-day local pruning job.

For a verified request, pause joins and drain affected servers before erasing. In trusted server-only maintenance code obtain the cohort service by calling require on PulseCohorts and calling start with the matching MemoryStore sorted map and test flag, then call service.erase with the verified numeric account ID. Repeat for each affected channel. Never expose this as a RemoteEvent. The helper marks the record, removes the token row, republishes revised totals when the slot still exists, then removes the index. Retry on errors. Verify the new revision on the PC. If an old aggregate is outside the recovery window and must be removed, delete the local project after review and handle all exports and backups. Roblox version history follows platform policy. No automated deletion webhook is connected. Review [Roblox erasure guidance](https://create.roblox.com/docs/cloud/webhooks/automate-right-to-erasure) and disclosure obligations before public rollout.

## Why these views

[Supercell](https://supercell.com/en/news/titan-game-engine/) investigated frequency and session length together when diagnosing loading friction. [King](https://community.king.com/en/candy-crush-friends-saga/discussion/271740/q-a-you-asked-the-ccfs-studio-they-answered) describes controlled experiments. Compare our observations with [Roblox native retention](https://create.roblox.com/docs/production/analytics/retention) and use [experiments](https://create.roblox.com/docs/production/experiments) for causal tests. The selected release and denominator take visual priority per [NN/g dashboard guidance](https://www.nngroup.com/articles/dashboards-preattentive/). Broader activity coverage remains future work.

## Reports and limits

Choose Query builder and combine up to eight inclusion or exclusion conditions using all or any. Save a report and use Apply segment to copy just its conditions into a different analysis. Pin reports to one project dashboard and move them up or unpin them. Releases accepts one note per build. Notes are private project metadata visible to readers. Never enter personal information. Owners can save 24 reports and 40 notes subject to a combined 16 KiB request limit. Concurrent edits require reloading. The browser computes over project aggregates returned by the server, with no user SQL or individual lookups. The example workspace uses separate browser storage.

Frequency uses distinct join tokens on UTC days zero through six. The first eight tokens per person remain in the Roblox day slot and are removed with the row on erasure. Week one is complete when observed day is at least entry day plus seven. Three joins on day zero and two on day one count as five sessions, one rejoining player and one D1 return. An eighth join saturates the counter. The age of the last sync matters. A partial day may remain incomplete until a new server runs. Older rows without tracking are excluded.

Economy counts first session logged coin credits and debits including refunds, plus successful upgrade purchases. Example with one measured exit, 110 earned, 40 spent and one upgrade gives 70 net and 100% conversion. Direct balance writes that bypass the economy logger are invisible. These are coin flows, not real money. Missing exits can bias results. Confirm earning, buying an upgrade and leaving on a fresh test account against the actual balance delta.

## Optional experiment hook

No treatment is enabled. Choose one experiment per first session, a unique immutable seed, an identifier and a primary outcome before release. In server code use PulseExperiment.assign(player, seed) to get A or B. Deliver the corresponding experience and only then call PulseExperiment.expose(player, "intro", variant) in both branches. Assignment uses Roblox Random with an account and seed locally. Verify stability across the planned builds. The first exposure wins and is captured on exit. Never send the assignment input to the PC.

The page checks a planned equal split using a one degree of freedom chi-square statistic for at least 20 recorded exits, with 3.841 as the warning threshold. Retention uses exact UTC days and 95% Wilson intervals per arm. These are descriptive intervals. Missing exits, differential exposure, multiple comparisons, or comparing only survivors can bias estimates. Do not infer causality or auto-roll out a variant.

The 14,000 byte aggregate cap and 48 group limit still apply. Multiple simultaneous builds or experiments can exceed them. Check server warnings and request budgets during private testing. The first-week ledger adds day writes on non-milestone visits. No real throughput or uptime guarantee has been established.
