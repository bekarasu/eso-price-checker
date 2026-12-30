import { Listing } from './types';

const MINUTE_MS = 60 * 1000;

const count = (amount: number, unit: string): string =>
  `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;

/** How long ago a listing was seen, whichever source it comes from. */
export const describeLastSeen = (
  { lastSeen, seenAt }: Listing,
  now = Date.now(),
): string | null => {
  if (seenAt === null) return lastSeen;
  const minutes = Math.floor((now - seenAt) / MINUTE_MS);
  if (minutes < 1) return 'Just now';
  return minutes < 60
    ? count(minutes, 'minute')
    : count(Math.floor(minutes / 60), 'hour');
};
