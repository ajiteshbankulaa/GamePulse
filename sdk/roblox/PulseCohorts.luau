-- Aggregate exact UTC return days. Only totals leave the server.
local M = {}
local ages = {1,3,7,14,30}
local function day() return math.floor(os.time()/86400) end
local function slot(d) return "slot_"..(d%36) end

function M.merge(book, first, visit, final, session)
    if book and book.day > first.day then return nil end
    if not book or book.day ~= first.day then
        book={day=first.day,revision=0,rows={},count=0}
    end
    local row=book.rows[first.token]
    if not row then
        if book.count>=5000 then error("cohort full") end
        row={build=first.build,joins=if first.frequency then {first.token} else nil}
        book.count+=1
        book.rows[first.token]=row
    end
    local age=visit-first.day
    if row.joins and session and age>=0 and age<7 and #row.joins<8 and not table.find(row.joins,session) then
        table.insert(row.joins,session)
    end
    -- No more deduplication needed after saturation or a later-week visit.
    if row.joins and (#row.joins==8 or age>=7) then
        row.joinCount=#row.joins
        row.joins=nil
    end
    if table.find(ages,age) then row["d"..age]=1 end
    if final then row.final=final end
    book.revision+=1
    return book
end

function M.summary(book, observed)
    local groups,index={},{}
    for _,row in book.rows do
        local f=row.final
        local path=if not f then "unknown" elseif f.attacks==0 then "none" elseif f.attacks==1 then "one" else "repeat"
        local arm=(f and f.arm) or "off"
        local key=row.build..":"..path..":"..arm
        if not index[key] then
            index[key]={build=row.build,path=path,arm=arm,tracked=0,joins=0,rejoined=0,capped=0,
                measured=0,earned=0,spent=0,upgrades=0,buyers=0,n=0,seconds=0,city=0,lab=0,coins=0,attacks=0}
            table.insert(groups,index[key])
        end
        local g=index[key]
        g.n+=1
        local visits=row.joinCount or (row.joins and #row.joins)
        if visits then
            g.tracked+=1
            g.joins+=visits
            if visits>1 then g.rejoined+=1 end
            if visits==8 then g.capped+=1 end
        end
        if f and f.earned then
            g.measured+=1
            for _,k in {"earned","spent","upgrades"} do g[k]+=f[k] end
            if f.upgrades>0 then g.buyers+=1 end
        end
        for _,a in ages do
            local k="d"..a
            g[k]=(g[k] or 0)+(row[k] or 0)
        end
        if f then
            for _,k in {"seconds","city","lab","coins","attacks"} do g[k]+=f[k] end
        end
    end
    return {day=book.day,observed=observed,revision=book.revision,groups=groups}
end

function M.start(map,testing)
    local service=game:GetService("DataStoreService")
    local http=game:GetService("HttpService")
    local suffix=if testing then "Test" else "Live"
    local people=service:GetDataStore("PulseFirstV1"..suffix)
    local days=service:GetDataStore("PulseDaysV1"..suffix)
    local function publish(book)
        if not book then return end
        local text=http:JSONEncode(M.summary(book,day()))
        if #text>14000 then error("summary full") end
        map:SetAsync("day_"..book.day,text,24,DateTime.now().UnixTimestampMillis)
    end
    local api={pending=0}
    function api.visit(uid,session,visit,final)
        api.pending+=1
        task.spawn(function()
            for attempt=1,3 do
                local ok=pcall(function()
                    local first=people:UpdateAsync("u"..uid,function(old)
                        return old or {day=visit,frequency=true,token=session,build="v"..game.PlaceVersion}
                    end,{uid})
                    if first.erasing or day()-first.day>=36 then return end
                    if final and first.token~=session then return end
                    if not final and visit-first.day>=7 and not table.find(ages,visit-first.day) then return end
                    local book=days:UpdateAsync(slot(first.day),function(old)
                        return M.merge(old,first,visit,final,session)
                    end)
                    if not pcall(publish,book) then warn("[Pulse] Summary will retry on sweep") end
                end)
                if ok then break end
                if attempt==3 then warn("[Pulse] Cohort write missed") else task.wait(2^attempt) end
            end
            api.pending-=1
        end)
    end
    -- Invoke only in a trusted, quiescent server after checking the erasure request.
    function api.erase(uid)
        local first=people:UpdateAsync("u"..uid,function(old)
            if old then old.erasing=true end
            return old
        end)
        if not first then return end
        local book=days:UpdateAsync(slot(first.day),function(old)
            if not old or old.day~=first.day then return nil end
            if old.rows[first.token] then
                old.rows[first.token]=nil
                old.count-=1
                old.revision+=1
            end
            return old
        end)
        if book then publish(book) end
        people:RemoveAsync("u"..uid)
    end
    task.spawn(function()
        local offset=0
        while true do
            local ok=pcall(function()
                local d=day()-offset
                local book=days:GetAsync(slot(d))
                if book and book.day==d then publish(book) end
            end)
            if not ok then warn("[Pulse] Cohort refresh missed") end
            offset=(offset+1)%36
            task.wait(7)
        end
    end)
    return api
end
return M
