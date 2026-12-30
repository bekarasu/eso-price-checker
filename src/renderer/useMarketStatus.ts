import { useEffect, useState } from 'react';
import { MarketStatus } from '../shared/types';
import useLoaded from './useLoaded';

export default function useMarketStatus(): MarketStatus | null {
  const [latest, setLatest] = useState<MarketStatus | null>(null);
  useEffect(() => window.prices.onStatus(setLatest), []);
  const initial = useLoaded(() => window.prices.getStatus(), []);

  // An event is always newer than the first answer.
  return latest ?? initial ?? null;
}
