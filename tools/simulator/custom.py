"""Exercise the local test environment, creating and deleting only two random projects."""
import json
from pathlib import Path
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import time

root = Path(__file__).resolve().parents[2]
owner = next(line.split("=",1)[1] for line in (root/".env").read_text().splitlines()
             if line.startswith("WORKSPACE_OWNER="))
schema = json.loads((root/"contracts/quest.json").read_text())


def request(path, data=None, token=owner, expected=200, delete=None):
    headers = {"Content-Type":"application/json","Authorization":"Bearer "+token}
    if delete:
        headers["X-Confirm-Delete"] = delete
    req = Request("http://127.0.0.1:18080/v1/"+path,
                  json.dumps(data).encode() if data is not None else None,
                  headers,method="DELETE" if delete else None)
    try:
        with urlopen(req, timeout=10) as response:
            assert response.status == expected
            raw = response.read()
            return json.loads(raw) if raw else None
    except HTTPError as error:
        assert error.code == expected, (path, error.code, expected)


def check():
    keys = {}
    try:
        for _ in range(2):
            project = "test_"+uuid4().hex[:12]
            keys[project] = request("workspace/"+project+"/keys",{})["key"]
        a,b = keys
        base = "workspace/"+a
        request("workspace",token=keys[a],expected=401)
        request("workspace",token="demo-owner",expected=401)
        request(base+"/schemas",schema,keys[a],401)
        request(base+"/schemas",dict(schema,name="user_id"),expected=400)
        request(base+"/schemas",schema)
        request(base+"/schemas",schema,expected=409)
        request(base+"/schemas",dict(schema,version=2))
        assert request("workspace/"+b+"/schemas")==[]
        now = datetime.now(timezone.utc)
        def event(i):
            return dict(name=schema["name"],version=1,event_id=str(uuid4()),sequence=1,
                        session_id=str(uuid4()),occurred_at=(now-timedelta(minutes=20)).isoformat(),
                        properties=dict(difficulty="hard" if i else "easy",duration_s=i+1,bonus=True))
        events = [event(i) for i in range(4)]
        events.append(dict(events[0],version=2,event_id=str(uuid4()),sequence=2,occurred_at=(now-timedelta(minutes=19)).isoformat()))
        batch = dict(schema_version=1,environment="test",game_build="v1.0",batch_id=str(uuid4()),
                     server_session_id=str(uuid4()),sent_at=now.isoformat(),events=events)
        request("batches",batch,keys[b],400)
        request("batches",batch,owner,401)
        for invalid in [dict(bonus=1),dict(duration_s=3601),dict(difficulty="other"),dict(chat="bad")]:
            broken = dict(events[0],properties={**events[0]["properties"],**invalid})
            request("batches",dict(batch,events=[broken]),keys[a],400)
        for _ in range(2):
            request("batches",batch,keys[a],202)
        report="/report?name=quest_completed&version=1&hours=1&measure=duration_s&dimension=difficulty"
        request(base+report,token=keys[a],expected=401)
        request(base+report.replace("difficulty","duration_s"),expected=400)
        request("workspace/"+b+report,expected=400)
        for _ in range(90):
            rows=request(base+report)["rows"]
            if rows[0]["events"]==4:
                break
            time.sleep(1)
        assert rows[0]["events"]==4 and rows[0]["average"]==2.5 and rows[0]["median"]==2.5,rows
        assert request(base+report+"&filter=difficulty&value=hard")["rows"][0]["total"]==9
        assert request(base+"/funnel?start=quest_completed:1&end=quest_completed:2&hours=1&minutes=10")==dict(started=4,converted=1)
        request(base+"/keys?rotate=true",{})
        request("batches",batch,keys[a],401)
        print("PASS schemas, project isolation, versioned aggregates, funnel, key rotation")
    finally:
        for project in keys:
            request("workspace/"+project,delete=project)
            assert project not in request("workspace")


if __name__ == "__main__":
    check()
