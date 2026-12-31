"""Read-only Roblox MemoryStore bridge. Credentials never cross the two transports."""
import argparse
from collections import deque
from email.utils import parsedate_to_datetime
import getpass
import json
import os
import time
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


http = build_opener(ProxyHandler({}), NoRedirect())
here = Path(__file__).resolve().parent
schemas = json.loads((here.parents[1] / "contracts/city.json").read_text())


def local(path, token, body=None, **query):
    gateway = path == "/v1/batches"
    url = ("http://127.0.0.1:18100/v1/batches" if gateway else
           "http://127.0.0.1:13100/control?" + urlencode(dict(path=path, **query)))
    headers = {"Content-Type": "application/json", "Authorization": "Bearer " + token}
    if not gateway:
        headers["X-GamePulse"] = "workspace"
    data = None if body is None else json.dumps(body, separators=(",", ":")).encode()
    with http.open(Request(url, data, headers), timeout=8) as r:
        if gateway:
            if r.status != 202:
                raise RuntimeError("Local receipt missing")
            return
        return json.loads(r.read() or b"null")


def prepare(studio):
    slug = "city_studio" if studio else "city_live"
    base = "/" + slug
    owner = dict(line.split("=", 1) for line in (here / ".env.stage").read_text().splitlines()
                 if "=" in line)["STAGE_OWNER"]
    file = here / (".env." + slug)
    if slug not in local("", owner):
        if file.exists():
            raise SystemExit("Stale local writer file. Check the project before replacing it.")
        token = local(base + "/keys", owner, {})["key"]
        with os.fdopen(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
            f.write(token)
    if not file.exists():
        raise SystemExit("Missing local writer. Restore from your private key store.")
    definitions = local(base + "/schemas", owner)
    for schema in schemas:
        if schema not in definitions:
            local(base + "/schemas", owner, schema)
    print(slug, "ready with", len(schemas), "event schemas", flush=True)
    return file.read_text().strip()


class RequestBudget:
    """One rolling window per collector, including pages and failed requests."""
    def __init__(self, clock=time.monotonic, sleep=time.sleep):
        self.clock, self.sleep = clock, sleep
        self.calls = deque()

    def acquire(self):
        while True:
            now = self.clock()
            while self.calls and now - self.calls[0] >= 60:
                self.calls.popleft()
            if len(self.calls) < 20:
                self.calls.append(now)
                return
            self.sleep(60 - (now - self.calls[0]))


def retry_delay(previous, header):
    try:
        wait = int(header) if header.isdigit() else parsedate_to_datetime(header).timestamp() - time.time()
    except (ValueError, TypeError, OverflowError):
        wait = 0
    return max(min(60, previous * 2), wait)


budget = RequestBudget()


def fetch(universe, studio, key, cursor):
    name = "GamePulseStudioV1" if studio else "GamePulseLiveV1"
    params = {"maxPageSize": 50, "orderBy": "desc"}
    if cursor:
        params["pageToken"] = cursor
    url = f"https://apis.roblox.com/cloud/v2/universes/{int(universe)}/memory-store/sorted-maps/{name}/items?"
    budget.acquire()
    with http.open(Request(url + urlencode(params), headers={"x-api-key": key}), timeout=8) as r:
        return json.load(r)


def scan(read, deliver, seen, environment, snapshot=None):
    cursor = ""
    now = time.monotonic()
    for k in list(seen):
        if now - seen[k] > 180:
            del seen[k]
    count = 0
    for _ in range(4):
        page = read(cursor)
        for item in page.get("items", []):
            if item["id"].startswith("day_"):
                if snapshot:
                    try:
                        data = json.loads(item["value"])
                        marker = (item["id"], data["revision"], data["observed"])
                        if marker not in seen:
                            snapshot(data)
                            seen[marker] = now
                    except (TypeError, ValueError, KeyError):
                        print("Invalid daily summary")
                continue
            if item["id"] in seen:
                continue
            body = item["value"]
            try:
                batch = json.loads(body) if isinstance(body, str) else body
                if batch["batch_id"] != item["id"] or batch["environment"] != environment:
                    raise ValueError
                deliver(batch)
            except (ValueError, TypeError, KeyError):
                print("Skipped invalid map item", flush=True)
                continue
            except HTTPError as e:
                if e.code not in (400, 409, 413):
                    raise
                print("Rejected local batch", e.code, flush=True)
                continue
            seen[item["id"]] = now
            count += 1
        cursor = page.get("nextPageToken")
        if not cursor:
            return count
    print("Page limit reached, possible gaps", flush=True)
    return count


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--studio", action="store_true")
    parser.add_argument("--key-stdin", action="store_true")
    parser.add_argument("--prepare", action="store_true")
    parser.add_argument("--universe", type=int)
    args = parser.parse_args()
    if args.prepare:
        prepare(args.studio)
        return
    slug = "city_studio" if args.studio else "city_live"
    writer_file = here / (".env." + slug)
    token = writer_file.read_text().strip() if writer_file.exists() else prepare(args.studio)
    if not args.universe or args.universe < 1:
        parser.error("Use the experience universe ID, not the place ID")
    if args.key_stdin:
        key = sys.stdin.readline().strip()
    else:
        key = os.environ.pop("GP_OPEN_CLOUD", "") or getpass.getpass("Roblox sorted-map read key: ").strip()
    if not key:
        raise SystemExit("Missing key")
    path = "/city_studio/cohorts" if args.studio else "/city_live/cohorts"
    seen = {}
    delay = 5
    while True:
        try:
            count = scan(lambda cursor: fetch(args.universe, args.studio, key, cursor),
                         lambda batch: local("/v1/batches", token, batch), seen,
                         "test" if args.studio else "live", lambda data: local(path,token,data))
            print(time.strftime("%H:%M:%S"), count, "new receipts", flush=True)
            delay = 5
        except HTTPError as e:
            if e.code in (401, 403, 404):
                origin = "Roblox" if e.url.startswith("https://apis.roblox.com/") else "local"
                raise SystemExit(f"{origin} HTTP {e.code}. Check key, universe and access.") from None
            delay = retry_delay(delay, e.headers.get("Retry-After",""))
            print("HTTP", e.code, "retry in", delay, flush=True)
        except (OSError, ValueError, KeyError):
            delay = min(60, delay * 2)
            print("Bridge unavailable, retry in", delay, flush=True)
        time.sleep(delay)


if __name__ == "__main__":
    main()
