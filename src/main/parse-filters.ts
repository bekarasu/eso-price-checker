import {
  findCategories,
  isNarrowed,
  lastSeenLabel,
  QUALITIES,
  traitLabel,
} from '../shared/search-filters';
import { Quality, SearchFilters } from '../shared/types';

const parseCount = (value: unknown): number | null => {
  if (value === null) return null;
  if (Number.isSafeInteger(value) && (value as number) > 0) {
    return value as number;
  }
  throw new Error('A filter must be a whole number above zero');
};

const parseChoice = <T extends number>(
  value: unknown,
  isKnown: (id: number) => boolean,
): T | null => {
  if (value === null) return null;
  if (typeof value === 'number' && isKnown(value)) return value as T;
  throw new Error('Unknown filter');
};

/** Checks what the window sent before it is saved or put in an address. */
export const parseFilters = (value: unknown): SearchFilters => {
  const input = Object(value) as Record<keyof SearchFilters, unknown>;
  const name = String(input.name).trim();
  const category = Array.isArray(input.category) ? input.category : [];
  if (findCategories(category).length !== category.length) {
    throw new Error('Unknown category');
  }
  const filters: SearchFilters = {
    name,
    exactName: name !== '' && input.exactName === true,
    category,
    trait: parseChoice(input.trait, (id) => traitLabel(id) !== null),
    quality: parseChoice<Quality>(input.quality, (id) =>
      QUALITIES.includes(id as Quality),
    ),
    levelMin: parseCount(input.levelMin),
    levelMax: parseCount(input.levelMax),
    amountMin: parseCount(input.amountMin),
    amountMax: parseCount(input.amountMax),
    voucherMin: parseCount(input.voucherMin),
    voucherMax: parseCount(input.voucherMax),
    priceMin: parseCount(input.priceMin),
    seenWithin: parseChoice(
      input.seenWithin,
      (id) => lastSeenLabel(id) !== null,
    ),
  };
  if (!isNarrowed(filters)) throw new Error('A search needs a filter');
  return filters;
};
