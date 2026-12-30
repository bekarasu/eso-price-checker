import { Notification } from 'electron';
import { formatGold } from '../../shared/pricing';
import { describeLastSeen } from '../../shared/listings';
import { Listing, WatchedItem } from '../../shared/types';
import { getAssetPath } from '../util';

const show = (title: string, body: string, onClick: () => void): void => {
  if (!Notification.isSupported()) return;
  const notification = new Notification({
    icon: getAssetPath('icon.png'),
    title,
    body,
  });
  notification.on('click', onClick);
  notification.show();
};

/** One notification per item, about its cheapest new listing. */
export const notifyFound = (
  { name, target, filters }: WatchedItem,
  listings: Listing[],
  onClick: () => void,
): void => {
  const [cheapest] = listings;
  const { itemName, unitPrice, amount, location, guildName } = cheapest;
  const lastSeen = describeLastSeen(cheapest);
  const lines = [
    `${formatGold(amount)} for sale at ${[location, guildName]
      .filter(Boolean)
      .join(', ')}`,
    lastSeen && `Last seen: ${lastSeen}`,
    listings.length > 1 &&
      `${listings.length - 1} more at ${formatGold(target)} g or less`,
    filters && `Your search: ${name}`,
  ];
  show(
    `${itemName} for ${formatGold(unitPrice)} g`,
    lines.filter(Boolean).join('\n'),
    onClick,
  );
};

export const notifyCaptcha = (onClick: () => void): void =>
  show(
    'Price check stopped',
    'TTC wants to know that you are human. Confirm it on their site, then start the check again.',
    onClick,
  );
