/** @jest-environment node */
import CaptchaError from '../main/errors';
import { FoundListings, ListingBoard } from '../main/listings/listing-board';
import { ReportedListings } from '../main/listings/reported-listings';
import { TtcListings } from '../main/listings/ttc-listings';
import { toMarketEntry } from '../main/market/eso-hub-parsers';
import { PriceChecker } from '../main/PriceChecker';
import { checkInterval } from '../main/PriceChecker/config';
import { TtcListing } from '../main/PriceChecker/ttc-crawler';
import { Watchlist } from '../main/watchlist/watchlist';
import { NO_FILTERS, searchKey } from '../shared/search-filters';
import { SearchFilters, Server } from '../shared/types';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));
jest.mock('../main/PriceChecker/ttc-crawler', () => jest.fn());
jest.mock('../main/files', () => ({
  readJson: async () => null,
  writeFileAtomic: async () => {},
}));

const WAX = '54177:34:1:0:0:0:0:0:0:0';
const BOW = '2:369:50:0:0:0:0:0:0:0';
const names = new Map([
  [54177, 'Kuta'],
  [2, 'Briarheart Bow'],
]);

const listing = (change: Partial<TtcListing> = {}): TtcListing => ({
  itemName: 'Kuta',
  unitPrice: 2000,
  amount: 10,
  totalPrice: 20000,
  location: 'Mournhold',
  guildName: 'Traders',
  playerID: '@seller',
  lastSeen: '5 minutes ago',
  ...change,
});

let server: Server;
let items: { key: string; target: number; filters?: SearchFilters }[];
let getPriceData: jest.Mock<Promise<TtcListing[]>, [string]>;
let init: jest.Mock;
let close: jest.Mock;
let checker: PriceChecker;
let board: ListingBoard;
let found: FoundListings[];

const settle = () => jest.advanceTimersByTimeAsync(0);
const nextRound = () => jest.advanceTimersByTimeAsync(checkInterval);
const searchOf = (call: number) =>
  new URL(getPriceData.mock.calls[call][0]).searchParams;

beforeEach(async () => {
  jest.useFakeTimers();
  server = 'eu';
  items = [{ key: WAX, target: 2100 }];
  getPriceData = jest.fn<Promise<TtcListing[]>, [string]>(async () => [
    listing(),
  ]);
  init = jest.fn(async () => {});
  close = jest.fn(async () => {});
  const watchlist = {
    getItems: () =>
      items.map(({ key, target, filters }) => {
        if (filters) return { key, name: 'Search', target, filters };
        const entry = toMarketEntry(key, '', names);
        return { key, name: entry.name, target, entry };
      }),
  } as unknown as Watchlist;
  board = new ListingBoard(
    watchlist,
    () => server,
    await ReportedListings.open('reported.json'),
  );
  checker = new PriceChecker(
    watchlist,
    () => server,
    board,
    () => new TtcListings({ init, close, getPriceData }),
  );
  found = [];
  board.on('found', (event) => found.push(event));
});

afterEach(() => {
  checker.stop();
  jest.useRealTimers();
});

describe('PriceChecker', () => {
  it('asks TTC for the exact version at or under the target', async () => {
    items = [{ key: BOW, target: 9000 }];
    checker.start();
    await settle();
    expect(getPriceData.mock.calls[0][0]).toMatch(
      /^https:\/\/eu\.tamrieltradecentre\.com\/pc\/Trade\/SearchResult\?/,
    );
    expect(Object.fromEntries(searchOf(0))).toEqual({
      ItemNamePattern: 'Briarheart Bow',
      ItemQualityID: '3',
      LevelMin: '210',
      LevelMax: '210',
      PriceMax: '9000',
      SortBy: 'LastSeen',
      Order: 'desc',
    });
  });

  it('reports a listing at once, and only once', async () => {
    checker.start();
    await settle();
    expect(found).toHaveLength(1);
    expect(found[0].listings).toMatchObject([{ unitPrice: 2000 }]);

    await nextRound();
    expect(getPriceData).toHaveBeenCalledTimes(2);
    expect(found).toHaveLength(1);

    getPriceData.mockResolvedValue([
      listing({ unitPrice: 1500, totalPrice: 15000 }),
      listing(),
    ]);
    await nextRound();
    expect(found).toHaveLength(2);
    expect(found[1].listings).toMatchObject([{ unitPrice: 1500 }]);
    expect(board.getRows()[0].listings).toHaveLength(2);
  });

  it('ignores namesakes and listings above the target', async () => {
    getPriceData.mockResolvedValue([
      listing({ itemName: 'Rekuta', unitPrice: 15 }),
      listing({ unitPrice: 2101 }),
      listing({ unitPrice: 2100 }),
    ]);
    checker.start();
    await settle();
    expect(board.getRows()[0].listings).toMatchObject([{ unitPrice: 2100 }]);
  });

  it('sends the filters of a search and keeps everything that fits', async () => {
    const filters = { ...NO_FILTERS, name: 'kuta', trait: 13 };
    items = [{ key: searchKey(filters), target: 2100, filters }];
    getPriceData.mockResolvedValue([
      listing({ itemName: 'Rekuta', unitPrice: 15 }),
      listing(),
      listing({ unitPrice: 2101 }),
    ]);
    checker.start();
    await settle();
    expect(Object.fromEntries(searchOf(0))).toEqual({
      ItemNamePattern: 'kuta',
      ItemTraitID: '13',
      PriceMax: '2100',
      SortBy: 'LastSeen',
      Order: 'desc',
    });
    expect(found[0].listings.map(({ itemName }) => itemName)).toEqual([
      'Rekuta',
      'Kuta',
    ]);
  });

  it('drops namesakes from a search for an exact name', async () => {
    const filters = { ...NO_FILTERS, name: 'kuta', exactName: true };
    items = [{ key: searchKey(filters), target: 2100, filters }];
    getPriceData.mockResolvedValue([
      listing({ itemName: 'Rekuta', unitPrice: 15 }),
      listing(),
    ]);
    checker.start();
    await settle();
    expect(board.getRows()[0].listings).toMatchObject([{ itemName: 'Kuta' }]);
  });

  it('checks a new item or target without waiting', async () => {
    checker.start();
    await settle();
    items = [...items, { key: BOW, target: 9000 }];
    checker.watchlistChanged();
    await settle();
    expect(getPriceData).toHaveBeenCalledTimes(2);
    expect(searchOf(1).get('ItemNamePattern')).toBe('Briarheart Bow');

    items = [{ key: WAX, target: 1000 }, items[1]];
    expect(board.getRows()[0].listings).toBeNull();
    checker.watchlistChanged();
    await settle();
    expect(searchOf(2).get('PriceMax')).toBe('1000');
  });

  it('stops for a captcha and leaves it to the user', async () => {
    const onCaptcha = jest.fn();
    checker.on('captcha', onCaptcha);
    getPriceData.mockRejectedValueOnce(new CaptchaError('https://ttc/search'));
    checker.start();
    await settle();
    expect(checker.getStatus()).toEqual({
      isRunning: false,
      checking: null,
      nextCheckAt: null,
      problem: 'captcha',
    });
    expect(checker.getBlockedUrl()).toBe('https://ttc/search');
    expect(onCaptcha).toHaveBeenCalledTimes(1);

    await nextRound();
    expect(getPriceData).toHaveBeenCalledTimes(1);

    checker.start();
    await settle();
    expect(checker.getStatus()).toMatchObject({
      isRunning: true,
      problem: null,
    });
    expect(found).toHaveLength(1);
  });

  it('goes on with the other items when one cannot be read', async () => {
    items = [...items, { key: BOW, target: 9000 }];
    getPriceData.mockRejectedValueOnce(new Error('offline'));
    checker.start();
    await settle();
    expect(getPriceData).toHaveBeenCalledTimes(2);
    expect(board.getRows()[0].listings).toBeNull();
    await nextRound();
    expect(board.getRows()[0].listings).toHaveLength(1);
  });

  it('tries again later when the browser does not start', async () => {
    init.mockRejectedValueOnce(new Error('no browser'));
    checker.start();
    await settle();
    expect(checker.getStatus().problem).toBe('browser');
    expect(getPriceData).not.toHaveBeenCalled();
    await nextRound();
    expect(checker.getStatus().problem).toBeNull();
    expect(found).toHaveLength(1);
  });

  it('closes the browser after every round and drops results after a stop', async () => {
    let finish: (listings: TtcListing[]) => void = () => {};
    getPriceData.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    checker.start();
    await settle();
    checker.stop();
    finish([listing()]);
    await settle();
    expect(found).toHaveLength(0);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not report an item that was dropped or moved meanwhile', async () => {
    getPriceData.mockImplementationOnce(async () => {
      server = 'na';
      return [listing()];
    });
    checker.start();
    await settle();
    expect(new URL(getPriceData.mock.calls[1][0]).host).toMatch(/^us\./);
    expect(found).toHaveLength(1);
  });
});
