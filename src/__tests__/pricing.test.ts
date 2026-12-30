import {
  compareToTarget,
  itemCounts,
  lowestPrice,
  parseGold,
  typicalListing,
  typicalPrice,
  typicalSale,
} from '../shared/pricing';
import { MarketEntry, PriceSummary, SourcePrices } from '../shared/types';

const summary = (change: Partial<PriceSummary> = {}): PriceSummary => ({
  count: 100,
  low: 6000,
  average: 7854,
  high: 10000,
  suggestedLow: 7590,
  suggestedHigh: 7750,
  ...change,
});

const esoHub = (change: Partial<SourcePrices> = {}): SourcePrices => ({
  source: 'eso-hub',
  listings: summary(),
  sales: null,
  ...change,
});

const ttc = (change: Partial<PriceSummary> = {}): SourcePrices => ({
  source: 'ttc',
  listings: summary({
    low: null,
    high: null,
    average: 8125,
    suggestedLow: 6400,
    suggestedHigh: 8000,
    ...change,
  }),
  sales: null,
});

const entry = (...prices: SourcePrices[]): MarketEntry => ({
  key: '54177:34:1:0:0:0:0:0:0:0',
  itemId: 54177,
  name: 'Dreugh Wax',
  quality: 4,
  level: null,
  prices,
});

const unsuggested = { suggestedLow: null, suggestedHigh: null };

describe('parseGold', () => {
  it.each([
    ['7500', 7500],
    ['7,500', 7500],
    ['7.500', 7500],
    ['1,250,000', 1250000],
    ['7.5k', 7500],
    ['7,5k', 7500],
    ['1.2m', 1200000],
    [' 7 500 g ', 7500],
  ])('reads %p', (input, expected) => {
    expect(parseGold(input)).toBe(expected);
  });

  it.each(['', '0', '-5', 'abc', '7..5', '1.2.3k', 'k'])(
    'rejects %p',
    (input) => {
      expect(parseGold(input)).toBeNull();
    },
  );
});

describe('typical prices', () => {
  it('uses the middle of the suggested range', () => {
    expect(typicalListing(entry(esoHub()))).toEqual({
      amount: 7670,
      source: 'eso-hub',
    });
  });

  it('follows the leading source', () => {
    expect(typicalListing(entry(ttc(), esoHub()))?.amount).toBe(7200);
    expect(typicalListing(entry(esoHub(), ttc()))?.amount).toBe(7670);
  });

  it('falls back to the other source’s suggestion', () => {
    expect(typicalListing(entry(ttc(unsuggested), esoHub()))).toEqual({
      amount: 7670,
      source: 'eso-hub',
    });
  });

  it('trusts ESO-Hub’s average over TTC’s', () => {
    const plain = esoHub({ listings: summary(unsuggested) });
    expect(typicalListing(entry(ttc(unsuggested), plain))?.amount).toBe(7854);
  });

  it('expects the sale price when nothing is listed', () => {
    const sold = esoHub({
      listings: null,
      sales: summary({ ...unsuggested, average: 7100 }),
    });
    expect(typicalListing(entry(sold))).toBeNull();
    expect(typicalSale(entry(sold))?.amount).toBe(7100);
    expect(typicalPrice(entry(sold))).toBe(7100);
  });
});

describe('compareToTarget', () => {
  it.each([
    [7670, 'met'],
    [7669, 'seen'],
    [6000, 'seen'],
    [5999, 'above'],
  ])('puts a target of %p at %p', (target, expected) => {
    expect(compareToTarget(entry(esoHub()), target)).toBe(expected);
  });

  it('counts the lowest sale as an offer too', () => {
    const withSales = entry(esoHub({ sales: summary({ low: 5900 }) }));
    expect(lowestPrice(withSales)).toBe(5900);
    expect(compareToTarget(withSales, 5900)).toBe('seen');
  });

  it('does not judge an item without prices', () => {
    expect(compareToTarget(null, 7000)).toBe('unknown');
  });
});

describe('itemCounts', () => {
  it('counts by ESO-Hub, whichever source leads', () => {
    const both = entry(ttc({ count: 5 }), esoHub());
    expect(itemCounts(both)).toEqual({ listed: 100, sold: 0 });
  });
});
