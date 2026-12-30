import fs from 'fs/promises';
import path from 'path';
import { MarketEntry, Server } from '../../shared/types';
import { readJson, writeFileAtomic } from '../files';
import { EsouiClient } from './esoui-client';
import {
  parseGeneratedAt,
  parseItemNames,
  parsePriceFile,
  toMarketEntry,
} from './eso-hub-parsers';

/** "ESO-Hub Trading": listing and sale prices, keyed by item id. */
const PRICES_ADDON_ID = 4095;
/** "LibMultilingualName": item names by id, extracted from the game client. */
const NAMES_ADDON_ID = 2666;

const PRICE_FILE = /^PriceData(EU|NA)\d+\.lua$/;
const NAMES_FILE = 'GetRawItemName_en.lua';

interface PriceFolder {
  path: string;
  isLocal: boolean;
}

export interface EsoHubPrices {
  entries: MarketEntry[];
  /** Epoch milliseconds. */
  pricesFrom: number;
  /** Read from the desktop client's folder instead of downloaded. */
  isLocal: boolean;
}

/**
 * Prices crowdsourced by ESO-Hub, from whichever copy is newer: the package
 * published weekly on ESOUI, or the folder that ESO-Hub's own desktop client
 * keeps up to date for players who run it.
 */
export class EsoHubProvider {
  private readonly namesFile: string;

  private readonly folders: [downloaded: PriceFolder, local: PriceFolder];

  constructor(
    private readonly client: EsouiClient,
    private readonly cachePath: string,
    localAddonPath: string,
  ) {
    this.namesFile = path.join(cachePath, 'names', NAMES_FILE);
    this.folders = [
      { path: path.join(cachePath, 'prices'), isLocal: false },
      { path: localAddonPath, isLocal: true },
    ];
  }

  /** Downloads whatever ESOUI has in a newer version. */
  async sync(): Promise<void> {
    await Promise.all([
      this.syncAddon(PRICES_ADDON_ID, 'prices', (name) =>
        PRICE_FILE.test(name),
      ),
      this.syncAddon(NAMES_ADDON_ID, 'names', (name) => name === NAMES_FILE),
    ]);
  }

  async latestPricesFrom(server: Server): Promise<number | null> {
    return (await this.newestFolder(server))?.pricesFrom ?? null;
  }

  async load(server: Server): Promise<EsoHubPrices | null> {
    const newest = await this.newestFolder(server);
    if (!newest) return null;

    let namesLua: string;
    try {
      namesLua = await fs.readFile(this.namesFile, 'utf8');
    } catch {
      return null;
    }

    const names = parseItemNames(namesLua);
    const files = await Promise.all(
      newest.files.map((file) => fs.readFile(file, 'utf8')),
    );
    const entries = files.flatMap((lua) =>
      [...parsePriceFile(lua).prices].map(([key, value]) =>
        toMarketEntry(key, value, names),
      ),
    );
    return { entries, pricesFrom: newest.pricesFrom, isLocal: newest.isLocal };
  }

  private async syncAddon(
    addonId: number,
    folder: string,
    isWanted: (fileName: string) => boolean,
  ): Promise<void> {
    const folderPath = path.join(this.cachePath, folder);
    const releaseFile = path.join(folderPath, 'release.json');
    const [release, saved] = await Promise.all([
      this.client.getLatestRelease(addonId),
      readJson<{ md5: string }>(releaseFile),
    ]);
    if (saved?.md5 === release.md5) return;

    const files = await this.client.download(release, isWanted);
    if (files.size === 0) {
      throw new Error(`Add-on ${addonId} no longer contains the expected data`);
    }

    await Promise.all(
      [...files].map(([name, content]) =>
        writeFileAtomic(path.join(folderPath, name), content),
      ),
    );
    // An older release may have been split into more files than this one.
    const stale = (await fs.readdir(folderPath)).filter(
      (name) => !files.has(name),
    );
    await Promise.all(
      stale.map((name) => fs.rm(path.join(folderPath, name), { force: true })),
    );
    // Written last: an interrupted sync is repeated instead of trusted.
    await writeFileAtomic(releaseFile, JSON.stringify(release));
  }

  private async newestFolder(server: Server) {
    const candidates = await Promise.all(
      this.folders.map(async (folder) => {
        const files = await EsoHubProvider.priceFiles(folder.path, server);
        if (files.length === 0) return null;
        const pricesFrom = parseGeneratedAt(
          await fs.readFile(files[0], 'utf8'),
        );
        return { files, pricesFrom, isLocal: folder.isLocal };
      }),
    );
    return candidates.reduce(
      (best, candidate) =>
        candidate && (!best || candidate.pricesFrom > best.pricesFrom)
          ? candidate
          : best,
      null,
    );
  }

  private static async priceFiles(
    folderPath: string,
    server: Server,
  ): Promise<string[]> {
    try {
      const names = await fs.readdir(folderPath);
      return names
        .filter((name) => name.match(PRICE_FILE)?.[1] === server.toUpperCase())
        .sort()
        .map((name) => path.join(folderPath, name));
    } catch {
      return [];
    }
  }
}
