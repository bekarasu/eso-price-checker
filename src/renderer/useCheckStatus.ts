import { useEffect, useState } from 'react';
import { CheckStatus } from '../shared/types';
import useLoaded from './useLoaded';

export default function useCheckStatus(): CheckStatus | null {
  const [latest, setLatest] = useState<CheckStatus | null>(null);
  useEffect(() => window.prices.onCheckStatus(setLatest), []);
  const initial = useLoaded(() => window.prices.getCheckStatus(), []);

  // An event is always newer than the first answer.
  return latest ?? initial ?? null;
}
