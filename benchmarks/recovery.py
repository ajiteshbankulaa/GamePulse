"""Interrupt only the local synthetic GamePulse Compose stack. Run from repo root."""
import datetime
import json
import subprocess
import time
import uuid
from urllib.request import Request, urlopen


def compose(*args):
    return subprocess.check_output(["docker", "compose", *args], text=True).strip()


def sql(query):
    return compose("exec", "-T", "db", "psql", "-U", "pulse", "-Atc", query)


if not subprocess.check_output(["docker", "context", "inspect", "--format",
                                 "{{.Endpoints.docker.Host}}"], text=True).startswith(("npipe:", "unix:")):
    raise SystemExit("Local Docker context required")

now = datetime.datetime.now(datetime.timezone.utc).isoformat()
batch, event = uuid.uuid4(), uuid.uuid4()
payload = dict(schema_version=1, batch_id=str(batch), sent_at=now,
               game_build="v9.0", environment="synthetic", server_session_id=str(uuid.uuid4()),
               events=[dict(event_id=str(event), session_id=str(uuid.uuid4()), sequence=1,
                            occurred_at=now, name="session_started", version=1, properties={})])
req = Request("http://127.0.0.1:18080/v1/batches", json.dumps(payload).encode(),
              {"Authorization": "Bearer demo-other", "Content-Type": "application/json"})
scope = "scope='demo/other/synthetic'"
check = f"select count(*) from events where {scope} and id='{event}'"
try:
    compose("stop", "broker")
    with urlopen(req, timeout=8) as response:
        assert response.status == 202
    compose("kill", "-s", "SIGKILL", "core")
    assert sql(f"select count(*) from inbox where {scope} and batch='{batch}' and processed is null") == "1"
    assert sql(check) == "0"
finally:
    compose("start", "broker", "core")
for _ in range(90):
    if sql(check) == "1":
        break
    time.sleep(1)
else:
    raise AssertionError("pending batch did not recover")
# Requeue the same durable work to mimic a lost processed marker.
sql(f"update inbox set processed=null,retry_at=now() where {scope} and batch='{batch}'")
for _ in range(40):
    if sql(f"select count(processed) from inbox where {scope} and batch='{batch}'") == "1":
        break
    time.sleep(1)
else:
    raise AssertionError("second delivery did not complete")
assert sql(check) == "1"
print("PASS offline receipt, hard restart, redelivery and deduplication")
