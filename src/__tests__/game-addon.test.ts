/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { ListingQuery } from '../main/listings/listing-source';
import { toWatchlistFile } from '../main/scans/game-addon';
import { parseScanFile } from '../main/scans/scan-file';

jest.mock('../main/util', () => ({ devLog: jest.fn() }));

const { lua, lauxlib, lualib, to_luastring: toLua } = require('fengari');

const ADDON = path.join(__dirname, '../../assets/addon/ESOPriceChecker');
const read = (...parts: string[]) =>
  fs.readFileSync(path.join(...parts), 'utf8');

/** Runs Lua, and returns what it returns as text. */
type Run = (code: string) => string;

const createLua = (): Run => {
  const state = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(state);
  return (code) => {
    lua.lua_settop(state, 0);
    if (lauxlib.luaL_dostring(state, toLua(code)) !== lua.LUA_OK) {
      throw new Error(lua.lua_tojsstring(state, -1));
    }
    return lua.lua_gettop(state) > 0 ? lua.lua_tojsstring(state, -1) : '';
  };
};

const link = (id: number, subtype: number, level: number, effect = 0) =>
  `|H1:item:${id}:${subtype}:${level}:${'0:'.repeat(17)}${effect}|h|h`;

interface Row {
  link: string;
  id: number;
  price: number;
  amount?: number;
  seller?: string;
  quality?: number;
  championPoints?: number;
  timeLeft?: number;
}

const WAX = link(54177, 34, 1);

const wax = (id: number, price: number, change: Partial<Row> = {}): Row => ({
  link: WAX,
  id,
  price,
  ...change,
});

const toLuaPage = (rows: Row[]) =>
  `{ ${rows
    .map(
      (row) =>
        `{ "${row.link}", ${row.amount ?? 1}, "${row.seller ?? '@seller'}", ${
          row.timeLeft ?? 86400
        }, ${row.price}, ${row.id}, ${row.quality ?? 5}, ${
          row.championPoints ?? 0
        } }`,
    )
    .join(', ')} }`;

const query = (change: Partial<ListingQuery> = {}): ListingQuery => ({
  server: 'eu',
  key: '54177:34:1:0:0:0:0:0:0:0',
  name: 'Kuta',
  quality: 4,
  level: null,
  maxUnitPrice: 2000,
  ...change,
});

const START = 1798300000;

let run: Run;

/** Starts the game with the watchlist that the app would have written. */
const startGame = (queries: ListingQuery[] = [], savedData = '') => {
  run = createLua();
  run(read(__dirname, 'fixtures/fake-game.lua'));
  run(savedData);
  run(toWatchlistFile(queries, () => []));
  run(read(ADDON, 'ESOPriceChecker.lua'));
  run('fire(EVENT_ADD_ON_LOADED, "SomeOtherAddon")');
  run('fire(EVENT_ADD_ON_LOADED, "ESOPriceChecker")');
};

const setPages = (...pages: Row[][]) =>
  run(`game.pages = { ${pages.map(toLuaPage).join(', ')} }`);
const openStore = () => run('fire(EVENT_OPEN_TRADING_HOUSE)');
const closeStore = () => run('fire(EVENT_CLOSE_TRADING_HOUSE)');
const search = () => run('showPage(0)');
const command = (text: string) => run(`SLASH_COMMANDS["/epc"]("${text}")`);
const advance = (seconds: number) => run(`advance(${seconds * 1000})`);
const chat = () => run('return table.concat(game.chat, "\\n")');
const searches = () => run('return table.concat(game.searches, ",")');
const savedFile = () =>
  run('return "ESOPriceCheckerData =" .. serialize(ESOPriceCheckerData, "")');
const saved = () => parseScanFile(savedFile()).eu;
const savedPrices = () =>
  saved()
    .map(({ totalPrice }) => totalPrice)
    .sort((a, b) => a - b);

describe('the game add-on', () => {
  it('saves what a trader shows in a form the app can read', () => {
    startGame();
    setPages([
      wax(1, 54000, { amount: 25, seller: '|cff0000@Some.One|r' }),
      {
        link: link(2, 370, 50),
        id: 2,
        price: 9000,
        championPoints: 160,
        timeLeft: 100,
      },
      wax(3, 10, { seller: '@Myself' }),
    ]);
    openStore();
    search();

    const store = {
      guildName: 'TUĞRA "Best"',
      location: 'Mournhold, Deshaan',
      seenAt: START * 1000,
    };
    expect(saved()).toHaveLength(2);
    expect(saved()).toEqual(
      expect.arrayContaining([
        {
          ...store,
          key: '54177:34:1:0:0:0:0:0:0:0',
          quality: 4,
          level: 1,
          amount: 25,
          totalPrice: 54000,
          expiresAt: (START + 86400) * 1000,
          seller: 'Some.One',
        },
        {
          ...store,
          key: '2:370:50:0:0:0:0:0:0:0',
          quality: 4,
          level: 210,
          amount: 1,
          totalPrice: 9000,
          expiresAt: (START + 100) * 1000,
          seller: 'seller',
        },
      ]),
    );
    expect(parseScanFile(savedFile()).na).toEqual([]);
  });

  it('points out listings at the price set in the app, once', () => {
    startGame([query(), query({ server: 'na', maxUnitPrice: 999999 })]);
    setPages([
      wax(1, 200100, { amount: 100 }),
      wax(2, 200000, { amount: 100 }),
      wax(3, 1500),
      wax(4, 100, { seller: '@Myself' }),
      { link: link(54177, 33, 1), id: 5, price: 100, quality: 4 },
      { link: link(999, 34, 1), id: 6, price: 1 },
    ]);
    search();
    const lines = chat().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(
      `${WAX} for 1,500 g each, 1 for 1,500 g. Your price is 2,000 g.`,
    );
    expect(lines[1]).toContain('for 2,000 g each, 100 for 200,000 g.');
    expect(run('return game.alerts[1]')).toBe('Found 2 listings at your price');

    search();
    expect(chat().split('\n')).toHaveLength(2);
    expect(run('return tostring(#game.alerts)')).toBe('1');
  });

  it('tells potions with the same name apart by what they do', () => {
    startGame([query({ key: '54339:308:50:0:0:0:0:0:0:123', quality: null })]);
    setPages([
      { link: link(54339, 308, 50, 123), id: 1, price: 50 },
      { link: link(54339, 308, 50, 456), id: 2, price: 40 },
    ]);
    search();
    expect(chat()).toContain('for 50 g each');
    expect(chat()).not.toContain('for 40 g each');
  });

  it('forgets a listing that the player bought', () => {
    startGame();
    setPages([wax(1, 10), wax(2, 20)]);
    search();
    run('fire(EVENT_TRADING_HOUSE_CONFIRM_ITEM_PURCHASE, 1)');
    expect(savedPrices()).toEqual([10, 20]);
    run(
      'fire(EVENT_TRADING_HOUSE_RESPONSE_RECEIVED, TRADING_HOUSE_RESULT_PURCHASE_PENDING, TRADING_HOUSE_RESULT_SUCCESS)',
    );
    expect(savedPrices()).toEqual([20]);
  });

  it('asks the game to save after a visit that found something', () => {
    startGame();
    openStore();
    closeStore();
    expect(run('return tostring(game.saves)')).toBe('0');
    setPages([wax(1, 10)]);
    openStore();
    search();
    closeStore();
    expect(run('return tostring(game.saves)')).toBe('1');
  });

  it('only scans when told to, at the pace the game allows', () => {
    startGame();
    setPages([wax(1, 10)], [wax(2, 20)], [wax(3, 30)]);
    openStore();
    advance(60);
    expect(searches()).toBe('');

    command('scan');
    advance(3);
    expect(searches()).toBe('0');
    advance(5);
    expect(searches()).toBe('0,1');
    advance(20);
    expect(searches()).toBe('0,1,2');
    expect(savedPrices()).toEqual([10, 20, 30]);
    expect(chat()).toContain('Scan finished after 3 pages.');
  });

  it('forgets sold listings after a scan, and cuts the next one short', () => {
    startGame();
    setPages([wax(1, 10)], [wax(2, 20)]);
    openStore();
    command('scan');
    advance(30);
    setPages([wax(3, 30)], [wax(1, 10)], [wax(4, 40)]);
    command('scan');
    advance(60);
    // The second page was known, so the third was not looked at.
    expect(searches()).toBe('0,1,0,1');
    expect(chat()).toContain('The rest of the store is already known.');

    run('game.now = game.now + 24 * 60 * 60');
    command('scan');
    advance(60);
    expect(savedPrices()).toEqual([10, 30, 40]);
  });

  it('scans the next store when asked ahead of time', () => {
    startGame();
    setPages([wax(1, 10)]);
    command('scan');
    advance(60);
    expect(searches()).toBe('');
    openStore();
    advance(60);
    expect(searches()).toBe('0');
    closeStore();
    openStore();
    advance(60);
    expect(searches()).toBe('0');
  });

  it('gives up when the store closes, or does not answer', () => {
    startGame();
    setPages([wax(1, 10)], [wax(2, 20)]);
    openStore();
    command('scan');
    advance(3);
    closeStore();
    advance(60);
    expect(searches()).toBe('0');
    expect(chat()).toContain('The store was closed');

    run('game.answers = false');
    openStore();
    command('scan');
    advance(60);
    expect(chat()).toContain('The trader did not answer');
  });

  it('starts from what it saved, without listings that are too old', () => {
    startGame();
    setPages([wax(1, 10)]);
    search();
    run('game.now = game.now + 20 * 60 * 60');
    setPages([wax(2, 20, { timeLeft: 10 }), wax(3, 30, { timeLeft: 86400 })]);
    search();
    const file = savedFile();

    startGame([], `${file}\ngame.now = game.now + 25 * 60 * 60`);
    expect(savedPrices()).toEqual([30]);
    command('');
    expect(chat()).toContain('1 listings remembered');
  });

  it('starts over when the saved data has another format', () => {
    startGame([], 'ESOPriceCheckerData = { version = 0, junk = {} }');
    setPages([wax(1, 10)]);
    search();
    expect(savedPrices()).toEqual([10]);
  });
});
