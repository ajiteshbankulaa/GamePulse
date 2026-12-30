"""Local closed-loop receipt microbenchmark. Writes only to the other synthetic scope."""
from datetime import datetime, timezone
import http.client
import json
import math
import subprocess
import time
import uuid


def uid():
    return str(uuid.uuid4())


def run(size, count):
    server = uid()
    latency, bodies, accepted = [], [], 0
    conn = http.client.HTTPConnection("127.0.0.1", 18080, timeout=5)
    start = time.perf_counter()
    for _ in range(count // size):
        now = datetime.now(timezone.utc).isoformat()
        events = [dict(event_id=uid(), session_id=uid(), sequence=1, occurred_at=now,
                       name="session_started", version=1, properties={}) for _ in range(size)]
        body = json.dumps(dict(schema_version=1, batch_id=uid(), sent_at=now, game_build="v8.0",
                               environment="synthetic", server_session_id=server,
                               events=events), separators=(",", ":")).encode()
        bodies.append(len(body))
        t = time.perf_counter()
        conn.request("POST", "/v1/batches", body, {"Content-Type": "application/json",
                                                  "Authorization": "Bearer demo-other"})
        response = conn.getresponse()
        response.read()
        accepted += response.status == 202
        latency.append((time.perf_counter() - t) * 1000)
    elapsed = time.perf_counter() - start
    conn.close()
    latency.sort()
    for _ in range(30):
        sql = f"select count(*) from events where scope='demo/other/synthetic' and server_id='{server}'"
        unique = int(subprocess.check_output(["docker","compose","exec","-T","db","psql","-U","pulse","-Atc",sql]))
        if unique == count:
            break
        time.sleep(.25)
    print(f"{size=} {count=} {unique=} seconds={elapsed:.3f} req/s={len(bodies)/elapsed:.1f} "
          f"events/s={count/elapsed:.1f} bytes={sum(bodies)} failures={len(bodies)-accepted} "
          f"p50/95/99 ms={[round(latency[math.ceil(len(latency)*q)-1],2) for q in (.5,.95,.99)]} "
          f"drain_check_s={time.perf_counter()-start-elapsed:.2f}")
    assert unique == count and accepted == len(bodies)


if __name__ == "__main__":
    run(1, 20)
    run(1, 500)
    run(10, 500)
