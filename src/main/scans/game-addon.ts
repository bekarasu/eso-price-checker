import fs from 'fs/promises';
import path from 'path';
import { AddonState, Server } from '../../shared/types';
import { writeFileAtomic } from '../files';
import { ListingQuery } from '../listings/listing-source';
import { extraOf } from './game-scans';
import { WORLDS } from './scan-file';

export const ADDON_NAME = 'ESOPriceChecker';

const WATCHLIST_FILE = 'Watchlist.lua';

const HEADER =
  '-- Written by the ESO Price Checker app. Changes made here are overwritten.';

const isKey = (key: string): boolean => /^\d+(:\d+)+$/.test(key);

/** The part of the watchlist that the add-on needs to point out bargains. */
export const toWatchlistFile = (
  queries: ListingQuery[],
  getItemIds: (name: string) => number[],
): string => {
  const describe = ({
    key,
    name,
    quality,
    level,
    maxUnitPrice,
  }: ListingQuery) => {
    const ids = new Set([Number(key.split(':')[0]), ...getItemIds(name)]);
    const fields = [
      `ids = { ${[...ids].join(', ')} }`,
      quality !== null && `quality = ${quality}`,
      level !== null && `level = ${level}`,
      `extra = ":${extraOf(key)}"`,
      `price = ${maxUnitPrice}`,
    ];
    return `        { ${fields.filter(Boolean).join(', ')} },`;
  };
  const worlds = (Object.keys(WORLDS) as Server[]).map((server) =>
    [
      `    ["${WORLDS[server]}"] = {`,
      ...queries
        .filter((query) => query.server === server && isKey(query.key))
        .map(describe),
      '    },',
    ].join('\n'),
  );
  return [HEADER, 'ESOPriceCheckerWatchlist = {', ...worlds, '}', ''].join(
    '\n',
  );
};

const readText = async (filePath: string): Promise<string | null> => {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }
};

/** Puts the add-on that comes with this app into the game's folder. */
export class GameAddon {
  private readonly folder: string;

  /** Writes wait for each other, because they use the same file. */
  private pendingWrite: Promise<void> = Promise.resolve();

  constructor(
    /** The game's own folder in the user's documents. */
    private readonly gameFolder: string,
    private readonly bundledFolder: string,
  ) {
    this.folder = path.join(gameFolder, 'AddOns', ADDON_NAME);
  }

  async getState(): Promise<AddonState> {
    const installed = await GameAddon.readVersion(this.folder);
    if (installed !== null) {
      const bundled = await GameAddon.readVersion(this.bundledFolder);
      return bundled !== null && installed < bundled ? 'outdated' : 'installed';
    }
    const hasGame = await fs.stat(this.gameFolder).catch(() => null);
    return hasGame ? 'missing' : 'no-game';
  }

  async install(): Promise<void> {
    await fs.mkdir(this.folder, { recursive: true });
    const files = await fs.readdir(this.bundledFolder);
    await Promise.all(
      files.map((file) =>
        fs.copyFile(
          path.join(this.bundledFolder, file),
          path.join(this.folder, file),
        ),
      ),
    );
  }

  /** Does nothing unless the add-on is installed. */
  writeWatchlist(content: string): Promise<void> {
    this.pendingWrite = this.pendingWrite
      .catch(() => {})
      .then(() => this.replaceWatchlist(content));
    return this.pendingWrite;
  }

  private async replaceWatchlist(content: string): Promise<void> {
    if ((await GameAddon.readVersion(this.folder)) === null) return;
    const filePath = path.join(this.folder, WATCHLIST_FILE);
    if ((await readText(filePath)) !== content) {
      await writeFileAtomic(filePath, content);
    }
  }

  private static async readVersion(folder: string): Promise<number | null> {
    const manifest = await readText(path.join(folder, `${ADDON_NAME}.txt`));
    const version = manifest?.match(/^## AddOnVersion:\s*(\d+)/m)?.[1];
    return version === undefined ? null : Number(version);
  }
}
