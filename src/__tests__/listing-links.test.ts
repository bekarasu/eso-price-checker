import { listingUrl, ttcSearchUrl } from '../main/listing-links';
import { toMarketEntry } from '../main/market/eso-hub-parsers';
import { NO_FILTERS } from '../shared/search-filters';

const NAME = "Crafting Motif 130: Exile's Revenge Helmets";
const entry = toMarketEntry('1:5:1:0', '', new Map([[1, NAME]]));

describe('listingUrl', () => {
  it('opens the newest listings on ESO-Hub', () => {
    const url = new URL(listingUrl('eso-hub', 'eu', entry, 5000));
    expect(url.origin + url.pathname).toBe('https://eso-hub.com/en/trading');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      query: NAME,
      sort: 'last_seen_at',
      sortdir: 'desc',
      server: 'EU',
    });
  });

  it('opens the newest listings at the target on TTC', () => {
    const url = new URL(listingUrl('ttc', 'na', entry, 5000));
    expect(url.host).toBe('us.tamrieltradecentre.com');
    expect(url.searchParams.get('ItemNamePattern')).toBe(NAME);
    expect(url.searchParams.get('PriceMax')).toBe('5000');
    expect(url.searchParams.get('SortBy')).toBe('LastSeen');
  });
});

describe('ttcSearchUrl', () => {
  const paramsOf = (...args: Parameters<typeof ttcSearchUrl>) =>
    Object.fromEntries(new URL(ttcSearchUrl(...args)).searchParams);

  it('sends every filter under the name that TTC uses', () => {
    const filters = {
      name: 'red mountain',
      exactName: false,
      category: [1, 3, 24],
      trait: 13,
      quality: 4,
      levelMin: 60,
      levelMax: 210,
      amountMin: 1,
      amountMax: 10,
      voucherMin: 2,
      voucherMax: 20,
      priceMin: 100,
      seenWithin: 30,
    } as const;
    expect(
      paramsOf('eu', { ...filters, category: [...filters.category] }, 9000),
    ).toEqual({
      ItemNamePattern: 'red mountain',
      ItemCategory1ID: '1',
      ItemCategory2ID: '3',
      ItemCategory3ID: '24',
      ItemTraitID: '13',
      ItemQualityID: '4',
      LevelMin: '60',
      LevelMax: '210',
      AmountMin: '1',
      AmountMax: '10',
      MasterWritVoucherMin: '2',
      MasterWritVoucherMax: '20',
      PriceMin: '100',
      PriceMax: '9000',
      Ago: '30',
      SortBy: 'LastSeen',
      Order: 'desc',
    });
  });

  it('leaves out what is not set, but keeps ids that are zero', () => {
    expect(
      paramsOf('eu', { ...NO_FILTERS, trait: 0, quality: 0 }, null),
    ).toEqual({
      ItemTraitID: '0',
      ItemQualityID: '0',
      SortBy: 'LastSeen',
      Order: 'desc',
    });
  });
});
