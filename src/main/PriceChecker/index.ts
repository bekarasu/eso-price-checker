import { EventEmitter } from 'events';
import { CheckStatus, Server } from '../../shared/types';
import CaptchaError from '../errors';
import { ListingBoard } from '../listings/listing-board';
import {
  ListingSession,
  toQuery,
  WatchedEntry,
} from '../listings/listing-source';
import { devLog } from '../util';
import { Watchlist } from '../watchlist/watchlist';
import { checkInterval } from './config';

interface Check {
  target: number;
  dueAt: number;
}

/**
 * Looks up every watched item in a listing source, again and again, and puts
 * what it finds on the board. It does not know which source that is.
 *
 * Events: `status` (CheckStatus), `captcha`.
 */
export class PriceChecker extends EventEmitter {
  private status: CheckStatus = {
    isRunning: false,
    checking: null,
    nextCheckAt: null,
    problem: null,
  };

  private readonly checks = new Map<string, Check>();

  /** Replaced on every start, so that an older run notices it is over. */
  private session: symbol | null = null;

  /** Ends the wait for the next check. */
  private wake: (() => void) | null = null;

  private blockedUrl: string | null = null;

  constructor(
    private readonly watchlist: Watchlist,
    private readonly getServer: () => Server,
    private readonly board: Pick<ListingBoard, 'put'>,
    private readonly createSource: () => ListingSession,
  ) {
    super();
  }

  getStatus(): CheckStatus {
    return this.status;
  }

  /** The search that the source wants a person to confirm. */
  getBlockedUrl(): string | null {
    return this.blockedUrl;
  }

  start(): void {
    if (this.session !== null) return;
    this.session = Symbol('session');
    this.blockedUrl = null;
    this.update({ isRunning: true, problem: null });
    this.run(this.session);
  }

  stop(): void {
    this.session = null;
    this.update({ isRunning: false, checking: null, nextCheckAt: null });
    this.wake?.();
  }

  /** Looks everything up again without waiting for the interval. */
  checkNow(): void {
    this.checks.clear();
    this.wake?.();
  }

  /** Call after items, targets or the server changed. New ones go first. */
  watchlistChanged(): void {
    this.wake?.();
  }

  private async run(session: symbol): Promise<void> {
    while (session === this.session) {
      if (this.nextDue()) {
        // eslint-disable-next-line no-await-in-loop
        await this.checkDueItems(session);
      } else {
        // eslint-disable-next-line no-await-in-loop
        await this.waitForNextDue();
      }
    }
  }

  private async checkDueItems(session: symbol): Promise<void> {
    const source = this.createSource();
    try {
      try {
        await source.open();
      } catch (error) {
        devLog(`Starting the browser failed: ${error}`);
        this.watchlist.getItems().forEach((item) => {
          this.finish(item, this.getServer());
          this.board.put(source.origin, this.getServer(), item, null);
        });
        if (session === this.session) this.update({ problem: 'browser' });
        return;
      }

      for (
        let item = this.nextDue();
        item && session === this.session;
        item = this.nextDue()
      ) {
        this.update({ checking: item.name, nextCheckAt: null });
        // eslint-disable-next-line no-await-in-loop
        await this.checkItem(source, item, session);
      }
    } finally {
      if (session === this.session) this.update({ checking: null });
      await source.close().catch((error) => devLog(`${error}`));
    }
  }

  private async checkItem(
    source: ListingSession,
    item: WatchedEntry,
    session: symbol,
  ): Promise<void> {
    const server = this.getServer();
    try {
      const listings = await source.find(toQuery(item, server));
      if (session !== this.session) return;
      this.finish(item, server);
      this.update({ problem: null });
      this.board.put(source.origin, server, item, listings);
    } catch (error) {
      if (session !== this.session) return;
      devLog(`Checking ${item.name} failed: ${error}`);
      if (error instanceof CaptchaError) {
        this.stop();
        this.blockedUrl = error.url;
        this.update({ problem: 'captcha' });
        this.emit('captcha');
      } else {
        this.finish(item, server);
        this.update({ problem: 'failed' });
        this.board.put(source.origin, server, item, null);
      }
    }
  }

  private finish({ key, target }: WatchedEntry, server: Server): void {
    this.checks.set(`${server}:${key}`, {
      target,
      dueAt: Date.now() + checkInterval,
    });
  }

  /** A changed target has to be looked up again. */
  private dueAt({ key, target }: WatchedEntry): number {
    const check = this.checks.get(`${this.getServer()}:${key}`);
    return check?.target === target ? check.dueAt : 0;
  }

  private nextDue(): WatchedEntry | undefined {
    const now = Date.now();
    return this.watchlist
      .getItems()
      .filter((item) => this.dueAt(item) <= now)
      .sort((a, b) => this.dueAt(a) - this.dueAt(b))[0];
  }

  private async waitForNextDue(): Promise<void> {
    const times = this.watchlist.getItems().map((item) => this.dueAt(item));
    const nextCheckAt = times.length > 0 ? Math.min(...times) : null;
    this.update({ nextCheckAt });
    let timer: NodeJS.Timeout | undefined;
    await new Promise<void>((resolve) => {
      this.wake = resolve;
      if (nextCheckAt !== null) {
        timer = setTimeout(resolve, Math.max(0, nextCheckAt - Date.now()));
      }
    });
    clearTimeout(timer);
  }

  private update(change: Partial<CheckStatus>): void {
    this.status = { ...this.status, ...change };
    this.emit('status', this.status);
  }
}
