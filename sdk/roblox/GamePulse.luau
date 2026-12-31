-- Server-only. Track does no networking. Drive Flush from a separate task.
export type Event =
    {name: "session_started" | "tutorial_skipped", session: string, sequence: number}
    | {name: "tutorial_step_completed", session: string, sequence: number, step: number}
    | {name: "attack_resolved", session: string, sequence: number, success: boolean}
    | {name: string, version: number, session: string, sequence: number,
        properties: {[string]: number | string | boolean}}

local function approved(schema, properties)
    if not schema or type(properties) ~= "table" then return false end
    for key in properties do
        if not schema.properties[key] then return false end
    end
    for key, field in schema.properties do
        local value = properties[key]
        if field.type == "boolean" then
            if type(value) ~= "boolean" then return false end
        elseif field.type == "enum" then
            if type(value) ~= "string" or not table.find(field.values, value) then return false end
        elseif field.type == "number" or field.type == "integer" then
            if type(value) ~= "number" or value ~= value or value < field.min or value > field.max then return false end
            if field.type == "integer" and value % 1 ~= 0 then return false end
        else
            return false
        end
    end
    return true
end

local function new(config)
    local queue, attempts, bytes = {}, {}, 0
    local pending, busy, disabled, closed = nil, false, false, false
    local failures, nextTry, bad = 0, 0, 0
    local server = config.id()
    local schemas = {}
    for _, schema in config.schemas or {} do
        schemas[schema.name .. ":" .. schema.version] = schema
    end
    local stats = {dropped=0, sent=0, requests=0, retries=0}
    local api = {stats=stats}

    local function remove(i, dropped)
        local item = table.remove(queue, i)
        bytes -= item.bytes
        if dropped then stats.dropped += 1 end
    end

    function api.Track(event: Event)
        if closed or disabled then stats.dropped += 1 return false end
        local props = {}
        local version = 1
        if config.schemas then
            if type(event.name) ~= "string" or type(event.version) ~= "number"
                or not approved(schemas[event.name .. ":" .. event.version], event.properties) then
                stats.dropped += 1
                return false
            end
            version = event.version
            props = table.clone(event.properties)
        elseif event.name == "attack_resolved" and type(event.success) == "boolean" then
            props.success = event.success
        elseif event.name == "tutorial_step_completed" and event.step == 1 then
            props.step = event.step
        elseif event.name ~= "session_started" and event.name ~= "tutorial_skipped" then
            stats.dropped += 1
            return false
        end
        local data = {event_id=config.id(), session_id=event.session, sequence=event.sequence,
            occurred_at=config.utc(), name=event.name, version=version, properties=props}
        local size = #config.encode(data)
        local important = if config.schemas then config.priority and config.priority[event.name]
            else event.name == "session_started" or event.name == "attack_resolved"
        while #queue >= 500 or bytes + size > 262144 do
            local victim
            if important then
                for i = (pending and pending.count or 0)+1, #queue do
                    if not queue[i].important then victim=i break end
                end
            end
            if not victim then stats.dropped += 1 return false end
            remove(victim,true)
        end
        table.insert(queue,{data=data, bytes=size, at=config.clock(), important=important})
        bytes += size
        return true
    end

    function api.Flush()
        local now = config.clock()
        if busy or disabled or now < nextTry then return end
        while attempts[1] and attempts[1] <= now-60 do table.remove(attempts,1) end
        if #attempts >= 20 then return end
        while queue[1] and now-queue[1].at >= 300 do
            pending = nil
            remove(1,true)
        end
        if not queue[1] then return end
        if not pending then
            local batch = {schema_version=1, batch_id=config.id(), sent_at=config.utc(),
                game_build=config.build, environment=if config.schemas then (config.environment or "test") else "synthetic", server_session_id=server, events={}}
            local length = #config.encode(batch)
            for i=1,math.min(100,#queue) do
                length += queue[i].bytes+1
                if length > (config.batchBytes or 65536) then break end
                table.insert(batch.events,queue[i].data)
            end
            local body = config.encode(batch)
            if #batch.events == 0 or #body > (config.batchBytes or 65536) then remove(1,true) return end
            pending = {body=body, count=#batch.events}
        end
        busy = true
        table.insert(attempts,now)
        stats.requests += 1
        local ok, status, retry = pcall(config.transport,pending.body)
        busy = false
        if not ok then status = 0 end
        if status == 202 then
            stats.sent += pending.count
            for _=1,pending.count do remove(1,false) end
            pending, failures, bad = nil, 0, 0
        elseif status == 401 or status == 403 then
            disabled = true
        elseif status >= 400 and status < 500 and status ~= 429 and status ~= 408 then
            bad += 1
            for _=1,pending.count do remove(1,true) end
            pending = nil
            if bad >= 3 then disabled = true end
        else
            stats.retries += 1
            failures += 1
            local delay = if failures >= 5 then 60 else 2^failures
            nextTry = config.clock()+math.max(tonumber(retry) or 0, delay+config.random())
        end
        if disabled then
            stats.dropped += #queue
            table.clear(queue)
            pending, bytes = nil, 0
        end
    end

    function api.Shutdown()
        closed = true
        config.spawn(api.Flush)
    end
    return api
end

return new
