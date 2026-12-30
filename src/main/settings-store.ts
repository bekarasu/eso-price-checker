import { Server, WatchedItem } from '../shared/types';
import { readJson, writeFileAtomic } from './files';

export interface Settings {
  server: Server;
  watchlists: Record<Server, WatchedItem[]>;
  /** False after the user stopped the price check. */
  isChecking: boolean;
  windowBounds: Electron.Rectangle | null;
}

const DEFAULTS: Settings = {
  server: 'eu',
  watchlists: { eu: [], na: [] },
  isChecking: true,
  windowBounds: null,
};

/** The user's choices, kept in one JSON file in the app's data folder. */
export class SettingsStore {
  private pendingWrite: Promise<void> = Promise.resolve();

  private constructor(
    private readonly filePath: string,
    private settings: Settings,
  ) {}

  static async open(filePath: string): Promise<SettingsStore> {
    const saved = await readJson<Partial<Settings>>(filePath);
    return new SettingsStore(filePath, {
      ...DEFAULTS,
      ...saved,
      watchlists: { ...DEFAULTS.watchlists, ...saved?.watchlists },
    });
  }

  get(): Readonly<Settings> {
    return this.settings;
  }

  /** Writes are queued so that an older state can never overwrite a newer one. */
  update(change: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...change };
    const content = JSON.stringify(this.settings, null, 2);
    this.pendingWrite = this.pendingWrite
      .catch(() => {})
      .then(() => writeFileAtomic(this.filePath, content));
    return this.pendingWrite;
  }
}
