import { FormEvent, useState } from 'react';
import {
  compareToTarget,
  formatGold,
  lowestPrice,
  parseGold,
  typicalPrice,
} from '../../shared/pricing';
import { MarketEntry, WatchlistRow } from '../../shared/types';

interface Props {
  entry: MarketEntry;
  watchedTarget: number | null;
  onTargetPreview: (target: number | null) => void;
  onWatchlistChange: (rows: WatchlistRow[]) => void;
}

const explain = (entry: MarketEntry, target: number): string => {
  const typical = formatGold(typicalPrice(entry) ?? 0);
  const lowest = formatGold(lowestPrice(entry) ?? 0);
  switch (compareToTarget(entry, target)) {
    case 'met':
      return `It usually goes for ${typical} g, so you should find one at this price.`;
    case 'seen':
      return `It has gone for as little as ${lowest} g, but ${typical} g is usual. You may have to look around.`;
    default:
      return `The lowest on record is ${lowest} g.`;
  }
};

export default function TargetForm({
  entry,
  watchedTarget,
  onTargetPreview,
  onWatchlistChange,
}: Props) {
  const [text, setText] = useState(
    watchedTarget === null ? '' : formatGold(watchedTarget),
  );
  const [error, setError] = useState<string | null>(null);
  const target = parseGold(text);
  const isWatched = watchedTarget !== null;

  const change = (next: string) => {
    setText(next);
    setError(null);
    onTargetPreview(parseGold(next));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (target === null) {
      setError('Enter an amount of gold, like 7500 or 7.5k.');
      return;
    }
    try {
      onWatchlistChange(await window.prices.watch(entry.key, target));
      setText(formatGold(target));
    } catch {
      setError('Your price could not be saved. Try again.');
    }
  };

  const stopWatching = async () => {
    onWatchlistChange(await window.prices.unwatch(entry.key));
    change('');
  };

  return (
    <form className="target-form" onSubmit={submit}>
      <label htmlFor="target">The most you would pay for one</label>
      <div className="target-controls">
        <div className="gold-field">
          <input
            id="target"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            placeholder={formatGold(typicalPrice(entry) ?? 0)}
            aria-invalid={error !== null}
            aria-describedby="target-note"
            onChange={(event) => change(event.target.value)}
          />
          <span aria-hidden="true">g</span>
        </div>
        <button
          type="submit"
          className="button button-primary"
          disabled={isWatched && target === watchedTarget}
        >
          {isWatched ? 'Update price' : 'Watch item'}
        </button>
        {isWatched && (
          <button type="button" className="button" onClick={stopWatching}>
            Stop watching
          </button>
        )}
      </div>
      <p id="target-note" className="target-note" aria-live="polite">
        {error && <span className="field-error">{error}</span>}
        {!error && target === null && (
          <span className="target-hint">
            You will get a notification as soon as TTC lists one for this or
            less.
          </span>
        )}
        {!error && target !== null && <span>{explain(entry, target)}</span>}
      </p>
    </form>
  );
}
