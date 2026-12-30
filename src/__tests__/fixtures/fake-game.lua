-- Just enough of the game's add-on API to run the add-on in a test.

EVENT_ADD_ON_LOADED = 1
EVENT_OPEN_TRADING_HOUSE = 2
EVENT_CLOSE_TRADING_HOUSE = 3
EVENT_TRADING_HOUSE_RESPONSE_RECEIVED = 4
EVENT_TRADING_HOUSE_CONFIRM_ITEM_PURCHASE = 5
TRADING_HOUSE_RESULT_SUCCESS = 0
TRADING_HOUSE_RESULT_SEARCH_PENDING = 10
TRADING_HOUSE_RESULT_PURCHASE_PENDING = 11
TRADING_HOUSE_SORT_EXPIRY_TIME = 2
ZO_SORT_ORDER_DOWN = false
LINK_STYLE_BRACKETS = 1
UI_ALERT_CATEGORY_ALERT = 1
SOUNDS = { OBJECTIVE_DISCOVERED = "discovered" }
SLASH_COMMANDS = {}

game = {
    world = "EU Megaserver",
    now = 1798300000,
    guild = "TUĞRA \"Best\"",
    subzone = "Mournhold^ns",
    zone = "Deshaan^ns",
    -- Pages of { link, amount, seller, timeLeft, price, id, quality, championPoints }
    pages = { {} },
    page = 0,
    answers = true,
    searches = {},
    chat = {},
    alerts = {},
    saves = 0,
    timers = {},
    clock = 0,
    handlers = {},
}

local function current(index) return (game.pages[game.page + 1] or {})[index] end

CHAT_ROUTER = { AddSystemMessage = function(_, text) table.insert(game.chat, text) end }
function ZO_Alert(_, _, text) table.insert(game.alerts, text) end
function ZO_CommaDelimitNumber(number)
    local text = string.format("%d", number)
    return (text:reverse():gsub("(%d%d%d)", "%1,"):reverse():gsub("^,", ""))
end
function zo_strformat(_, name) return (name:gsub("%^.*$", "")) end
function Id64ToString(id) return tostring(id) end
function GetTimeStamp() return game.now end
function GetWorldName() return game.world end
function GetDisplayName() return "@Myself" end
function GetPlayerActiveSubzoneName() return game.subzone end
function GetUnitZone() return game.zone end
function GetTradingHouseCooldownRemaining() return 500 end
function GetCurrentTradingHouseGuildDetails() return 7, game.guild, 1 end
function GetTradingHouseSearchResultsInfo()
    return #(game.pages[game.page + 1] or {}), game.page, game.page + 1 < #game.pages
end
function GetTradingHouseSearchResultItemLink(index) return current(index)[1] end
function GetTradingHouseSearchResultItemInfo(index)
    local row = current(index)
    return "icon", "name", row[7], row[2], row[3], row[4], row[5], 1, row[6], row[5] / row[2]
end
local function rowOf(link)
    for _, page in ipairs(game.pages) do
        for _, row in ipairs(page) do
            if row[1] == link then return row end
        end
    end
end
function GetItemLinkFunctionalQuality(link) return rowOf(link)[7] end
function GetItemLinkRequiredChampionPoints(link) return rowOf(link)[8] or 0 end
function GetItemLinkRequiredLevel() return 1 end
function ClearAllTradingHouseSearchTerms() end

EVENT_MANAGER = {}
function EVENT_MANAGER:RegisterForEvent(_, event, handler) game.handlers[event] = handler end
function EVENT_MANAGER:UnregisterForEvent(_, event) game.handlers[event] = nil end
function GetAddOnManager()
    return {
        RequestAddOnSavedVariablesPrioritySave = function(_, name)
            assert(name == "ESOPriceChecker")
            game.saves = game.saves + 1
        end,
    }
end

function zo_callLater(callback, delay)
    table.insert(game.timers, { at = game.clock + delay, callback = callback })
end

function fire(event, ...)
    if game.handlers[event] then game.handlers[event](event, ...) end
end

-- What happens when the player searches, or an add-on does.
function showPage(page)
    game.page = page
    fire(EVENT_TRADING_HOUSE_RESPONSE_RECEIVED, TRADING_HOUSE_RESULT_SEARCH_PENDING, TRADING_HOUSE_RESULT_SUCCESS)
end

function ExecuteTradingHouseSearch(page, sortField, sortOrder)
    assert(sortField == TRADING_HOUSE_SORT_EXPIRY_TIME and sortOrder == ZO_SORT_ORDER_DOWN)
    table.insert(game.searches, page)
    if game.answers then
        zo_callLater(function() showPage(page) end, 300)
    end
end

function advance(milliseconds)
    local target = game.clock + milliseconds
    while true do
        table.sort(game.timers, function(a, b) return a.at < b.at end)
        local timer = game.timers[1]
        if not timer or timer.at > target then break end
        table.remove(game.timers, 1)
        -- Whole seconds, as in the game.
        game.now = game.now + timer.at // 1000 - game.clock // 1000
        game.clock = timer.at
        timer.callback()
    end
    game.now = game.now + target // 1000 - game.clock // 1000
    game.clock = target
end

-- Writes a variable the way the game writes its SavedVariables files.
function serialize(value, indent)
    if type(value) ~= "table" then
        if type(value) == "string" then
            return '"' .. value:gsub("\\", "\\\\"):gsub('"', '\\"') .. '"'
        end
        return tostring(value)
    end
    local inner = indent .. "    "
    local lines = { "\n" .. indent .. "{" }
    for key, item in pairs(value) do
        local name = type(key) == "number" and tostring(key) or serialize(key, "")
        table.insert(lines, inner .. "[" .. name .. "] = " .. serialize(item, inner) .. ",")
    end
    table.insert(lines, indent .. "}")
    return table.concat(lines, "\n")
end
