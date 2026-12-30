import { Listing } from '../../shared/types';
import { readJson, writeFileAtomic } from '../files';
import { devLog } from '../util';

/** Listings stay in a guild store for 30 days at most. */
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The same for a listing wherever it was seen. Sources write locations and
 * player names a little differently, and round unit prices.
 */
export const identify = (listing: Listing): string =>
  JSON.stringify([
    listing.itemName.toLowerCase(),
    listing.guildName?.toLowerCase() ?? null,
    listing.playerID?.replace(/^@/, '').toLowerCase() ?? null,
    listing.totalPrice,
    listing.amount,
  ]);

/** Remembers what the user was told about, also after a restart. */
export class ReportedListings {
  private pendingWrite: Promise<void> = Promise.resolve();

  private constructor(
    private readonly filePath: string,
    private readonly reportedAt: Map<string, number>,
  ) {}

  static async open(filePath: string): Promise<ReportedListings> {
    const saved = await readJson<Record<string, number>>(filePath);
    const oldest = Date.now() - LIFETIME_MS;
    return new ReportedListings(
      filePath,
      new Map(Object.entries(saved ?? {}).filter(([, time]) => time > oldest)),
    );
  }

  /** Returns the listings that were not reported before, and remembers them. */
  takeNew(itemId: string, listings: Listing[]): Listing[] {
    const fresh = listings.filter((listing) => {
      const id = `${itemId} ${identify(listing)}`;
      if (this.reportedAt.has(id)) return false;
      this.reportedAt.set(id, Date.now());
      return true;
    });
    if (fresh.length > 0) this.save();
    return fresh;
  }

  /** Resolves when everything is on disk. */
  settled(): Promise<void> {
    return this.pendingWrite;
  }

  private save(): void {
    const content = JSON.stringify(Object.fromEntries(this.reportedAt));
    this.pendingWrite = this.pendingWrite
      .then(() => writeFileAtomic(this.filePath, content))
      .catch((error) => devLog(`Saving reported listings failed: ${error}`));
  }
}
