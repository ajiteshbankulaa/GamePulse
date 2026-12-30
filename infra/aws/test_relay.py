from datetime import datetime,timezone
import json
from pathlib import Path
from unittest.mock import Mock
from uuid import uuid4
from relay import admit,pull_once


def test_synthetic_relay():
    now=datetime.now(timezone.utc).isoformat()
    schema=json.loads((Path(__file__).resolve().parents[2]/"contracts/quest.json").read_text())
    secret=uuid4().hex
    event=dict(event_id=str(uuid4()),session_id=str(uuid4()),name=schema["name"],version=1,
               sequence=1,occurred_at=now,properties=dict(difficulty="easy",bonus=True,duration_s=20))
    batch=dict(batch_id=str(uuid4()),schema_version=1,environment="test",game_build="v1.0",
               sent_at=now,server_session_id=str(uuid4()),events=[event])
    q=Mock()
    req={"rawPath":"/v1/batches","body":json.dumps(batch),"requestContext":{"http":{"method":"POST"}},
         "headers":{"authorization":"Bearer "+secret,"content-type":"application/json"}}
    assert admit(req,q,"unrelated"*6,[schema])["statusCode"]==401
    assert admit(dict(req,body="x"*65537),q,secret,[schema])["statusCode"]==413
    assert admit(dict(req,body=json.dumps(dict(batch,username="bad"))),q,secret,[schema])["statusCode"]==400
    q.send_message.assert_not_called()
    q.send_message.side_effect=TimeoutError()
    assert admit(req,q,secret,[schema])["statusCode"]==503
    q.send_message.side_effect=None
    q.send_message.return_value={"MessageId":"mock"}
    assert admit(req,q,secret,[schema])["statusCode"]==202
    msg=Mock(body=req["body"])
    q.receive_messages.return_value=[msg]
    post=Mock(side_effect=[429,202,202])
    assert pull_once(q,post)["pending"]==1
    msg.delete.assert_not_called()
    msg.delete.side_effect=[TimeoutError(),None]
    assert pull_once(q,post)["pending"]==1
    assert pull_once(q,post)["deleted"]==1
    assert all(c.args[0]==req["body"].encode() for c in post.call_args_list)
