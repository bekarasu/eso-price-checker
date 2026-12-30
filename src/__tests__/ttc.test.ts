/** @jest-environment node */
import { strToU8, zipSync } from 'fflate';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { CombinedProvider } from '../main/market/combined-provider';
import { Fetch } from '../main/market/download';
import { toMarketEntry } from '../main/market/eso-hub-parsers';
import { EsoHubPrices, EsoHubProvider } from '../main/market/eso-hub-provider';
import { TtcSource } from '../main/market/ttc-source';
import { matchTtc, TtcTable } from '../main/market/ttc-table';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));

const DAY = 24 * 60 * 60;
const TTC_TIME = 1_000_000;

const LOOKUP = `--Version = 34
self.ItemLookUpTable={["dreugh wax"]={[1900]=211,},["seasoning"]={[1]=5,},["briarheart bow"]={[2]=7,},["sweetroll"]={[1]=8,[2]=9,},["essence of \\"x\\""]={[3]=10,},}`;

const PRICE_TABLE = `--Version = 3806
self.PriceTable={["Data"]={[211]={[4]={[1]={[-1]={["A"]=8105.15,["X"]=66250,["N"]=6.5,["EC"]=8391,["AC"]=102850,["S"]=6832.78,["SAC"]=47542,["SE"]=4124,["SA"]=7389,},},},},[5]={[0]={[1]={[-1]={["A"]=0.4,["EC"]=1,["AC"]=9,},},},},[7]={[3]={[210]={[1]={["A"]=100,["AC"]=1,},[2]={["A"]=900,["AC"]=1,},},[200]={[1]={["A"]=50,["AC"]=1,},},},},[8]={[1]={[1]={[-1]={["A"]=3,["AC"]=1,},},},},[10]={[0]={[1]={[-1]={[""]={["A"]=7,["AC"]=2,},},},},},},["TimeStamp"]=${TTC_TIME},}
end`;

const names = new Map([
  [54177, 'Dreugh Wax'],
  [1, 'Seasoning'],
  [2, 'Briarheart Bow'],
  [3, 'Briarheart Bow'],
  [4, 'Sweetroll'],
]);

const entryOf = (key: string) =>
  toMarketEntry(key, 'tl:9,a:7854,m:10000,l:6000,sl:7590,sm:7750', names);

const WAX = '54177:34:1:0';

describe('TtcTable', () => {
  const table = new TtcTable(LOOKUP, PRICE_TABLE);

  it('reads prices, without the unreliable extremes', () => {
    expect(table.find('Dreugh Wax')).toEqual([
      {
        quality: 4,
        level: 1,
        prices: {
          source: 'ttc',
          listings: {
            count: 102850,
            average: 8105,
            low: null,
            high: null,
            suggestedLow: 6833,
            suggestedHigh: 8541,
          },
          sales: {
            count: 47542,
            average: 7389,
            low: null,
            high: null,
            suggestedLow: null,
            suggestedHigh: null,
          },
        },
      },
    ]);
  });

  it('handles deeper nesting, quotes and prices below one gold', () => {
    expect(table.find('Essence of "X"')[0].prices.listings?.average).toBe(7);
    expect(table.find('seasoning')[0].prices.listings?.average).toBe(1);
  });

  it('skips names that stand for several items', () => {
    expect(table.find('sweetroll')).toEqual([]);
    expect(table.find('no such item')).toEqual([]);
  });
});

describe('matchTtc', () => {
  const table = new TtcTable(LOOKUP, PRICE_TABLE);
  const matched = (...keys: string[]) => [
    ...matchTtc(keys.map(entryOf), table).keys(),
  ];

  it('pairs an item both sources know once, even without a quality', () => {
    expect(matched(WAX, '1:1:1:0')).toEqual([WAX, '1:1:1:0']);
  });

  it('does not pair a different quality', () => {
    expect(matched('54177:33:1:0')).toEqual([]);
  });

  it('gives up when TTC tells traits apart and ESO-Hub does not', () => {
    expect(matched('2:363:50:0')).toEqual([]);
  });

  it('gives up when ESO-Hub has several candidates', () => {
    expect(matched('2:311:50:0', '3:311:50:0')).toEqual([]);
    expect(matched('2:311:50:0')).toEqual(['2:311:50:0']);
  });
});

describe('with files', () => {
  let root: string;
  let archive: Uint8Array;
  let requests: { url: string; since: string | null }[];
  let respond: () => Response;

  const fetch: Fetch = async (url, init) => {
    const since = new Headers(init?.headers).get('if-modified-since');
    requests.push({ url, since });
    return respond();
  };

  const fakeEsoHub = (change: Partial<EsoHubPrices> = {}) => {
    const prices: EsoHubPrices = {
      entries: [entryOf(WAX), entryOf('2:363:50:0')],
      pricesFrom: (TTC_TIME - 4 * DAY) * 1000,
      isLocal: false,
      ...change,
    };
    return {
      sync: jest.fn(async () => {}),
      latestPricesFrom: async () => prices.pricesFrom,
      load: async () => prices,
    } as unknown as EsoHubProvider;
  };

  const createTtc = () => new TtcSource(fetch, path.join(root, 'ttc'));

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'ttc-'));
    archive = zipSync({
      'ItemLookUpTable_EN.lua': strToU8(LOOKUP),
      'ItemLookUpTable_DE.lua': strToU8('ignored'),
      'PriceTableEU.lua': strToU8(PRICE_TABLE),
    });
    requests = [];
    respond = () =>
      new Response(archive, { headers: { 'last-modified': 'Monday' } });
  });

  afterEach(() => fs.rm(root, { recursive: true, force: true }));

  it('asks for the table again only if it changed', async () => {
    const ttc = createTtc();
    await ttc.sync('eu');
    respond = () => new Response(null, { status: 304 });
    await ttc.sync('eu');
    expect(requests).toEqual([
      {
        url: 'https://eu.tamrieltradecentre.com/download/PriceTable',
        since: null,
      },
      {
        url: 'https://eu.tamrieltradecentre.com/download/PriceTable',
        since: 'Monday',
      },
    ]);
    expect(await ttc.latestPricesFrom('eu')).toBe(TTC_TIME * 1000);
    expect(await ttc.latestPricesFrom('na')).toBeNull();
  });

  it('keeps the saved table when the answer is not a price table', async () => {
    const ttc = createTtc();
    await ttc.sync('eu');
    respond = () => new Response('<html>Just a moment...</html>');
    await expect(ttc.sync('eu')).rejects.toThrow();
    expect((await ttc.load('eu')).find('dreugh wax')).toHaveLength(1);
  });

  it('puts the daily table before ESO-Hub’s weekly one', async () => {
    const provider = new CombinedProvider(fakeEsoHub(), createTtc());
    expect(await provider.sync('eu')).toEqual([]);
    const snapshot = await provider.load('eu');
    expect(snapshot?.sources.map(({ source }) => source)).toEqual([
      'ttc',
      'eso-hub',
    ]);
    const sourcesOf = (index: number) =>
      snapshot?.entries[index].prices.map(({ source }) => source);
    expect(sourcesOf(0)).toEqual(['ttc', 'eso-hub']);
    expect(sourcesOf(1)).toEqual(['eso-hub']);
  });

  it.each([
    ['a weekly package that is a day newer', DAY, false, 'ttc'],
    ['a weekly package that is much newer', 3 * DAY, false, 'eso-hub'],
    ['a client copy that is a day older', -DAY, true, 'eso-hub'],
    ['a client copy that is no longer updated', -9 * DAY, true, 'ttc'],
  ])('with %s, the leader is right', async (_case, offset, isLocal, leader) => {
    const esoHub = fakeEsoHub({
      pricesFrom: (TTC_TIME + offset) * 1000,
      isLocal,
    });
    const provider = new CombinedProvider(esoHub, createTtc());
    await provider.sync('eu');
    expect((await provider.load('eu'))?.sources[0].source).toBe(leader);
  });

  it('works on ESO-Hub alone when TTC is out of reach', async () => {
    respond = () => new Response('blocked', { status: 403 });
    const provider = new CombinedProvider(fakeEsoHub(), createTtc());
    expect(await provider.sync('eu')).toEqual(['ttc']);
    expect(await provider.revision('eu')).toMatch(/none$/);
    const snapshot = await provider.load('eu');
    expect(snapshot?.sources).toHaveLength(1);
    expect(snapshot?.entries).toHaveLength(2);
  });

  it('ignores a TTC table that disappeared from disk', async () => {
    const provider = new CombinedProvider(fakeEsoHub(), createTtc());
    await provider.sync('eu');
    await fs.rm(path.join(root, 'ttc', 'eu', 'PriceTable.lua'));
    expect((await provider.load('eu'))?.sources).toHaveLength(1);
  });
});
