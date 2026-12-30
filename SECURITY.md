# Security
Keep local ports private and use test data only. The static public sandbox has no API access. The separate local onboarding example has public demo tokens and no login. The custom workspace requires a private owner key and project-specific write keys. Keep secrets in the ignored .env file or an appropriate credential store. Do not expose the local proxy, Kafka or PostgreSQL.

Report vulnerabilities privately to the maintainer via GitHub private vulnerability reporting if enabled. If unavailable, request a private contact without disclosing details in public. Never attach tokens or real event records.
