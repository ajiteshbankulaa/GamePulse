"""Create dedicated synthetic staging credentials. No network or existing files touched."""
import os
from pathlib import Path
import secrets

file = Path(__file__).with_name(".env.stage")
names = ("STAGE_DB_ADMIN", "STAGE_MIGRATOR", "STAGE_DB_APP", "STAGE_OWNER")
if file.exists():
    raise SystemExit("Existing .env.stage preserved.")
with os.fdopen(os.open(file, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600), "w") as stream:
    for name in names:
        stream.write(f"{name}={secrets.token_hex(32)}\n")
print("Created private .env.stage. Keep it outside Git and backups of public artifacts.")
