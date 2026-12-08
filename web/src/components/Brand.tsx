import symbol from '../assets/brand/symbol.svg';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`k-brand${compact ? ' k-brand--compact' : ''}`}>
      <img className="k-brand__mark" src={symbol} alt="" width={28} height={28} />
      {!compact && <span className="k-brand__name">Kepler</span>}
    </div>
  );
}
