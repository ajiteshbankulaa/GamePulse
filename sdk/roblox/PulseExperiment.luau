-- Server-only. Use a unique fixed seed and ID for each planned experiment.
local M = {}

function M.assign(player, seed)
    assert(type(seed) == "number" and seed % 1 == 0 and seed >= 1 and seed <= 2147483647)
    return if Random.new(player.UserId + seed * 104729):NextInteger(0,1) == 0 then "A" else "B"
end

-- Call only after the assigned experience has actually been delivered.
function M.expose(player, name, variant)
    if type(name) ~= "string" or #name > 24 or not name:match("^[a-z][a-z0-9_]*$") then return false end
    if variant ~= "A" and variant ~= "B" then return false end
    local signal = game:GetService("ServerStorage"):FindFirstChild("GamePulseEvent")
    if not signal or not signal:IsA("BindableEvent") then return false end
    signal:Fire(player, "exposure", name .. ":" .. variant)
    return true
end

return M
