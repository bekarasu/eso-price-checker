import { formatGold } from '../../shared/pricing';
import { MarketStatus } from '../../shared/types';
import { SERVER_LABELS } from '../labels';
import useLoaded from '../useLoaded';
import Gold from './Gold';
import ItemName from './ItemName';

interface Props {
  status: MarketStatus;
  onSelect: (name: string, key: string) => void;
}

export default function MostSold({ status, onSelect }: Props) {
  const { server, phase, revision } = status;

  const items = useLoaded(
    () => window.prices.getMostSold(),
    [server, revision],
  );

  if (phase === 'unavailable') {
    return (
      <div className="message">
        <h1>No prices to show</h1>
        <p>
          {status.error ?? 'There are no prices for this server yet.'} Check
          your connection, then try again.
        </p>
        <button
          type="button"
          className="button button-primary"
          disabled={status.refreshing}
          onClick={() => window.prices.refresh()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (phase === 'loading') {
    return (
      <div className="message" role="status">
        <h1>Getting prices</h1>
        <p>
          The first download is about 30 MB. After that, the app only downloads
          prices when there are new ones.
        </p>
      </div>
    );
  }

  return (
    <div className="most-sold">
      <h1>Most sold on {SERVER_LABELS[server]}</h1>
      <table>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Usually listed at</th>
            <th scope="col">Usually sells for</th>
            <th scope="col">Items sold</th>
          </tr>
        </thead>
        <tbody>
          {items?.map((item) => (
            <tr key={item.key}>
              <td>
                <button
                  type="button"
                  className="table-link"
                  onClick={() => onSelect(item.name, item.key)}
                >
                  <ItemName name={item.name} quality={item.quality} />
                </button>
              </td>
              <td>
                <Gold amount={item.typicalPrice} />
              </td>
              <td>
                <Gold amount={item.salePrice} />
              </td>
              <td>{formatGold(item.soldCount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
