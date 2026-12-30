import { formatGold, parseGold } from '../shared/pricing';
import {
  isNarrowed,
  MAX_CHAMPION_POINTS,
  MAX_LEVEL,
} from '../shared/search-filters';
import { Quality, SearchFilters } from '../shared/types';

/** What the fields of the advanced search contain. */
export interface SearchFields {
  name: string;
  exactName: boolean;
  category: number[];
  /** Ids as text, empty for any. */
  trait: string;
  quality: string;
  levelUnit: 'level' | 'champion';
  levelMin: string;
  levelMax: string;
  amountMin: string;
  amountMax: string;
  voucherMin: string;
  voucherMax: string;
  priceMin: string;
  priceMax: string;
  /** Minutes as text, empty for any time. */
  seenWithin: string;
}

export interface SearchFormError {
  error: string;
  /** The field to correct. */
  field: keyof SearchFields;
}

export type SearchFormResult =
  | { filters: SearchFilters; target: number | null }
  | SearchFormError;

const toText = (value: number | null): string =>
  value === null ? '' : formatGold(value);

export const toFields = (
  filters: SearchFilters,
  target: number | null,
): SearchFields => {
  const { levelMin, levelMax } = filters;
  const isChampion = (levelMin ?? levelMax ?? 0) > MAX_LEVEL;
  const toLevel = (level: number | null) =>
    toText(level !== null && isChampion ? level - MAX_LEVEL : level);
  return {
    name: filters.name,
    exactName: filters.exactName,
    category: filters.category,
    trait: filters.trait === null ? '' : String(filters.trait),
    quality: filters.quality === null ? '' : String(filters.quality),
    levelUnit: isChampion ? 'champion' : 'level',
    levelMin: toLevel(levelMin),
    levelMax: toLevel(levelMax),
    amountMin: toText(filters.amountMin),
    amountMax: toText(filters.amountMax),
    voucherMin: toText(filters.voucherMin),
    voucherMax: toText(filters.voucherMax),
    priceMin: toText(filters.priceMin),
    priceMax: toText(target),
    seenWithin: filters.seenWithin === null ? '' : String(filters.seenWithin),
  };
};

type NumberField =
  `${'level' | 'amount' | 'voucher' | 'price'}${'Min' | 'Max'}`;

class FieldError extends Error {
  constructor(
    readonly field: keyof SearchFields,
    message: string,
  ) {
    super(message);
  }
}

const readRange = (
  fields: SearchFields,
  minField: NumberField,
  maxField: NumberField,
  limit = Infinity,
): [number | null, number | null] => {
  const [min, max] = [minField, maxField].map((field) => {
    if (fields[field].trim() === '') return null;
    const value = parseGold(fields[field]);
    if (value === null) {
      throw new FieldError(field, 'Enter a whole number above zero.');
    }
    if (value > limit) {
      throw new FieldError(field, `Enter ${limit} or less.`);
    }
    return value;
  });
  if (min !== null && max !== null && min > max) {
    throw new FieldError(minField, 'The lowest value is above the highest.');
  }
  return [min, max];
};

/** TTC counts champion points on from level 50, so an open end needs a limit. */
const readLevels = (fields: SearchFields): [number | null, number | null] => {
  const isChampion = fields.levelUnit === 'champion';
  const [min, max] = readRange(
    fields,
    'levelMin',
    'levelMax',
    isChampion ? MAX_CHAMPION_POINTS : MAX_LEVEL,
  );
  if (min === null && max === null) return [null, null];
  return isChampion
    ? [MAX_LEVEL + (min ?? 1), MAX_LEVEL + (max ?? MAX_CHAMPION_POINTS)]
    : [min ?? 1, max ?? MAX_LEVEL];
};

export const readFields = (fields: SearchFields): SearchFormResult => {
  try {
    const name = fields.name.trim();
    const [levelMin, levelMax] = readLevels(fields);
    const [amountMin, amountMax] = readRange(fields, 'amountMin', 'amountMax');
    const [voucherMin, voucherMax] = readRange(
      fields,
      'voucherMin',
      'voucherMax',
    );
    const [priceMin, target] = readRange(fields, 'priceMin', 'priceMax');
    const filters: SearchFilters = {
      name,
      exactName: name !== '' && fields.exactName,
      category: fields.category,
      trait: fields.trait === '' ? null : Number(fields.trait),
      quality:
        fields.quality === '' ? null : (Number(fields.quality) as Quality),
      levelMin,
      levelMax,
      amountMin,
      amountMax,
      voucherMin,
      voucherMax,
      priceMin,
      seenWithin: fields.seenWithin === '' ? null : Number(fields.seenWithin),
    };
    if (!isNarrowed(filters)) {
      throw new FieldError('name', 'Enter a name or choose a filter.');
    }
    return { filters, target };
  } catch (error) {
    if (error instanceof FieldError) {
      return { error: error.message, field: error.field };
    }
    throw error;
  }
};
