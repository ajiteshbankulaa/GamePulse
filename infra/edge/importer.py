"""Outbound lease client for an isolated synthetic inbox. No provider SDK."""
import argparse
import json
import os
import re
import time
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def transport(origin, key):
    opener = build_opener(ProxyHandler({}), NoRedirect())

    def post(path, body):
        req = Request(origin + path, body, {"Authorization": "Bearer " + key,
                                           "Content-Type": "application/json"})
        try:
            with opener.open(req, timeout=6) as response:
                return response.status, response.read(70000)
        except HTTPError as exc:
            exc.close()
            return exc.code, b""
    return post


def step(remote, local):
    status, raw = remote("/pull", b"{}")
    if status == 204:
        return "idle"
    if status != 200:
        return classify(status)
    item = json.loads(raw)
    payload = item["body"].encode()
    batch = json.loads(payload)
    if (len(payload) > 65536 or batch["environment"] != "synthetic"
            or batch["batch_id"] != item["batch"]):
        return "blocked"
    status, _ = local("/v1/batches", payload)
    if status != 202:
        return classify(status)
    receipt = json.dumps({"batch": item["batch"], "token": item["token"]}).encode()
    status, _ = remote("/ack", receipt)
    return "imported" if status == 204 else classify(status)


def classify(status):
    return "retry" if status in (408, 429) or status >= 500 else "blocked"


def run(remote, local, sleep=time.sleep):
    delay = 1
    while True:
        try:
            outcome = step(remote, local)
        except (OSError, HTTPException):
            outcome = "retry"
        except (KeyError, TypeError, ValueError, AttributeError):
            outcome = "blocked"
        print(outcome, flush=True)
        if outcome == "blocked":
            raise SystemExit("Check credentials, contract and lease before restarting.")
        if outcome == "retry":
            sleep(delay)
            delay = min(60, delay * 2)
        else:
            delay = 1
            if outcome == "idle":
                sleep(30)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("origin", help="Trusted HTTPS inbox origin without trailing slash")
    args = parser.parse_args()
    if not re.fullmatch(r"https://[a-zA-Z0-9.-]+", args.origin):
        parser.error("Expected HTTPS hostname")
    reader = os.environ["GP_INBOX_READER"]
    if len(reader) < 32 or reader == "demo-city":
        parser.error("Use a dedicated inbox credential")
    run(transport(args.origin, reader), transport("http://127.0.0.1:18080", "demo-city"))
