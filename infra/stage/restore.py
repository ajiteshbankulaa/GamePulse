"""Restore a staging dump inside its own local PostgreSQL container and verify a known row."""
from pathlib import Path
import subprocess
import time
from uuid import uuid4

from smoke import base, call, control, envelope, here

compose = ["docker", "compose", "--env-file", ".env.stage"]
name = "restore_" + uuid4().hex
archive = "/tmp/" + name + ".dump"


def db(*cmd):
    return subprocess.check_output([*compose, "exec", "-T", "db", *cmd], cwd=here, text=True).strip()


def verify():
    endpoint = subprocess.check_output(["docker", "context", "inspect", "--format",
                                        "{{.Endpoints.docker.Host}}"], text=True)
    if not endpoint.startswith(("npipe:", "unix:")):
        raise SystemExit("Only a local staging stack is supported")
    import json
    token = control(base + "/keys", {})["key"]
    try:
        control(base + "/schemas", json.loads((here.parents[1] / "contracts/quest.json").read_text()))
        batch = envelope()
        call(18100, "/v1/batches", token, batch, 202)
        for _ in range(60):
            if control(base + "/report", name="quest_completed", version=1)["rows"][0]["events"] == 1:
                break
            time.sleep(1)
        else:
            raise AssertionError("Event not committed")
        db("createdb", "-U", "bootstrap", name)
        try:
            db("pg_dump", "-U", "bootstrap", "-Fc", "-f", archive, "pulse")
            db("pg_restore", "-U", "bootstrap", "--exit-on-error", "-d", name, archive)
            event = batch["events"][0]["event_id"]
            count = db("psql", "-U", "bootstrap", "-d", name, "-At", "-v", "ON_ERROR_STOP=1",
                       "-c", "set role pulse_app; select count(*) from events where id='" + event + "'")
            assert count.splitlines()[-1] == "1"
            print("PASS restored one known event with the restricted application role")
        finally:
            db("dropdb", "-U", "bootstrap", name)
            db("sh", "-c", 'if test -f "$1"; then unlink "$1"; fi', "cleanup", archive)
    finally:
        control(base, delete=True)


if __name__ == "__main__":
    verify()
