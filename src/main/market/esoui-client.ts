import { createHash } from 'crypto';
import { Fetch, request, unzipText } from './download';

export interface AddonRelease {
  version: string;
  md5: string;
  url: string;
}

const API_URL = 'https://api.mmoui.com/v3/game/ESO/filedetails';

const isEsouiUrl = (url: string): boolean => {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && hostname.endsWith('.esoui.com');
};

/**
 * Talks to ESOUI, the add-on site that Minion installs from. Its API is open to
 * programs, so there is no captcha between the app and the price data.
 */
export class EsouiClient {
  constructor(private readonly fetch: Fetch) {}

  async getLatestRelease(addonId: number): Promise<AddonRelease> {
    const response = await request(this.fetch, `${API_URL}/${addonId}.json`);
    const [details] = (await response.json()) as Record<string, string>[];
    const release = {
      version: details?.UIVersion,
      md5: details?.UIMD5,
      url: details?.UIDownload,
    };
    if (!release.version || !release.md5 || !isEsouiUrl(release.url)) {
      throw new Error(`ESOUI returned unusable details for add-on ${addonId}`);
    }
    return release;
  }

  async download(
    release: AddonRelease,
    isWanted: (fileName: string) => boolean,
  ): Promise<Map<string, string>> {
    const response = await request(this.fetch, release.url);
    const archive = new Uint8Array(await response.arrayBuffer());
    const md5 = createHash('md5').update(archive).digest('hex');
    if (md5 !== release.md5) {
      throw new Error('The ESOUI download was incomplete or damaged');
    }
    return unzipText(archive, isWanted);
  }
}
