import { ipcMain, shell } from 'electron';
import { channels } from '../shared/channels';
import { PriceSource, ScanStatus, Server, WatchlistRow } from '../shared/types';
import { listingUrl, ttcSearchUrl } from './listing-links';
import { ListingBoard } from './listings/listing-board';
import { MarketService } from './market/market-service';
import { parseFilters } from './parse-filters';
import { PriceChecker } from './PriceChecker';
import { SettingsStore } from './settings-store';
import { Watchlist } from './watchlist/watchlist';

const parseServer = (value: unknown): Server => {
  if (value === 'eu' || value === 'na') return value;
  throw new Error('Unknown server');
};

const parseSite = (value: unknown): PriceSource => {
  if (value === 'eso-hub' || value === 'ttc') return value;
  throw new Error('Unknown listing site');
};

const parseTarget = (value: unknown): number => {
  if (Number.isSafeInteger(value) && (value as number) > 0) {
    return value as number;
  }
  throw new Error('A target must be a whole amount of gold above zero');
};

interface Services {
  market: MarketService;
  watchlist: Watchlist;
  board: ListingBoard;
  checker: PriceChecker;
  store: SettingsStore;
  /** Has every source look at the watchlist again. */
  onWatchlistChanged: () => void;
  getScanStatus: () => Promise<ScanStatus>;
  installAddon: () => Promise<void>;
}

export const registerIpc = ({
  market,
  watchlist,
  board,
  checker,
  store,
  onWatchlistChanged,
  getScanStatus,
  installAddon,
}: Services): void => {
  ipcMain.handle(channels.getStatus, () => market.getStatus());

  ipcMain.handle(channels.setServer, async (_event, value: unknown) => {
    const server = parseServer(value);
    await store.update({ server });
    await market.setServer(server);
    onWatchlistChanged();
    return market.getStatus();
  });

  ipcMain.handle(channels.refresh, () => market.refresh());

  ipcMain.handle(channels.search, (_event, query: unknown) =>
    market.getCatalog().search(String(query)),
  );

  ipcMain.handle(channels.getItem, (_event, name: unknown) =>
    market.getCatalog().getItem(String(name)),
  );

  ipcMain.handle(channels.getMostSold, () => market.getCatalog().mostSold());

  ipcMain.handle(channels.getWatchlist, () => board.getRows());

  ipcMain.handle(
    channels.watch,
    async (_event, key: unknown, target: unknown): Promise<WatchlistRow[]> => {
      await watchlist.watch(String(key), parseTarget(target));
      onWatchlistChanged();
      return board.getRows();
    },
  );

  ipcMain.handle(
    channels.watchSearch,
    async (
      _event,
      filters: unknown,
      target: unknown,
      replacedKey: unknown,
    ): Promise<WatchlistRow[]> => {
      await watchlist.watchSearch(
        parseFilters(filters),
        parseTarget(target),
        replacedKey === null ? null : String(replacedKey),
      );
      onWatchlistChanged();
      return board.getRows();
    },
  );

  ipcMain.handle(
    channels.unwatch,
    async (_event, key: unknown): Promise<WatchlistRow[]> => {
      await watchlist.unwatch(String(key));
      onWatchlistChanged();
      return board.getRows();
    },
  );

  ipcMain.handle(
    channels.openListings,
    async (_event, site: unknown, key: unknown) => {
      const entry = market.getCatalog().getEntry(String(key));
      if (!entry) throw new Error('Unknown item');
      const target =
        watchlist.getItems().find((item) => item.key === entry.key)?.target ??
        null;
      const { server } = market.getStatus();
      await shell.openExternal(
        listingUrl(parseSite(site), server, entry, target),
      );
    },
  );

  ipcMain.handle(
    channels.openSearch,
    async (_event, filters: unknown, target: unknown) => {
      await shell.openExternal(
        ttcSearchUrl(
          market.getStatus().server,
          parseFilters(filters),
          target === null ? null : parseTarget(target),
        ),
      );
    },
  );

  ipcMain.handle(channels.getCheckStatus, () => checker.getStatus());

  ipcMain.handle(channels.startChecking, async () => {
    checker.start();
    await store.update({ isChecking: true });
  });

  ipcMain.handle(channels.stopChecking, async () => {
    checker.stop();
    await store.update({ isChecking: false });
  });

  ipcMain.handle(channels.checkNow, () => checker.checkNow());

  ipcMain.handle(channels.openBlockedSearch, async () => {
    const url = checker.getBlockedUrl();
    if (url !== null) await shell.openExternal(url);
  });

  ipcMain.handle(channels.getScanStatus, getScanStatus);

  ipcMain.handle(channels.installAddon, installAddon);
};
