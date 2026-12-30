import {
  MarketEntry,
  PriceSource,
  Server,
  SourceStatus,
} from '../../shared/types';

export interface MarketSnapshot {
  entries: MarketEntry[];
  /** The source to trust first comes first. */
  sources: SourceStatus[];
}

export interface PriceProvider {
  /**
   * Fetches anything newer than what is stored on disk. Resolves to the sources
   * that could not be reached; the others are up to date.
   */
  sync(server: Server): Promise<PriceSource[]>;
  /** Identifies the prices on disk, or null if there are none. */
  revision(server: Server): Promise<string | null>;
  load(server: Server): Promise<MarketSnapshot | null>;
}
