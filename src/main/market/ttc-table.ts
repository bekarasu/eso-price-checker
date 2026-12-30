import {
  MarketEntry,
  PriceSummary,
  Quality,
  SourcePrices,
} from '../../shared/types';

/** One priced version of an item in TTC's table. */
export interface TtcRecord {
  quality: Quality;
  level: number;
  prices: SourcePrices;
}

export const parseTtcGeneratedAt = (priceLua: string): number | null => {
  const seconds = priceLua.match(/\["TimeStamp"\]\s*=\s*(\d+)/)?.[1];
  return seconds === undefined ? null : Number(seconds) * 1000;
};

/** TTC suggests a price "from X to X plus a quarter", also in its own add-on. */
const SUGGESTED_SPREAD = 1.25;

const toGold = (price: number): number => Math.max(1, Math.round(price));

const toSourcePrices = (fields: Map<string, number>): SourcePrices => {
  const suggestion = fields.get('S');
  const summary = (
    average: number | undefined,
    count: number | undefined,
    suggestedLow: number | undefined,
  ): PriceSummary | null =>
    average === undefined
      ? null
      : {
          count: count ?? 0,
          average: toGold(average),
          // TTC's extremes include joke and mistyped prices.
          low: null,
          high: null,
          suggestedLow:
            suggestedLow === undefined ? null : toGold(suggestedLow),
          suggestedHigh:
            suggestedLow === undefined
              ? null
              : toGold(suggestedLow * SUGGESTED_SPREAD),
        };

  return {
    source: 'ttc',
    listings: summary(fields.get('A'), fields.get('AC'), suggestion),
    sales: summary(fields.get('SA'), fields.get('SAC'), undefined),
  };
};

/** Item names to TTC's own ids. A few names belong to more than one item. */
const parseLookup = (lua: string): Map<string, Set<number>> => {
  const ids = new Map<string, Set<number>>();
  for (const [, name, list] of lua.matchAll(
    /\["((?:[^"\\]|\\.)+)"\]=\{([^{}]*)\}/g,
  )) {
    ids.set(
      name.replace(/\\(.)/g, '$1'),
      new Set([...list.matchAll(/=(\d+)/g)].map(([, id]) => Number(id))),
    );
  }
  return ids;
};

/**
 * The table nests id, quality, level, trait and, for some items, more. Prices
 * sit at the innermost level, so the depth does not matter for reading them.
 */
const parseRecords = (lua: string): Map<number, TtcRecord[]> => {
  const records = new Map<number, TtcRecord[]>();
  const tokens = /\[(-?\d+|"[^"]*")\]=\{|\["(\w+)"\]=(-?[\d.]+)|\}/g;
  tokens.lastIndex = Math.max(0, lua.indexOf('["Data"]={'));

  const path: string[] = [];
  let fields = new Map<string, number>();
  for (let token = tokens.exec(lua); token !== null; token = tokens.exec(lua)) {
    const [, opened, field, value] = token;
    if (opened !== undefined) {
      path.push(opened);
    } else if (field !== undefined) {
      fields.set(field, Number(value));
    } else {
      if (fields.size > 0) {
        const [, id, quality, level] = path.map(Number);
        const record = {
          quality: quality as Quality,
          level,
          prices: toSourcePrices(fields),
        };
        const siblings = records.get(id);
        if (siblings) siblings.push(record);
        else records.set(id, [record]);
        fields = new Map();
      }
      path.pop();
      if (path.length === 0) break;
    }
  }
  return records;
};

/** Tamriel Trade Centre's price table, looked up by item name. */
export class TtcTable {
  private readonly ids: Map<string, Set<number>>;

  private readonly records: Map<number, TtcRecord[]>;

  constructor(lookupLua: string, priceLua: string) {
    this.ids = parseLookup(lookupLua);
    this.records = parseRecords(priceLua);
  }

  find(name: string): TtcRecord[] {
    const ids = [...(this.ids.get(name.toLowerCase()) ?? [])];
    return ids.length === 1 ? this.records.get(ids[0]) ?? [] : [];
  }
}

const isSameVersion = (entry: MarketEntry, record: TtcRecord): boolean =>
  (entry.quality === null || entry.quality === record.quality) &&
  (entry.level === null || entry.level === record.level);

/** The only match, or null if there is none or more than one. */
const findOnly = <T>(items: T[], isMatch: (item: T) => boolean): T | null => {
  const first = items.findIndex(isMatch);
  if (first === -1) return null;
  const hasSecond = items.some((item, index) => index > first && isMatch(item));
  return hasSecond ? null : items[first];
};

/**
 * Pairs ESO-Hub's entries with TTC's. The two number items differently and
 * ESO-Hub leaves out traits, so only pairs that are unambiguous in both
 * directions count. A wrong price would be worse than none.
 */
export const matchTtc = (
  entries: MarketEntry[],
  table: TtcTable,
): Map<string, TtcRecord> => {
  const byName = new Map<string, MarketEntry[]>();
  for (const entry of entries) {
    const namesakes = byName.get(entry.name);
    if (namesakes) namesakes.push(entry);
    else byName.set(entry.name, [entry]);
  }

  const matches = new Map<string, TtcRecord>();
  for (const [name, namesakes] of byName) {
    const records = table.find(name);
    for (const record of records) {
      const entry = findOnly(namesakes, (item) => isSameVersion(item, record));
      if (entry && findOnly(records, (item) => isSameVersion(entry, item))) {
        matches.set(entry.key, record);
      }
    }
  }
  return matches;
};
