/** @jest-environment node */
import { createHash } from 'crypto';
import { strToU8, zipSync } from 'fflate';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { Fetch } from '../main/market/download';
import { EsoHubProvider } from '../main/market/eso-hub-provider';
import { EsouiClient } from '../main/market/esoui-client';

const priceFile = (price: number, seconds: number) =>
  `["54177:34:1:0"]="tl:1,a:${price},m:${price},l:${price}",},\n["ts"] = ${seconds},`;

const pricesZip = (price: number, seconds: number, parts = 1) =>
  zipSync(
    Object.fromEntries([
      ['LibEsoHubPrices/LibEsoHubPrices.lua', strToU8('code')],
      ...Array.from({ length: parts }, (_, index) => [
        `LibEsoHubPrices/PriceDataEU${index + 1}.lua`,
        strToU8(priceFile(price, seconds)),
      ]),
    ]),
  );

const namesZip = zipSync({
  'LibMultilingualName/en/GetRawItemName_en.lua': strToU8(
    '[54177]="dreugh wax",',
  ),
});

let root: string;
let cachePath: string;
let localPath: string;
let packages: Record<string, Uint8Array>;
let damaged: boolean;
let requests: string[];

const fakeFetch: Fetch = async (url) => {
  requests.push(url);
  const details = url.match(/filedetails\/(\d+)\.json$/);
  if (details) {
    const md5 = createHash('md5').update(packages[details[1]]).digest('hex');
    return Response.json([
      {
        UIVersion: md5,
        UIMD5: md5,
        UIDownload: `https://cdn.esoui.com/getfile.php?id=${details[1]}`,
      },
    ]);
  }
  const archive = packages[new URL(url).searchParams.get('id') ?? ''];
  return new Response(damaged ? archive.slice(0, 40) : archive);
};

const downloads = () => requests.filter((url) => url.includes('cdn.esoui.com'));

const createProvider = () =>
  new EsoHubProvider(new EsouiClient(fakeFetch), cachePath, localPath);

const averagePrice = async (provider: EsoHubProvider) =>
  (await provider.load('eu'))?.entries[0].prices[0].listings?.average;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'eso-hub-provider-'));
  cachePath = path.join(root, 'cache');
  localPath = path.join(root, 'LibEsoHubPrices');
  packages = { 4095: pricesZip(100, 1000), 2666: namesZip };
  damaged = false;
  requests = [];
});

afterEach(() => fs.rm(root, { recursive: true, force: true }));

describe('EsoHubProvider', () => {
  it('has nothing to show before the first download', async () => {
    const provider = createProvider();
    expect(await provider.latestPricesFrom('eu')).toBeNull();
    expect(await provider.load('eu')).toBeNull();
  });

  it('downloads prices and names, then reads them from disk', async () => {
    const provider = createProvider();
    await provider.sync();
    const snapshot = await provider.load('eu');
    expect(snapshot).toMatchObject({ pricesFrom: 1000000, isLocal: false });
    expect(snapshot?.entries).toHaveLength(1);
    expect(snapshot?.entries[0]).toMatchObject({
      name: 'Dreugh Wax',
      prices: [{ listings: { average: 100 } }],
    });
    expect(await provider.load('na')).toBeNull();
  });

  it('downloads again only when a new release is out', async () => {
    const provider = createProvider();
    await provider.sync();
    await provider.sync();
    expect(downloads()).toHaveLength(2);

    packages[4095] = pricesZip(200, 2000);
    await provider.sync();
    expect(downloads()).toHaveLength(3);
    expect(await averagePrice(provider)).toBe(200);
  });

  it('drops files that a newer release no longer has', async () => {
    const provider = createProvider();
    packages[4095] = pricesZip(100, 1000, 3);
    await provider.sync();
    packages[4095] = pricesZip(200, 2000, 1);
    await provider.sync();
    expect((await provider.load('eu'))?.entries).toHaveLength(1);
  });

  it('keeps the saved prices when a download is damaged', async () => {
    const provider = createProvider();
    await provider.sync();
    packages[4095] = pricesZip(200, 2000);
    damaged = true;
    await expect(provider.sync()).rejects.toThrow('incomplete or damaged');
    expect(await averagePrice(provider)).toBe(100);
  });

  it('uses the ESO-Hub client’s folder only while it is newer', async () => {
    const provider = createProvider();
    await provider.sync();
    await fs.mkdir(localPath, { recursive: true });
    const localFile = path.join(localPath, 'PriceDataEU1.lua');

    await fs.writeFile(localFile, priceFile(300, 3000));
    expect(await provider.load('eu')).toMatchObject({
      isLocal: true,
      pricesFrom: 3000000,
    });

    await fs.writeFile(localFile, priceFile(50, 500));
    expect((await provider.load('eu'))?.isLocal).toBe(false);
  });

  it('refuses downloads from other hosts', async () => {
    const client = new EsouiClient(async () =>
      Response.json([
        { UIVersion: '1', UIMD5: 'x', UIDownload: 'https://example.com/a.zip' },
      ]),
    );
    await expect(client.getLatestRelease(4095)).rejects.toThrow('unusable');
  });
});
