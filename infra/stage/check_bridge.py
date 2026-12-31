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
    clock=[0]
    budget=bridge.RequestBudget(lambda:clock[0],lambda seconds:clock.__setitem__(0,clock[0]+seconds))
    for i in range(41):
        budget.acquire()
        assert clock[0]==60*(i//20)
    assert bridge.retry_delay(5,"120")==120 and bridge.retry_delay(5,"invalid")==10
    writer = smoke.control(smoke.base + "/keys", {})["key"]
    try:
        for schema in bridge.schemas:
            smoke.control(smoke.base + "/schemas", schema)
        today = int(time.time() // 86400)
        group = dict(build="v18",path="repeat",n=100,d1=38,d3=21,d7=12,d14=0,d30=0,
                     city=3000,lab=1500,seconds=12000,coins=42000,attacks=220,arm="intro:A",tracked=100,
                     joins=160,rejoined=60,capped=0,measured=100,earned=50000,spent=30000,upgrades=55,buyers=40)
        snapshot = dict(day=today-10,observed=today,revision=3,
                        groups=[group,dict(group,build="v17",d7=14)])
        target = smoke.base + "/cohorts"
        def publish(data):
            page = {"items":[{"id":"day_"+str(data["day"]),"value":json.dumps(data)}]}
            bridge.scan(lambda _:page,None,{},"test",lambda row: bridge.local(target,writer,row))
        live = bridge.prepare(False)
        smoke.control(target, snapshot, token=live, expected=403)
        smoke.control(target, token=writer, expected=401)
        smoke.control(smoke.base+"/settings", {}, token=writer, expected=401)
        publish(snapshot)
        publish(snapshot)
        publish(dict(snapshot,revision=2,groups=[]))
        assert len(smoke.control(target)["rows"])==2
        assert not smoke.control("/city_live/cohorts", token=writer, expected=401)
        smoke.control(target,dict(snapshot,groups=[dict(group,d7=101)]),expected=400)
        print("PASS snapshot replay, delayed revision, invalid count and writer denial")
        assert smoke.control(target)["rows"][0]["earned"]==50000
        smoke.control(target,dict(snapshot,groups=[dict(group,joins=999)]),expected=400)
        settings=smoke.base+"/settings"
        config=smoke.control(settings)
        assert config["revision"]==0
        config["reports"]=[dict(name="Active",metric="net",by="build",match="all",pin=True,
                                 filters=[dict(field="path",op="is",value="repeat")])]
        assert smoke.control(settings,config)["revision"]==1
        smoke.control(settings,config,expected=409)
        config["reports"][0]["metric"]="sql"
        smoke.control(settings,config,expected=400)
        assert smoke.control(settings)["reports"][0]["metric"]=="net"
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
