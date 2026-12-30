import { itemCounts, typicalListing, typicalSale } from '../../shared/pricing';
import { ItemDetail, ItemSummary, MarketEntry } from '../../shared/types';

interface NamedItem {
  name: string;
  searchText: string;
  versions: MarketEntry[];
  listed: number;
}

const activity = (entry: MarketEntry): number => {
  const { listed, sold } = itemCounts(entry);
  return listed + sold;
};

const summarize = (entry: MarketEntry, versionCount: number): ItemSummary => ({
  key: entry.key,
  name: entry.name,
  quality: entry.quality,
  typicalPrice: typicalListing(entry)?.amount ?? null,
  salePrice: typicalSale(entry)?.amount ?? null,
  soldCount: itemCounts(entry).sold,
  versionCount,
});

const normalize = (text: string): string =>
  text.toLowerCase().replace(/[’`]/g, "'").trim();

/** Every price for one server, indexed for lookup by name and by key. */
export class Catalog {
  private readonly byKey = new Map<string, MarketEntry>();

  private readonly byName = new Map<string, NamedItem>();

  private readonly namesById = new Map<number, string>();

  constructor(entries: Iterable<MarketEntry>) {
    for (const entry of entries) {
      this.byKey.set(entry.key, entry);
      this.namesById.set(entry.itemId, entry.name);

      const searchText = normalize(entry.name);
      const item = this.byName.get(searchText);
      if (item) {
        item.versions.push(entry);
        item.listed += activity(entry);
      } else {
        this.byName.set(searchText, {
          name: entry.name,
          searchText,
          versions: [entry],
          listed: activity(entry),
        });
      }
    }
    for (const item of this.byName.values()) {
      item.versions.sort((a, b) => activity(b) - activity(a));
    }
  }

  /** Number of distinct item names. */
  get size(): number {
    return this.byName.size;
  }

  getEntry(key: string): MarketEntry | null {
    return this.byKey.get(key) ?? null;
  }

  getName(itemId: number): string | null {
    return this.namesById.get(itemId) ?? null;
  }

  /** Several items can share a name, such as gear with different traits. */
  getItemIds(name: string): number[] {
    const versions = this.byName.get(normalize(name))?.versions ?? [];
    return [...new Set(versions.map(({ itemId }) => itemId))];
  }

  getItem(name: string): ItemDetail | null {
    const item = this.byName.get(normalize(name));
    return item ? { name: item.name, versions: item.versions } : null;
  }

  /** Every word must match; better matches first, then the busier market. */
  search(query: string, limit = 50): ItemSummary[] {
    const text = normalize(query);
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];

    const rank = ({ searchText }: NamedItem): number => {
      if (searchText === text) return 0;
      if (searchText.startsWith(text)) return 1;
      return searchText.includes(` ${text}`) ? 2 : 3;
    };

    return [...this.byName.values()]
      .filter((item) => words.every((word) => item.searchText.includes(word)))
      .map((item) => ({ item, rank: rank(item) }))
      .sort((a, b) => a.rank - b.rank || b.item.listed - a.item.listed)
      .slice(0, limit)
      .map(({ item }) => summarize(item.versions[0], item.versions.length));
  }

  mostSold(limit = 25): ItemSummary[] {
    return [...this.byKey.values()]
      .filter((entry) => itemCounts(entry).sold > 0)
      .sort((a, b) => itemCounts(b).sold - itemCounts(a).sold)
      .slice(0, limit)
      .map((entry) =>
        summarize(
          entry,
          this.byName.get(normalize(entry.name))?.versions.length ?? 1,
        ),
      );
  }
}
