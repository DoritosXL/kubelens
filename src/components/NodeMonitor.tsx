import { NODE_CPU, NODE_MEM, PODS_PER_NODE } from '../config';
import { pulse } from '../story/palette';
import type { Node, Pod } from '../sim/types';
import { PodChip } from './PodChip';
import { pressable } from '../hooks/pressable';

interface Props {
  node: Node;
  pods: Pod[];
  /** Show "3 of 4" under the node. */
  showCount: boolean;
  showIp: boolean;
  /** Ambient mode: draw the node's shared ztunnel across the top of the screen. */
  ztunnel: boolean;
  /** Power button works (from "A computer fails" on). */
  powerLive: boolean;
  pulsePower: boolean;
  canDelete: boolean;
  pulseDelete: boolean;
  isHit: (id: string) => boolean;
  onPower: (id: string) => void;
  onDeletePod: (id: string) => void;
  outline: (key: string) => string;
  tagOf: (p: Pod) => { text: string; canary?: boolean; warn?: boolean } | null;
  warmingOf: (p: Pod) => boolean;
  /** CPU and memory requested on this computer, from "Sizing it right" on. */
  meters: boolean;
}

/** A node drawn as a monitor (option 1a): its pods live on the screen. */
export function NodeMonitor(props: Props) {
  const { node: n, pods, outline } = props;
  const slots = Math.max(PODS_PER_NODE, pods.length);
  const key = `node:${n.id}`;
  const powerKey = `power:${n.id}`;

  return (
    <div data-explain={key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        className="stark-chalk"
        style={{
          width: 232,
          boxSizing: 'border-box',
          borderRadius: 10,
          background: 'var(--surface-raised)',
          padding: '10px 10px 24px',
          outline: outline(key),
          outlineOffset: 4,
        }}
      >
        <div
          style={{
            borderRadius: 4,
            background: n.on ? 'var(--stark-paper)' : 'var(--stark-ink-900)',
            boxShadow: 'inset 0 0 0 1.5px var(--stark-ink-300)',
            transition: 'background 500ms',
          }}
        >
          {props.ztunnel && (
            <div
              data-explain={`ztunnel:${n.id}`}
              className={n.on ? 'kl-ztunnel' : 'kl-ztunnel kl-ztunnel--off'}
              style={{ outline: outline(`ztunnel:${n.id}`) }}
            >
              ztunnel
            </div>
          )}
          <div
            style={{
              padding: 8,
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gridAutoRows: 52,
              gap: 8,
              minHeight: 120,
              boxSizing: 'border-box',
            }}
          >
            {pods.map(p => (
              <PodChip
                key={p.id}
                pod={p}
                showIp={props.showIp}
                hit={props.isHit(p.id)}
                deletable={props.canDelete && p.phase === 'Running'}
                pulseDelete={props.pulseDelete}
                onDelete={props.onDeletePod}
                outline={outline}
                tag={props.tagOf(p)}
                warming={props.warmingOf(p)}
              />
            ))}
            {Array.from({ length: slots - pods.length }, (_, j) => {
              const slotKey = `slot:${n.id}:${pods.length + j}`;
              return (
                <div
                  key={slotKey}
                  data-explain={slotKey}
                  style={{
                    borderRadius: 6,
                    border: `1.5px dashed ${n.on ? 'var(--stark-ink-200)' : 'transparent'}`,
                    outline: outline(slotKey),
                    outlineOffset: 2,
                    transition: 'border-color 400ms',
                  }}
                />
              );
            })}
          </div>
          {props.meters && n.on && <Meters pods={pods} />}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 4,
            height: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 7,
            padding: '0 10px',
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: n.on ? 'var(--stark-green-500)' : 'var(--stark-ink-300)',
              boxShadow: n.on ? '0 0 5px var(--stark-green-500)' : 'none',
              transition: 'background 300ms, box-shadow 300ms',
            }}
          />
          <div
            data-explain={powerKey}
            data-action={props.powerLive ? '1' : '0'}
            {...pressable(() => props.onPower(n.id), props.powerLive)}
            aria-label={`Power ${n.id}`}
            title="Power"
            className={`kl-power ${pulse(props.pulsePower && n.on, true)}`}
            style={{ outline: outline(powerKey) }}
          >
            ⏻
          </div>
        </div>
      </div>
      <div style={{ width: 36, height: 22, background: 'var(--stark-ink-300)' }} />
      <div style={{ width: 120, height: 8, borderRadius: 4, background: 'var(--stark-ink-700)' }} />
      <div style={{ marginTop: 12, display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 700 }}>{n.id}</span>
        <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>
          {!n.on ? 'off' : props.showCount ? `${pods.length} of ${PODS_PER_NODE}` : ''}
        </span>
      </div>
    </div>
  );
}

/** How much of the computer's CPU and memory its pods have asked for. */
function Meters({ pods }: { pods: Pod[] }) {
  const live = pods.filter(p => p.phase !== 'Terminating');
  const rows: Array<[string, number, string]> = [
    ['cpu', live.reduce((t, p) => t + p.cpu, 0) / NODE_CPU, `${(live.reduce((t, p) => t + p.cpu, 0) / 1000).toFixed(1)}/${NODE_CPU / 1000}`],
    ['mem', live.reduce((t, p) => t + p.mem, 0) / NODE_MEM, `${(live.reduce((t, p) => t + p.mem, 0) / 1024).toFixed(1)}/${NODE_MEM / 1024}Gi`],
  ];
  return (
    <div className="kl-meters">
      {rows.map(([label, f, text]) => (
        <div key={label} className="kl-meter" data-meter={label}>
          <span>{label}</span>
          <i>
            <b style={{ width: `${Math.min(100, f * 100)}%`, background: f > 0.85 ? 'var(--stark-orange-500)' : 'var(--stark-ink-500)' }} />
          </i>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}
