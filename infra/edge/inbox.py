"""Local SQL lease experiment. No network, production credentials or provider SDK."""
import hmac
import json
import secrets
import sqlite3
import uuid


class Inbox:
    def __init__(self, path, writer, importer, limit=400_000_000):
        if not writer or not importer or writer == importer:
            raise ValueError("distinct nonempty keys required")
        self.writer, self.importer, self.limit = writer, importer, limit
        self.db = sqlite3.connect(path, timeout=5)
        self.db.executescript("""
            create table if not exists queue(
                batch text primary key, payload blob not null, received integer not null,
                available integer not null, token text);
            create index if not exists available on queue(available);
            create table if not exists usage(bytes integer not null);
            insert into usage select 0 where not exists(select 1 from usage);
            create trigger if not exists on_add after insert on queue begin
                update usage set bytes=bytes+length(new.payload);
            end;
            create trigger if not exists on_remove after delete on queue begin
                update usage set bytes=bytes-length(old.payload);
            end;
        """)

    def write(self, key, body, now):
        if not hmac.compare_digest(self.writer, key):
            return 401
        if len(body) > 65536:
            return 413
        try:
            obj = json.loads(body)
            batch = str(uuid.UUID(obj["batch_id"]))
            if obj["environment"] != "synthetic" or obj["schema_version"] != 1:
                return 400
        except (KeyError, TypeError, ValueError, AttributeError):
            return 400
        with self.db:
            self.db.execute("begin immediate")
            row = self.db.execute("select payload from queue where batch=?", (batch,)).fetchone()
            if row:
                return 202 if row[0] == body else 409
            if self.db.execute("select bytes from usage").fetchone()[0] + len(body) > self.limit:
                return 429
            self.db.execute("insert into queue values(?,?,?,?,null)", (batch, body, now, now))
            return 202

    def pull(self, key, now):
        if not hmac.compare_digest(self.importer, key):
            raise PermissionError
        with self.db:
            return self.db.execute("""
                update queue set available=?, token=? where batch=(
                    select batch from queue where available<=? and received>?
                    order by available limit 1)
                returning batch,payload,token
            """, (now+30, secrets.token_hex(16), now, now-64800)).fetchone()

    def ack(self, key, batch, token, now):
        if not hmac.compare_digest(self.importer, key):
            raise PermissionError
        with self.db:
            return self.db.execute("delete from queue where batch=? and token=? and available>?",
                                   (batch,token,now)).rowcount

    def sweep(self, now):
        with self.db:
            return self.db.execute("delete from queue where received<=?", (now-64800,)).rowcount

    def stats(self, now):
        return self.db.execute("""
            select count(*),coalesce(?-min(received),0),(select bytes from usage) from queue
        """, (now,)).fetchone()
