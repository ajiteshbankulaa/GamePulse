# Three-minute walkthrough
1. 0–45 s. Show the synthetic marker, stale event age and the release table. Ask whether more sessions reached a successful attack within ten minutes. Change the range and open the chart data. Explain why missing exits do not remove sessions.
2. 45–105 s. Run the seed again within the original window. Show that 1,900 city events stay fixed. Trace POST through the project-scoped receipt, leased pointer, Kafka partition and database transaction. Show the separate Python comparison with Wilson intervals. The known change is injected.
3. 105–180 s. Show the recovery script and results. Explain how to tell broker downtime from a game that stopped emitting. Identify the next decision about random mutation opportunities by weather.

## Defend the failure boundary
A receipt could be committed when the sender loses the response. The sender retries identical bytes. A changed payload with that ID is rejected. A worker can publish then die. Lease expiry permits another pointer. The database update locks the pending receipt and commits alongside inserts. If the process dies after commit and before Kafka commits its offset, the retried pointer sees a processed row. If the broker drops the pointer entirely, the lease makes pending work eligible again. The durable source is PostgreSQL. Kafka alone cannot reconstruct expired payloads. Extra database writes and polling buy repairability. A pure Postgres queue would be cheaper for a single small game.

## Exercises
- Predict the numerator if all skips lead to attacks before changing the fixture. Update both independent expectations and explain why the ordered funnel can stay unchanged.
- Change the retry lease to five seconds. Stop Kafka and measure duplicate pointers versus time to recovery.
- Explain why a 20 percentage point observed difference is not a causal effect. Sketch randomization, exposure logging and sample-ratio checks.

## Evidence-based portfolio bullets
Use only after reproducing and understanding the work. Credit AI-assisted implementation and specify your own contributions.
- [Verified](../tools/simulator/run.py) a Java/Kafka/PostgreSQL pipeline against 1,900 unique synthetic events with batch replay and isolated project scopes.
- [Tested](../benchmarks/recovery.py) durable receipts through broker downtime, abrupt process termination and duplicate delivery.
- [Compared](../benchmarks/batching.py) 500 synthetic events per configuration and cut HTTP requests by 90% with ten-event batches.

## Release checklist
Before tagging, settle license and contribution terms, review dependency advisories, run CI and a disposable restore, inspect screenshots for identifiers, package only the SDK module and guide, and document compatibility. Obtain approval for an actual release. No release automation, billing, external notifications or hosted deployment is enabled.
