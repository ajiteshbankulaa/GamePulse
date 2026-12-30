"""Local, synthetic acceptance test. Never follows redirects or uses the system proxy."""
from datetime import datetime, timezone
from pathlib import Path
import json
import os
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4

here = Path(__file__).parent
settings = dict(line.split("=", 1) for line in (here / ".env.stage").read_text().splitlines() if "=" in line)
owner = settings["STAGE_OWNER"]
slug = "rehearsal_" + uuid4().hex[:12]
base = "/" + slug
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = build_opener(ProxyHandler({}), NoRedirect())


def call(port, path, token, body=None, expected=200, delete=False):
    data = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json", "Authorization": "Bearer " + token}
    if port == 13100:
        headers["X-GamePulse"] = "workspace"
        if delete:
            headers["X-Confirm-Delete"] = slug
    req = Request(f"http://127.0.0.1:{port}{path}", data, headers, method="DELETE" if delete else None)
    try:
        with opener.open(req, timeout=12) as response:
            assert response.status == expected, (path, response.status, expected)
            raw = response.read()
            if raw:
                return json.loads(raw)
    except HTTPError as e:
        assert e.code == expected, (path, e.code, expected)


def control(path="", body=None, token=owner, expected=200, delete=False, **query):
    return call(13100, "/control?" + urlencode({"path": path, **query}), token, body, expected, delete)


def envelope():
    now = datetime.now(timezone.utc).isoformat()
    return dict(schema_version=1, batch_id=str(uuid4()), sent_at=now, game_build="v1.0",
                environment="test", server_session_id=str(uuid4()), events=[dict(
                    name="quest_completed", version=1, event_id=str(uuid4()),
                    session_id=str(uuid4()), sequence=1, occurred_at=now,
                    properties=dict(difficulty="hard", duration_s=25, bonus=False))])


def verify():
    for _ in range(100):
        try:
            control()
            break
        except (URLError, AssertionError, ConnectionError):
            time.sleep(1)
    else:
        raise RuntimeError("Private API unavailable")
    control(token="demo-owner", expected=401)
    token = control(base + "/keys", {})["key"]
    try:
        control(base + "/schemas", json.loads((here.parents[1] / "contracts/quest.json").read_text()))
        control(base + "/schemas", token=token, expected=401)
        for path in ["/", "/v1/workspace", "/v1/overview", "/actuator/health", "/v1/batches?debug=yes"]:
            call(18100, path, token, {}, 404)
        path = "/v1/batches"
        call(18100, path, token, expected=405)
        call(18100, path, "demo-city", {}, 401)
        call(18100, path, token, b"x" * 65537, 413)
        batch = envelope()
        call(18100, path, token, batch, 202)
        call(18100, path, token, batch, 202)
        call(18100, path, token, dict(batch, game_build="v1.1"), 409)
        call(18100, path, token, dict(batch, environment="synthetic"), 400)
        if os.environ.get("STAGE_RPM",settings.get("STAGE_RPM")) == "1":
            call(18100, path, token, envelope(), 429)
            print("PASS quota blocked a new ID while allowing a duplicate receipt")
        for _ in range(90):
            report = control(base + "/report", name="quest_completed", version=1, measure="duration_s")
            if report["rows"][0]["events"] == 1:
                assert report["rows"][0]["average"] == 25
                break
            time.sleep(1)
        else:
            raise AssertionError("Receipt did not become queryable")
        control(base + "/keys", {}, rotate="true")
        call(18100, path, token, batch, 401)
    finally:
        control(base, delete=True)
    assert slug not in control()
    print("PASS gateway, private owner, limits, replay, normalized report, key rotation and project deletion")


if __name__ == "__main__":
    verify()
