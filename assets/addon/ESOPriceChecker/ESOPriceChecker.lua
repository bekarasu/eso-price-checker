-- Remembers what the guild traders you visit have for sale, so that the ESO
-- Price Checker app can read it, and points out listings at your price.
--
-- It only ever looks at the trader you opened yourself. It never travels, buys
-- or sells anything.

local NAME = "ESOPriceChecker"

-- Raise this when the format of the saved listings changes.
local DATA_VERSION = 1

-- The app shows scanned listings for as long as they are kept here.
local KEEP_SECONDS = 24 * 60 * 60
local MAX_LISTINGS = 20000

local MIN_PAGE_DELAY_MS = 5000
local PAGE_TIMEOUT_MS = 20000
local MAX_CHAT_LINES = 5

-- Guild name -> { location, seenAt, scannedAt, listings = { [id] = record } }
local stores = {}
-- Item id -> watched versions of that item
local watched = {}
-- Ids of the listings that were pointed out already
local announced = {}
local pendingPurchase = nil
local isStoreOpen = false
local isScanRequested = false
local hasChanges = false
-- The running scan: { guildName, page, startedAt, requests, isWaiting }
local scan = nil

local function say(text)
    CHAT_ROUTER:AddSystemMessage("|cd8b36a[ESO Price Checker]|r " .. text)
end

local function formatGold(amount)
    if amount < 1000 then
        return (string.format("%.2f", amount):gsub("%.?0+$", ""))
    end
    return ZO_CommaDelimitNumber(math.floor(amount + 0.5))
end

--------------------------------------------------------------------------------
-- Describing listings
--------------------------------------------------------------------------------

-- The parts of an item link that make it a different item: its id, quality and
-- level, what a master writ asks for, and what a potion does.
local ITEM_FIELDS = { 1, 2, 3, 7, 8, 9, 10, 11, 12, 21 }

local function toKey(link)
    local data = link and link:match("|H%d:item:([%d:]+)")
    if not data then return nil end

    local fields = {}
    for field in data:gmatch("%d+") do
        fields[#fields + 1] = field
    end
    local parts = {}
    for index, position in ipairs(ITEM_FIELDS) do
        if not fields[position] then return nil end
        parts[index] = fields[position]
    end
    return table.concat(parts, ":")
end

-- Champion ranks continue after level 50, so CP 160 is 210.
local function levelOf(link)
    local championPoints = GetItemLinkRequiredChampionPoints(link)
    if championPoints > 0 then return 50 + championPoints end
    return GetItemLinkRequiredLevel(link)
end

-- The game counts from trash (0), the app from normal (0).
local function qualityOf(link)
    return math.max(0, GetItemLinkFunctionalQuality(link) - 1)
end

local function toRecord(listing)
    return table.concat({
        listing.key,
        listing.quality,
        listing.level,
        listing.amount,
        listing.price,
        listing.seenAt,
        listing.expiresAt,
        listing.seller,
    }, ";")
end

local function timesOf(record)
    local seenAt, expiresAt = record:match(
        "^[^;]*;[^;]*;[^;]*;[^;]*;[^;]*;(%d+);(%d+);")
    return tonumber(seenAt), tonumber(expiresAt)
end

local function plainName(seller)
    return (seller:gsub("|c%x%x%x%x%x%x", ""):gsub("|r", ""):gsub("^@", ""))
end

local function currentLocation()
    local names = {}
    for _, name in ipairs({ GetPlayerActiveSubzoneName(), GetUnitZone("player") }) do
        local text = zo_strformat("<<C:1>>", name)
        if text ~= "" and text ~= names[1] then names[#names + 1] = text end
    end
    return table.concat(names, ", ")
end

--------------------------------------------------------------------------------
-- Keeping the saved listings small
--------------------------------------------------------------------------------

local function dropOldListings()
    local now = GetTimeStamp()
    local total = 0
    local counts = {}
    for guildName, store in pairs(stores) do
        local count = 0
        for id, record in pairs(store.listings) do
            local seenAt, expiresAt = timesOf(record)
            if not seenAt or now - seenAt > KEEP_SECONDS or expiresAt < now then
                store.listings[id] = nil
            else
                count = count + 1
            end
        end
        if count == 0 then
            stores[guildName] = nil
        else
            counts[#counts + 1] = { name = guildName, count = count, seenAt = store.seenAt }
            total = total + count
        end
    end

    table.sort(counts, function(a, b) return a.seenAt < b.seenAt end)
    for _, oldest in ipairs(counts) do
        if total <= MAX_LISTINGS then break end
        stores[oldest.name] = nil
        total = total - oldest.count
    end
end

-- The game writes add-on data to disk now and then. Large files wait for the
-- next loading screen.
local function saveSoon()
    if not hasChanges then return end
    hasChanges = false
    dropOldListings()
    GetAddOnManager():RequestAddOnSavedVariablesPrioritySave(NAME)
end

--------------------------------------------------------------------------------
-- Pointing out bargains
--------------------------------------------------------------------------------

local function loadWatchlist(world)
    local list = ESOPriceCheckerWatchlist and ESOPriceCheckerWatchlist[world] or {}
    for _, item in ipairs(list) do
        for _, id in ipairs(item.ids) do
            watched[id] = watched[id] or {}
            table.insert(watched[id], item)
        end
    end
    return #list
end

local function targetFor(listing)
    local id, extra = listing.key:match("^(%d+):%d+:%d+(.*)$")
    for _, item in ipairs(watched[tonumber(id)] or {}) do
        if item.extra == extra
            and (item.quality == nil or item.quality == listing.quality)
            and (item.level == nil or item.level == listing.level) then
            return item.price
        end
    end
    return nil
end

local function pointOut(bargains)
    if #bargains == 0 then return end
    table.sort(bargains, function(a, b) return a.unitPrice < b.unitPrice end)
    for index = 1, math.min(#bargains, MAX_CHAT_LINES) do
        local bargain = bargains[index]
        say(string.format("%s for %s g each, %d for %s g. Your price is %s g.",
            bargain.link, formatGold(bargain.unitPrice), bargain.amount,
            formatGold(bargain.price), formatGold(bargain.target)))
    end
    if #bargains > MAX_CHAT_LINES then
        say(string.format("%d more at your price.", #bargains - MAX_CHAT_LINES))
    end
    ZO_Alert(UI_ALERT_CATEGORY_ALERT, SOUNDS.OBJECTIVE_DISCOVERED,
        #bargains == 1 and "Found a listing at your price"
        or string.format("Found %d listings at your price", #bargains))
end

--------------------------------------------------------------------------------
-- Reading what the trader shows
--------------------------------------------------------------------------------

-- Returns how many listings on the page were not known before.
local function recordPage()
    local count = GetTradingHouseSearchResultsInfo()
    local _, guildName = GetCurrentTradingHouseGuildDetails()
    if count == 0 or not guildName or guildName == "" then return 0 end

    local now = GetTimeStamp()
    local store = stores[guildName] or { listings = {} }
    stores[guildName] = store
    store.location = currentLocation()
    store.seenAt = now
    hasChanges = true

    local ownName = plainName(GetDisplayName())
    local bargains = {}
    local added = 0
    for index = 1, count do
        local link = GetTradingHouseSearchResultItemLink(index, LINK_STYLE_BRACKETS)
        local _, _, _, amount, seller, timeLeft, price, _, uniqueId =
            GetTradingHouseSearchResultItemInfo(index)
        local key = toKey(link)
        if key and uniqueId and amount > 0 and price > 0 then
            local id = Id64ToString(uniqueId)
            local listing = {
                key = key,
                quality = qualityOf(link),
                level = levelOf(link),
                amount = amount,
                price = price,
                seenAt = now,
                expiresAt = now + math.floor(timeLeft),
                seller = plainName(seller),
            }
            -- The app has no use for what you sell yourself.
            if listing.seller ~= ownName then
                if not store.listings[id] then added = added + 1 end
                local target = targetFor(listing)
                local unitPrice = price / amount
                if target and unitPrice <= target and not announced[id] then
                    announced[id] = true
                    bargains[#bargains + 1] = {
                        link = link,
                        amount = amount,
                        price = price,
                        unitPrice = unitPrice,
                        target = target,
                    }
                end
                store.listings[id] = toRecord(listing)
            end
        end
    end
    pointOut(bargains)
    return added
end

--------------------------------------------------------------------------------
-- Scanning a whole store, one page after the other
--------------------------------------------------------------------------------

local function endScan(message)
    scan = nil
    say(message)
    saveSoon()
end

local function requestPage(current)
    current.requests = current.requests + 1
    current.isWaiting = true
    local request = current.requests
    -- Newest first, so that a second scan can stop at listings it knows.
    ClearAllTradingHouseSearchTerms()
    ExecuteTradingHouseSearch(current.page, TRADING_HOUSE_SORT_EXPIRY_TIME, ZO_SORT_ORDER_DOWN)
    zo_callLater(function()
        if scan == current and current.isWaiting and current.requests == request then
            endScan("The trader did not answer, so the scan stopped.")
        end
    end, PAGE_TIMEOUT_MS)
end

local function schedulePage(current, delay)
    zo_callLater(function()
        if scan == current then requestPage(current) end
    end, math.max(GetTradingHouseCooldownRemaining() + 1000, delay))
end

local function startScan()
    isScanRequested = false
    local _, guildName = GetCurrentTradingHouseGuildDetails()
    if not guildName or guildName == "" then
        say("There is no guild store to scan here.")
        return
    end
    scan = {
        guildName = guildName,
        page = 0,
        startedAt = GetTimeStamp(),
        requests = 0,
        isWaiting = false,
    }
    say(string.format("Scanning %s. Keep the store open.", guildName))
    schedulePage(scan, 0)
end

local function dropUnseenListings(current)
    local store = stores[current.guildName]
    if not store then return end
    for id, record in pairs(store.listings) do
        if (timesOf(record) or 0) < current.startedAt then
            store.listings[id] = nil
        end
    end
    store.scannedAt = current.startedAt
end

local function continueScan(added)
    local current = scan
    local count, page, hasMorePages = GetTradingHouseSearchResultsInfo()
    if not current.isWaiting or page ~= current.page then return end
    current.isWaiting = false

    local store = stores[current.guildName]
    local wasScanned = store and store.scannedAt
        and current.startedAt - store.scannedAt < KEEP_SECONDS
    if count > 0 and hasMorePages then
        if added == 0 and wasScanned then
            endScan("Scan finished. The rest of the store is already known.")
            return
        end
        current.page = page + 1
        if current.page % 10 == 0 then
            say(string.format("Scanned %d pages so far.", current.page))
        end
        schedulePage(current, MIN_PAGE_DELAY_MS)
        return
    end

    dropUnseenListings(current)
    endScan(string.format("Scan finished after %d pages.", page + 1))
end

--------------------------------------------------------------------------------
-- Game events
--------------------------------------------------------------------------------

local function onResponse(_, responseType, result)
    local isSuccess = result == TRADING_HOUSE_RESULT_SUCCESS
    if responseType == TRADING_HOUSE_RESULT_SEARCH_PENDING then
        if isSuccess then
            local added = recordPage()
            if scan then continueScan(added) end
        elseif scan and scan.isWaiting then
            endScan("The trader refused the search, so the scan stopped.")
        end
    elseif responseType == TRADING_HOUSE_RESULT_PURCHASE_PENDING then
        local store = pendingPurchase and stores[pendingPurchase.guildName]
        if isSuccess and store then
            store.listings[pendingPurchase.id] = nil
            hasChanges = true
        end
        pendingPurchase = nil
    end
end

local function onConfirmPurchase(_, index)
    if not index then return end
    local _, guildName = GetCurrentTradingHouseGuildDetails()
    local uniqueId = select(9, GetTradingHouseSearchResultItemInfo(index))
    if guildName and uniqueId then
        pendingPurchase = { guildName = guildName, id = Id64ToString(uniqueId) }
    end
end

local function onOpenStore()
    isStoreOpen = true
    if isScanRequested then startScan() end
end

local function onCloseStore()
    isStoreOpen = false
    if scan then
        endScan("The store was closed, so the scan stopped.")
    else
        saveSoon()
    end
end

local function onCommand(argument)
    local command = argument:lower():match("^%s*(.-)%s*$")
    if command == "scan" then
        if scan then
            say("A scan is already running.")
        elseif isStoreOpen then
            startScan()
        else
            isScanRequested = true
            say("The next guild store you open will be scanned.")
        end
    elseif command == "stop" then
        isScanRequested = false
        if scan then endScan("Scan stopped.") else say("No scan is running.") end
    else
        local count = 0
        for _, store in pairs(stores) do
            for _ in pairs(store.listings) do count = count + 1 end
        end
        say(string.format("%d listings remembered from the last 24 hours.", count))
        say("/epc scan reads the whole store you have open, or the next one you open.")
        say("/epc stop ends the scan.")
        say("Type /reloadui after you change your watchlist in the app.")
    end
end

local function onLoaded(_, addonName)
    if addonName ~= NAME then return end
    EVENT_MANAGER:UnregisterForEvent(NAME, EVENT_ADD_ON_LOADED)

    local data = ESOPriceCheckerData
    if type(data) ~= "table" or data.version ~= DATA_VERSION then
        data = { version = DATA_VERSION }
        ESOPriceCheckerData = data
    end
    local world = GetWorldName()
    data[world] = data[world] or {}
    stores = data[world]
    dropOldListings()
    loadWatchlist(world)

    EVENT_MANAGER:RegisterForEvent(NAME, EVENT_OPEN_TRADING_HOUSE, onOpenStore)
    EVENT_MANAGER:RegisterForEvent(NAME, EVENT_CLOSE_TRADING_HOUSE, onCloseStore)
    EVENT_MANAGER:RegisterForEvent(NAME, EVENT_TRADING_HOUSE_RESPONSE_RECEIVED, onResponse)
    EVENT_MANAGER:RegisterForEvent(NAME, EVENT_TRADING_HOUSE_CONFIRM_ITEM_PURCHASE, onConfirmPurchase)
    SLASH_COMMANDS["/epc"] = onCommand
end

EVENT_MANAGER:RegisterForEvent(NAME, EVENT_ADD_ON_LOADED, onLoaded)
