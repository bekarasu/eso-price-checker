import { formatGold } from '../../shared/pricing';

interface Props {
  amount: number | null;
}

export default function Gold({ amount }: Props) {
  if (amount === null) return <span className="gold gold-none">No data</span>;
  return (
    <span className="gold">
      {formatGold(amount)}
      <span className="gold-unit"> g</span>
    </span>
  );
}
