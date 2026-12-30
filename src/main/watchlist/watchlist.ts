import { searchKey, searchName } from '../../shared/search-filters';
import { MarketEntry, SearchFilters, WatchedItem } from '../../shared/types';
import { MarketService } from '../market/market-service';
import { SettingsStore } from '../settings-store';

/** The watched items of whichever server is selected. */
export class Watchlist {
  constructor(
    private readonly store: SettingsStore,
    private readonly market: MarketService,
  ) {}

  getItems(): (WatchedItem & { entry: MarketEntry | null })[] {
    const catalog = this.market.getCatalog();
    return this.items.map(({ key, name, target, filters }) => ({
      key,
      name,
      target,
      filters,
      entry: catalog.getEntry(key),
    }));
  }

  /** Adds the item, or changes the target if it is already watched. */
  async watch(key: string, target: number): Promise<void> {
    const existing = this.items.find((item) => item.key === key);
    const name = this.market.getCatalog().getEntry(key)?.name ?? existing?.name;
    if (name === undefined) throw new Error(`Unknown item: ${key}`);

    const watched: WatchedItem = { key, name, target };
    await this.save(
      existing
        ? this.items.map((item) => (item.key === key ? watched : item))
        : [...this.items, watched],
    );
  }

  /**
   * Adds the search, or changes the target if it is already watched. A search
   * that was changed takes the place of the earlier one.
   */
  async watchSearch(
    filters: SearchFilters,
    target: number,
    replacedKey: string | null,
  ): Promise<void> {
    const key = searchKey(filters);
    const watched: WatchedItem = {
      key,
      name: searchName(filters),
      target,
      filters,
    };
    const placeOf = this.items.some((item) => item.key === replacedKey)
      ? replacedKey
      : key;
    const items = this.items.filter(
      (item) => item.key !== key || item.key === placeOf,
    );
    await this.save(
      items.some((item) => item.key === placeOf)
        ? items.map((item) => (item.key === placeOf ? watched : item))
        : [...items, watched],
    );
  }

  async unwatch(key: string): Promise<void> {
    await this.save(this.items.filter((item) => item.key !== key));
  }

  private get items(): WatchedItem[] {
    return this.store.get().watchlists[this.market.getStatus().server];
  }

  private async save(items: WatchedItem[]): Promise<void> {
    const { server } = this.market.getStatus();
    await this.store.update({
      watchlists: { ...this.store.get().watchlists, [server]: items },
    });
  }
}
