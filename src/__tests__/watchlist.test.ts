/** @jest-environment node */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { MarketService } from '../main/market/market-service';
import { toMarketEntry } from '../main/market/eso-hub-parsers';
import { MarketSnapshot, PriceProvider } from '../main/market/price-provider';
import { NO_FILTERS, searchKey } from '../shared/search-filters';
import { PriceSource, Server } from '../shared/types';
import { SettingsStore } from '../main/settings-store';
import { Watchlist } from '../main/watchlist/watchlist';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));

const KEY = '54177:34:1:0:0:0:0:0:0:0';
const names = new Map([[54177, 'Dreugh Wax']]);

class FakeProvider implements PriceProvider {
  price: number | null = 8000;

  release = 1;

  sync = jest.fn<Promise<PriceSource[]>, [Server]>(async () => []);

  async revision() {
    return this.price === null ? null : String(this.release);
  }

  async load(): Promise<MarketSnapshot | null> {
    const { price } = this;
    if (price === null) return null;
    const value = `tl:1,a:${price},m:${price},l:${price}`;
    return {
      entries: [toMarketEntry(KEY, value, names)],
      sources: [
        { source: 'eso-hub', pricesFrom: this.release, isLocal: false },
      ],
    };
  }
}

let root: string;
let settingsFile: string;
let provider: FakeProvider;
let market: MarketService;
let watchlist: Watchlist;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'watchlist-'));
  settingsFile = path.join(root, 'settings.json');
  provider = new FakeProvider();
  market = new MarketService(provider, 'eu');
  watchlist = new Watchlist(await SettingsStore.open(settingsFile), market);
  await market.refresh();
});

afterEach(() => fs.rm(root, { recursive: true, force: true }));

describe('Watchlist', () => {
  it('changes the target of an item that is already watched', async () => {
    await watchlist.watch(KEY, 7000);
    await watchlist.watch(KEY, 6000);
    expect(watchlist.getItems()).toMatchObject([
      { name: 'Dreugh Wax', target: 6000 },
    ]);
    await watchlist.unwatch(KEY);
    expect(watchlist.getItems()).toEqual([]);
  });

  it('keeps one list per server and remembers both', async () => {
    await watchlist.watch(KEY, 7000);
    await market.setServer('na');
    expect(watchlist.getItems()).toEqual([]);

    const reopened = await SettingsStore.open(settingsFile);
    expect(reopened.get().watchlists.eu).toMatchObject([{ target: 7000 }]);
  });

  it('keeps searches with their filters, also after a restart', async () => {
    const filters = { ...NO_FILTERS, category: [1, 3], trait: 13 };
    await watchlist.watchSearch(filters, 500, null);
    await watchlist.watchSearch(filters, 600, null);
    const expected = [{ name: 'Apparel › Medium Armor', target: 600, filters }];
    expect(watchlist.getItems()).toMatchObject(expected);

    const reopened = await SettingsStore.open(settingsFile);
    expect(reopened.get().watchlists.eu).toMatchObject(expected);
  });

  it('puts a changed search in the place of the earlier one', async () => {
    const first = { ...NO_FILTERS, name: 'Mother' };
    const second = { ...first, trait: 13 };
    await watchlist.watchSearch(first, 500, null);
    await watchlist.watch(KEY, 7000);
    await watchlist.watchSearch(second, 500, searchKey(first));
    const keys = () => watchlist.getItems().map(({ key }) => key);
    expect(keys()).toEqual([searchKey(second), KEY]);

    // Changing one search into another that is watched leaves a single one.
    await watchlist.watchSearch(first, 500, null);
    await watchlist.watchSearch(second, 900, searchKey(first));
    expect(keys()).toEqual([KEY, searchKey(second)]);
  });

  it('rejects items it has never heard of', async () => {
    await expect(watchlist.watch('1:1:1', 5)).rejects.toThrow('Unknown item');
  });
});

describe('MarketService', () => {
  it('keeps showing saved prices when a refresh fails', async () => {
    provider.sync.mockResolvedValueOnce(['eso-hub']);
    await market.refresh();
    expect(market.getStatus()).toMatchObject({
      phase: 'ready',
      refreshing: false,
      error: expect.stringContaining('ESOUI'),
    });
    await market.refresh();
    expect(market.getStatus().error).toBeNull();
  });

  it('says so when there is nothing to show', async () => {
    provider.price = null;
    const empty = new MarketService(provider, 'eu');
    await empty.refresh();
    expect(empty.getStatus().phase).toBe('unavailable');
  });

  it('names only the site that could not be reached', async () => {
    provider.sync.mockResolvedValueOnce(['ttc']);
    await market.refresh();
    expect(market.getStatus().error).toBe(
      'Could not reach Tamriel Trade Centre to look for newer prices.',
    );
  });

  it('fetches a newly selected server after the running refresh', async () => {
    const nextTick = () => new Promise(setImmediate);
    let finishFirst = () => {};
    provider.sync.mockClear();
    provider.sync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = () => resolve([]);
        }),
    );

    const first = market.refresh();
    await nextTick();
    await market.setServer('na');
    await nextTick();
    expect(provider.sync.mock.calls).toEqual([['eu']]);

    finishFirst();
    await Promise.all([first, market.refresh()]);
    expect(provider.sync.mock.calls).toEqual([['eu'], ['na']]);
    expect(market.getStatus()).toMatchObject({
      server: 'na',
      phase: 'ready',
      refreshing: false,
    });
  });

  it('shares one refresh between callers', async () => {
    provider.sync.mockClear();
    await Promise.all([market.refresh(), market.refresh()]);
    expect(provider.sync).toHaveBeenCalledTimes(1);
  });
});
