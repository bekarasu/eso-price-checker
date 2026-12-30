import {
  Listing,
  ListingOrigin,
  MarketEntry,
  Quality,
  SearchFilters,
  Server,
  WatchedItem,
} from '../../shared/types';
import { describeKey } from '../market/eso-hub-parsers';

export type WatchedEntry = WatchedItem & { entry: MarketEntry | null };

export interface ListingQuery {
  server: Server;
  key: string;
  name: string;
  /** Null when the version of the item is not known. */
  quality: Quality | null;
  level: number | null;
  maxUnitPrice: number;
  /** Only for advanced searches, which look for more than one item. */
  filters?: SearchFilters;
}

/** Something that knows what is for sale in guild stores. */
export interface ListingSource {
  readonly origin: ListingOrigin;
  /**
   * Listings of exactly this item, or of everything that fits the filters, at or
   * under the price and in any order.
   */
  find(query: ListingQuery): Promise<Listing[]>;
}

/** A source that has to be opened before use, such as a website. */
export interface ListingSession extends ListingSource {
  open(): Promise<void>;
  close(): Promise<void>;
}

export const toQuery = (
  { key, name, target, entry, filters }: WatchedEntry,
  server: Server,
): ListingQuery => {
  const query = { server, key, name, maxUnitPrice: target };
  if (filters) return { ...query, quality: null, level: null, filters };
  const { quality, level } = entry ?? describeKey(key);
  return { ...query, quality, level };
};
