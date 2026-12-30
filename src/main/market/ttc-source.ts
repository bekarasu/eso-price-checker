import fs from 'fs/promises';
import path from 'path';
import { Server } from '../../shared/types';
import { readJson, writeFileAtomic } from '../files';
import { Fetch, request, unzipText } from './download';
import { parseTtcGeneratedAt, TtcTable } from './ttc-table';

const HOSTS: Record<Server, string> = {
  eu: 'eu.tamrieltradecentre.com',
  na: 'us.tamrieltradecentre.com',
};

const LOOKUP_FILE = 'ItemLookUpTable_EN.lua';

interface SavedRelease {
  lastModified: string | null;
  generatedAt: number;
}

/**
 * Tamriel Trade Centre's price table, the file its own add-on uses. TTC
 * publishes it daily as a plain download, unlike its search page, which is
 * behind a captcha and which this app never reads.
 */
export class TtcSource {
  constructor(
    private readonly fetch: Fetch,
    private readonly cachePath: string,
  ) {}

  /** Downloads the table if TTC has a newer one. */
  async sync(server: Server): Promise<void> {
    const saved = await this.savedRelease(server);
    const response = await request(
      this.fetch,
      `https://${HOSTS[server]}/download/PriceTable`,
      saved?.lastModified ? { 'If-Modified-Since': saved.lastModified } : {},
    );
    if (response.status === 304) return;

    const priceFile = `PriceTable${server.toUpperCase()}.lua`;
    const files = unzipText(
      new Uint8Array(await response.arrayBuffer()),
      (name) => name === LOOKUP_FILE || name === priceFile,
    );
    const lookup = files.get(LOOKUP_FILE);
    const prices = files.get(priceFile);
    const generatedAt =
      prices === undefined ? null : parseTtcGeneratedAt(prices);
    if (lookup === undefined || prices === undefined || generatedAt === null) {
      throw new Error('TTC’s download no longer contains the expected data');
    }

    const folder = this.folder(server);
    await Promise.all([
      writeFileAtomic(path.join(folder, LOOKUP_FILE), lookup),
      writeFileAtomic(path.join(folder, 'PriceTable.lua'), prices),
    ]);
    const release: SavedRelease = {
      lastModified: response.headers.get('last-modified'),
      generatedAt,
    };
    // Written last: an interrupted sync is repeated instead of trusted.
    await writeFileAtomic(this.releaseFile(server), JSON.stringify(release));
  }

  async latestPricesFrom(server: Server): Promise<number | null> {
    return (await this.savedRelease(server))?.generatedAt ?? null;
  }

  async load(server: Server): Promise<TtcTable> {
    const folder = this.folder(server);
    const [lookup, prices] = await Promise.all([
      fs.readFile(path.join(folder, LOOKUP_FILE), 'utf8'),
      fs.readFile(path.join(folder, 'PriceTable.lua'), 'utf8'),
    ]);
    return new TtcTable(lookup, prices);
  }

  private folder(server: Server): string {
    return path.join(this.cachePath, server);
  }

  private releaseFile(server: Server): string {
    return path.join(this.folder(server), 'release.json');
  }

  private savedRelease(server: Server): Promise<SavedRelease | null> {
    return readJson<SavedRelease>(this.releaseFile(server));
  }
}
