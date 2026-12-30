import { formatGold } from '../shared/pricing';
import {
  categoryLabel,
  lastSeenLabel,
  MAX_LEVEL,
  traitLabel,
} from '../shared/search-filters';
import {
  ListingOrigin,
  MarketEntry,
  PriceSource,
  SearchFilters,
  Server,
} from '../shared/types';

export const SERVER_LABELS: Record<Server, string> = {
  eu: 'PC-EU',
  na: 'PC-NA',
};

export const SOURCE_LABELS: Record<PriceSource, string> = {
  'eso-hub': 'ESO-Hub',
  ttc: 'Tamriel Trade Centre',
};

export const ORIGIN_LABELS: Record<ListingOrigin, string> = {
  ttc: 'On TTC',
  scan: 'Your scan',
};

export const QUALITY_LABELS = [
  'Normal',
  'Fine',
  'Superior',
  'Epic',
  'Legendary',
] as const;

const levelLabel = (level: number): string =>
  level > MAX_LEVEL ? `CP ${level - MAX_LEVEL}` : `Level ${level}`;

export const versionLabel = ({ quality, level }: MarketEntry): string =>
  [
    quality !== null && QUALITY_LABELS[quality],
    level !== null && levelLabel(level),
  ]
    .filter(Boolean)
    .join(', ') || 'Unlabelled version';

const rangeLabel = (
  min: number | null,
  max: number | null,
  format: (value: number) => string,
): string | null => {
  if (min === null) return max === null ? null : `up to ${format(max)}`;
  if (max === null) return `${format(min)} or more`;
  return min === max ? format(min) : `${format(min)} to ${format(max)}`;
};

/** Every filter of a search that its name does not tell. */
export const filterLabels = (filters: SearchFilters): string[] => {
  const amount = rangeLabel(filters.amountMin, filters.amountMax, formatGold);
  const vouchers = rangeLabel(
    filters.voucherMin,
    filters.voucherMax,
    formatGold,
  );
  return [
    filters.exactName && 'Exact name',
    filters.name !== '' && categoryLabel(filters.category),
    filters.trait !== null && traitLabel(filters.trait),
    filters.quality !== null && QUALITY_LABELS[filters.quality],
    rangeLabel(filters.levelMin, filters.levelMax, levelLabel),
    amount && `Amount ${amount}`,
    vouchers && `Vouchers ${vouchers}`,
    filters.priceMin !== null && `From ${formatGold(filters.priceMin)} g`,
    filters.seenWithin !== null && lastSeenLabel(filters.seenWithin),
  ].filter((label): label is string => Boolean(label));
};

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
});

export const formatTime = (timestamp: number): string =>
  timeFormat.format(timestamp);

export const formatDate = (timestamp: number): string =>
  dateFormat.format(timestamp);
