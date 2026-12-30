"""Seed the local synthetic project and check the independent ledger."""
import json
import random
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18080"
assert base in ("http://127.0.0.1:18080", "http://core:8080")
rng = random.Random(42)


def uid():
    return str(uuid.UUID(int=rng.getrandbits(128), version=4))


def call(body=None, key="demo-city", expected=202):
    path = "/v1/overview" if body is None else "/v1/batches"
    data = None if body is None else json.dumps(body, separators=(",", ":")).encode()
    req = Request(base + path, data, {"Authorization": "Bearer " + key,
                                    "Content-Type": "application/json"})
    try:
        with urlopen(req, timeout=10) as response:
            assert response.status == expected, response.status
            return json.load(response) if body is None else len(data)
    except HTTPError as error:
        assert error.code == expected, (error.code, expected)


for _ in range(120):
    try:
        previous = call(None, "demo-owner", 200)
        break
    except (URLError, ConnectionError):
        time.sleep(1)
else:
    raise RuntimeError("API unavailable")

# Reuse the original synthetic clock when replaying a seeded volume.
latest = previous["totals"]["latest"]
anchor = (datetime.fromisoformat(latest) + timedelta(minutes=12)
          if latest else datetime.now(timezone.utc).replace(microsecond=0))
batches = []
for release in range(2):
    server = uid()
    for hour, count in enumerate([10, 10, 10, 5, 5, 5, 10, 15, 20, 15, 20, 25,
                                  20, 15, 10, 15, 20, 25, 30, 25, 20, 25, 15, 10]):
        events = []
        for i in range(count):
            sid = uid()
            start = anchor - timedelta(hours=23-hour, minutes=14)
            steps = [("session_started", {})]
            if i % 5 < 4:
                steps.append(("tutorial_step_completed", {"step": 1}))
            else:
                steps.append(("tutorial_skipped", {}))
            if i % 5 < 2 + release:
                steps.append(("attack_resolved", {"success": True}))
            for seq, (name, props) in enumerate(steps, 1):
                events.append(dict(event_id=uid(), session_id=sid, sequence=seq,
                                   occurred_at=(start+timedelta(minutes=seq-1)).isoformat(),
                                   name=name, version=1, properties=props))
        rng.shuffle(events)
        batches.append(dict(schema_version=1, batch_id=uid(), sent_at=anchor.isoformat(),
                            environment="synthetic", game_build=f"v1.{release}",
                            server_session_id=server, events=events))

first = batches[0]
call(first, "demo-owner", 401)
call(None, "demo-city", 401)
call(dict(first, username="forbidden"), expected=400)
call(dict(first, schema_version=2), expected=400)
call(dict(first, sent_at=(anchor+timedelta(days=2)).isoformat()), expected=400)
call(dict(first, events=[]), expected=400)
call(dict(first, junk="x"*65536), expected=413)
size = sum(call(batch) for batch in batches)
call(first)
call(dict(first, game_build="v9.9"), expected=409)
call(dict(first, batch_id=uid()))
call(first, "demo-other")
# Independent ledger: 380 joins per build, 2 baseline events each plus successes.
expected = 380 * 5
for _ in range(120):
    state = call(None, "demo-owner", 200)
    if state["totals"]["events"] == expected:
        break
    time.sleep(1)
else:
    raise AssertionError(state["totals"])
for build, attacks in (("v1.0", 152), ("v1.1", 228)):
    points = [p for p in state["series"] if p["build"] == build]
    counts = [sum(p[key] for p in points) for key in ("joins","tutorials","attacks","ordered")]
    assert counts == [380,304,attacks,attacks], counts
print(f"PASS synthetic {len(batches)} batches, {size} bytes, {expected} unique city events")
