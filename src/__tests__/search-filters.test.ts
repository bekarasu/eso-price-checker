import { parseFilters } from '../main/parse-filters';
import { filterLabels } from '../renderer/labels';
import { readFields, SearchFields, toFields } from '../renderer/search-form';
import {
  isNarrowed,
  itemFilters,
  NO_FILTERS,
  searchKey,
  searchName,
  TRAIT_GROUPS,
} from '../shared/search-filters';
import { CATEGORIES } from '../shared/ttc-categories';
import { SearchFilters } from '../shared/types';

const filters = (change: Partial<SearchFilters>): SearchFilters => ({
  ...NO_FILTERS,
  ...change,
});

const read = (change: Partial<SearchFields>) =>
  readFields({ ...toFields(filters({ name: 'Kuta' }), 100), ...change });

describe('TRAIT_GROUPS', () => {
  it("lists each of TTC's traits once", () => {
    const ids = TRAIT_GROUPS.flatMap(({ traits }) => traits).map(
      ({ id }) => id,
    );
    expect(ids.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 35 }, (_, id) => id),
    );
  });
});

describe('CATEGORIES', () => {
  it("has every one of TTC's categories once on its level", () => {
    const sorted = (level: { id: number }[]) =>
      level.map(({ id }) => id).sort((a, b) => a - b);
    const upTo = (last: number) =>
      Array.from({ length: last + 1 }, (_, i) => i);
    const second = CATEGORIES.flatMap(({ children = [] }) => children);
    const third = second.flatMap(({ children = [] }) => children);
    expect(sorted(CATEGORIES)).toEqual(upTo(8));
    expect(sorted(second)).toEqual(upTo(50));
    expect(sorted(third)).toEqual(upTo(85));
  });
});

describe('readFields', () => {
  it('turns what was typed into filters', () => {
    expect(
      read({
        name: ' red mountain ',
        category: [1, 3],
        trait: '0',
        quality: '4',
        amountMin: '1',
        amountMax: '1,000',
        priceMin: '5k',
        priceMax: '1.5m',
        seenWithin: '10',
      }),
    ).toEqual({
      filters: filters({
        name: 'red mountain',
        category: [1, 3],
        trait: 0,
        quality: 4,
        amountMin: 1,
        amountMax: 1000,
        priceMin: 5000,
        seenWithin: 10,
      }),
      target: 1500000,
    });
  });

  it.each([
    [{ levelUnit: 'champion', levelMin: '160', levelMax: '160' }, 210, 210],
    [{ levelUnit: 'champion', levelMin: '100' }, 150, 210],
    [{ levelUnit: 'champion', levelMax: '100' }, 51, 150],
    [{ levelUnit: 'level', levelMin: '10' }, 10, 50],
    [{ levelUnit: 'champion' }, null, null],
  ] as const)('counts levels the way TTC does: %j', (levels, min, max) => {
    expect(read(levels)).toMatchObject({
      filters: { levelMin: min, levelMax: max },
    });
  });

  it.each([
    [{ amountMin: 'many' }, 'amountMin'],
    [{ amountMin: '10', amountMax: '5' }, 'amountMin'],
    [{ priceMin: '200', priceMax: '100' }, 'priceMin'],
    [{ levelMax: '51' }, 'levelMax'],
    [{ levelUnit: 'champion', levelMax: '161' }, 'levelMax'],
    [{ name: ' ', exactName: true, priceMin: '5' }, 'name'],
  ] as const)('points at the field to correct: %j', (change, field) => {
    expect(read(change)).toMatchObject({ field, error: expect.any(String) });
  });

  it('gives saved filters back unchanged', () => {
    const saved = filters({
      name: 'Kuta',
      exactName: true,
      category: [1],
      trait: 0,
      quality: 0,
      levelMin: 60,
      levelMax: 210,
      voucherMin: 5,
      priceMin: 2500,
      seenWithin: 720,
    });
    expect(readFields(toFields(saved, 7500))).toEqual({
      filters: saved,
      target: 7500,
    });
  });
});

describe('parseFilters', () => {
  it('accepts what the form produces', () => {
    const valid = filters({ name: 'Kuta', category: [1, 2], trait: 34 });
    expect(parseFilters(valid)).toEqual(valid);
  });

  it.each([
    null,
    NO_FILTERS,
    filters({ priceMin: 5 }),
    filters({ seenWithin: 10 }),
    filters({ name: 'Kuta', seenWithin: 11 }),
    filters({ trait: 35 }),
    filters({ category: [1, 99] }),
    // Light Armor is not a weapon.
    filters({ category: [0, 2] }),
    filters({ name: 'Kuta', amountMin: -1 }),
    { ...filters({ name: 'Kuta' }), quality: '4' },
  ])('rejects %j', (value) => {
    expect(() => parseFilters(value)).toThrow();
  });
});

describe('searches', () => {
  it('have the same key only when they ask for the same', () => {
    const search = filters({ name: 'Kuta', trait: 0 });
    expect(searchKey(search)).toBe(searchKey({ ...search, name: 'kuta' }));
    expect(searchKey(search)).not.toBe(searchKey({ ...search, trait: null }));
  });

  it('need more than a price', () => {
    expect(isNarrowed(filters({ priceMin: 5 }))).toBe(false);
    expect(isNarrowed(filters({ quality: 0 }))).toBe(true);
  });

  it('are described by their filters', () => {
    const search = filters({
      category: [1, 3],
      trait: 13,
      quality: 4,
      levelMin: 210,
      levelMax: 210,
      amountMax: 5,
      priceMin: 1000,
      seenWithin: 60,
    });
    expect(searchName(search)).toBe('Apparel › Medium Armor');
    expect(filterLabels(search)).toEqual([
      'Divines',
      'Legendary',
      'CP 160',
      'Amount up to 5',
      'From 1,000 g',
      'Last hour',
    ]);

    const named = filters({ name: 'Briarheart', category: [0, 1, 4] });
    expect(searchName(named)).toBe('Briarheart');
    expect(filterLabels(named)).toEqual(['Weapons › Two-Handed › Axe']);
  });

  it('can start from an item', () => {
    expect(itemFilters({ name: 'Bow', quality: 3, level: 210 })).toEqual(
      filters({
        name: 'Bow',
        exactName: true,
        quality: 3,
        levelMin: 210,
        levelMax: 210,
      }),
    );
  });
});
