"""Bootstrap a local owner secret once without printing it or changing existing files."""
from pathlib import Path
import os
import secrets

path = Path(__file__).resolve().parents[1] / ".env"
if path.exists():
    print("Existing .env preserved. Check WORKSPACE_OWNER locally.")
else:
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as stream:
        stream.write("WORKSPACE_OWNER=" + secrets.token_hex(32) + "\n")
    print("Owner secret created in the ignored .env file. Keep it private.")
