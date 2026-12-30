import { CATEGORIES, Category } from './ttc-categories';
import { MarketEntry, Quality, SearchFilters } from './types';

export interface FilterOption {
  id: number;
  label: string;
}

/** Champion points continue after this level, so CP 160 is 210. */
export const MAX_LEVEL = 50;

export const MAX_CHAMPION_POINTS = 160;

export const QUALITIES: Quality[] = [0, 1, 2, 3, 4];

/** TTC's trait ids, as its search form and its add-on use them. */
export const TRAIT_GROUPS: { label: string; traits: FilterOption[] }[] = [
  {
    label: 'All gear',
    traits: [
      { id: 3, label: 'Infused' },
      { id: 15, label: 'Intricate' },
      { id: 16, label: 'Ornate' },
    ],
  },
  {
    label: 'Weapons and armor',
    traits: [
      { id: 14, label: 'Nirnhoned' },
      { id: 5, label: 'Training' },
    ],
  },
  {
    label: 'Weapons',
    traits: [
      { id: 1, label: 'Charged' },
      { id: 7, label: 'Decisive' },
      { id: 4, label: 'Defending' },
      { id: 0, label: 'Powered' },
      { id: 2, label: 'Precise' },
      { id: 6, label: 'Sharpened' },
    ],
  },
  {
    label: 'Armor',
    traits: [
      { id: 13, label: 'Divines' },
      { id: 9, label: 'Impenetrable' },
      { id: 12, label: 'Invigorating' },
      { id: 10, label: 'Reinforced' },
      { id: 8, label: 'Sturdy' },
      { id: 11, label: 'Well-fitted' },
    ],
  },
  {
    label: 'Jewelry',
    traits: [
      { id: 17, label: 'Arcane' },
      { id: 21, label: 'Bloodthirsty' },
      { id: 22, label: 'Harmony' },
      { id: 18, label: 'Healthy' },
      { id: 23, label: 'Protective' },
      { id: 19, label: 'Robust' },
      { id: 24, label: 'Swift' },
      { id: 25, label: 'Triune' },
    ],
  },
  {
    label: 'Companion gear',
    traits: [
      { id: 26, label: 'Aggressive' },
      { id: 27, label: 'Augmented' },
      { id: 28, label: 'Bolstered' },
      { id: 29, label: 'Focused' },
      { id: 30, label: 'Prolific' },
      { id: 31, label: 'Quickened' },
      { id: 32, label: 'Shattering' },
      { id: 33, label: 'Soothing' },
      { id: 34, label: 'Vigorous' },
    ],
  },
  { label: 'Other', traits: [{ id: 20, label: 'Special' }] },
];

/** How long ago TTC saw a listing at most, in minutes. */
export const LAST_SEEN_LIMITS: FilterOption[] = [
  { id: 10, label: 'Last 10 minutes' },
  { id: 30, label: 'Last 30 minutes' },
  { id: 60, label: 'Last hour' },
  { id: 360, label: 'Last 6 hours' },
  { id: 720, label: 'Last 12 hours' },
];

export const NO_FILTERS: SearchFilters = {
  name: '',
  exactName: false,
  category: [],
  trait: null,
  quality: null,
  levelMin: null,
  levelMax: null,
  amountMin: null,
  amountMax: null,
  voucherMin: null,
  voucherMax: null,
  priceMin: null,
  seenWithin: null,
};

/** The search for one version of an item. */
export const itemFilters = ({
  name,
  quality,
  level,
}: Pick<MarketEntry, 'name' | 'quality' | 'level'>): SearchFilters => ({
  ...NO_FILTERS,
  name,
  exactName: true,
  quality,
  levelMin: level,
  levelMax: level,
});

/** Identifies a watched search, so equal filters are watched once. */
export const searchKey = (filters: SearchFilters): string =>
  `search:${JSON.stringify([
    filters.name.toLowerCase(),
    filters.exactName,
    filters.category,
    filters.trait,
    filters.quality,
    filters.levelMin,
    filters.levelMax,
    filters.amountMin,
    filters.amountMax,
    filters.voucherMin,
    filters.voucherMax,
    filters.priceMin,
    filters.seenWithin,
  ])}`;

/** False for a search that would return every item on TTC. */
export const isNarrowed = (filters: SearchFilters): boolean =>
  searchKey({ ...filters, priceMin: null, seenWithin: null }) !==
  searchKey(NO_FILTERS);

export const traitLabel = (id: number): string | null =>
  TRAIT_GROUPS.flatMap(({ traits }) => traits).find((trait) => trait.id === id)
    ?.label ?? null;

export const lastSeenLabel = (id: number): string | null =>
  LAST_SEEN_LIMITS.find((limit) => limit.id === id)?.label ?? null;

/** The chosen category on each level, as far as the ids are known. */
export const findCategories = (path: number[]): Category[] => {
  const found: Category[] = [];
  let options: Category[] | undefined = CATEGORIES;
  for (const id of path) {
    const category: Category | undefined = options?.find(
      (option) => option.id === id,
    );
    if (!category) break;
    found.push(category);
    options = category.children;
  }
  return found;
};

/** The whole path, because names like "Axe" and "Material" occur repeatedly. */
export const categoryLabel = (path: number[]): string =>
  findCategories(path)
    .map(({ label }) => label)
    .join(' › ');

/** What a watched search is called in lists. */
export const searchName = ({ name, category }: SearchFilters): string =>
  name || categoryLabel(category) || 'Any item';
