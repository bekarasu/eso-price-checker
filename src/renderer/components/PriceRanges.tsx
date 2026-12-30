import { CSSProperties } from 'react';
import { formatGold, typicalPrice } from '../../shared/pricing';
import {
  MarketEntry,
  PriceSummary,
  SourcePrices,
  SourceStatus,
} from '../../shared/types';
import { formatDate, SOURCE_LABELS } from '../labels';

interface Props {
  entry: MarketEntry;
  sources: SourceStatus[];
  target: number | null;
}

/** A single absurd listing must not squash everything else into a corner. */
const MAX_SPREAD = 3;

interface Row {
  label: string;
  summary: PriceSummary;
}

const toRows = ({ listings, sales }: SourcePrices): Row[] =>
  [
    { label: 'Listings', summary: listings },
    { label: 'Sales', summary: sales },
  ].filter((row): row is Row => row.summary !== null);

const suggestedText = ({ suggestedLow, suggestedHigh }: PriceSummary) => {
  if (suggestedLow === null || suggestedHigh === null) return '–';
  return suggestedLow === suggestedHigh
    ? formatGold(suggestedLow)
    : `${formatGold(suggestedLow)} – ${formatGold(suggestedHigh)}`;
};

export default function PriceRanges({ entry, sources, target }: Props) {
  const groups = entry.prices.map((prices) => ({
    source: prices.source,
    pricesFrom: sources.find(({ source }) => source === prices.source)
      ?.pricesFrom,
    rows: toRows(prices),
  }));
  const summaries = groups.flatMap(({ rows }) =>
    rows.map(({ summary }) => summary),
  );
  const amounts = summaries
    .flatMap(({ low, high, average, suggestedLow, suggestedHigh }) => [
      low,
      high,
      average,
      suggestedLow,
      suggestedHigh,
    ])
    .filter((amount): amount is number => amount !== null);
  if (amounts.length === 0) return null;

  const start = Math.min(...amounts);
  const highest = Math.max(...amounts);
  const end = Math.min(highest, (typicalPrice(entry) ?? highest) * MAX_SPREAD);

  const position = (gold: number): number =>
    end === start
      ? 50
      : Math.min(100, Math.max(0, ((gold - start) / (end - start)) * 100));
  const at = (gold: number): CSSProperties => ({ left: `${position(gold)}%` });
  const between = (from: number, to: number): CSSProperties => ({
    ...at(from),
    width: `${position(to) - position(from)}%`,
  });
  const isTargetVisible = target !== null && target >= start && target <= end;
  const hasSuggestion = summaries.some(
    ({ suggestedLow }) => suggestedLow !== null,
  );
  const lacksTtc =
    sources.some(({ source }) => source === 'ttc') &&
    !groups.some(({ source }) => source === 'ttc');

  return (
    <>
      <table className="ranges">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Source</span>
            </th>
            <th scope="col">Items</th>
            <th scope="col">Average</th>
            <th scope="col">Suggested</th>
            <th scope="col" className="range-heading">
              Price range
            </th>
          </tr>
        </thead>
        {groups.map(({ source, pricesFrom, rows }) => (
          <tbody key={source}>
            <tr className="range-source">
              <th scope="rowgroup" colSpan={4}>
                {SOURCE_LABELS[source]}
                {pricesFrom !== undefined && (
                  <span>{formatDate(pricesFrom)}</span>
                )}
              </th>
              <td className="range-cell">
                <div className="range-plot" aria-hidden="true">
                  {isTargetVisible && (
                    <span className="range-target" style={at(target)} />
                  )}
                </div>
              </td>
            </tr>
            {rows.map(({ label, summary }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{formatGold(summary.count)}</td>
                <td>{formatGold(summary.average)}</td>
                <td>{suggestedText(summary)}</td>
                <td className="range-cell">
                  <div className="range-plot" aria-hidden="true">
                    {summary.low !== null && summary.high !== null && (
                      <span
                        className={
                          summary.high > end
                            ? 'range-line range-line-open'
                            : 'range-line'
                        }
                        style={between(summary.low, summary.high)}
                      />
                    )}
                    {summary.suggestedLow !== null &&
                      summary.suggestedHigh !== null && (
                        <span
                          className="range-band"
                          style={between(
                            summary.suggestedLow,
                            summary.suggestedHigh,
                          )}
                          title={`Suggested: ${suggestedText(summary)} g`}
                        />
                      )}
                    {summary.average <= end && (
                      <span
                        className="range-average"
                        style={at(summary.average)}
                        title={`Average: ${formatGold(summary.average)} g`}
                      />
                    )}
                    {isTargetVisible && (
                      <span
                        className="range-target"
                        style={at(target)}
                        title={`Your price: ${formatGold(target)} g`}
                      />
                    )}
                  </div>
                  {summary.low !== null && summary.high !== null && (
                    <div
                      className="range-ends"
                      style={between(summary.low, summary.high)}
                    >
                      <span>{formatGold(summary.low)}</span>
                      {summary.high > summary.low && (
                        <span>{formatGold(summary.high)}</span>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
        <tfoot>
          <tr>
            <td colSpan={5}>
              <span className="key key-average">Average</span>
              {hasSuggestion && <span className="key key-band">Suggested</span>}
              {isTargetVisible && (
                <span className="key key-target">
                  Your price, {formatGold(target)}
                </span>
              )}
            </td>
          </tr>
        </tfoot>
      </table>
      {lacksTtc && (
        <p className="ranges-note">
          Tamriel Trade Centre has no price that is certain to be for this exact
          version.
        </p>
      )}
    </>
  );
}
