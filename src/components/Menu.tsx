import { Fragment } from 'react';
import { Button, Card, Tabs } from 'dstark';
import { BEATS, FIRST_CHAPTER } from '../story/beats';
import type { Speed } from '../sim/types';
import { pressable } from '../hooks/pressable';

interface Props {
  open: boolean;
  beat: number;
  seen: number;
  speed: Speed;
  onToggle: () => void;
  onGoTo: (beat: number) => void;
  onSpeed: (s: Speed) => void;
  onRestart: () => void;
}

const caps = {
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'var(--fg-3)',
} as const;

export function Menu({ open, beat, seen, speed, onToggle, onGoTo, onSpeed, onRestart }: Props) {
  return (
    <div
      data-menu
      style={{ position: 'absolute', top: 14, right: 14, zIndex: 40, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}
    >
      <Button variant="ghost" size="sm" iconOnly aria-label="Menu" aria-expanded={open} onClick={onToggle}>
        ☰
      </Button>
      {open && (
        <Card style={{ width: 260, padding: 16, gap: 14, animation: 'kl-in 220ms var(--ease-out) both' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>
            <span>kube</span>
            <span style={{ color: 'var(--brand)' }}>lens</span>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: '52vh', overflow: 'auto' }}>
            <div style={caps}>The story so far</div>
            {BEATS.map((x, i) => {
              const head = i === 0 ? FIRST_CHAPTER : x.ch;
              const reachable = i <= seen + 1;
              return (
                <Fragment key={x.id}>
                  {head && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-2)', margin: '8px 0 2px' }}>{head}</div>}
                  <div
                    {...pressable(() => onGoTo(i), reachable)}
                    aria-current={i === beat ? 'step' : undefined}
                    className="kl-story-item"
                    style={{
                      opacity: i <= seen ? 1 : 0.4,
                      background: i === beat ? 'var(--surface-sunken)' : undefined,
                      cursor: reachable ? 'pointer' : 'default',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        flex: 'none',
                        background: i < beat ? 'var(--stark-ink-700)' : i === beat ? 'var(--brand)' : 'var(--stark-ink-200)',
                      }}
                    />
                    <span style={{ fontSize: 14, fontWeight: i === beat ? 800 : 500 }}>{x.t}</span>
                  </div>
                </Fragment>
              );
            })}
          </nav>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={caps}>Simulation speed</div>
            <Tabs<Speed> options={['Slow', 'Normal', 'Fast']} value={speed} onChange={onSpeed} />
          </div>
          <Button variant="secondary" size="sm" onClick={onRestart} style={{ width: '100%' }}>
            Start over
          </Button>
          <div style={{ fontSize: 12, color: 'var(--fg-3)' }}>Keys: → next · ← back</div>
        </Card>
      )}
    </div>
  );
}
