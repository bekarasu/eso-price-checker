# ESO Price Checker

Finds bargains at guild traders in The Elder Scrolls Online, on PC-EU and PC-NA. Set the most you would pay for an item. Every five minutes the app looks it up on [Tamriel Trade Centre](https://eu.tamrieltradecentre.com) (TTC), and you get a notification as soon as someone lists it for that or less, with the location, guild and seller.

A small game add-on finds bargains too, at the traders you visit yourself. It does not need TTC, so it keeps working if TTC is down, asks for a captcha or closes.

## How the price check works

- Each watched item is searched on TTC with your price as the highest unit price, newest listings first. Gear is searched by quality and level too.
- The app waits five seconds between two TTC pages. The interval and the pause are in `src/main/PriceChecker/config.ts`.
- You are told about a listing once, also after a restart. Everything found stays on the item's page.
- TTC gets its listings from players who visit the traders, so a listing can be sold before you get there. "Last seen" tells you how old the sighting is.
- **Stop** in the sidebar pauses the check until you press **Start** again.

ESO-Hub has current listings too, but its site turns away automated browsers, so the app cannot check it for you. **Newest on ESO-Hub** on an item page opens its search in your own browser instead.

### Advanced search

**Advanced search** in the sidebar watches everything that fits a set of TTC's own filters, not just one item: part of a name, category, trait, quality, level or CP, stack size, writ vouchers, price and how recently it was seen. Item pages open it with that item filled in, for example to watch a single trait.

- The filters are sent to TTC with the search, so the check only reads pages that matter. **Open on TTC** shows the same search in your browser.
- TTC finds parts of names. Tick **Only this exact name** to leave out namesakes.
- At most 100 listings are read per search, newest first. Narrow a broad search down so that it does not miss any.
- Your own scans are not used for advanced searches, because the add-on does not record traits or categories.

### When TTC asks for a captcha

A captcha is there to keep programs out, so the app does not try to solve it. It stops and tells you. Press **Open TTC**, confirm in your browser that you are human, then press **Start**.

## The game add-on

Press **Install add-on** in the sidebar, then type `/reloadui` in the game. The app copies the add-on to `Documents\Elder Scrolls Online\live\AddOns\ESOPriceChecker`.

- Whenever you search at a guild trader, the add-on points out listings at your price in the chat right away. It also remembers everything on the page for the app.
- The app shows those listings next to the ones from TTC, marked "Your scan", and sends a notification for new ones that you saw in the last hour. Scans are kept for a day.
- `/epc scan` reads the whole store you have open, or the next one you open. It takes at least five seconds a page. A second scan within a day stops where nothing is new.
- After you change your watchlist in the app, type `/reloadui`, so that the add-on knows your new prices.

The app learns about scans when the game saves add-on data. According to ESO's patch notes that happens now and then while you play, but files over 50 KB wait for the next loading screen.

The add-on only sees traders you open yourself. It never travels, buys or sells, and it does not send anything over the internet.

## Where the market prices come from

Besides live listings, item pages show what an item usually costs, so that you can choose a sensible price. These summaries are files made for add-ons. They are updated daily or weekly and never trigger a notification.

| Data                            | Source                                                                                                 | Updated           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| Listing and sale prices         | [ESO-Hub Trading](https://www.esoui.com/downloads/info4095-ESO-HubTrading.html), downloaded from ESOUI | Weekly            |
| The same, but more recent       | The `LibEsoHubPrices` add-on folder, if you run ESO-Hub's own desktop client                           | Daily             |
| A second opinion on most prices | [Tamriel Trade Centre](https://eu.tamrieltradecentre.com)'s price table, the file its own add-on uses  | Daily             |
| Item names                      | [LibMultilingualName](https://www.esoui.com/downloads/info2666-LibMultilingualName.html), from ESOUI   | With game patches |

The five-minute check needs TTC, but these summaries do not: if TTC's table cannot be downloaded, they come from ESO-Hub alone.

An item page shows both sources. The headline price comes from TTC, because its table is newer than ESO-Hub's weekly package. If you run ESO-Hub's client, its daily prices come first instead. Whichever is first steps back once it is clearly older than the other.

The app looks for newer prices when it starts and every 30 minutes after that. Downloads are cached, so it also works offline.

Good to know:

- Console prices are not included.
- ESO-Hub's data leaves out traits, so gear that differs only by trait shows up as separate versions with the same label.
- A TTC price only appears when it certainly belongs to the same item, quality and level. That covers nearly everything that is traded in bulk, but little gear, because TTC lists each trait separately.
- "Usually listed at" is the middle of the suggested price range. The two sites choose the ends of that range differently, but the middles agree closely.

ESO-Hub's price data is © Pathfinder Media GmbH under [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/). TTC's price data belongs to Tamriel Trade Centre. The app downloads both for you and does not redistribute them. This project is not affiliated with ESO-Hub, Tamriel Trade Centre or ZeniMax Media.

## Development

```shell
npm install
npm start
```

| Command           | What it does                               |
| ----------------- | ------------------------------------------ |
| `npm test`        | Runs the tests (after `npm run build`)     |
| `npm run lint`    | Checks the code style                      |
| `npm run package` | Builds an installer for the local platform |

How the code is laid out:

- `src/shared`: types and pricing rules used by both processes. TTC's filter ids are in `search-filters.ts` and `ttc-categories.ts`.
- `src/main/market`: downloading, parsing and searching prices. `CombinedProvider` joins the sources, so that is the place to add another.
- `src/main/PriceChecker`: the five-minute check, and the crawler that reads TTC's pages with Puppeteer. If TTC changes its result page, update the selectors in `ttc-crawler.ts`.
- `src/main/listings`: where listings come from. `ListingBoard` joins what the sources find and reports each listing once. To check another site, write a `ListingSession` like `TtcListings` and pass it to `PriceChecker` in `main.ts`.
- `src/main/scans`: installs the game add-on and reads what it saved
- `src/main/watchlist`: watched items and notifications
- `assets/addon`: the game add-on, in Lua. Raise `AddOnVersion` in its manifest when you change it, so that the app offers the update.
- `src/renderer`: the interface
