import { LuauState } from "luau-web";
import { readFileSync } from "node:fs";
const state = await LuauState.createAsync();
try {
  const code = readFileSync(new URL("GamePulse.luau", import.meta.url), "utf8");
  await state.loadstring(
    `
    local new=(function() ${code} end)()
    local now, status, calls, id = 0, 429, 0, 0
    local last
    local function send(body)
        calls += 1
        if calls==2 then assert(body==last) end
        last=body
        return status, 8
    end
    local api=new({id=function() id+=1 return tostring(id) end,build="v1.0",
        utc=function() return "time" end,clock=function() return now end,
        random=function() return 0 end, transport=send,spawn=function(f) f() end,
        encode=function(v) return v.batch_id or string.rep("a", 300) end})
    local function join() return api.Track({name="session_started",session="s",sequence=1}) end
    api.Flush()
    assert(calls==0 and join())
    api.Flush()
    now=7
    api.Flush()
    assert(calls==1)
    now=8
    status=202
    api.Flush()
    assert(calls==2 and api.stats.sent==1)
    for i=1,25 do join() api.Flush() end
    assert(calls==20)
    now=69
    api.Flush()
    assert(api.stats.sent==26)
    for i=1,501 do join() end
    assert(api.stats.dropped==1)
    now=370
    api.Flush()
    assert(api.stats.dropped==501)
    join()
    status=401
    api.Flush()
    assert(not join())
    api.Shutdown()
    local got
    local custom=new({id=function() return "test" end,build="v1.0",
        schemas={{name="round_finished",version=2,properties={
          score={type="integer",min=0,max=100},
          mode={type="enum",values={"solo","duo"}},won={type="boolean"}
        }}},
        utc=function() return "time" end,clock=function() return now end,
        random=function() return 0 end,transport=function() return 202 end,
        encode=function(v) if v.events then got=v end return "encoded" end})
    local event={name="round_finished",version=2,sequence=1,session="s",
       properties={score=44,mode="solo",won=false}}
    assert(custom.Track(event))
    event.properties.score=101
    assert(not custom.Track(event))
    event.properties.score=1
    event.properties.message="bad"
    assert(not custom.Track(event))
    event.properties.message=nil
    event.version=1
    assert(not custom.Track(event))
    custom.Flush()
    assert(got.environment=="test" and got.events[1].version==2 and got.events[1].properties.score==44)
  `,
    "transport",
    true,
  )();
  console.log("Luau mock transport PASS");
} finally {
  state.destroy();
}
