import { MarketEntry, PriceSummary, Quality } from '../../shared/types';

export interface PriceFile {
  /** Epoch milliseconds. */
  generatedAt: number;
  prices: Map<string, string>;
}

export const parseGeneratedAt = (lua: string): number => {
  const seconds = lua.match(/\["ts"\]\s*=\s*(\d+)/)?.[1];
  return seconds === undefined ? 0 : Number(seconds) * 1000;
};

/** Reads one of ESO-Hub's `PriceData*.lua` tables without running any Lua. */
export const parsePriceFile = (lua: string): PriceFile => {
  const prices = new Map<string, string>();
  for (const [, key, value] of lua.matchAll(
    /\["(\d+(?::\d+)+)"\]\s*=\s*"([^"]*)"/g,
  )) {
    prices.set(key, value);
  }
  return { generatedAt: parseGeneratedAt(lua), prices };
};

const LOWERCASE_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

/**
 * The game stores some names in lower case, and some as "singular||plural". It
 * tidies both up on display.
 */
const toDisplayName = (raw: string): string => {
  const [singular] = raw.split('||');
  const name = singular.replace(/\^\w*$/, '').replace(/\\(.)/g, '$1');
  if (name !== name.toLowerCase()) return name;

  return name
    .split(' ')
    .map((word, index) =>
      index > 0 && LOWERCASE_WORDS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
};

export const parseItemNames = (lua: string): Map<number, string> => {
  const names = new Map<number, string>();
  for (const [, id, raw] of lua.matchAll(
    /\[(\d+)\]\s*=\s*"((?:[^"\\]|\\.)*)"/g,
  )) {
    names.set(Number(id), toDisplayName(raw));
  }
  return names;
};

const CP_150 = 200;
const CP_160 = 210;

/**
 * The second field of an item link packs quality and gear level together. The
 * game does not document it; these ranges were derived by matching ESO-Hub's
 * listings to the same items in Tamriel Trade Centre's table, which stores
 * quality separately. Anything not listed here stays unlabelled.
 */
const describeSubtype = (
  subtype: number,
): { quality: Quality | null; level: number | null } => {
  const ranges: [first: number, level: number | null][] = [
    [2, null],
    [20, null],
    [25, null],
    [30, null],
    [308, CP_150],
    [366, CP_160],
  ];
  for (const [first, level] of ranges) {
    if (subtype >= first && subtype <= first + 4) {
      return { quality: (subtype - first) as Quality, level };
    }
  }

  const dropped: Record<number, Quality> = {
    358: 1,
    359: 1,
    362: 2,
    363: 3,
    364: 4,
  };
  if (subtype in dropped) {
    return { quality: dropped[subtype], level: CP_160 };
  }
  return { quality: subtype === 124 ? 4 : null, level: null };
};

const toSummary = (
  fields: Map<string, number>,
  prefix: '' | 'sl',
): PriceSummary | null => {
  const count = fields.get(`${prefix}tl`);
  const low = fields.get(`${prefix}l`);
  const average = fields.get(`${prefix}a`);
  const high = fields.get(`${prefix}m`);
  if (
    count === undefined ||
    low === undefined ||
    average === undefined ||
    high === undefined
  ) {
    return null;
  }
  return {
    count,
    low,
    average,
    high,
    suggestedLow: fields.get(`${prefix}sl`) ?? null,
    suggestedHigh: fields.get(`${prefix}sm`) ?? null,
  };
};

/** What an item link says about the item, without any price data. */
export const describeKey = (
  key: string,
): Pick<MarketEntry, 'itemId' | 'quality' | 'level'> => {
  const [itemId, subtype, level] = key.split(':').map(Number);
  const described = describeSubtype(subtype);
  return {
    itemId,
    quality: described.quality,
    // Level 1 is what every material, recipe and furnishing reports.
    level: described.level ?? (level > 1 && level < 50 ? level : null),
  };
};

export const toMarketEntry = (
  key: string,
  value: string,
  names: Map<number, string>,
): MarketEntry => {
  const { itemId, quality, level } = describeKey(key);
  const fields = new Map<string, number>();
  for (const [, field, amount] of value.matchAll(/(\w+):(\d+)/g)) {
    fields.set(field, Number(amount));
  }

  return {
    key,
    itemId,
    name: names.get(itemId) ?? `Item ${itemId}`,
    quality,
    level,
    prices: [
      {
        source: 'eso-hub',
        listings: toSummary(fields, ''),
        sales: toSummary(fields, 'sl'),
      },
    ],
  };
};
