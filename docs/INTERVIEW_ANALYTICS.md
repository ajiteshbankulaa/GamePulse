# GamePulse interview practice

## How do you predict churn without exporting account identifiers?

Define the target before choosing an algorithm. Here the proxy is absence on the seventh UTC day after first observation. Someone returning on day eight can still be a positive case. True long-term churn needs a different label. The first session attack count defines three rule-based segments. This is supervised probability estimation on grouped outcomes. No clustering or neural network is involved.

The TypeScript dashboard fits a smoothed rate to each group using only completed exits and mature D7 counts. Estimate risk as (misses + 30 times population risk) divided by (players + 30). The 30 is a tunable prior strength. Shrinkage reduces variance at the cost of bias. A segment with 10 misses in 20 observations and 80% population risk gives 34/50 or 68%. Small groups below 30 are hidden in planning. Tracking failures and missing exits can bias estimates. No individual score is stored.

## How would you catch target leakage?

A time split holds out the seven latest mature entry dates. Exclude training rows unless entry day plus seven is strictly earlier than the first evaluation date. A random split could mix releases and future information. Use first-session groups only. Joining frequency and later purchases could leak outcomes. Backfilled summaries can revise history and we do not have point-in-time feature snapshots. This is a retrospective check. A prospective test should freeze predictions before outcomes arrive.

Brier score is the average squared error of predicted probabilities. With m absences in n players and predicted risk p, accumulate m times (1-p) squared plus (n-m) times p squared. Divide by all eligible players. Compare against one training population rate. Lower is better. This tests probability quality without needing a classification threshold. Check calibration by comparing predictions and observed fractions in probability bins over time. Compare across releases to detect drift. Roll back to the population rate if the model loses consistently.

## Why use median absolute deviation?

A single outage can distort the mean and standard deviation. Compare each mature D1 rate to the median of 7 to 14 prior qualifying dates with at least 50 players per date. Scale deviations by the largest of 1.4826 times MAD, estimated binomial sampling noise and one percentage point. Flag absolute scores of at least 3.5. This is a heuristic with no guaranteed false alarm rate. Missing dates are skipped. Check ingest lag, traffic composition and seasonality before interpreting an alert.

## How do you test a release change?

Predefine exposure, unit of randomization, outcome, time horizon, minimum detectable effect and guardrails. The optional Roblox hook assigns by account and fixed seed, logs the first delivered exposure and aggregates exits. Never reuse an experiment ID for a different treatment. Review sample ratio mismatch with the existing equal split check. Missing exits can produce selection bias. An intention to treat analysis would also need all assignments recorded independently of delivery. There is no automatic winner or active treatment.

Wilson intervals describe each arm. Newcombe combines score bounds to estimate the B minus A difference in percentage points. If A is 40% and B is 45%, that is five points or 12.5% relative lift. A confidence interval covering zero does not establish equivalence. Avoid repeated peeking without sequential testing controls.

## How would you secure this on a cloud host?

Authentication establishes identity. Authorization checks an operation and resource. The bootstrap owner can create projects and schemas. An existing project writer can ingest and submit only its own snapshots. Database grants remove direct deletion of snapshots and settings. Project deletion still cascades. The Windows launcher passes the Roblox read credential through stdin. Local writer and stage files remain sensitive and readable by the desktop user. The process is not sandboxed from these files. On a hosted system isolate bootstrap, use workload identity, short-lived credentials, a secret manager, private subnets and restricted egress. None of that requires provisioning cloud services to discuss.

A sliding window limits each process to 20 Roblox list calls per 60 seconds including retries and pagination. Process restarts reset the window. Multiple collectors would need distributed rate limiting. Honor Retry-After and back off on throttling. The tradeoff is increased lag and possible loss after the 90 second event expiry. Server writes and other game activity share platform budgets. This local ceiling cannot guarantee global quota compliance. See [Roblox sorted maps](https://create.roblox.com/docs/cloud/guides/memory-stores/sorted-map) and [MemoryStore quotas](https://create.roblox.com/docs/cloud/guides/memory-stores).

Minimize identifiers by retaining only the count once the eighth session is reached or a later visit at age seven or beyond triggers compaction. The first observation token remains for erasure. Without a qualifying visit older lists can persist until slot reuse or deletion.

## Practice

1. Run node apps/dashboard/statistics.test.mjs with Node 24. Set both segment return rates equal and explain why the model advantage vanishes.
2. Explain why a 429 is retried and a 403 stops the bridge. Walk through 41 immediate requests using the fake clock in infra/stage/check_bridge.py.
3. Draw the failure boundary between expiring Roblox data and the local inbox. Explain idempotency, replay and why an expired unsent event cannot be recovered from Kafka.
4. Change the injected entry date dip in app/preview/page.tsx and predict which prior dates influence its score. Keep test records isolated.

Describe the architecture choices and reproduce the checks yourself before presenting the implementation as your own. Report fixture results separately from game performance.
