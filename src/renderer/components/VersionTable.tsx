import { formatGold, itemCounts, typicalListing } from '../../shared/pricing';
import { MarketEntry } from '../../shared/types';
import { versionLabel } from '../labels';
import Gold from './Gold';

interface Props {
  versions: MarketEntry[];
  selectedKey: string;
  onSelect: (key: string) => void;
}

export default function VersionTable({
  versions,
  selectedKey,
  onSelect,
}: Props) {
  const hasHiddenDifferences =
    new Set(versions.map((version) => version.itemId)).size > 1;

  return (
    <section className="versions" aria-labelledby="versions-heading">
      <h2 id="versions-heading">Versions</h2>
      {hasHiddenDifferences && (
        <p>
          ESO-Hub’s price data leaves out traits, so versions that look the same
          here can differ by trait. Open the listings to tell them apart.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th scope="col">Version</th>
            <th scope="col">Usually listed at</th>
            <th scope="col">Items listed</th>
          </tr>
        </thead>
        <tbody>
          {versions.map((version) => (
            <tr
              key={version.key}
              className={version.key === selectedKey ? 'selected' : undefined}
            >
              <td>
                <button
                  type="button"
                  className="table-link"
                  aria-pressed={version.key === selectedKey}
                  onClick={() => onSelect(version.key)}
                >
                  {versionLabel(version)}
                  {hasHiddenDifferences && (
                    <span className="item-id"> #{version.itemId}</span>
                  )}
                </button>
              </td>
              <td>
                <Gold amount={typicalListing(version)?.amount ?? null} />
              </td>
              <td>{formatGold(itemCounts(version).listed)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
