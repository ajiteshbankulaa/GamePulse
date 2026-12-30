import json
import sqlite3
from datetime import datetime, timezone
from uuid import UUID
import pytest
from inbox import Inbox
from importer import step, run


def uid(i):
    return str(UUID(int=i, version=4))


def test_half_day(tmp_path):
    path = tmp_path / "edge.db"
    edge = Inbox(path, "sender", "reader")
    expected = set()
    for minute in range(720):
        stamp = datetime.fromtimestamp(minute * 60, timezone.utc).isoformat()
        events = []
        for i in range(24):
            eid = uid(10000 + minute * 24 + i)
            expected.add(eid)
            events.append(dict(event_id=eid, session_id=uid(800+i//3),
                               sequence=minute*3+i%3+1, occurred_at=stamp,
                               name="attack_resolved", version=1, properties={"success": True}))
        body = json.dumps(dict(batch_id=uid(minute), schema_version=1, sent_at=stamp,
                               environment="synthetic", game_build="v1.0",
                               server_session_id=uid(900), events=events)).encode()
        assert edge.write("sender", body, minute*60) == 202
    edge.db.close()
    edge = Inbox(path, "sender", "reader")
    now = 43200
    count, age, size = edge.stats(now)
    assert (count, age) == (720, 43200)
    db = sqlite3.connect(tmp_path / "desktop.db")
    db.execute("create table events(id text primary key)")
    attempts = 0

    def local(route, data):
        nonlocal attempts
        assert route == "/v1/batches"
        attempts += 1
        if attempts == 1:
            return 429, b""
        with db:
            db.executemany("insert or ignore into events values(?)",
                           [(e["event_id"],) for e in json.loads(data)["events"]])
        return 202, b""

    def remote(route, data):
        if route == "/pull":
            row = edge.pull("reader", now)
            if not row:
                return 204, b""
            return 200, json.dumps(dict(batch=row[0], body=row[1].decode(), token=row[2])).encode()
        assert route == "/ack"
        if attempts == 2:
            raise TimeoutError
        assert edge.ack("reader", now=now, **json.loads(data))
        return 204, b""

    assert step(remote, local) == "retry"
    with pytest.raises(TimeoutError):
        step(remote, local)
    assert edge.stats(now)[0] == 720
    now += 31
    for _ in range(720):
        assert step(remote, local) == "imported"
        now += 1
    assert step(remote, local) == "idle"
    assert edge.stats(now) == (0, 0, 0)
    assert {row[0] for row in db.execute("select id from events")} == expected
    assert len(expected) == 17280 and attempts == 722
    print(size, "bytes,", attempts, "posts,", len(expected), "unique IDs")
    db.close()
    edge.db.close()


def test_backoff_and_stop():
    statuses = iter([503, 429, 204, 401])
    delays = []
    with pytest.raises(SystemExit):
        run(lambda *_: (next(statuses), b""), None, delays.append)
    assert delays == [1, 2, 30]


def test_loopback_transport():
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from threading import Thread
    from importer import transport

    calls = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            calls.append((self.path, self.headers["Authorization"],
                          self.rfile.read(int(self.headers["Content-Length"]))))
            if self.path == "/pull":
                self.send_response(200)
                self.end_headers()
                body = json.dumps(dict(environment="synthetic", batch_id=uid(1)))
                self.wfile.write(json.dumps(dict(batch=uid(1), body=body, token="lease")).encode())
            else:
                self.send_response(202 if self.path == "/v1/batches" else 204)
                self.end_headers()

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            origin = "http://127.0.0.1:" + str(server.server_port)
            assert step(transport(origin, "reader"), transport(origin, "writer")) == "imported"
        finally:
            server.shutdown()
            thread.join()
    assert [(path, auth) for path, auth, _ in calls] == [
        ("/pull", "Bearer reader"), ("/v1/batches", "Bearer writer"), ("/ack", "Bearer reader")]
    assert json.loads(calls[-1][2]) == dict(batch=uid(1), token="lease")
