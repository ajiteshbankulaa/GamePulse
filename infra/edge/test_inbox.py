import json
import uuid
from concurrent.futures import ThreadPoolExecutor
import pytest
from inbox import Inbox


def fixture():
    return json.dumps(dict(batch_id=str(uuid.uuid4()), schema_version=1,
                           environment="synthetic", events=[])).encode()


def test_offline_and_lost_ack(tmp_path):
    path = tmp_path / "edge.sqlite"
    body = fixture()
    box = Inbox(path, "write", "pull", limit=len(body))
    assert box.write("pull", body, 0) == 401
    assert box.write("write", body, 0) == box.write("write", body, 1) == 202
    assert box.write("write", body+b" ", 2) == 409
    assert box.write("write", fixture(), 2) == 429
    assert box.stats(43200) == (1,43200,len(body))
    with pytest.raises(PermissionError):
        box.pull("write", 0)
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: Inbox(path,"write","pull").pull("pull",43200), range(2)))
    assert results.count(None) == 1
    batch, payload, old = next(r for r in results if r)
    assert payload == body
    assert box.pull("pull",43229) is None
    again, payload, token = box.pull("pull",43230)
    assert again == batch and payload == body and token != old
    assert box.ack("pull",batch,old,43231) == 0
    assert box.ack("pull",batch,token,43231) == 1
    assert box.stats(43232) == (0,0,0)
    assert box.write("write",fixture(),43233) == 202
    assert box.sweep(43233+64800) == 1
