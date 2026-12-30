import { EventEmitter } from 'events';
import fs from 'fs/promises';
import { Listing, Server } from '../../shared/types';
import { ListingQuery, ListingSource } from '../listings/listing-source';
import { scanLifetime, scanPollInterval } from '../PriceChecker/config';
import { devLog } from '../util';
import { parseScanFile, ScannedListing } from './scan-file';

const itemIdOf = (key: string): number => Number(key.split(':')[0]);

/** What a master writ asks for and what a potion does; zeros for the rest. */
export const extraOf = (key: string): string =>
  key.split(':').slice(3).join(':');

/**
 * The listings that the game add-on saw at the traders the user visited.
 *
 * Emits `changed` when the game saved new ones.
 */
export class GameScans extends EventEmitter implements ListingSource {
  readonly origin = 'scan';

  private scans: Record<Server, ScannedListing[]> = { eu: [], na: [] };

  /** Tells one version of the file from another. */
  private loadedVersion: string | null = null;

  private timer: NodeJS.Timeout | null = null;

  private isRunning = false;

  constructor(
    private readonly filePath: string,
    /** The game writes ids, so that scans work in every language. */
    private readonly getItemName: (itemId: number) => string | null,
  ) {
    super();
  }

  async start(): Promise<void> {
    this.isRunning = true;
    await this.poll();
  }

  stop(): void {
    this.isRunning = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  async find(query: ListingQuery): Promise<Listing[]> {
    const { server, key, name, quality, level, maxUnitPrice } = query;
    // Scans know no traits or categories, so they cannot answer a search.
    if (query.filters) return [];
    const now = Date.now();
    return this.current(server)
      .filter(
        (scan) =>
          scan.totalPrice / scan.amount <= maxUnitPrice &&
          scan.expiresAt > now &&
          (itemIdOf(scan.key) === itemIdOf(key) ||
            this.getItemName(itemIdOf(scan.key)) === name) &&
          extraOf(scan.key) === extraOf(key) &&
          (quality === null || scan.quality === quality) &&
          (level === null || scan.level === level),
      )
      .map((scan) => ({
        origin: this.origin,
        itemName: name,
        unitPrice: scan.totalPrice / scan.amount,
        amount: scan.amount,
        totalPrice: scan.totalPrice,
        location: scan.location,
        guildName: scan.guildName,
        playerID: `@${scan.seller}`,
        lastSeen: null,
        seenAt: scan.seenAt,
      }));
  }

  getSummary(server: Server): {
    listingCount: number;
    lastSeenAt: number | null;
  } {
    const scans = this.current(server);
    return {
      listingCount: scans.length,
      lastSeenAt: scans.reduce<number | null>(
        (latest, { seenAt }) => Math.max(latest ?? 0, seenAt),
        null,
      ),
    };
  }

  private current(server: Server): ScannedListing[] {
    const oldest = Date.now() - scanLifetime;
    return this.scans[server].filter(({ seenAt }) => seenAt > oldest);
  }

  private async poll(): Promise<void> {
    await this.load();
    if (this.isRunning) {
      this.timer = setTimeout(() => this.poll(), scanPollInterval);
    }
  }

  /** A file that cannot be read yet is tried again at the next poll. */
  private async load(): Promise<void> {
    try {
      const { mtimeMs, size } = await fs.stat(this.filePath);
      const version = `${mtimeMs}:${size}`;
      if (version === this.loadedVersion) return;
      const text = await fs.readFile(this.filePath, 'utf8');
      // The game empties the file before it writes it again.
      if (text.trim() === '') return;
      this.scans = parseScanFile(text);
      this.loadedVersion = version;
      this.emit('changed');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        devLog(`Reading the scans failed: ${error}`);
      }
    }
  }
}
