"""Send one downloaded test fixture to the local GamePulse API."""
import getpass
import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener, ProxyHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python tools/send.py path/to/sample.batch.json")
    path = Path(sys.argv[1])
    if path.stat().st_size > 65536:
        raise SystemExit("Batch exceeds 64 KiB")
    data = path.read_bytes()
    if json.loads(data).get("environment") != "test":
        raise SystemExit("This tool accepts test batches only.")
    key = getpass.getpass("Local project write key: ").strip()
    req = Request("http://127.0.0.1:18080/v1/batches",data,
                  {"Content-Type":"application/json", "Authorization":"Bearer "+key})
    try:
        with build_opener(ProxyHandler({}), NoRedirect()).open(req, timeout=10) as response:
            print(response.status, "accepted for processing")
    except HTTPError as exc:
        raise SystemExit(f"HTTP {exc.code}. Check the project key, schema and batch timestamps.") from None
