import { KeplerLockup, KeplerMark } from './BrandMark';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`k-brand${compact ? ' k-brand--compact' : ''}`}>
      {compact ? <KeplerMark size={28} /> : <KeplerLockup width={120} />}
    </div>
  );
}
