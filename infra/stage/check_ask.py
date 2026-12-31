"""Local end-to-end test. Only disposable project writes."""
import json
import time
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4
import smoke


def ask(question, project=None, key=None, status=200):
    url="http://127.0.0.1:13100/ask"
    if project:
        url+="?path="+project+"/ask"
    headers={"X-GamePulse":"workspace","Content-Type":"application/json"}
    if key:
        headers["Authorization"]="Bearer "+key
    body=json.dumps({"preview":not project,"question":question}).encode()
    try:
        with smoke.opener.open(Request(url,body,headers),timeout=155) as r:
            assert r.status==status
            return json.load(r)
    except HTTPError as e:
        assert e.code==status,e.code


if __name__=="__main__":
    assert ask("")["report"]["players"]>100
    writer=smoke.control(smoke.base+"/keys",{})["key"]
    try:
        marker="drizzle"+uuid4().hex[:8]
        smoke.control(smoke.base+"/settings",dict(revision=0,reports=[],notes=[
            dict(build="v42",text=marker+" changed the incubation delay")]))
        ask("v42",smoke.base,None,401)
        ask("v42",smoke.base,writer,401)
        result=ask("What changed in v42?",smoke.base,smoke.owner)
        assert result["retrieval"]=="hybrid",result["retrieval"]
        assert marker in str(result["sources"])
        assert marker not in str(ask("What changed in v42?"))
        assert not ask("Compare v999999 retention")["sources"]
        print("PASS private notes, missing key, denied writer, isolation and abstention")
    finally:
        smoke.control(smoke.base,delete=True)
    result=ask("What is D7 retention for v18?")
    print(result)
    assert any(r["source"]=="v18 D7 retention" and "690 of 5300" in r["text"] for r in result["sources"])
    assert result["computed"]
    response=ask("How is churn measured?")
    print(response["answer"])
    assert response["generated"] and any(r["source"]=="Return risk" for r in response["sources"])
    print("PASS actual model response and retrieved denominator")
