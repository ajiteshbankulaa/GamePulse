# Oracle pilot gate

Only local rehearsal is authorized. Do not upgrade, reserve capacity or launch a VM. A report does not reserve hardware.

1. Use an existing free tenancy if available. Oracle permits one per person. For a new account review [verification holds](https://www.oracle.com/cloud/free/faq/) before signup. Use real billing details privately. Enroll MFA. Never share codes or keys.
2. Select a US home region permanently at signup. Ashburn or Phoenix provide multiple availability domains. Verify the console shows a free account, no paid subscription and no pending upgrade. Treat promotional credits as unavailable. Stop on ambiguous billing.
3. In Limits, Quotas and Usage review existing A1 allocations and combined boot and block storage in the home region. Require room for 2 OCPUs, 12 GB and one 80 GB boot disk within [Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). Verify backup count below five. Use an eligible ARM Linux image without a license fee.
4. In OCI Cloud Shell (Bash), select the home region, then run the following [capacity report](https://docs.oracle.com/en-us/iaas/tools/oci-cli/latest/oci_cli_docs/cmdref/compute/compute-capacity-report/create.html). Use the root tenancy OCID from Tenancy details only in the console. No API keys required.

~~~bash
read -r -p "Root tenancy OCID: " root
shape='[{"instanceShape":"VM.Standard.A1.Flex","instanceShapeConfig":{"ocpus":2,"memoryInGBs":12}}]'
oci iam availability-domain list -c "$root" --query 'data[].name' --raw-output |
jq -r '.[]' | while read -r ad; do
  echo "$ad"
  oci compute compute-capacity-report create -c "$root" \
    --availability-domain "$ad" --shape-availabilities "$shape" \
    --query 'data."shape-availabilities"[*]."availability-status"'
done
unset root
~~~

If unavailable retry later. Unsupported reports or permission errors mean unknown. Check the instance creation preview for eligibility and estimated cost, then exit before Create. Do not switch to paid shapes. Neither preview nor report guarantees placement.

## Local rehearsal only

Use a fresh project with no existing staging stack listening on 13100 or 18100. From infra/stage after bootstrap.py, set COMPOSE_PROJECT_NAME=gpa1 and COMPOSE_FILE=compose.yaml:oracle.yaml (semicolon on Windows). Run docker compose --env-file .env.stage up -d --build then python smoke.py and python restore.py. Stop with docker compose --env-file .env.stage stop. Keep both environment variables set for all commands.

The overlay caps runtime memory and mounts a private volume over Kafka's writable /tmp including KRaft logs. Never apply over an existing broker without migrating its data. A single volume cannot tolerate host loss. The overlay does not enforce provider billing limits.

Before provisioning, review account status, capacity and exact free resource plan with owner. First deployment would be private synthetic only, SSH restricted to owner and dashboard via tunnel. Require ARM tests, encrypted off-host restore, retention enforcement, monitoring, private team access, TLS and separate approvals for public ingestion and live data.
