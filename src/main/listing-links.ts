import { itemFilters } from '../shared/search-filters';
import {
  MarketEntry,
  PriceSource,
  SearchFilters,
  Server,
} from '../shared/types';

/** TTC's search, newest listings first, in the form its own add-on links to. */
export const ttcSearchUrl = (
  server: Server,
  filters: SearchFilters,
  maxUnitPrice: number | null,
): string => {
  const region = server === 'na' ? 'us' : 'eu';
  const url = new URL(
    `https://${region}.tamrieltradecentre.com/pc/Trade/SearchResult`,
  );
  const set = (field: string, value: string | number | null) => {
    if (value !== null) url.searchParams.set(field, String(value));
  };
  set('ItemNamePattern', filters.name || null);
  filters.category.forEach((id, depth) =>
    set(`ItemCategory${depth + 1}ID`, id),
  );
  set('ItemTraitID', filters.trait);
  set('ItemQualityID', filters.quality);
  set('LevelMin', filters.levelMin);
  set('LevelMax', filters.levelMax);
  set('MasterWritVoucherMin', filters.voucherMin);
  set('MasterWritVoucherMax', filters.voucherMax);
  set('AmountMin', filters.amountMin);
  set('AmountMax', filters.amountMax);
  set('PriceMin', filters.priceMin);
  set('PriceMax', maxUnitPrice);
  set('Ago', filters.seenWithin);
  set('SortBy', 'LastSeen');
  set('Order', 'desc');
  return url.href;
};

/** ESO-Hub's search, newest listings first. */
const esoHubSearchUrl = (server: Server, name: string): string => {
  const url = new URL('https://eso-hub.com/en/trading');
  url.searchParams.set('query', name);
  url.searchParams.set('sort', 'last_seen_at');
  url.searchParams.set('sortdir', 'desc');
  url.searchParams.set('server', server.toUpperCase());
  return url.href;
};

/** Pages that list who is selling an item, opened in the user's own browser. */
export const listingUrl = (
  site: PriceSource,
  server: Server,
  entry: MarketEntry,
  maxUnitPrice: number | null,
): string =>
  site === 'eso-hub'
    ? esoHubSearchUrl(server, entry.name)
    : ttcSearchUrl(server, itemFilters(entry), maxUnitPrice);
