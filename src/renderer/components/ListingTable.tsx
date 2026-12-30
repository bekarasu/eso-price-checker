import { describeLastSeen } from '../../shared/listings';
import { formatGold } from '../../shared/pricing';
import { CheckStatus, WatchlistRow } from '../../shared/types';
import { formatTime, ORIGIN_LABELS } from '../labels';
import Gold from './Gold';

interface Props {
  row: WatchlistRow;
  checkStatus: CheckStatus;
}

export default function ListingTable({ row, checkStatus }: Props) {
  const { listings, target, checkedAt, filters } = row;

  let note = filters
    ? `Nothing that fits is for sale at ${formatGold(target)} g or less.`
    : `No one is selling it for ${formatGold(target)} g or less.`;
  if (listings === null) {
    note = checkStatus.isRunning
      ? 'TTC has not been checked for this price yet.'
      : 'Start the price check to look for listings on TTC.';
  } else if (listings.length > 0) {
    note = 'Listings can be gone by the time you get there.';
  }

  return (
    <section className="listings" aria-labelledby="listings-heading">
      <h2 id="listings-heading">At your price now</h2>
      <p>
        {note}
        {checkedAt !== null && ` TTC was checked at ${formatTime(checkedAt)}.`}
      </p>
      {listings !== null && listings.length > 0 && (
        <table>
          <thead>
            <tr>
              {filters && <th scope="col">Item</th>}
              <th scope="col">Location</th>
              <th scope="col">Seller</th>
              <th scope="col">Unit price</th>
              <th scope="col">Amount</th>
              <th scope="col">Total</th>
              <th scope="col">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {listings.map((listing) => (
              <tr
                key={[
                  listing.itemName,
                  listing.guildName,
                  listing.location,
                  listing.playerID,
                  listing.unitPrice,
                  listing.amount,
                  listing.origin,
                  listing.lastSeen,
                ].join('|')}
              >
                {filters && <td>{listing.itemName}</td>}
                <td>
                  {listing.location ?? 'Unknown location'}
                  <span className="listing-detail">{listing.guildName}</span>
                </td>
                <td>{listing.playerID}</td>
                <td>
                  <Gold amount={listing.unitPrice} />
                </td>
                <td>{formatGold(listing.amount)}</td>
                <td>{formatGold(listing.totalPrice)}</td>
                <td>
                  {describeLastSeen(listing)}
                  <span className="listing-detail">
                    {ORIGIN_LABELS[listing.origin]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
