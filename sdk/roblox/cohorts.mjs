import {LuauState} from "luau-web";
import {readFileSync} from "node:fs";
const experiment = readFileSync(new URL("PulseExperiment.luau",import.meta.url),"utf8");
const vm = await LuauState.createAsync();
const source = readFileSync(new URL("PulseCohorts.luau",import.meta.url),"utf8");
try {
 await vm.loadstring(`
 local signal={IsA=function() return true end,Fire=function(self,p,k,v) self.last=v end}
 local game={GetService=function() return {FindFirstChild=function() return signal end} end}
 local Random={new=function(seed) return {NextInteger=function() return seed%2 end} end}
 local test=(function() ${experiment} end)()
 local player={UserId=42}
 local arm=test.assign(player,123)
 assert(arm==test.assign(player,123) and signal.last==nil)
 assert(not test.expose(player,"bad input",arm) and signal.last==nil)
 assert(test.expose(player,"intro",arm) and signal.last=="intro:"..arm)
 local stores={}
 local fakeDay=500
 local os={time=function() return fakeDay*86400 end}
 local DateTime={now=function() return {UnixTimestampMillis=1} end}
 local service={}
 function service:GetDataStore(name)
    if stores[name] then return stores[name] end
    local store={}
    function store:UpdateAsync(k,f)
        local value=f(self[k])
        if value then self[k]=value end
        return value
    end
    function store:RemoveAsync(k) self[k]=nil end
    function store:GetAsync(k) return self[k] end
    stores[name]=store
    return store
 end
 local game={PlaceVersion=18,GetService=function(_,name)
    if name=="DataStoreService" then return service end
    return {JSONEncode=function(_,value) return value.groups[1] and "aggregate" or "empty" end}
 end}
 local task={spawn=function(f) assert(coroutine.resume(coroutine.create(f))) end,wait=coroutine.yield}
 local M=(function() ${source} end)()
 local saved={}
 local map={SetAsync=function(_,k,v) saved[k]=v end}
 local collector=M.start(map,false)
 collector.visit(42,"opaque",500)
 collector.visit(42,"opaque",500,{attacks=1,city=10,lab=2,coins=90,seconds=30,earned=110,spent=40,upgrades=1,arm="lab:A"})
 saved={}
 fakeDay=501
 game.PlaceVersion=19
 local restarted=M.start(map,false)
 restarted.visit(42,"fresh",501)
 restarted.visit(42,"again",501)
 restarted.visit(42,"again",501)
 local totals=M.summary(stores.PulseDaysV1Live["slot_"..500%36],501).groups[1]
 assert(totals.build=="v18" and totals.d1==1 and totals.n==1 and totals.path=="one")
 assert(totals.tracked==1 and totals.joins==3 and totals.rejoined==1 and totals.arm=="lab:A")
 assert(totals.buyers==1 and totals.earned-totals.spent==70)
 for i=1,10 do restarted.visit(42,"retry"..i,501) end
 local capped=M.summary(stores.PulseDaysV1Live["slot_"..500%36],501).groups[1]
 assert(stores.PulseDaysV1Live["slot_"..500%36].rows.opaque.joins==nil)
 assert(capped.joins==8 and capped.capped==1)
 assert(saved.day_500=="aggregate")
 restarted.erase(42)
 assert(not stores.PulseFirstV1Live.u42 and saved.day_500=="empty")
 local book
 local old={day=100,token="secret-A",build="v17"}
 local new={day=100,token="secret-B",build="v18"}
 local function visit(first,d,final)
    book=M.merge(book,first,d,final)
 end
 visit(old,100)
 visit(old,100,{attacks=2,city=12,lab=3,seconds=24,coins=85})
 visit(old,101)
 visit(old,101)
 visit(old,102)
 visit(old,107)
 visit(new,100)
 visit(new,130)
 local data=M.summary(book,131)
 assert(#data.groups==2)
 for _,g in data.groups do
    assert(g.n==1 and g.token==nil and g.d3==0)
    if g.build=="v17" then
        assert(g.path=="repeat" and g.d1==1 and g.d7==1 and g.d30==0 and g.city==12)
    else
        assert(g.build=="v18" and g.path=="unknown" and g.d1==0 and g.d30==1)
    end
 end
 assert(M.merge(book,{day=64,token="stale",build="v1"},65)==nil)
 local rolled=M.merge(book,{day=136,token="new",build="v21"},136)
 assert(rolled.count==1 and not rolled.rows[old.token])
 `,"cohort ledger",true)();
 console.log("PASS same-day reconnect, exact D1/D7/D30, mixed builds, incomplete sessions, slot rollover")
}finally{vm.destroy()}
