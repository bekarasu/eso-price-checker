import { app, BrowserWindow, net } from 'electron';
import path from 'path';
import { channels } from '../shared/channels';
import { ScanStatus, Server, WatchedItem } from '../shared/types';
import { registerIpc } from './ipc';
import { FoundListings, ListingBoard } from './listings/listing-board';
import { toQuery } from './listings/listing-source';
import { ReportedListings } from './listings/reported-listings';
import { TtcListings } from './listings/ttc-listings';
import { CombinedProvider } from './market/combined-provider';
import { Fetch } from './market/download';
import { EsoHubProvider } from './market/eso-hub-provider';
import { EsouiClient } from './market/esoui-client';
import { MarketService } from './market/market-service';
import { TtcSource } from './market/ttc-source';
import { PriceChecker } from './PriceChecker';
import { ADDON_NAME, GameAddon, toWatchlistFile } from './scans/game-addon';
import { GameScans } from './scans/game-scans';
import { SettingsStore } from './settings-store';
import { devLog, getAssetPath } from './util';
import { notifyCaptcha, notifyFound } from './watchlist/notify';
import { Watchlist } from './watchlist/watchlist';
import { createMainWindow } from './window';

const GAME_FOLDER = 'Elder Scrolls Online/live';

if (
  process.env.NODE_ENV === 'development' ||
  process.env.DEBUG_PROD === 'true'
) {
  // eslint-disable-next-line global-require
  require('electron-debug')({ showDevTools: false });
}

let mainWindow: BrowserWindow | null = null;

const send = (channel: string, ...args: unknown[]): void => {
  mainWindow?.webContents.send(channel, ...args);
};

const focusWindow = (): void => {
  if (mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.show();
  mainWindow?.focus();
};

const run = async (): Promise<void> => {
  await app.whenReady();

  const dataPath = app.getPath('userData');
  const gamePath = path.join(app.getPath('documents'), GAME_FOLDER);
  const store = await SettingsStore.open(path.join(dataPath, 'settings.json'));
  const fetch: Fetch = (url, init) => net.fetch(url, init);
  const provider = new CombinedProvider(
    new EsoHubProvider(
      new EsouiClient(fetch),
      path.join(dataPath, 'market'),
      path.join(gamePath, 'AddOns', 'LibEsoHubPrices'),
    ),
    new TtcSource(fetch, path.join(dataPath, 'market', 'ttc')),
  );
  const market = new MarketService(provider, store.get().server);
  const watchlist = new Watchlist(store, market);

  const getServer = () => market.getStatus().server;

  const board = new ListingBoard(
    watchlist,
    getServer,
    await ReportedListings.open(path.join(dataPath, 'reported.json')),
  );
  const checker = new PriceChecker(
    watchlist,
    getServer,
    board,
    () => new TtcListings(),
  );
  const scans = new GameScans(
    path.join(gamePath, 'SavedVariables', `${ADDON_NAME}.lua`),
    (itemId) => market.getCatalog().getName(itemId),
  );
  const addon = new GameAddon(gamePath, getAssetPath('addon', ADDON_NAME));

  const getScanStatus = async (): Promise<ScanStatus> => ({
    addon: await addon.getState(),
    ...scans.getSummary(getServer()),
  });

  const sendScanStatus = async () =>
    send(channels.scanStatusChanged, await getScanStatus());

  const writeAddonWatchlist = async (): Promise<void> => {
    const { watchlists } = store.get();
    const queries = (Object.keys(watchlists) as Server[]).flatMap((server) =>
      watchlists[server].map((item) =>
        toQuery({ ...item, entry: null }, server),
      ),
    );
    await addon
      .writeWatchlist(
        toWatchlistFile(queries, (name) =>
          market.getCatalog().getItemIds(name),
        ),
      )
      .catch((error) => devLog(`Writing the add-on's list failed: ${error}`));
  };

  const onWatchlistChanged = (): void => {
    checker.watchlistChanged();
    board.lookUpAll(scans);
    writeAddonWatchlist();
    sendScanStatus();
  };

  const installAddon = async (): Promise<void> => {
    await addon.install();
    await writeAddonWatchlist();
    await sendScanStatus();
  };

  const showItem = ({ key, name, target, filters }: WatchedItem): void => {
    focusWindow();
    send(channels.showItem, { key, name, target, filters });
  };

  market.on('status', (status) => send(channels.statusChanged, status));
  const sendWatchlist = () => send(channels.watchlistChanged, board.getRows());
  market.on('prices', () => {
    sendWatchlist();
    // Names of items are only known once there are prices.
    board.lookUpAll(scans);
    writeAddonWatchlist();
  });
  scans.on('changed', () => {
    board.lookUpAll(scans);
    sendScanStatus();
  });
  board.on('results', sendWatchlist);
  checker.on('status', (status) => send(channels.checkStatusChanged, status));
  board.on('found', ({ item, listings }: FoundListings) =>
    notifyFound(item, listings, () => showItem(item)),
  );
  checker.on('captcha', () => notifyCaptcha(focusWindow));

  registerIpc({
    market,
    watchlist,
    board,
    checker,
    store,
    onWatchlistChanged,
    getScanStatus,
    installAddon,
  });

  const openWindow = (): void => {
    mainWindow = createMainWindow(store);
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  };

  app.on('second-instance', focusWindow);
  app.on('activate', () => {
    if (mainWindow === null) openWindow();
  });
  app.on('before-quit', () => {
    market.stop();
    checker.stop();
    scans.stop();
  });

  openWindow();
  if (store.get().isChecking) checker.start();
  scans.start();
  await market.start();
};

app.on('window-all-closed', () => {
  // On macOS apps stay active until the user quits them from the menu.
  if (process.platform !== 'darwin') app.quit();
});

// Windows shows notifications only for apps that declare their identity.
app.setAppUserModelId('com.bek.eso-price-checker');

// A second copy would overwrite the first one's settings.
if (app.requestSingleInstanceLock()) {
  run().catch((error) => devLog(`Startup failed: ${error}`));
} else {
  app.quit();
}
