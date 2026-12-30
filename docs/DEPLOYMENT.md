# Deployment checkpoint · 30 December 2026

**Current authorization covers local verification only, plus the existing synthetic public playground.** No cloud resource, DNS change, GitHub OAuth registration, Roblox connection or payment is authorized. The owner requests a hard $0 ceiling before revenue, US-only real data, one pilot game server, separate invited analysts and an analytics-only boundary.

## Recommended topology

```mermaid
flowchart LR
  Game[Roblox server] -->|write-only HTTPS after approval| Gate
  subgraph US[Select exactly one US transport]
    Gate{Transport} -->|host online| Proxy[Ingestion-only gateway]
    Gate -->|optional store and forward| Lambda[Lambda URL]
    Lambda --> Queue[SQS 18h]
  end
  Queue -->|outbound pull from PC| Importer
  Importer --> Proxy
  Proxy --> Core[Private Spring core]
  Core --> DB[(PostgreSQL)]
  DB --> Relay --> Kafka --> Worker --> DB
  DB --> Python[Optional analysis]
  Windows[Windows app window] -->|loopback or private tunnel| Dashboard[Next.js]
  Dashboard --> Core
  Core -. identity only .-> GitHub
```

Nothing in GamePulse is authorized to call game administration, publish a place, read DataStores, change rewards or issue remote commands. The SDK processes only transport status and retry timing. Do not give the system Roblox Open Cloud credentials. A wrong dashboard number, malicious event or stolen write key can still distort decisions and consume resources.

## Launch locally now

In PowerShell at the GamePulse root, with Docker Desktop running, run

```powershell
python tools/setup.py
docker compose up -d --build
.\desktop\GamePulse.ps1 -CheckOnly
.\desktop\GamePulse.ps1
```

The launcher opens the local Next.js interface in a standalone Edge app window. Closing the window leaves the local services running. Use `docker compose stop` to stop them. There is no native installer, automatic update service or hidden Windows startup job. The local owner credential lives in the ignored .env. Avoid typing it on shared computers. The original game stays separate.

For an isolated rehearsal, use [the staging guide](../infra/stage/README.md). Only test payloads work. The normal quickstart contains public fixture keys and may never be exposed by a tunnel.

## Stage 1 · zero recurring service fees

Keep data on the US-based PC if its actual location and any backup destinations satisfy the policy. An owned US machine also works. Use loopback for the desktop. Keep login, reports, Kafka, Postgres, Docker and management endpoints off the public internet. For a private remote host a teammate would need an approved VPN or separate restricted SSH identity with forwarding limited to the dashboard. GitHub sign-in alone does not grant a network route. The desktop launcher currently targets a local Docker stack. A forwarded dashboard can instead be opened directly on loopback in an Edge app window.

Default retention is seven days by receipt with an hourly purge. No external storage is configured. PC power and connectivity costs remain. A sleeping PC cannot receive direct requests or serve reports. No free public service can promise unlimited availability.

## Stage 2 · choose ONE after review

**A. Existing US host or eligible Oracle Always Free VM.** Best for continuously updated reports without paying for an AWS VM.

1. Owner checks the cloud console personally for a US home region, available Always Free resources, existing usage, no paid upgrade, and acceptance of identity verification. Prefer a free-only tenancy. If capacity or billing is uncertain, stop. Trial credits are not a permanent free resource.
2. Proposed single Linux ARM64 A1 VM in Ashburn or Phoenix if it is the eligible home region. Request 2 OCPUs, 12 GB memory and 80 GB total boot storage only if the console confirms the entire allocation as Always Free. No load balancer, NAT gateway, second VM, extra IP, domain purchase or paid image. Oracle documents 1,500 OCPU-hours and 9,000 GB-hours per month, equivalent to 2 OCPUs and 12 GB even for 744 hours. Also check existing boot volumes, backups, network and object quotas. The images had ARM64 manifests when checked, but ARM execution has not been tested. Build and validate there before considering a live key.
3. Install supported Docker and Compose. Allow administrator access only from the approved private network. Apply host updates. Generate staging secrets on the machine, run the one-shot migration and grant jobs, run the isolated smoke and restore tests. Store a separate protected recovery copy only after agreeing on retention. Oracle can reclaim idle resources. Do not rely on the VM disk as the only copy.
4. Keep dashboard 13100 private, gateway 18100 loopback, and all database and broker ports internal. Use a stable approved HTTPS hostname with a certificate and an exact single-route proxy to the gateway. A hostname from an existing domain is sufficient. A direct numeric IP is not assumed compatible with Roblox secret scoping. No quick tunnels for stable production. Review traffic paths for US-only requirements before selecting a proxy.
5. Prove rollback and restore with synthetic data first. Cloud provider account protection matters more than in-app MFA for control of billing, storage and machines. Recommend provider MFA. GamePulse does not add a second mandatory MFA prompt.

**B. Optional AWS temporary transport with local analysis.** Best when a PC can sleep and delayed reports are acceptable. See [the AWS report](AWS.md). Under the hard $0 policy, do not use an account that can bill overages. If no verified protected free plan is available, leave this path disabled. No reliance on new customer credits after expiry.

1. Select us-east-1. Confirm the actual account plan, remaining free allowances, service eligibility and expiry. Even $1 budget alerts can arrive late. No paid upgrade or automatic fallback. A Function URL provides an AWS HTTPS hostname. A purchased domain is unnecessary. A public Lambda URL using application tokens incurs invocation work before the token check.
2. If approved separately, create one encrypted SQS Standard queue with 64,800-second retention, 120-second visibility and 20-second long polling. Give the Lambda role SendMessage only on that queue. Use a distinct least-privilege importer identity for ReceiveMessage, DeleteMessage and visibility extensions. Do not share AWS credentials with game servers. Use short-lived credentials or a reviewed credential exchange on the PC. Do not use personal admin credentials in the importer.
3. A small Lambda URL handler validates the one-project write secret, strict schema, body size, timestamps and scope. The [local adapter](../infra/aws/relay.py) is a mock-tested protocol component only. Real bindings, key storage, rotation, IAM, a reviewed import service and quota controls remain to implement after choosing this route. No VPC NAT or permanent VM required for this design.
4. PC polls outbound and deletes queue messages only after Java's durable receipt. Back off on 429/503. Quarantine permanent rejects within the remaining retention window. Warn on oldest queued message over 12 hours, sustained pending receipts over 60 seconds, rejected calls, invalid credentials and 70% of any account budget. Expiry during longer downtime causes a permanent gap. Exercise key rotation, queue loss, offline backfill and withdrawal before review.
5. To retire the pilot, revoke the sender, disable the URL first, drain accepted work, verify totals, remove the function, roles and queue, then review logs, snapshots and billing. Never delete unprocessed data without a retention decision.

## Team identity

After separate owner authorization, register a dedicated [GitHub OAuth application with device flow enabled](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow). Configure GP_GITHUB_CLIENT_ID and GP_GITHUB_OWNER_ID in the host's ignored environment file. The latter is a verified numeric account ID. Recreate core. Do not paste tokens or credentials into chat. No provider registration has occurred.

A project owner grants a specific GitHub account ID in Projects. Granting access sends no email. Login requests no repository scopes. Java polls GitHub with the provider's interval and handles slow-down, checks the authenticated account ID, discards the provider token after identification and issues a one-hour in-memory session. Sign out or restart core to end access. Every project request rechecks membership. Read-only analysts can inspect schemas, aggregate reports and funnels, and export aggregates. Revocation cannot recall exports already saved. The local owner key is a separate recovery credential, never a team password. Keep GitHub identity processing distinct from game telemetry. GitHub device authentication is mock-tested only.

## Final approval gate

Return to the owner with the chosen account type, region, exact resources, estimated cost, URL, who has access, data fields and backup expiry. Review Roblox terms, deletion obligations and consent. Confirm no personal identifier or free text enters telemetry. Validate HTTPS and domain-scoped secrets with a separate Studio key. Confirm owner and invited analyst isolation on a real private network. Then request explicit approval separately for provisioning, public ingress and the first live game. No game repository changes are included here.

Sources: [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), [Oracle verification and support](https://www.oracle.com/cloud/free/faq/), [OCI regions](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm), [Lambda URL format](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html), [SQS message retention](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html), [SQS delivery semantics](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html), [Roblox secret domains](https://create.roblox.com/docs/cloud-services/secrets).
