import { MarketEntry, PriceSource, PriceSummary, SourcePrices } from './types';

export interface Quote {
  amount: number;
  source: PriceSource;
}

const firstQuote = (
  prices: SourcePrices[],
  read: (prices: SourcePrices) => number | null | undefined,
): Quote | null => {
  for (const item of prices) {
    const amount = read(item);
    if (amount !== null && amount !== undefined) {
      return { amount, source: item.source };
    }
  }
  return null;
};

/**
 * The middle of the suggested range. Sources place the ends differently, but
 * their middles agree: within 1% overall on the same day.
 */
const suggested = (summary: PriceSummary | null): number | null =>
  summary && summary.suggestedLow !== null && summary.suggestedHigh !== null
    ? Math.round((summary.suggestedLow + summary.suggestedHigh) / 2)
    : null;

export const typicalSale = ({ prices }: MarketEntry): Quote | null =>
  firstQuote(prices, ({ sales }) => suggested(sales) ?? sales?.average);

/**
 * What a listing usually asks. A plain average is the last resort, and then
 * preferably ESO-Hub's: TTC's still contains joke and mistyped prices.
 */
export const typicalListing = ({ prices }: MarketEntry): Quote | null =>
  firstQuote(prices, ({ listings }) => suggested(listings)) ??
  firstQuote(
    prices.filter(({ source }) => source === 'eso-hub'),
    ({ listings }) => listings?.average,
  ) ??
  firstQuote(prices, ({ listings }) => listings?.average);

/** What a buyer should expect to pay. */
export const typicalPrice = (entry: MarketEntry): number | null =>
  (typicalListing(entry) ?? typicalSale(entry))?.amount ?? null;

/**
 * How many were listed and sold. Always ESO-Hub's count, because it covers every
 * entry: mixing it with TTC's would make versions and items incomparable.
 */
export const itemCounts = ({ prices }: MarketEntry) => {
  const esoHub = prices.find(({ source }) => source === 'eso-hub');
  return {
    listed: esoHub?.listings?.count ?? 0,
    sold: esoHub?.sales?.count ?? 0,
  };
};

/** The least anyone asked or paid. */
export const lowestPrice = ({ prices }: MarketEntry): number | null => {
  const lows = prices
    .flatMap(({ listings, sales }) => [listings?.low, sales?.low])
    .filter((low): low is number => typeof low === 'number');
  return lows.length > 0 ? Math.min(...lows) : null;
};

/**
 * - `met`: the typical price is at or under the target
 * - `seen`: it has been offered that low, but usually costs more
 * - `above`: nobody has offered it that low
 */
export type TargetState = 'met' | 'seen' | 'above' | 'unknown';

export const compareToTarget = (
  entry: MarketEntry | null,
  target: number,
): TargetState => {
  const typical = entry && typicalPrice(entry);
  const lowest = entry && lowestPrice(entry);
  if (typical === null) return 'unknown';
  if (typical <= target) return 'met';
  return lowest !== null && lowest <= target ? 'seen' : 'above';
};

const SUFFIXES: Record<string, number> = { '': 1, k: 1e3, m: 1e6 };

/** Reads prices the way players type them: "7500", "7,500", "7.500", "7.5k". */
export const parseGold = (input: string): number | null => {
  const text = input.trim().toLowerCase().replace(/\s/g, '').replace(/g$/, '');
  const match = text.match(/^([\d.,]+)([km]?)$/);
  if (!match) return null;

  const [, digits, suffix] = match;
  const isGrouped = /^\d{1,3}([.,]\d{3})+$/.test(digits) && suffix === '';
  const value = isGrouped
    ? Number(digits.replace(/[.,]/g, ''))
    : Number(digits.replace(',', '.'));

  const gold = Math.round(value * SUFFIXES[suffix]);
  return Number.isSafeInteger(gold) && gold > 0 ? gold : null;
};

const goldFormat = new Intl.NumberFormat('en-US');

export const formatGold = (gold: number): string => goldFormat.format(gold);
