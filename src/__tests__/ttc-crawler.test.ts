/** @jest-environment node */
import http from 'http';
import { AddressInfo } from 'net';
import CaptchaError from '../main/errors';
import Crawler from '../main/PriceChecker/ttc-crawler';

// The parts of TTC's result page that the crawler reads, filled in late, the
// way the real page does it.
const row = (name: string, unitPrice: string, amount: string) => `<tr>
  <td><div class="min-w-0"><div x-text="Name">${name}</div></div></td>
  <td><div x-text="trade.PlayerID">@seller</div></td>
  <td>
    <button x-text="StringResource.GetString('TraderLocation' + 1)">Mournhold</button>
    <div x-text="trade.GuildName">Traders</div>
  </td>
  <td>
    <span x-text="formatLocalizedNumber(UnitPrice)">${unitPrice}</span>
    <span x-text="formatLocalizedNumber(Amount)">${amount}</span>
    <span x-text="formatLocalizedNumber(TotalPrice)">1,651,000</span>
  </td>
  <td x-text="formatMinutesElapsed(trade.DiscoverUnixTime)">5 minutes ago</td>
</tr>`;

const PAGES: Record<string, string> = {
  '/first': `<table><tbody>${row('Dreugh Wax', '8,255.5', '200')}</tbody></table>
    <a aria-label="Next Page" href="/second">next</a>`,
  '/second': `<table><tbody>${row('Dreugh Wax', '7,000', '1,000')}</tbody></table>
    <a aria-label="Next Page" href="javascript:void(0)">next</a>`,
  '/no-amount': `<table><tbody>${row('Dreugh Wax', '7,000', '1').replace(
    '(Amount)',
    '(Quantity)',
  )}</tbody></table>`,
  '/no-name': `<table><tbody>${row('Dreugh Wax', '7,000', '1').replace(
    '"Name"',
    '"ItemName"',
  )}</tbody></table>`,
  '/empty': '<h3>No trade matches your constraint</h3>',
  '/captcha': '<div id="g-recaptcha"></div>',
};

const render = (content: string) => `<!doctype html><body>
  <div style="display: none"><div id="g-recaptcha"></div></div>
  <main></main>
  <script>setTimeout(() => {
    const isCaptcha = location.pathname === '/captcha';
    if (isCaptcha) document.querySelector('div').remove();
    document.querySelector('main').innerHTML = ${JSON.stringify(content)};
  }, 50)</script></body>`;

const crawler = new Crawler(0);
const site = http.createServer((request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end(render(PAGES[request.url ?? ''] ?? ''));
});
let origin: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    site.listen(0, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  await crawler.init();
}, 30_000);

afterAll(async () => {
  await crawler.close();
  site.close();
});

describe('Crawler', () => {
  it('reads listings and follows the pages', async () => {
    const listings = await crawler.getPriceData(`${origin}/first`);
    expect(listings).toHaveLength(2);
    expect(listings[0]).toEqual({
      itemName: 'Dreugh Wax',
      unitPrice: 8255.5,
      amount: 200,
      totalPrice: 1651000,
      location: 'Mournhold',
      guildName: 'Traders',
      playerID: '@seller',
      lastSeen: '5 minutes ago',
    });
    expect(listings[1].amount).toBe(1000);
  });

  it('stops at the limit', async () => {
    expect(await crawler.getPriceData(`${origin}/first`, 1)).toHaveLength(1);
  });

  it('knows an empty result from a page that is still loading', async () => {
    expect(await crawler.getPriceData(`${origin}/empty`)).toEqual([]);
  });

  it.each(['/no-amount', '/no-name'])(
    'does not take a changed page for an empty one (%s)',
    async (path) => {
      await expect(crawler.getPriceData(origin + path)).rejects.toThrow(
        'could not be read',
      );
    },
  );

  it('reports a captcha instead of touching it', async () => {
    const url = `${origin}/captcha`;
    await expect(crawler.getPriceData(url)).rejects.toEqual(
      new CaptchaError(url),
    );
  });
});
