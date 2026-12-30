import { useState } from 'react';
import { formatGold } from '../../shared/pricing';
import { ScanStatus } from '../../shared/types';
import { formatTime } from '../labels';
import useScanStatus from '../useScanStatus';

const describe = ({ addon, listingCount, lastSeenAt }: ScanStatus): string => {
  if (addon === 'missing') {
    return 'The game add-on also finds listings at the traders you visit, without TTC.';
  }
  if (addon === 'outdated') return 'There is a new version of the game add-on.';
  return lastSeenAt === null
    ? 'Add-on installed. Type /reloadui in the game, then search at a guild trader.'
    : `Your scans: ${formatGold(listingCount)} listings, last at ${formatTime(
        lastSeenAt,
      )}`;
};

/** What the add-on in the user's own game contributes. */
export default function ScanLine() {
  const status = useScanStatus();
  const [hasFailed, setHasFailed] = useState(false);

  if (status === null || status.addon === 'no-game') return null;

  const install = () => {
    setHasFailed(false);
    window.prices.installAddon().catch(() => setHasFailed(true));
  };

  return (
    <section className="scan-line" aria-label="Game add-on">
      <p>{describe(status)}</p>
      {hasFailed && (
        <p className="field-error">
          The add-on could not be copied to the game&apos;s folder.
        </p>
      )}
      {status.addon !== 'installed' && (
        <button type="button" className="button button-small" onClick={install}>
          {status.addon === 'missing' ? 'Install add-on' : 'Update add-on'}
        </button>
      )}
    </section>
  );
}
