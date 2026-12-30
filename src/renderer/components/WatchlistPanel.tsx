import { formatGold } from '../../shared/pricing';
import { Listing, WatchlistRow } from '../../shared/types';
import { filterLabels } from '../labels';
import Gold from './Gold';
import ItemName from './ItemName';

interface Props {
  rows: WatchlistRow[];
  selectedKey: string | null;
  onSelect: (row: WatchlistRow) => void;
}

const describe = (listings: Listing[] | null): string => {
  if (listings === null) return 'Not checked yet';
  if (listings.length === 0) return 'None at your price';
  return listings.length === 1
    ? '1 listing at your price'
    : `${listings.length} listings at your price`;
};

export default function WatchlistPanel({ rows, selectedKey, onSelect }: Props) {
  return (
    <section className="watchlist" aria-labelledby="watchlist-heading">
      <h2 id="watchlist-heading">Watchlist</h2>
      {rows.length === 0 ? (
        <p className="sidebar-note">
          Find an item and set the most you would pay. You will get a
          notification as soon as someone sells it for that or less.
        </p>
      ) : (
        <ul className="rows">
          {rows.map((row) => {
            const { key, name, target, entry, filters, listings } = row;
            return (
              <li key={key}>
                <button
                  type="button"
                  className="row"
                  aria-current={key === selectedKey}
                  onClick={() => onSelect(row)}
                >
                  <ItemName name={name} quality={entry?.quality ?? null} />
                  <Gold amount={target} />
                  {filters && (
                    <span className="row-detail row-filters">
                      {['Search', ...filterLabels(filters)].join(', ')}
                    </span>
                  )}
                  <span
                    className={
                      listings?.length ? 'found-badge found' : 'found-badge'
                    }
                  >
                    {describe(listings)}
                  </span>
                  {listings !== null && listings.length > 0 && (
                    <span className="row-best">
                      from {formatGold(listings[0].unitPrice)} g
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
