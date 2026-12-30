import { itemFilters } from '../../shared/search-filters';
import { Listing } from '../../shared/types';
import { ttcSearchUrl } from '../listing-links';
import Crawler from '../PriceChecker/ttc-crawler';
import { ListingQuery, ListingSession } from './listing-source';

/** Tamriel Trade Centre's search, read with a browser. */
export class TtcListings implements ListingSession {
  readonly origin = 'ttc';

  constructor(
    private readonly crawler: Pick<
      Crawler,
      'init' | 'close' | 'getPriceData'
    > = new Crawler(),
  ) {}

  open(): Promise<void> {
    return this.crawler.init();
  }

  close(): Promise<void> {
    return this.crawler.close();
  }

  async find(query: ListingQuery): Promise<Listing[]> {
    const { server, maxUnitPrice } = query;
    const filters = query.filters ?? itemFilters(query);
    const found = await this.crawler.getPriceData(
      ttcSearchUrl(server, filters, maxUnitPrice),
    );
    return found
      .filter(
        // TTC matches parts of names too: "Kuta" also finds "Rekuta".
        ({ itemName, unitPrice }) =>
          (!filters.exactName ||
            itemName.toLowerCase() === filters.name.toLowerCase()) &&
          unitPrice <= maxUnitPrice,
      )
      .map((listing) => ({ ...listing, origin: this.origin, seenAt: null }));
  }
}
