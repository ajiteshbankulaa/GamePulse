# GamePulse AWS cost and hosting decision

30 December 2026 · USD per 30-day month · US East (N. Virginia), with Ohio as an optional recovery target. Estimates only. No provider accounts queried, no resources provisioned.

## Recommendation

Run GamePulse as a Windows desktop window backed by Docker on the owner's PC. Keep the authoritative database, queries and Python analysis local. Leave the [public playground](https://ajiteshbankulaa.github.io/GamePulse/) synthetic. Before revenue, authorize no AWS paid plan, DNS purchase, paid upgrade or automatic overage. A projected zero-dollar bill is weaker than a hard zero-dollar ceiling.

If an unattended host is required, try a genuinely free-only Oracle A1 VM in an available US home region after approval. Another option is an owned always-on computer. If delayed reports are acceptable, a short-lived cloud inbox plus the local stack avoids paying to keep an idle application running. Choose one transport at launch. Cloud compute for advanced analysis is optional and would require a separate data review.

|Mode|Estimated monthly service fee|While PC sleeps|Primary limit|
|---|---:|---|---|
|Local only|$0|No ingestion or reports|PC power, internet and missed events|
|AWS relay, one active server, 60 s|$0 expected within allowances|Queue receives, reports pause|No guaranteed spending cap on a paid account|
|Oracle A1, US Always Free eligible only|$0 target|Full stack can stay up|Capacity, identity check, idle reclamation|
|AWS Lightsail 4 GB, one US region|$24.17|Full stack available|One VM and provisional performance|
|AWS Lightsail 8 GB, one US region|$44.17|More memory headroom|Same single-host failure boundary|
|AWS Lightsail 4 GB, recovery copy in Ohio|$24.66|One active region|Manual restoration after regional failure|
|Two running 4 GB Lightsail hosts|$48.66 minimum|Second host available|Additional replication and failover work|

The AWS host examples include the 1 GB backup case below. The $48.66 figure excludes live replication, health checks, traffic steering and failover automation. These options do not include a managed Kafka cluster, RDS, NAT gateway or load balancer. A US-only storage requirement does not imply that every network packet, GitHub identity or support log stays in the US. Decide that distinction before live use.

## AWS temporary inbox

Roblox server → HTTPS Lambda Function URL → encrypted SQS Standard queue in us-east-1 → outbound PC poll → private Java receipt → Kafka → PostgreSQL. The AWS queue is transport storage only. The local Kafka pipeline remains the processing stream. No inbound PC port, public owner dashboard or Roblox game-management key is needed.

An upload gets 202 after the queue acknowledges storage. Delete the queue message only after the local inbox returns 202. Use stable batch and event IDs on redelivery. A local import that committed before the PC crashed must safely acknowledge a replay. Configure an 18-hour queue lifetime for 12 hours of downtime and catch-up. Do not extend past the current 24-hour event-time validation limit. Retain no long-term event archive at the relay. A malformed or stale batch needs bounded retries, failure accounting and expiry. Stop new traffic when approaching the agreed budget. For an actual pilot, separate sender, queue reader and local writer privileges. No game client receives AWS credentials.

Assumptions for [calculator](../benchmarks/aws_cost.py) and [CSV](../benchmarks/aws_cost.csv)
- One request per nonempty game-server interval, cap 100 events/batch and 64 KiB. Model 240 bytes/event and 200 bytes/envelope. Ten and sixty seconds are separate operating modes. Uniform arrivals, no retries. Real splits vary by encoding.
- One 128 MiB Lambda invocation averaging 100 ms per upload. Standard queue, one SendMessage, ReceiveMessage and DeleteMessage per batch. Budget an additional 129,600 empty receives for one continuously polling client at a 20-second wait. Conservative for regular arrivals since successful receives replace some empty polls. With regular one-minute arrivals two empty polls per batch imply 216,000 total operations. Messages below 64 KiB use one request unit per action. Use one consumer, no tight empty polling.
- First million Lambda requests, 400,000 GB-seconds and first million SQS requests assumed available across the account. Above allowances use $0.20 per million Lambda requests, $0.0000166667 per GB-second, $0.40 per million SQS Standard requests. Region, pricing plan, credits and unrelated usage matter.

|Game servers × players × events/player/min|Flush|Uploads|Queue units budget|Payload GB|With allowances|Without allowances|
|---|---:|---:|---:|---:|---:|---:|
|1 × 8 × 3|60 s|43,200|259,200|0.257|$0|$0.12|
|1 × 8 × 3|10 s|259,200|907,200|0.301|$0|$0.47|
|5 × 12 × 5|60 s|216,000|777,600|3.154|$0|$0.40|
|5 × 12 × 5|10 s|1,296,000|4,017,600|3.370|$1.27|$2.14|
|25 × 20 × 10|60 s|2,160,000|6,609,600|52.272|$2.48|$3.53|
|25 × 20 × 10|10 s|6,480,000|19,569,600|53.136|$8.52|$10.47|

At one server the 60 s transport sends 720 batches in 12 hours, approximately 4.29 MB. Five game servers at 60 s already exceed the proposed 70% queue warning threshold. The 25-server economy model needs two sends per server per minute, beyond the current example loop. These are planning estimates, not load-test results.

Real costs can also include logs, transfer out to the PC, secret services, KMS requests, alarms, retries, TLS overhead and taxes. The table counts request and compute costs only. Review the actual AWS account privately before any activation. AWS free-plan eligibility or unused credits have not been verified. Public Function URLs with NONE authentication invoke the function before application authentication, so invalid requests can consume money. Rate controls and AWS Budgets cannot guarantee zero charges. AWS Free Tier for qualifying new accounts is time-limited. Do not move to a paid plan automatically.

## Backups and recovery

The live raw event policy is seven days. Daily full database copies can extend the effective lifetime by another seven days and require explicit approval before real data enters the system. Prefer encrypted backups with independent keys, explicit expiry, no indefinite object versions and reapplication of deletion records before a restored database reopens. Long-term monthly archives should contain only approved anonymized aggregates and configuration with keys removed. The calculator intentionally assumes equally sized files as a sensitivity analysis.

|GB per compressed copy|7 daily + 12 monthly, one region|Same, two regions|7 daily + 60 monthly, one region|Same, two regions|
|---:|---:|---:|---:|---:|
|0.1|$0.02|$0.07|$0.02|$0.08|
|1|$0.17|$0.66|$0.22|$0.75|
|5|$0.86|$3.28|$1.10|$3.75|
|20|$3.46|$13.12|$4.41|$15.02|

These are monthly run rates at steady state after one or five years, not annual totals. Use S3 Standard at $0.023/GB-month for seven recent copies. One consolidated monthly aggregate goes into Glacier Deep Archive at $0.00099/GB-month. Include 30 Standard and one archive PUT per month at $0.005 and $0.05 per thousand. Two-region estimates double storage and PUTs and add a modeled $0.01/GB Virginia-to-Ohio transfer for 31 copies. Verify the specific replication configuration before use. No Replication Time Control. Tiny metadata charges, multipart overhead, restore and retrieval requests, additional downloads and key-management fees are excluded. Deep Archive has a 180-day minimum and 40 KiB metadata per object, so avoid one object per batch. Keep fast restores on the daily tier. A separate 20 GB Lightsail snapshot would add approximately $1/month at $0.05/GB-month of billed snapshot storage.

Daily backup target RPO is up to 24 hours only while backups succeed. Regional recovery time is unmeasured. A second region adds duplicate data, replicated deletions, key custody and failover complexity. Start with one US region and verified recovery. Monthly archives are optional, and no long-term raw retention is approved.

## Verification and primary references

Run `python benchmarks/aws_cost.py` without AWS credentials. Rates were checked against [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/), [snapshot billing](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html), [AWS Free Tier](https://aws.amazon.com/free/), [SQS pricing](https://aws.amazon.com/sqs/pricing/), [long polling](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-queues.html), [Lambda pricing](https://aws.amazon.com/lambda/pricing/), [Function URL authorization](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html), [budget notification delays](https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-use-budget.html) and [S3 pricing](https://aws.amazon.com/s3/pricing/).

Official US East (N. Virginia) regional price files checked for [S3](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/us-east-1/index.json), [archive](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3GlacierDeepArchive/current/us-east-1/index.json), [transfer](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSDataTransfer/current/us-east-1/index.json), [Lambda](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSLambda/current/us-east-1/index.json), [SQS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSQueueService/current/us-east-1/index.json) and [Ohio S3](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/us-east-2/index.json). Prices can change.
