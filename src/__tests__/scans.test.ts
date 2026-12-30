/** @jest-environment node */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { ListingQuery } from '../main/listings/listing-source';
import { GameAddon, toWatchlistFile } from '../main/scans/game-addon';
import { GameScans } from '../main/scans/game-scans';
import { parseSavedVariables } from '../main/scans/saved-variables';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));
jest.mock('../main/PriceChecker/config', () => ({
  ...jest.requireActual('../main/PriceChecker/config'),
  scanPollInterval: 10,
}));

const BUNDLED = path.join(__dirname, '../../assets/addon/ESOPriceChecker');

let folder: string;
beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'scans-'));
});
afterEach(() => fs.rm(folder, { recursive: true }));

const query = (change: Partial<ListingQuery> = {}): ListingQuery => ({
  server: 'eu',
  key: '54177:34:1:0:0:0:0:0:0:0',
  name: 'Kuta',
  quality: 4,
  level: null,
  maxUnitPrice: 2000,
  ...change,
});

describe('parseSavedVariables', () => {
  it('reads nested tables, lists, escapes and comments', () => {
    const variables = parseSavedVariables(`-- saved
First =
{
    ["a \\"b\\" \\\\ \\n"] = -1.5,
    [7] = true,
    ["list"] = { "x", "y"; "z", },
    ["none"] = nil,
}
Second = "text"
`);
    expect(variables).toEqual(
      new Map<string, unknown>([
        [
          'First',
          new Map<string, unknown>([
            ['a "b" \\ \n', -1.5],
            ['7', true],
            [
              'list',
              new Map([
                ['1', 'x'],
                ['2', 'y'],
                ['3', 'z'],
              ]),
            ],
            ['none', null],
          ]),
        ],
        ['Second', 'text'],
      ]),
    );
  });

  it.each(['A = {', 'A = { ["b"] = ', 'A = { ["b"] = "c', 'A = { ?? }'])(
    'refuses a file that is cut off or broken: %s',
    (text) => {
      expect(() => parseSavedVariables(text)).toThrow();
    },
  );
});

describe('GameScans', () => {
  const now = () => Math.floor(Date.now() / 1000);
  const record = (key: string, price: number, change = {}) => {
    const fields = { quality: 4, level: 1, amount: 10, age: 60, ...change };
    return `${key};${fields.quality};${fields.level};${
      fields.amount
    };${price};${now() - fields.age};${now() + 1000};seller`;
  };
  const file = (records: string[]) => `ESOPriceCheckerData =
{
    ["version"] = 1,
    ["EU Megaserver"] =
    {
        ["Traders"] =
        {
            ["location"] = "Mournhold, Deshaan",
            ["listings"] =
            {
${records.map((text, id) => `["${id}"] = "${text}",`).join('\n')}
            },
        },
    },
}
`;
  const names = new Map([
    [54177, 'Kuta'],
    [77, 'Kuta'],
    [78, 'Rekuta'],
  ]);

  let filePath: string;
  let scans: GameScans;
  const nextChange = () =>
    new Promise<void>((resolve) => {
      scans.once('changed', resolve);
    });
  const prices = async (change: Partial<ListingQuery> = {}) =>
    (await scans.find(query(change))).map(({ totalPrice }) => totalPrice);

  beforeEach(() => {
    filePath = path.join(folder, 'ESOPriceChecker.lua');
    scans = new GameScans(filePath, (id) => names.get(id) ?? null);
  });
  afterEach(() => scans.stop());

  it('notices when the game saves, and waits for the whole file', async () => {
    await scans.start();
    expect(scans.getSummary('eu')).toEqual({
      listingCount: 0,
      lastSeenAt: null,
    });

    const content = file([record(query().key, 15000)]);
    await fs.writeFile(filePath, content.slice(0, content.length / 2));
    await new Promise((resolve) => {
      setTimeout(resolve, 60);
    });
    expect(scans.getSummary('eu').listingCount).toBe(0);

    const changed = nextChange();
    await fs.writeFile(filePath, content);
    await changed;
    expect(await scans.find(query())).toMatchObject([
      {
        origin: 'scan',
        itemName: 'Kuta',
        unitPrice: 1500,
        amount: 10,
        totalPrice: 15000,
        location: 'Mournhold, Deshaan',
        guildName: 'Traders',
        playerID: '@seller',
      },
    ]);
    expect(scans.getSummary('na').listingCount).toBe(0);
  });

  it('finds exactly the item, version and price asked for', async () => {
    const extra = ':0:0:0:0:0:0:0';
    await fs.writeFile(
      filePath,
      file([
        record(`54177:34:1${extra}`, 20000),
        record(`54177:34:1${extra}`, 20001),
        record(`77:34:1${extra}`, 3),
        record(`78:34:1${extra}`, 4),
        record(`54177:33:1${extra}`, 5, { quality: 3 }),
        record('54177:34:1:0:0:0:0:0:0:9', 6),
        record(`54177:34:1${extra}`, 7, { age: 25 * 60 * 60 }),
        'broken',
      ]),
    );
    await scans.start();
    expect(await prices()).toEqual([20000, 3]);
    expect(await prices({ quality: null })).toEqual([20000, 3, 5]);
    expect(await prices({ level: 210 })).toEqual([]);
    expect(await prices({ key: '54177:34:1:0:0:0:0:0:0:9' })).toEqual([6]);
    expect(await prices({ server: 'na' })).toEqual([]);
  });
});

describe('GameAddon', () => {
  const installed = (...parts: string[]) =>
    path.join(folder, 'live', 'AddOns', 'ESOPriceChecker', ...parts);
  const content = toWatchlistFile([query()], () => [54177, 77]);

  it('writes only what the add-on needs', () => {
    expect(content).toContain(
      '{ ids = { 54177, 77 }, quality = 4, extra = ":0:0:0:0:0:0:0", price = 2000 },',
    );
    expect(toWatchlistFile([query({ key: '1"] = os' })], () => [])).not.toMatch(
      /os/,
    );
  });

  it('is installed on request, and then kept up to date', async () => {
    const addon = new GameAddon(path.join(folder, 'live'), BUNDLED);
    expect(await addon.getState()).toBe('no-game');

    await fs.mkdir(path.join(folder, 'live'));
    expect(await addon.getState()).toBe('missing');
    await addon.writeWatchlist(content);
    expect(await addon.getState()).toBe('missing');

    await addon.install();
    expect(await addon.getState()).toBe('installed');
    expect((await fs.readdir(installed())).sort()).toEqual(
      (await fs.readdir(BUNDLED)).sort(),
    );
    await Promise.all([
      addon.writeWatchlist(''),
      addon.writeWatchlist(content),
    ]);
    expect(await fs.readFile(installed('Watchlist.lua'), 'utf8')).toBe(content);

    const manifest = installed('ESOPriceChecker.txt');
    const text = await fs.readFile(manifest, 'utf8');
    await fs.writeFile(manifest, text.replace(/(AddOnVersion:) \d+/, '$1 0'));
    expect(await addon.getState()).toBe('outdated');
  });
});
