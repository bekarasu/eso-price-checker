import { Server } from '../../shared/types';
import { LuaTable, LuaValue, parseSavedVariables } from './saved-variables';

/** What the game calls the servers. */
export const WORLDS: Record<Server, string> = {
  eu: 'EU Megaserver',
  na: 'NA Megaserver',
};

/** One listing that the add-on saw in a guild store. */
export interface ScannedListing {
  key: string;
  quality: number;
  level: number;
  amount: number;
  totalPrice: number;
  /** Epoch milliseconds. */
  seenAt: number;
  expiresAt: number;
  seller: string;
  guildName: string;
  location: string | null;
}

const DATA_VERSION = 1;

const asTable = (value: LuaValue | undefined): LuaTable =>
  value instanceof Map ? value : new Map();

/** The add-on writes each listing as one line of text to keep the file small. */
const parseRecord = (
  record: LuaValue,
  store: Pick<ScannedListing, 'guildName' | 'location'>,
): ScannedListing | null => {
  const [key, ...fields] = String(record).split(';');
  const [quality, level, amount, totalPrice, seenAt, expiresAt] = fields
    .slice(0, 6)
    .map(Number);
  const seller = fields[6];
  if (
    seller === undefined ||
    [quality, level, seenAt, expiresAt].some(Number.isNaN) ||
    !(amount > 0) ||
    !(totalPrice > 0)
  ) {
    return null;
  }
  return {
    ...store,
    key,
    quality,
    level,
    amount,
    totalPrice,
    seenAt: seenAt * 1000,
    expiresAt: expiresAt * 1000,
    seller,
  };
};

const parseWorld = (world: LuaTable): ScannedListing[] =>
  [...world].flatMap(([guildName, value]) => {
    const store = asTable(value);
    const location = store.get('location');
    return [...asTable(store.get('listings')).values()]
      .map((record) =>
        parseRecord(record, {
          guildName,
          location: typeof location === 'string' && location ? location : null,
        }),
      )
      .filter((listing): listing is ScannedListing => listing !== null);
  });

export const parseScanFile = (
  text: string,
): Record<Server, ScannedListing[]> => {
  const data = asTable(parseSavedVariables(text).get('ESOPriceCheckerData'));
  if (data.get('version') !== DATA_VERSION) return { eu: [], na: [] };
  return {
    eu: parseWorld(asTable(data.get(WORLDS.eu))),
    na: parseWorld(asTable(data.get(WORLDS.na))),
  };
};
