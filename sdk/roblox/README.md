# Server transport prototype
Place the module under ServerScriptService. Do not attach it to live game hooks. Prefer a fake transport first. Test with `npm ci --prefix sdk/roblox` then `npm test --prefix sdk/roblox` from root. Tests use Luau WASM, not Studio.

For custom events pass `schemas={http:JSONDecode(schemaJson)}` to the constructor, using JSON exported by the owner. Optionally pass `priority={quest_completed=true}`. These events use the test environment. Use the matching local project key only in a reviewed transport. The public sandbox cannot ingest batches.

```lua
client.Track({
    name="quest_completed", version=1, session=session, sequence=2,
    properties={difficulty="normal", duration_s=51.5, bonus=false}
})
```

Omitting schemas selects the four-event legacy synthetic example below.

After policy and tunnel approval, enable HTTP Requests in Experience Settings. Create separate Studio and live secrets in the correct stores, each restricted to the exact destination domain. Use a write-only credential. Keep Roblox's native funnel in parallel. This example intentionally has no active endpoint.

```lua
local http = game:GetService("HttpService")
local function id() return string.lower(http:GenerateGUID(false)) end
local client = require(script.Parent.GamePulse)({
    id=id, build="v1.0", clock=time, spawn=task.spawn, random=math.random,
    utc=function() return DateTime.now():ToIsoDate() end,
    encode=function(value)
        -- Roblox can serialize empty Luau tables as arrays.
        return (http:JSONEncode(value):gsub('"properties":%[%]', '"properties":{}'))
    end,
    transport=function(body)
        local response=http:RequestAsync({
            Url="https://ingest.invalid/v1/batches", Method="POST", Body=body,
            Headers={["Content-Type"]="application/json",
                Authorization=http:GetSecret("GAMEPULSE_STUDIO"):AddPrefix("Bearer ")}
        })
        return response.StatusCode, response.Headers["retry-after"]
    end
})
local session = id() -- generate independently for every join
client.Track({session=session, sequence=1, name="session_started"})
task.spawn(function()
    while true do
        task.wait(10 + math.random()) -- use 60 in economy mode
        client.Flush()
    end
end)
game:BindToClose(client.Shutdown)
```

Queue limits are 500 records and 256 KiB encoded events. Track on the server with monotone sequence numbers. No per-hit or position events. One request per flush means the example loop can deliver at most about 600 events/minute at 10 s, or 100 at 60 s. Burst economy needs extra flush scheduling. Retries reuse bytes until expiry. Only numeric Retry-After is supported. Permanent failures discard a whole batch. A best-effort shutdown cannot guarantee delivery. Add per-record quarantine, real codec fixtures, counters and Studio tests before enabling.

Read-only integration survey found no direct RequestAsync, PostAsync, HttpService:GetAsync or GetSecret calls under the available game src tree. Recheck plugins, dependencies and dynamic calls before allocating HTTP headroom. Candidate server transitions include IncubatorService.chooseMutation and WeatherService.TryInfusion. Verify final committed results and guaranteed-roll branches. No private source is included.
