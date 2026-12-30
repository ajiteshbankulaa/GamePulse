"""Synthetic Lambda Function URL / SQS adapter. No SDK creation, resources or outbound requests.
Provide a project-specific queue and schema list via dependency injection.
"""
import hmac
import json
import math
import re
from datetime import datetime, timezone
from uuid import UUID


def valid_id(value):
    uid = UUID(value)
    return uid.version == 4 and str(uid) == value


def valid_time(value, now):
    submitted = datetime.fromisoformat(value)
    return -60 <= (now - submitted).total_seconds() <= 3600


def matches(spec, value):
    kind = spec["type"]
    if kind == "boolean":
        return type(value) is bool
    if kind == "enum":
        return type(value) is str and value in spec["values"]
    if kind not in ("integer", "number") or type(value) not in (int, float):
        return False
    return ((kind != "integer" or type(value) is int) and math.isfinite(value)
            and spec["min"] <= value <= spec["max"])


def valid(batch, definitions, now):
    if set(batch) != {"batch_id", "schema_version", "environment", "game_build",
                      "server_session_id", "sent_at", "events"}:
        return False
    if not (batch["environment"] == "test" and type(batch["schema_version"]) is int
            and batch["schema_version"] == 1 and valid_id(batch["batch_id"])
            and valid_id(batch["server_session_id"]) and valid_time(batch["sent_at"], now)
            and re.fullmatch(r"v[0-9]{1,4}\.[0-9]{1,4}", batch["game_build"])):
        return False
    events = batch["events"]
    if type(events) is not list or not 1 <= len(events) <= 100:
        return False
    seen = set()
    for event in events:
        if set(event) != {"name","event_id","session_id","occurred_at","sequence","version","properties"}:
            return False
        if not (valid_id(event["event_id"]) and event["event_id"] not in seen
                and valid_id(event["session_id"]) and valid_time(event["occurred_at"], now)
                and type(event["sequence"]) is int and 0 < event["sequence"] <= 2147483647
                and type(event["version"]) is int):
            return False
        seen.add(event["event_id"])
        props = event["properties"]
        schema = definitions[(event["name"],event["version"])]
        if type(props) is not dict or schema.keys() != props.keys():
            return False
        if not all(matches(spec,props[name]) for name,spec in schema.items()):
            return False
    return True


def admit(event, queue, writer, schemas, now=None):
    # One deployment per isolated test project. The queue URL is never client-supplied.
    if event.get("rawPath") != "/v1/batches" or event.get("requestContext",{}).get("http",{}).get("method") != "POST":
        return {"statusCode":404}
    headers = event.get("headers",{})
    supplied = headers.get("authorization","")
    if len(writer)<32 or not hmac.compare_digest(supplied.encode(),("Bearer "+writer).encode()):
        return {"statusCode":401}
    if event.get("isBase64Encoded") or headers.get("content-type","").split(";")[0] != "application/json":
        return {"statusCode":415}
    body = event.get("body") or ""
    if len(body.encode())>65536:
        return {"statusCode":413}
    try:
        definitions = {(s["name"],s["version"]):s["properties"] for s in schemas}
        if not valid(json.loads(body), definitions, now or datetime.now(timezone.utc)):
            return {"statusCode":400}
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError, RecursionError):
        return {"statusCode":400}
    try:
        if not queue.send_message(MessageBody=body).get("MessageId"):
            return {"statusCode":503}
    except Exception:
        return {"statusCode":503}
    return {"statusCode":202}


def pull_once(queue, post):
    """post is a local project transport returning an HTTP status. No automatic deletion on failure."""
    result = {"deleted":0,"pending":0}
    messages = queue.receive_messages(MaxNumberOfMessages=10,WaitTimeSeconds=20,VisibilityTimeout=120)
    for message in messages:
        try:
            if post(message.body.encode()) == 202:
                message.delete()
                result["deleted"] += 1
                continue
        except Exception:
            pass
        result["pending"] += 1
    return result
