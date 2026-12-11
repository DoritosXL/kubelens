import type { CSSProperties } from 'react';
import { APPS, pulse } from '../story/palette';
import type { Phase, Pod } from '../sim/types';
import { pressable } from '../hooks/pressable';

interface Look {
  bg: string;
  stroke: string;
  opacity: number;
  transform: string;
  ctr: string;
}

function look(phase: Phase, c: string, soft: string): Look {
  switch (phase) {
    case 'ContainerCreating':
      return { bg: soft, stroke: c, opacity: 0.55, transform: 'scale(0.82)', ctr: c };
    case 'Running':
      return { bg: soft, stroke: c, opacity: 1, transform: 'scale(1)', ctr: c };
    case 'CrashLoopBackOff':
      return {
        bg: 'color-mix(in oklab, var(--danger) 14%, var(--surface-raised))',
        stroke: 'var(--danger)',
        opacity: 0.9,
        transform: 'scale(0.94)',
        ctr: 'var(--danger)',
      };
    case 'Terminating':
      return {
        bg: 'color-mix(in oklab, var(--danger) 16%, var(--surface-raised))',
        stroke: 'var(--danger)',
        opacity: 0.15,
        transform: 'scale(0.7)',
        ctr: 'var(--danger)',
      };
    case 'Unknown':
      return { bg: 'var(--stark-ink-700)', stroke: 'var(--stark-ink-500)', opacity: 0.6, transform: 'scale(0.94)', ctr: 'var(--stark-ink-500)' };
    default:
      return { bg: 'transparent', stroke: 'var(--stark-ink-400)', opacity: 0.5, transform: 'scale(0.9)', ctr: 'var(--stark-ink-400)' };
  }
}

interface Props {
  pod: Pod;
  /** Show the pod IP instead of "pod". */
  showIp: boolean;
  /** A request just landed on it. */
  hit: boolean;
  deletable: boolean;
  pulseDelete: boolean;
  onDelete: (id: string) => void;
  outline: (key: string) => string;
  /** Small tag on the container: image version (a canary's highlighted), or restarts. */
  tag?: { text: string; canary?: boolean; warn?: boolean } | null;
  /** Running but still filling its cache. */
  warming?: boolean;
}

export function PodChip({ pod: p, showIp, hit, deletable, pulseDelete, onDelete, outline, tag, warming }: Props) {
  const P = APPS[p.app];
  const L = look(p.phase, P.c, P.soft);
  const ipLabel = showIp && p.ip;
  const key = `pod:${p.id}`;
  const sideKey = `sidecar:${p.id}`;

  const style = {
    '--stark-stroke-w': '1.5px',
    '--stark-stroke-c': hit ? 'var(--stark-green-600)' : L.stroke,
    borderRadius: 6,
    background: hit ? 'color-mix(in oklab, var(--success) 22%, var(--surface-raised))' : L.bg,
    padding: '4px 5px 5px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    opacity: L.opacity,
    transform: L.transform,
    boxShadow: hit ? '0 0 12px rgba(46,158,100,0.6)' : 'none',
    transition: 'opacity 400ms, transform 450ms var(--ease-snap), background 400ms, box-shadow 400ms',
    cursor: 'pointer',
    outline: outline(key),
    outlineOffset: 2,
  } as CSSProperties;

  return (
    <div data-explain={key} data-phase={p.phase} data-app={p.app} data-warming={warming || undefined} className="stark-chalk" style={style}>
      <span
        style={{
          fontFamily: ipLabel ? 'var(--font-mono)' : 'var(--font-sans)',
          fontSize: 11,
          fontWeight: 700,
          color: p.phase === 'Unknown' ? 'var(--stark-ink-300)' : P.dark,
          lineHeight: 1,
          letterSpacing: '-0.02em',
          whiteSpace: 'nowrap',
        }}
      >
        {ipLabel ? p.ip : 'pod'}
      </span>
      {deletable && (
        <div
          data-action="1"
          {...pressable(() => onDelete(p.id))}
          aria-label="Delete pod"
          title="Delete pod"
          className={`kl-delete ${pulse(pulseDelete, true)}`}
        >
          ✕
        </div>
      )}
      <div style={{ flex: 1, display: 'flex', gap: 3, minHeight: 0 }}>
        <div
          className="kl-ctr"
          style={{
            flex: 1,
            minWidth: 0,
            borderRadius: 3,
            background: L.ctr,
            color: p.phase === 'Running' || p.phase === 'ContainerCreating' ? (P.fg ?? '#fff') : '#fff',
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            transition: 'background 400ms',
          }}
        >
          {p.app}
          {tag && (
            <span data-tag={tag.text} className={`kl-tag${tag.canary ? ' kl-tag--canary' : ''}${tag.warn ? ' kl-tag--warn' : ''}`}>
              {tag.text}
            </span>
          )}
        </div>
        {p.mesh && (
          <div data-explain={sideKey} className="kl-envoy" style={{ outline: outline(sideKey) }}>
            envoy
          </div>
        )}
      </div>
    </div>
  );
}
