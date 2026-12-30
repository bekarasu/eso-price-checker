import { useEffect, useState } from 'react';
import { ScanStatus } from '../shared/types';
import useLoaded from './useLoaded';

export default function useScanStatus(): ScanStatus | null {
  const [latest, setLatest] = useState<ScanStatus | null>(null);
  useEffect(() => window.prices.onScanStatus(setLatest), []);
  const initial = useLoaded(() => window.prices.getScanStatus(), []);

  // An event is always newer than the first answer.
  return latest ?? initial ?? null;
}
