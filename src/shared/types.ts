/** PC megaservers. ESO-Hub does not collect console prices. */
export type Server = 'eu' | 'na';

/** 0 normal, 1 fine, 2 superior, 3 epic, 4 legendary. */
export type Quality = 0 | 1 | 2 | 3 | 4;

export type PriceSource = 'eso-hub' | 'ttc';

export interface PriceSummary {
  /** Number of items, so a stack of 200 counts as 200. */
  count: number;
  average: number;
  /** Null when the source does not weed out joke and mistyped prices. */
  low: number | null;
  high: number | null;
  /** Only published for items that trade often enough. */
  suggestedLow: number | null;
  suggestedHigh: number | null;
}

export interface SourcePrices {
  source: PriceSource;
  listings: PriceSummary | null;
  sales: PriceSummary | null;
}

/** One tradeable version of an item: same name, but its own quality and level. */
export interface MarketEntry {
  /** Reduced item link ("54177:34:1:0:..."), the id ESO-Hub uses. */
  key: string;
  itemId: number;
  name: string;
  quality: Quality | null;
  /** Champion ranks continue after level 50, so CP 160 is 210. */
  level: number | null;
  /** The source to trust first comes first. */
  prices: SourcePrices[];
}

export interface ItemSummary {
  key: string;
  name: string;
  quality: Quality | null;
  typicalPrice: number | null;
  salePrice: number | null;
  soldCount: number;
  versionCount: number;
}

export interface ItemDetail {
  name: string;
  /** Most listed version first. */
  versions: MarketEntry[];
}

export interface SourceStatus {
  source: PriceSource;
  /** When the source generated its prices, in epoch milliseconds. */
  pricesFrom: number;
  /** Read from the ESO-Hub desktop client's folder instead of downloaded. */
  isLocal: boolean;
}

export interface MarketStatus {
  server: Server;
  phase: 'loading' | 'ready' | 'unavailable';
  refreshing: boolean;
  /** Changes whenever the prices do. Null while there are none. */
  revision: string | null;
  /** The source to trust first comes first. */
  sources: SourceStatus[];
  itemCount: number;
  error: string | null;
}

/** What TTC's advanced search can ask for. Null leaves a filter out. */
export interface SearchFilters {
  /** Empty for any item. */
  name: string;
  /** TTC finds parts of names. True keeps only items with this very name. */
  exactName: boolean;
  /** TTC's ids from the main category down. Empty for every category. */
  category: number[];
  trait: number | null;
  quality: Quality | null;
  /** Champion ranks continue after level 50, so CP 160 is 210. */
  levelMin: number | null;
  levelMax: number | null;
  /** Size of the stack. */
  amountMin: number | null;
  amountMax: number | null;
  /** Writ vouchers that a master writ pays. */
  voucherMin: number | null;
  voucherMax: number | null;
  /** For one item. The highest price is the target of the watched item. */
  priceMin: number | null;
  /** How long ago TTC saw the listing at most, in minutes. */
  seenWithin: number | null;
}

/** One version of an item, or an advanced search. */
export interface WatchedItem {
  key: string;
  name: string;
  target: number;
  /** Only searches have these. */
  filters?: SearchFilters;
}

/** Where a listing was found: on TTC, or by the add-on in the user's game. */
export type ListingOrigin = 'ttc' | 'scan';

/** One offer in a guild store. */
export interface Listing {
  origin: ListingOrigin;
  itemName: string;
  unitPrice: number;
  amount: number;
  totalPrice: number;
  location: string | null;
  guildName: string | null;
  playerID: string | null;
  /** In TTC's words, like "5 minutes ago". Null for scans. */
  lastSeen: string | null;
  /** Epoch milliseconds. Null on TTC, which does not tell the time. */
  seenAt: number | null;
}

/** `no-game` when this PC has no Elder Scrolls Online folder. */
export type AddonState = 'no-game' | 'missing' | 'outdated' | 'installed';

/** What the game add-on contributes. */
export interface ScanStatus {
  addon: AddonState;
  /** Listings seen in the last 24 hours on the selected server. */
  listingCount: number;
  /** Epoch milliseconds. */
  lastSeenAt: number | null;
}

export interface CheckStatus {
  isRunning: boolean;
  /** Name of the item that is being looked up. */
  checking: string | null;
  /** Epoch milliseconds. Null while checking, or with nothing to check. */
  nextCheckAt: number | null;
  problem: 'captcha' | 'failed' | 'browser' | null;
}

export interface WatchlistRow extends WatchedItem {
  /** Null when the current price data does not contain the item. */
  entry: MarketEntry | null;
  /** At or under the target, cheapest first. Null while no source found any. */
  listings: Listing[] | null;
  /** When TTC was read for this target. */
  checkedAt: number | null;
}

/** What the preload script exposes to the renderer as `window.prices`. */
export interface PricesApi {
  getStatus(): Promise<MarketStatus>;
  setServer(server: Server): Promise<MarketStatus>;
  refresh(): Promise<void>;
  search(query: string): Promise<ItemSummary[]>;
  getItem(name: string): Promise<ItemDetail | null>;
  getMostSold(): Promise<ItemSummary[]>;
  getWatchlist(): Promise<WatchlistRow[]>;
  watch(key: string, target: number): Promise<WatchlistRow[]>;
  /** Adds a search, in place of the one it was changed from if there is one. */
  watchSearch(
    filters: SearchFilters,
    target: number,
    replacedKey: string | null,
  ): Promise<WatchlistRow[]>;
  unwatch(key: string): Promise<WatchlistRow[]>;
  openListings(site: PriceSource, key: string): Promise<void>;
  /** Opens a search on TTC, whether it is watched or not. */
  openSearch(filters: SearchFilters, target: number | null): Promise<void>;
  getCheckStatus(): Promise<CheckStatus>;
  startChecking(): Promise<void>;
  stopChecking(): Promise<void>;
  checkNow(): Promise<void>;
  /** Opens the search that TTC wants a person to confirm. */
  openBlockedSearch(): Promise<void>;
  getScanStatus(): Promise<ScanStatus>;
  /** Copies the add-on into the game's folder, or updates it there. */
  installAddon(): Promise<void>;
  onStatus(listener: (status: MarketStatus) => void): () => void;
  onCheckStatus(listener: (status: CheckStatus) => void): () => void;
  onScanStatus(listener: (status: ScanStatus) => void): () => void;
  onWatchlist(listener: (rows: WatchlistRow[]) => void): () => void;
  /** Fired when the user clicks a price notification. */
  onShowItem(listener: (item: WatchedItem) => void): () => void;
}
