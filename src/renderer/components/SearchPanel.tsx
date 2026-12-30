import { KeyboardEvent, useEffect, useRef } from 'react';
import useLoaded from '../useLoaded';
import Gold from './Gold';
import { CloseIcon, SearchIcon } from './icons';
import ItemName from './ItemName';

interface Props {
  query: string;
  onQueryChange: (query: string) => void;
  /** Changes when new prices arrive, so the results are looked up again. */
  revision: string | null;
  selectedName: string | null;
  onSelect: (name: string) => void;
  onAdvancedSearch: () => void;
}

export default function SearchPanel({
  query,
  onQueryChange,
  revision,
  selectedName,
  onSelect,
  onAdvancedSearch,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const isSearching = query.trim() !== '';

  const found = useLoaded(() => window.prices.search(query), [query, revision]);
  const results = isSearching ? found : undefined;

  useEffect(() => {
    const focusSearch = (event: WindowEventMap['keydown']) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
        event.preventDefault();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const moveFocus = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onQueryChange('');
      inputRef.current?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    const buttons = [...(listRef.current?.querySelectorAll('button') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    event.preventDefault();
    if (next < 0) {
      inputRef.current?.focus();
    } else {
      buttons[next]?.focus();
    }
  };

  return (
    // The handler only adds arrow keys on top of the native controls inside.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={isSearching ? 'search search-active' : 'search'}
      onKeyDown={moveFocus}
    >
      <div className="search-field">
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder="Find an item"
          aria-label="Find an item"
          spellCheck={false}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {isSearching && (
          <button
            type="button"
            className="icon-button"
            aria-label="Clear search"
            onClick={() => {
              onQueryChange('');
              inputRef.current?.focus();
            }}
          >
            <CloseIcon />
          </button>
        )}
      </div>

      <button
        type="button"
        className="button button-small advanced-button"
        onClick={onAdvancedSearch}
      >
        Advanced search
      </button>

      {results?.length === 0 && (
        <p className="sidebar-note">
          No item matches “{query.trim()}”. Use the English name, as it appears
          in the game.
        </p>
      )}

      {results && results.length > 0 && (
        <ul ref={listRef} className="rows" aria-label="Search results">
          {results.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className="row"
                aria-current={item.name === selectedName}
                onClick={() => onSelect(item.name)}
              >
                <ItemName name={item.name} quality={item.quality} />
                <Gold amount={item.typicalPrice} />
                {item.versionCount > 1 && (
                  <span className="row-detail">
                    {item.versionCount} versions
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
