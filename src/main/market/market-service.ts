import { EventEmitter } from 'events';
import { MarketStatus, PriceSource, Server } from '../../shared/types';
import { devLog } from '../util';
import { Catalog } from './catalog';
import { PriceProvider } from './price-provider';

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

const DOWNLOAD_SITES: Record<PriceSource, string> = {
  'eso-hub': 'ESOUI',
  ttc: 'Tamriel Trade Centre',
};

const describeFailure = (unreachable: PriceSource[]): string | null =>
  unreachable.length === 0
    ? null
    : `Could not reach ${unreachable
        .map((source) => DOWNLOAD_SITES[source])
        .join(' or ')} to look for newer prices.`;

/**
 * Keeps one server's prices in memory and up to date.
 *
 * Emits `status` whenever the status changes and `prices` when the catalog was
 * replaced.
 */
export class MarketService extends EventEmitter {
  private catalog = new Catalog([]);

  private status: MarketStatus;

  private activeRefresh: { server: Server; done: Promise<void> } | null = null;

  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly provider: PriceProvider,
    server: Server,
  ) {
    super();
    this.status = MarketService.emptyStatus(server);
  }

  private static emptyStatus(server: Server): MarketStatus {
    return {
      server,
      phase: 'loading',
      refreshing: false,
      revision: null,
      sources: [],
      itemCount: 0,
      error: null,
    };
  }

  getStatus(): MarketStatus {
    return this.status;
  }

  getCatalog(): Catalog {
    return this.catalog;
  }

  /** Shows saved prices right away, then looks for newer ones. */
  async start(): Promise<void> {
    this.timer = setInterval(() => this.refresh(), REFRESH_INTERVAL_MS);
    await this.reload();
    await this.refresh();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async setServer(server: Server): Promise<void> {
    if (server === this.status.server) return;
    this.catalog = new Catalog([]);
    this.status = {
      ...MarketService.emptyStatus(server),
      refreshing: this.status.refreshing,
    };
    this.emit('status', this.status);
    await this.reload();
    this.refresh();
  }

  /**
   * Concurrent calls for one server share a refresh. Refreshes for different
   * servers run one after the other, because they write some of the same files.
   */
  refresh(): Promise<void> {
    const { server } = this.status;
    if (this.activeRefresh?.server === server) return this.activeRefresh.done;

    const previous = this.activeRefresh?.done ?? Promise.resolve();
    const refresh = {
      server,
      done: previous
        .then(() => this.runRefresh(server))
        .finally(() => {
          if (this.activeRefresh === refresh) this.activeRefresh = null;
        }),
    };
    this.activeRefresh = refresh;
    return refresh.done;
  }

  private async runRefresh(server: Server): Promise<void> {
    // Switching servers starts a refresh of its own, so this one can stop.
    if (server !== this.status.server) return;
    this.update({ refreshing: true });
    const unreachable = await this.provider.sync(server);
    if (server !== this.status.server) return;

    await this.reload();
    if (server !== this.status.server) return;
    this.update({
      refreshing: false,
      error: describeFailure(unreachable),
      phase: this.status.phase === 'ready' ? 'ready' : 'unavailable',
    });
  }

  /** Replaces the catalog if the prices on disk are not the ones in memory. */
  private async reload(): Promise<void> {
    const { server } = this.status;
    try {
      const revision = await this.provider.revision(server);
      if (revision === null || revision === this.status.revision) return;

      const snapshot = await this.provider.load(server);
      // The user may have switched servers while the files were being read.
      if (!snapshot || server !== this.status.server) return;

      this.catalog = new Catalog(snapshot.entries);
      this.update({
        phase: 'ready',
        revision,
        sources: snapshot.sources,
        itemCount: this.catalog.size,
      });
      this.emit('prices');
    } catch (cause) {
      devLog(`Reading saved prices failed: ${cause}`);
    }
  }

  private update(change: Partial<MarketStatus>): void {
    this.status = { ...this.status, ...change };
    this.emit('status', this.status);
  }
}
