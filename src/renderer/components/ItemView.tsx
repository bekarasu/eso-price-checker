import { useEffect, useState } from 'react';
import { Quote, typicalListing, typicalSale } from '../../shared/pricing';
import {
  CheckStatus,
  MarketStatus,
  PriceSource,
  WatchlistRow,
} from '../../shared/types';
import { itemFilters } from '../../shared/search-filters';
import type { SearchDraft, Selection } from '../App';
import { SERVER_LABELS, SOURCE_LABELS, versionLabel } from '../labels';
import useLoaded from '../useLoaded';
import Gold from './Gold';
import { ExternalIcon } from './icons';
import ItemName from './ItemName';
import ListingTable from './ListingTable';
import PriceRanges from './PriceRanges';
import TargetForm from './TargetForm';
import VersionTable from './VersionTable';

interface Props {
  selection: Selection;
  status: MarketStatus;
  checkStatus: CheckStatus;
  watchlist: WatchlistRow[];
  onSelectVersion: (key: string) => void;
  onWatchlistChange: (rows: WatchlistRow[]) => void;
  onAdvancedSearch: (draft: SearchDraft) => void;
}

const LISTING_SITES: { site: PriceSource; label: string }[] = [
  { site: 'eso-hub', label: 'Newest on ESO-Hub' },
  { site: 'ttc', label: 'Newest on TTC' },
];

const describeSources = (listing: Quote | null, sale: Quote | null) => {
  if (listing && sale && listing.source !== sale.source) {
    return `Listing price from ${SOURCE_LABELS[listing.source]}, sale price from ${
      SOURCE_LABELS[sale.source]
    }`;
  }
  const quote = listing ?? sale;
  return quote && `From ${SOURCE_LABELS[quote.source]}`;
};

export default function ItemView({
  selection,
  status,
  checkStatus,
  watchlist,
  onSelectVersion,
  onWatchlistChange,
  onAdvancedSearch,
}: Props) {
  const { name, key } = selection;
  const { server, revision, phase } = status;

  const item = useLoaded(
    () => window.prices.getItem(name),
    [name, server, revision],
  );

  const entry =
    item?.versions.find((version) => version.key === key) ?? item?.versions[0];
  const watched = watchlist.find((row) => row.key === entry?.key) ?? null;
  const watchedTarget = watched?.target ?? null;

  const [preview, setPreview] = useState<number | null>(null);
  useEffect(() => setPreview(watchedTarget), [entry?.key, watchedTarget]);

  if (item === undefined || phase === 'loading') return null;

  if (!item || !entry) {
    return (
      <div className="message">
        <h1>{name}</h1>
        <p>
          There are no listings or sales of this item on {SERVER_LABELS[server]}
          .
        </p>
      </div>
    );
  }

  const listing = typicalListing(entry);
  const sale = typicalSale(entry);

  return (
    <article className="item-view">
      <header>
        <h1>
          <ItemName name={item.name} quality={entry.quality} />
        </h1>
        {(entry.quality !== null || entry.level) && (
          <p className="item-version">{versionLabel(entry)}</p>
        )}
      </header>

      <dl className="headline-prices">
        <div className="headline-main">
          <dt>Usually listed at</dt>
          <dd>
            <Gold amount={listing?.amount ?? null} />
          </dd>
        </div>
        <div>
          <dt>Usually sells for</dt>
          <dd>
            <Gold amount={sale?.amount ?? null} />
          </dd>
        </div>
      </dl>

      <p className="headline-source">{describeSources(listing, sale)}</p>

      <TargetForm
        // Remounts when another version is chosen, so its own target shows.
        key={`${entry.key}:${watchedTarget}`}
        entry={entry}
        watchedTarget={watchedTarget}
        onTargetPreview={setPreview}
        onWatchlistChange={onWatchlistChange}
      />

      <p className="narrow-down">
        Want one trait, a range of levels or a stack size?
        <button
          type="button"
          className="button button-small"
          onClick={() =>
            onAdvancedSearch({ filters: itemFilters(entry), target: preview })
          }
        >
          Use advanced search
        </button>
      </p>

      {watched && <ListingTable row={watched} checkStatus={checkStatus} />}

      <h2 className="ranges-heading">Market prices</h2>
      <PriceRanges entry={entry} sources={status.sources} target={preview} />

      <section className="listing-links" aria-labelledby="sellers-heading">
        <h2 id="sellers-heading">Find a seller</h2>
        <p>
          Guild traders and their locations are on these sites. They open in
          your browser.
        </p>
        <div>
          {LISTING_SITES.map(({ site, label }) => (
            <button
              key={site}
              type="button"
              className="button"
              onClick={() => window.prices.openListings(site, entry.key)}
            >
              {label}
              <ExternalIcon />
            </button>
          ))}
        </div>
      </section>

      {item.versions.length > 1 && (
        <VersionTable
          versions={item.versions}
          selectedKey={entry.key}
          onSelect={onSelectVersion}
        />
      )}
    </article>
  );
}
