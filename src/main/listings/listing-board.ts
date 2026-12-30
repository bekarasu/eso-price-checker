import { EventEmitter } from 'events';
import {
  Listing,
  ListingOrigin,
  Server,
  WatchlistRow,
} from '../../shared/types';
import { scanAlertAge, scanLifetime } from '../PriceChecker/config';
import { devLog } from '../util';
import { Watchlist } from '../watchlist/watchlist';
import { ListingSource, toQuery, WatchedEntry } from './listing-source';
import { identify, ReportedListings } from './reported-listings';

interface Result {
  target: number;
  /** Null when the source could not be read. */
  listings: Listing[] | null;
  checkedAt: number;
}

export interface FoundListings {
  item: WatchedEntry;
  /** Cheapest first, without the ones that were reported before. */
  listings: Listing[];
}

/** Listings on TTC carry no exact time, but are only read while they exist. */
const isYoungerThan = ({ seenAt }: Listing, age: number): boolean =>
  seenAt === null || Date.now() - seenAt < age;

const byUnitPrice = (a: Listing, b: Listing): number =>
  a.unitPrice - b.unitPrice;

/** A listing that several sources know is shown once. */
const merge = (...results: (Result | null)[]): Listing[] => {
  const merged = new Map<string, Listing>();
  results
    .flatMap((result) => result?.listings ?? [])
    .filter((listing) => isYoungerThan(listing, scanLifetime))
    .forEach((listing) => {
      const id = identify(listing);
      if (!merged.has(id)) merged.set(id, listing);
    });
  return [...merged.values()].sort(byUnitPrice);
};

/**
 * Collects what every source found for the watched items, and reports each new
 * listing once, no matter how many sources see it.
 *
 * Events: `results`, `found` (FoundListings).
 */
export class ListingBoard extends EventEmitter {
  private readonly results: Record<ListingOrigin, Map<string, Result>> = {
    scan: new Map(),
    ttc: new Map(),
  };

  constructor(
    private readonly watchlist: Watchlist,
    private readonly getServer: () => Server,
    private readonly reported: Pick<ReportedListings, 'takeNew'>,
  ) {
    super();
  }

  /** Listings for an item that was dropped or changed meanwhile are ignored. */
  put(
    origin: ListingOrigin,
    server: Server,
    item: WatchedEntry,
    listings: Listing[] | null,
  ): void {
    if (server !== this.getServer() || !this.isWatched(item)) return;

    const id = `${server}:${item.key}`;
    this.results[origin].set(id, {
      target: item.target,
      listings,
      checkedAt: Date.now(),
    });
    this.emit('results');

    const fresh = this.reported.takeNew(
      id,
      (listings ?? []).filter((listing) =>
        isYoungerThan(listing, scanAlertAge),
      ),
    );
    if (fresh.length > 0) {
      const found: FoundListings = { item, listings: fresh.sort(byUnitPrice) };
      this.emit('found', found);
    }
  }

  /** Looks up every watched item in a source that answers at once. */
  async lookUpAll(source: ListingSource): Promise<void> {
    const server = this.getServer();
    await Promise.all(
      this.watchlist.getItems().map(async (item) => {
        try {
          const listings = await source.find(toQuery(item, server));
          this.put(source.origin, server, item, listings);
        } catch (error) {
          devLog(`Looking up ${item.name} failed: ${error}`);
        }
      }),
    );
  }

  /** The watchlist, each item with the listings found for its target. */
  getRows(): WatchlistRow[] {
    return this.watchlist.getItems().map((item) => {
      const scanned = this.resultOf('scan', item);
      const onTtc = this.resultOf('ttc', item);
      const listings = merge(scanned, onTtc);
      return {
        ...item,
        listings: onTtc?.listings || listings.length > 0 ? listings : null,
        checkedAt: onTtc?.listings ? onTtc.checkedAt : null,
      };
    });
  }

  private isWatched({ key, target }: WatchedEntry): boolean {
    return this.watchlist
      .getItems()
      .some((item) => item.key === key && item.target === target);
  }

  /** Results for an earlier target do not count. */
  private resultOf(origin: ListingOrigin, item: WatchedEntry): Result | null {
    const result = this.results[origin].get(`${this.getServer()}:${item.key}`);
    return result?.target === item.target ? result : null;
  }
}
