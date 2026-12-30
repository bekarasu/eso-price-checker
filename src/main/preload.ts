import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import { channels } from '../shared/channels';
import { PricesApi } from '../shared/types';

const subscribe = <Args extends unknown[]>(
  channel: string,
  listener: (...args: Args) => void,
): (() => void) => {
  const handler = (_event: IpcRendererEvent, ...args: unknown[]) =>
    listener(...(args as Args));
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
};

const api: PricesApi = {
  getStatus: () => ipcRenderer.invoke(channels.getStatus),
  setServer: (server) => ipcRenderer.invoke(channels.setServer, server),
  refresh: () => ipcRenderer.invoke(channels.refresh),
  search: (query) => ipcRenderer.invoke(channels.search, query),
  getItem: (name) => ipcRenderer.invoke(channels.getItem, name),
  getMostSold: () => ipcRenderer.invoke(channels.getMostSold),
  getWatchlist: () => ipcRenderer.invoke(channels.getWatchlist),
  watch: (key, target) => ipcRenderer.invoke(channels.watch, key, target),
  watchSearch: (filters, target, replacedKey) =>
    ipcRenderer.invoke(channels.watchSearch, filters, target, replacedKey),
  unwatch: (key) => ipcRenderer.invoke(channels.unwatch, key),
  openListings: (site, key) =>
    ipcRenderer.invoke(channels.openListings, site, key),
  openSearch: (filters, target) =>
    ipcRenderer.invoke(channels.openSearch, filters, target),
  getCheckStatus: () => ipcRenderer.invoke(channels.getCheckStatus),
  startChecking: () => ipcRenderer.invoke(channels.startChecking),
  stopChecking: () => ipcRenderer.invoke(channels.stopChecking),
  checkNow: () => ipcRenderer.invoke(channels.checkNow),
  openBlockedSearch: () => ipcRenderer.invoke(channels.openBlockedSearch),
  getScanStatus: () => ipcRenderer.invoke(channels.getScanStatus),
  installAddon: () => ipcRenderer.invoke(channels.installAddon),
  onStatus: (listener) => subscribe(channels.statusChanged, listener),
  onCheckStatus: (listener) => subscribe(channels.checkStatusChanged, listener),
  onScanStatus: (listener) => subscribe(channels.scanStatusChanged, listener),
  onWatchlist: (listener) => subscribe(channels.watchlistChanged, listener),
  onShowItem: (listener) => subscribe(channels.showItem, listener),
};

contextBridge.exposeInMainWorld('prices', api);
