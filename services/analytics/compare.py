"""Independent, descriptive comparison for mature synthetic sessions."""
from collections import defaultdict
from datetime import timedelta
import math
import os


def wilson(k, n):
    z = 1.96
    mid = (k + z*z/2) / (n + z*z)
    half = z * math.sqrt(k*(n-k)/n + z*z/4) / (n + z*z)
    return mid - half, mid + half


def compare(rows, now):
    joins, hits, results = {}, defaultdict(list), defaultdict(list)
    for build, sid, at, name, success in rows:
        if name == "session_started" and (sid not in joins or at < joins[sid][0]):
            joins[sid] = at, build
        if name == "attack_resolved" and success == "true":
            hits[sid].append(at)
    for sid, (start, build) in joins.items():
        end = start + timedelta(minutes=10)
        if now - timedelta(days=1) <= start and end <= now:
            results[build].append(any(start <= t <= end for t in hits[sid]))
    return {b: (sum(v), len(v)) for b, v in sorted(results.items())}


if __name__ == "__main__":
    import psycopg
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        now, = conn.execute("select now()").fetchone()
        groups = compare(conn.execute("select * from release_inputs"), now)
    rates = []
    for build, (k, n) in groups.items():
        lo, hi = wilson(k, n)
        rates.append(k/n)
        print(f"Synthetic {build} {k}/{n} = {k/n:.1%}, Wilson 95% [{lo:.1%}, {hi:.1%}]")
    if len(rates) == 2:
        print(f"Descriptive change {(rates[1]-rates[0])*100:+.1f} pp. No causal inference.")
