/** @jest-environment node */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { FoundListings, ListingBoard } from '../main/listings/listing-board';
import { WatchedEntry } from '../main/listings/listing-source';
import { ReportedListings } from '../main/listings/reported-listings';
import { Watchlist } from '../main/watchlist/watchlist';
import { describeLastSeen } from '../shared/listings';
import { Listing } from '../shared/types';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const item: WatchedEntry = {
  key: '54177:34:1:0:0:0:0:0:0:0',
  name: 'Kuta',
  target: 2100,
  entry: null,
};

const onTtc = (change: Partial<Listing> = {}): Listing => ({
  origin: 'ttc',
  itemName: 'Kuta',
  unitPrice: 2000.33,
  amount: 3,
  totalPrice: 6001,
  location: 'Mournhold',
  guildName: 'Traders',
  playerID: '@Seller',
  lastSeen: '5 minutes ago',
  seenAt: null,
  ...change,
});

/** The same offer as seen in the game. */
const scanned = (age: number, change: Partial<Listing> = {}): Listing =>
  onTtc({
    origin: 'scan',
    unitPrice: 6001 / 3,
    location: 'Mournhold, Deshaan',
    playerID: '@seller',
    lastSeen: null,
    seenAt: Date.now() - age,
    ...change,
  });

let folder: string;
let items: WatchedEntry[];
let reported: ReportedListings;
let found: FoundListings[];

const openBoard = async (): Promise<ListingBoard> => {
  reported = await ReportedListings.open(path.join(folder, 'reported.json'));
  const watchlist = { getItems: () => items } as unknown as Watchlist;
  const board = new ListingBoard(watchlist, () => 'eu', reported);
  board.on('found', (event) => found.push(event));
  return board;
};

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'listing-board-'));
  items = [item];
  found = [];
});

afterEach(async () => {
  await reported.settled();
  await fs.rm(folder, { recursive: true });
});

describe('ListingBoard', () => {
  it('shows and reports an offer once when both sources know it', async () => {
    const board = await openBoard();
    board.put('scan', 'eu', item, [scanned(MINUTE)]);
    board.put('ttc', 'eu', item, [
      onTtc(),
      onTtc({ totalPrice: 3000, unitPrice: 1000 }),
    ]);
    expect(found.map(({ listings }) => listings.length)).toEqual([1, 1]);
    expect(found[1].listings[0].unitPrice).toBe(1000);
    expect(board.getRows()[0].listings).toMatchObject([
      { origin: 'ttc', unitPrice: 1000 },
      { origin: 'scan' },
    ]);
  });

  it('does not report the same listing again after a restart', async () => {
    (await openBoard()).put('ttc', 'eu', item, [onTtc()]);
    await reported.settled();
    const board = await openBoard();
    board.put('ttc', 'eu', item, [onTtc()]);
    expect(found).toHaveLength(1);
    expect(board.getRows()[0].listings).toHaveLength(1);
  });

  it('shows older scans quietly and drops them after a day', async () => {
    const board = await openBoard();
    board.put('scan', 'eu', item, [scanned(2 * HOUR)]);
    expect(found).toHaveLength(0);
    expect(board.getRows()[0].listings).toHaveLength(1);

    board.put('scan', 'eu', item, [scanned(MINUTE)]);
    expect(found).toHaveLength(1);

    board.put('scan', 'eu', item, [scanned(25 * HOUR)]);
    expect(board.getRows()[0].listings).toBeNull();
  });

  it('keeps scans on show when TTC cannot be read', async () => {
    const board = await openBoard();
    board.put('scan', 'eu', item, [scanned(MINUTE)]);
    board.put('ttc', 'eu', item, null);
    expect(board.getRows()[0]).toMatchObject({
      listings: [{ origin: 'scan' }],
      checkedAt: null,
    });
  });

  it('tells "nothing found" on TTC from "not checked"', async () => {
    const board = await openBoard();
    board.put('scan', 'eu', item, []);
    expect(board.getRows()[0].listings).toBeNull();
    board.put('ttc', 'eu', item, []);
    expect(board.getRows()[0].listings).toEqual([]);
  });

  it('ignores results for another server or an earlier target', async () => {
    const board = await openBoard();
    board.put('ttc', 'na', item, [onTtc()]);
    items = [{ ...item, target: 2050 }];
    board.put('ttc', 'eu', item, [onTtc()]);
    expect(found).toHaveLength(0);
    expect(board.getRows()[0].listings).toBeNull();
  });
});

describe('describeLastSeen', () => {
  it.each([
    [20 * 1000, 'Just now'],
    [MINUTE, '1 minute ago'],
    [59 * MINUTE, '59 minutes ago'],
    [3 * HOUR, '3 hours ago'],
  ])('describes a scan from %d ms ago', (age, text) => {
    const listing = scanned(age);
    expect(describeLastSeen(listing, (listing.seenAt ?? 0) + age)).toBe(text);
  });

  it("uses TTC's own words", () => {
    expect(describeLastSeen(onTtc())).toBe('5 minutes ago');
  });
});
