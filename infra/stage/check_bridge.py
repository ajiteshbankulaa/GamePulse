"""Mock Roblox pagination only. Test actual local gateway, stream, DB, and reports."""
from datetime import datetime, timezone, timedelta
from uuid import uuid4
from urllib.error import HTTPError
import json
import sys
import subprocess
import time
import bridge
import smoke


def verify():
    writer = smoke.control(smoke.base + "/keys", {})["key"]
    try:
        for schema in bridge.schemas:
            smoke.control(smoke.base + "/schemas", schema)
        batch = smoke.envelope()
        batch["events"] = []
        now = datetime.now(timezone.utc)
        def add(session, name, props, seconds):
            batch["events"].append(dict(event_id=str(uuid4()), session_id=session,
                name=name, properties=props, version=1, sequence=len(batch["events"])+1,
                occurred_at=(now-timedelta(seconds=seconds)).isoformat()))
        for n in range(3):
            session = str(uuid4())
            add(session,"session_started",{"studio":False},1200 if n<2 else 60)
            add(session,"core_started",dict(kind="tornado"),1190 if n<2 else 50)
            add(session,"mutation_roll",dict(kind="tornado",weather="clear",
                random_success=int(n==0),bench=n==1),1190 if n<2 else 50)
            if n==0:
                add(session,"city_attack",dict(kind="tornado",level=1,lots=3,
                    mutated=True,coins=250,weather="clear"),1100)
                add(session,"weather_infusion",dict(kind="tornado",weather="stormsurge"),1000)
                add(session,"session_ended",dict(duration_s=500),700)
        batch["events"].reverse()
        smoke.call(18100,"/v1/batches",writer,dict(batch,environment="live"),400)
        live = bridge.prepare(False)
        try:
            bridge.local("/v1/batches",live,batch)
        except HTTPError as e:
            assert e.code==400
        else:
            raise AssertionError("live writer accepted test data")
        item = {"id":batch["batch_id"],"value":json.dumps(batch)}
        read = lambda cursor: ({"items":[item]} if cursor else {"items":[],"nextPageToken":"p2"})
        post = lambda value: bridge.local("/v1/batches",writer,value)
        seen = {}
        assert bridge.scan(read,post,seen,"test")==1
        assert bridge.scan(read,post,seen,"test")==0
        assert bridge.scan(read,post,{},"test")==1
        for _ in range(60):
            rows=smoke.control(smoke.base+"/report",name="mutation_roll",version=1,
                               dimension="weather",measure="random_success")["rows"]
            if rows[0]["events"]==3:
                break
            time.sleep(1)
        assert rows[0]["events"]==3 and rows[0]["total"]==1
        funnel=smoke.control(smoke.base+"/funnel",start="session_started:1",end="city_attack:1",
                             hours=24,minutes=10)
        assert funnel=={"started":2,"converted":1},funnel
        print("PASS 1/2 mature joins converted, 1/3 random successes, replay and environment isolation")
        if "--browser" in sys.argv:
            subprocess.run(["node", "check-private.mjs", smoke.slug],
                           cwd=bridge.here.parents[1] / "apps/dashboard", check=True)
    finally:
        smoke.control(smoke.base,delete=True)


if __name__=="__main__":
    verify()
