import { Quality } from '../../shared/types';

interface Props {
  name: string;
  quality: Quality | null;
}

/** An item name in the colour the game gives its quality. */
export default function ItemName({ name, quality }: Props) {
  return (
    <span className={`item-name quality-${quality ?? 'none'}`}>{name}</span>
  );
}
