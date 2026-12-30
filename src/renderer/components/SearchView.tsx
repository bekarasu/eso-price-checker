import { FormEvent, useState } from 'react';
import {
  findCategories,
  LAST_SEEN_LIMITS,
  QUALITIES,
  searchKey,
  TRAIT_GROUPS,
} from '../../shared/search-filters';
import { CATEGORIES } from '../../shared/ttc-categories';
import { CheckStatus, WatchlistRow } from '../../shared/types';
import type { SearchDraft } from '../App';
import { filterLabels, QUALITY_LABELS } from '../labels';
import {
  readFields,
  SearchFields,
  SearchFormError,
  toFields,
} from '../search-form';
import { ExternalIcon } from './icons';
import ListingTable from './ListingTable';

interface Props {
  draft: SearchDraft;
  checkStatus: CheckStatus;
  /** Null while the search is not watched. */
  row: WatchlistRow | null;
  onSaved: (draft: SearchDraft, rows: WatchlistRow[]) => void;
  onWatchlistChange: (rows: WatchlistRow[]) => void;
}

type TextField = {
  [Field in keyof SearchFields]: SearchFields[Field] extends string
    ? Field
    : never;
}[keyof SearchFields];

export default function SearchView({
  draft,
  checkStatus,
  row,
  onSaved,
  onWatchlistChange,
}: Props) {
  const [fields, setFields] = useState(() =>
    toFields(draft.filters, draft.target),
  );
  const [problem, setProblem] = useState<{
    text: string;
    field: keyof SearchFields | null;
  } | null>(null);

  const result = readFields(fields);
  const isUnchanged =
    row !== null &&
    'filters' in result &&
    searchKey(result.filters) === row.key &&
    result.target === row.target;

  const change = (next: Partial<SearchFields>) => {
    setFields({ ...fields, ...next });
    setProblem(null);
  };

  const showError = ({ error, field }: SearchFormError) => {
    setProblem({ text: error, field });
    document.getElementById(`search-${field}`)?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if ('error' in result) {
      showError(result);
      return;
    }
    const { filters, target } = result;
    if (target === null) {
      showError({
        error: 'Enter the most you would pay for one.',
        field: 'priceMax',
      });
      return;
    }
    try {
      onSaved(
        result,
        await window.prices.watchSearch(filters, target, row?.key ?? null),
      );
    } catch {
      setProblem({
        text: 'Your search could not be saved. Try again.',
        field: null,
      });
    }
  };

  const stopWatching = async () => {
    if (row) onWatchlistChange(await window.prices.unwatch(row.key));
  };

  const openOnTtc = () => {
    if ('error' in result) showError(result);
    else window.prices.openSearch(result.filters, result.target);
  };

  const problemOf = (field: keyof SearchFields) =>
    problem?.field === field ? 'search-problem' : undefined;

  const numberInput = (
    field: TextField,
    label: string,
    placeholder: string,
  ) => (
    <input
      id={`search-${field}`}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      placeholder={placeholder}
      value={fields[field]}
      onChange={(event) => change({ [field]: event.target.value })}
      aria-invalid={problem?.field === field}
      aria-describedby={problemOf(field)}
    />
  );

  // One list for the main category, and one below each choice with more.
  const chosen = findCategories(fields.category);
  const categoryLists = [
    CATEGORIES,
    ...chosen.map(({ children }) => children ?? []),
  ].filter((options) => options.length > 0);

  return (
    <article className="search-view">
      <header>
        <h1>{row ? row.name : 'Advanced search'}</h1>
        <p className="item-version">
          {row?.filters && filterLabels(row.filters).length > 0
            ? filterLabels(row.filters).join(', ')
            : 'Watch TTC for everything that fits. Filters you leave empty are not used.'}
        </p>
      </header>

      {row && <ListingTable row={row} checkStatus={checkStatus} />}

      <form className="search-form" onSubmit={submit}>
        <div className="search-form-field search-form-name">
          <label htmlFor="search-name">Item name</label>
          <input
            id="search-name"
            type="text"
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            placeholder="All or part of a name, in English"
            value={fields.name}
            onChange={(event) => change({ name: event.target.value })}
            aria-invalid={problem?.field === 'name'}
            aria-describedby={problemOf('name')}
          />
          <label className="search-form-check">
            <input
              type="checkbox"
              checked={fields.exactName}
              onChange={(event) => change({ exactName: event.target.checked })}
            />
            Only this exact name
          </label>
        </div>

        <div className="search-form-field">
          <label htmlFor="search-category-0">Category</label>
          {categoryLists.map((options, depth) => (
            <select
              // The lists differ only by their depth.
              // eslint-disable-next-line react/no-array-index-key
              key={depth}
              id={`search-category-${depth}`}
              aria-label={depth === 0 ? undefined : chosen[depth - 1].label}
              value={fields.category[depth] ?? ''}
              onChange={({ target: { value } }) =>
                change({
                  category: [
                    ...fields.category.slice(0, depth),
                    ...(value === '' ? [] : [Number(value)]),
                  ],
                })
              }
            >
              <option value="">
                {depth === 0
                  ? 'Any category'
                  : `All ${chosen[depth - 1].label}`}
              </option>
              {options.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          ))}
        </div>

        <div className="search-form-field">
          <label htmlFor="search-trait">Trait</label>
          <select
            id="search-trait"
            value={fields.trait}
            onChange={(event) => change({ trait: event.target.value })}
          >
            <option value="">Any trait</option>
            {TRAIT_GROUPS.map(({ label, traits }) => (
              <optgroup key={label} label={label}>
                {traits.map((trait) => (
                  <option key={trait.id} value={trait.id}>
                    {trait.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="search-form-field">
          <label htmlFor="search-quality">Quality</label>
          <select
            id="search-quality"
            value={fields.quality}
            onChange={(event) => change({ quality: event.target.value })}
          >
            <option value="">Any quality</option>
            {QUALITIES.map((quality) => (
              <option key={quality} value={quality}>
                {QUALITY_LABELS[quality]}
              </option>
            ))}
          </select>
        </div>

        <fieldset className="search-form-field">
          <legend>Level</legend>
          <div className="search-form-range">
            {numberInput('levelMin', 'Lowest level', 'From')}
            {numberInput('levelMax', 'Highest level', 'To')}
            <select
              aria-label="Kind of level"
              value={fields.levelUnit}
              onChange={(event) =>
                change({
                  levelUnit: event.target.value as SearchFields['levelUnit'],
                })
              }
            >
              <option value="level">Level</option>
              <option value="champion">CP</option>
            </select>
          </div>
        </fieldset>

        <fieldset className="search-form-field">
          <legend>Amount in the stack</legend>
          <div className="search-form-range">
            {numberInput('amountMin', 'Smallest amount', 'From')}
            {numberInput('amountMax', 'Largest amount', 'To')}
          </div>
        </fieldset>

        <fieldset className="search-form-field">
          <legend>Master writ vouchers</legend>
          <div className="search-form-range">
            {numberInput('voucherMin', 'Fewest vouchers', 'From')}
            {numberInput('voucherMax', 'Most vouchers', 'To')}
          </div>
        </fieldset>

        <fieldset className="search-form-field">
          <legend>Price for one, in gold</legend>
          <div className="search-form-range search-form-gold">
            {numberInput('priceMin', 'Lowest price', 'From')}
            {numberInput('priceMax', 'The most you would pay', 'At most')}
          </div>
        </fieldset>

        <div className="search-form-field">
          <label htmlFor="search-seenWithin">Last seen</label>
          <select
            id="search-seenWithin"
            value={fields.seenWithin}
            onChange={(event) => change({ seenWithin: event.target.value })}
          >
            <option value="">Any time</option>
            {LAST_SEEN_LIMITS.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <p
          id="search-problem"
          className="search-form-problem field-error"
          aria-live="polite"
        >
          {problem?.text}
        </p>

        <div className="search-form-buttons">
          <button
            type="submit"
            className="button button-primary"
            disabled={isUnchanged}
          >
            {row ? 'Update search' : 'Watch search'}
          </button>
          {row && (
            <button type="button" className="button" onClick={stopWatching}>
              Stop watching
            </button>
          )}
          <button type="button" className="button" onClick={openOnTtc}>
            Open on TTC
            <ExternalIcon />
          </button>
        </div>
      </form>
    </article>
  );
}
