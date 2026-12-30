from datetime import datetime, timedelta, timezone
from compare import compare, wilson


def test_maturity_missing_and_order():
    now = datetime.now(timezone.utc)
    start = now - timedelta(minutes=20)
    rows = [
        ("a", 1, start + timedelta(minutes=10), "attack_resolved", "true"),
        ("a", 1, start, "session_started", None),
        ("a", 2, start, "session_started", None),
        ("a", 2, start - timedelta(seconds=1), "attack_resolved", "true"),
        ("a", 3, now, "session_started", None),
        ("b", 4, start, "attack_resolved", "true"),
    ]
    assert compare(rows, now) == {"a": (1, 2)}
    lo, hi = wilson(1, 2)
    assert 0 < lo < .5 < hi < 1
