import { app, BrowserWindow, screen } from 'electron';
import path from 'path';
import { SettingsStore } from './settings-store';
import { devLog, getAssetPath, resolveHtmlPath } from './util';

const BACKGROUND = '#131516';
const TITLE_BAR_HEIGHT = 48;

/** The saved position, unless the monitor it was on is gone. */
const usableBounds = (
  bounds: Electron.Rectangle | null,
): Partial<Electron.Rectangle> => {
  if (!bounds) return {};
  const { workArea } = screen.getDisplayMatching(bounds);
  const isVisible =
    bounds.x < workArea.x + workArea.width - 100 &&
    bounds.x + bounds.width > workArea.x + 100 &&
    bounds.y >= workArea.y - 10 &&
    bounds.y < workArea.y + workArea.height - 100;
  return isVisible ? bounds : {};
};

export const createMainWindow = (store: SettingsStore): BrowserWindow => {
  const window = new BrowserWindow({
    show: false,
    width: 1120,
    height: 740,
    ...usableBounds(store.get().windowBounds),
    minWidth: 980,
    minHeight: 560,
    backgroundColor: BACKGROUND,
    icon: getAssetPath('icon.png'),
    title: 'ESO Price Checker',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: BACKGROUND,
      symbolColor: '#c5c29e',
      height: TITLE_BAR_HEIGHT - 1,
    },
    webPreferences: {
      preload: app.isPackaged
        ? path.join(__dirname, 'preload.js')
        : path.join(__dirname, '../../.erb/dll/preload.js'),
    },
  });

  window.setMenu(null);
  window.once('ready-to-show', () => {
    if (process.env.START_MINIMIZED) {
      window.minimize();
    } else {
      window.show();
    }
  });

  const rememberBounds = () =>
    store.update({ windowBounds: window.getNormalBounds() });
  window.on('moved', rememberBounds);
  window.on('resized', rememberBounds);

  // The app is one local page; anything else belongs in the user's browser.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());

  window
    .loadURL(resolveHtmlPath('index.html'))
    .catch((error) => devLog(`Loading the window failed: ${error}`));
  return window;
};
