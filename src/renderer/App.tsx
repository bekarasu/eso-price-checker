import { useCallback, useEffect, useState } from 'react';
import { NO_FILTERS, searchKey } from '../shared/search-filters';
import { SearchFilters, WatchedItem, WatchlistRow } from '../shared/types';
import CheckLine from './components/CheckLine';
import ItemView from './components/ItemView';
import MostSold from './components/MostSold';
import ScanLine from './components/ScanLine';
import SearchPanel from './components/SearchPanel';
import SearchView from './components/SearchView';
import TitleBar from './components/TitleBar';
import WatchlistPanel from './components/WatchlistPanel';
import useCheckStatus from './useCheckStatus';
import useLoaded from './useLoaded';
import useMarketStatus from './useMarketStatus';
import './styles/index.css';

export interface Selection {
  name: string;
  /** Null selects the most listed version of the item. */
  key: string | null;
}

/** An advanced search as it was opened or last saved. */
export interface SearchDraft {
  filters: SearchFilters;
  target: number | null;
}

export default function App() {
  const status = useMarketStatus();
  const checkStatus = useCheckStatus();
  const [query, setQuery] = useState('');
  /** Null shows the start page. */
  const [view, setView] = useState<Selection | SearchDraft | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistRow[]>([]);

  const server = status?.server;
  const revision = status?.revision ?? null;

  useEffect(() => window.prices.onWatchlist(setWatchlist), []);

  const showWatched = useCallback(
    ({ key, name, target, filters }: WatchedItem) =>
      setView(filters ? { filters, target } : { key, name }),
    [],
  );

  useEffect(
    () =>
      window.prices.onShowItem((item) => {
        setQuery('');
        showWatched(item);
      }),
    [showWatched],
  );

  const loadedWatchlist = useLoaded(
    () => window.prices.getWatchlist(),
    [server, revision],
  );
  useEffect(() => setWatchlist(loadedWatchlist ?? []), [loadedWatchlist]);

  const select = useCallback((name: string, key: string | null = null) => {
    setView({ name, key });
  }, []);

  if (!status || !checkStatus) return null;

  const draft = view && 'filters' in view ? view : null;
  const selection = view && 'name' in view ? view : null;
  const draftKey = draft && searchKey(draft.filters);

  return (
    <div className="app">
      <TitleBar
        server={status.server}
        onServerChange={(next) => window.prices.setServer(next)}
        onHome={() => setView(null)}
      />

      <aside className="sidebar">
        <SearchPanel
          query={query}
          onQueryChange={setQuery}
          revision={status.revision}
          selectedName={selection?.name ?? null}
          onSelect={select}
          onAdvancedSearch={() => {
            setView({
              filters: { ...NO_FILTERS, name: query.trim() },
              target: null,
            });
            setQuery('');
          }}
        />
        {query.trim() === '' && (
          <WatchlistPanel
            rows={watchlist}
            selectedKey={selection?.key ?? draftKey}
            onSelect={showWatched}
          />
        )}
        <div className="sidebar-status">
          <ScanLine />
          <CheckLine status={checkStatus} hasItems={watchlist.length > 0} />
        </div>
      </aside>

      <main className="content">
        {draft && (
          <SearchView
            // Remounts for another search, so that its own filters show.
            key={`${draftKey}:${draft.target}`}
            draft={draft}
            checkStatus={checkStatus}
            row={watchlist.find((row) => row.key === draftKey) ?? null}
            onSaved={(saved, rows) => {
              setWatchlist(rows);
              setView(saved);
            }}
            onWatchlistChange={setWatchlist}
          />
        )}
        {selection && (
          <ItemView
            key={`${status.server}:${selection.name}`}
            selection={selection}
            status={status}
            checkStatus={checkStatus}
            watchlist={watchlist}
            onSelectVersion={(key) => select(selection.name, key)}
            onWatchlistChange={setWatchlist}
            onAdvancedSearch={setView}
          />
        )}
        {view === null && <MostSold status={status} onSelect={select} />}
      </main>
    </div>
  );
}
