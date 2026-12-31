# Terraform infrastructure plan tests

Local Docker Compose is the runtime. The Terraform module models two alternative private VM layouts with illustrative image and subnet IDs. Run only the tests. No provider accounts, remote state, deployment, live price or capacity checks are involved. Do not apply the module.

~~~sh
terraform init -backend=false
terraform test
~~~

Tests substitute providers in memory. Assertions cover zero cloud instances by default, private networking, AWS encrypted root storage and IMDSv2, and OCI A1 size and boot volume. The first init downloads the pinned providers. Plans do not validate live eligibility, IAM or VM boot.
