import { Catalog } from '../main/market/catalog';
import {
  parseItemNames,
  parsePriceFile,
  toMarketEntry,
} from '../main/market/eso-hub-parsers';

const PRICES = `if LibEsoHubPrices == nil then return end
LibEsoHubPrices.internal.AddPriceData("PriceDataEU",
{
["data"] = {
["54177:34:1:0:0:0:0:0:0:0"]="tl:171251,a:7854,m:10000,l:6000,sl:7590,sm:7749,sltl:57851,sla:7454,slm:9000,sll:5900,slsl:7375,slsm:7390",["97875:359:50:0:0:0:0:0:0:0"]="sltl:1,sla:144,slm:144,sll:144",["97875:364:50:0:0:0:0:0:0:0"]="tl:9,a:900,m:950,l:800",
["1:20:16:0:0:0:0:0:0:0"]="tl:500,a:5,m:9,l:1",
},
["ts"] = 1797821541,
})`;

const NAMES = `LibMultilingualName_GetRawItemName_Data["en"] = {
[54177]="dreugh wax",
[97875]="Bow of the \\"Red\\" Eagle",
[1]="robe of wax and shadow^n",
[2]="Fleshfly Larva||Fleshfly Larvae",
}`;

const names = parseItemNames(NAMES);
const file = parsePriceFile(PRICES);
const entries = [...file.prices].map(([key, value]) =>
  toMarketEntry(key, value, names),
);
const catalog = new Catalog(entries);

describe('parsers', () => {
  it('reads the time the prices were generated', () => {
    expect(file.generatedAt).toBe(1797821541000);
  });

  it('formats names the way the game shows them', () => {
    expect([...names.values()]).toEqual([
      'Dreugh Wax',
      'Bow of the "Red" Eagle',
      'Robe of Wax and Shadow',
      'Fleshfly Larva',
    ]);
  });

  it('keeps listings and sales apart', () => {
    expect(entries[0]).toMatchObject({
      name: 'Dreugh Wax',
      quality: 4,
      level: null,
      prices: [
        {
          source: 'eso-hub',
          listings: { count: 171251, low: 6000, suggestedLow: 7590 },
          sales: { count: 57851, low: 5900, suggestedLow: 7375 },
        },
      ],
    });
    expect(entries[1].prices[0].listings).toBeNull();
    expect(entries[2].prices[0].sales).toBeNull();
  });

  it('labels quality and level', () => {
    expect(entries.map(({ quality, level }) => [quality, level])).toEqual([
      [4, null],
      [1, 210],
      [4, 210],
      [0, 16],
    ]);
  });

  it('falls back to the id when a name is missing', () => {
    expect(toMarketEntry('9:30:1', 'tl:1,a:1,m:1,l:1', names).name).toBe(
      'Item 9',
    );
  });
});

describe('Catalog', () => {
  it('groups versions under one name, busiest first', () => {
    expect(catalog.size).toBe(3);
    const versions = catalog.getItem('bow of the "red" eagle')?.versions;
    expect(versions?.map(({ quality }) => quality)).toEqual([4, 1]);
  });

  it('matches every word in any order and ranks the closest name first', () => {
    const found = (query: string) =>
      catalog.search(query).map(({ name }) => name);
    expect(found('wax')).toEqual(['Dreugh Wax', 'Robe of Wax and Shadow']);
    expect(found('wax dreugh')).toEqual(['Dreugh Wax']);
    expect(found('   ')).toEqual([]);
    expect(found('nothing')).toEqual([]);
  });

  it('orders the best sellers by number of sales', () => {
    expect(catalog.mostSold().map(({ soldCount }) => soldCount)).toEqual([
      57851, 1,
    ]);
  });
});
