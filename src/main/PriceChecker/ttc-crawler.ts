import puppeteer, { Browser, Page } from 'puppeteer';
import { Listing } from '../../shared/types';
import CaptchaError from '../errors';
import { maxListings, pageDelay } from './config';
import { sleep } from './utils';

const TIMEOUT_MS = 60 * 1000;

/** A listing as it is written on TTC's page. */
export type TtcListing = Omit<Listing, 'origin' | 'seenAt'>;

/** Reads the listings on TTC's search result pages, one page at a time. */
export default class Crawler {
  private browser: Browser | null = null;

  private page: Page | null = null;

  private lastPageAt = 0;

  constructor(private readonly delay = pageDelay) {}

  async init(): Promise<void> {
    this.browser = await puppeteer.launch({
      headless: 'new',
      // TTC writes numbers the way the browser's language does.
      args: ['--lang=en-US'],
    });
    this.page = await this.browser.newPage();
    await this.page.setViewport({ width: 1080, height: 1024 });
  }

  async close(): Promise<void> {
    await this.browser?.close();
  }

  /** The listings of a search, following its pages up to `maxCount`. */
  async getPriceData(
    searchUrl: string,
    maxCount = maxListings,
  ): Promise<TtcListing[]> {
    const listings: TtcListing[] = [];
    let url: string | null = searchUrl;
    while (url !== null && listings.length < maxCount) {
      // Pages are read one after the other on purpose.
      // eslint-disable-next-line no-await-in-loop
      const page = await this.getPriceDataPerPage(url);
      listings.push(...page.listings);
      url = page.nextUrl;
    }
    return listings.slice(0, maxCount);
  }

  private async getPriceDataPerPage(
    url: string,
  ): Promise<{ listings: TtcListing[]; nextUrl: string | null }> {
    const { page } = this;
    if (page === null) throw new Error('Page is not initialized');

    await sleep(Math.max(0, this.lastPageAt + this.delay - Date.now()));
    try {
      await page.goto(url, {
        timeout: TIMEOUT_MS,
        waitUntil: 'domcontentloaded',
      });

      const state = await page.waitForFunction(
        () => {
          const captcha = document.querySelector('#g-recaptcha');
          if (captcha && captcha.getClientRects().length > 0) return 'captcha';
          const price = document.querySelector(
            'tbody tr [x-text="formatLocalizedNumber(UnitPrice)"]',
          );
          if (price?.textContent) return 'listings';
          const isEmpty = [...document.querySelectorAll('h3')].some((heading) =>
            heading.textContent?.includes('No trade matches'),
          );
          return isEmpty && 'empty';
        },
        { timeout: TIMEOUT_MS },
      );
      const result = await state.jsonValue();
      if (result === 'captcha') throw new CaptchaError(url);
      if (result === 'empty') return { listings: [], nextUrl: null };
    } finally {
      this.lastPageAt = Date.now();
    }

    const found = await page.evaluate(() => {
      const listings = [...document.querySelectorAll('tbody tr')].map((row) => {
        const read = (selector: string) =>
          row.querySelector(selector)?.textContent?.trim() || null;
        const readNumber = (field: string) =>
          Number(
            (
              read(`[x-text="formatLocalizedNumber(${field})"]`) ?? 'none'
            ).replaceAll(',', ''),
          );
        return {
          itemName: read('.min-w-0 [x-text="Name"]') ?? '',
          unitPrice: readNumber('UnitPrice'),
          amount: readNumber('Amount'),
          totalPrice: readNumber('TotalPrice'),
          location: read('button[x-text*="TraderLocation"]'),
          guildName: read('[x-text="trade.GuildName"]'),
          playerID: read('[x-text="trade.PlayerID"]'),
          lastSeen: read('[x-text*="trade.DiscoverUnixTime"]'),
        };
      });
      const next = document.querySelector<HTMLAnchorElement>(
        'a[aria-label="Next Page"]',
      );
      return {
        listings: listings.filter(
          ({ itemName, unitPrice, amount, totalPrice }) =>
            itemName !== '' && !Number.isNaN(unitPrice + amount + totalPrice),
        ),
        nextUrl: next?.href.startsWith('http') ? next.href : null,
      };
    });
    // The page shows prices, so an empty list would wrongly say "no listings".
    if (found.listings.length === 0) {
      throw new Error('The listings on the page could not be read');
    }
    return found;
  }
}
