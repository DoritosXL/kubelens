import { pressable } from '../hooks/pressable';

interface Props {
  title: string;
  onNext: () => void;
}

/** Bottom-right "next" prompt, shown once the current beat is complete. */
export function NextMarker({ title, onNext }: Props) {
  return (
    <div {...pressable(onNext)} aria-label={`Next: ${title}`} data-action="1" className="kl-next">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>next</span>
        <span style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 19, color: 'var(--fg-1)' }}>{title}</span>
      </div>
      <div className="stark-chalk kl-next__circle kl-pulse">→</div>
    </div>
  );
}
