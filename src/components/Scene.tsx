import type { CSSProperties } from 'react';
import { Button } from 'dstark';
import { MAX_NODES } from '../config';
import { BEATS, at } from '../story/beats';
import { APPS, NO_RING, pulse } from '../story/palette';
import { HPA_MAX, HPA_MIN, HPA_TARGET, LOAD, isWarming, pageState } from '../sim/sim';
import type { AppName, ComponentKey, Pod, SimState } from '../sim/types';
import { NodeMonitor } from './NodeMonitor';
import { LiveToggle } from './LiveToggle';
import { pressable } from '../hooks/pressable';

export interface SceneHandlers {
  deletePod: (id: string) => void;
  setLive: (on: boolean) => void;
  power: (id: string) => void;
  scale: (delta: number) => void;
  addNode: () => void;
}

interface Props {
  sim: SimState;
  now: number;
  outline: (key: string) => string;
  isHit: (id: string) => boolean;
  on: SceneHandlers;
}

const card: CSSProperties = {
  borderRadius: 10,
  background: 'var(--surface-raised)',
  padding: '14px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  outlineOffset: 3,
};
const cardTitle: CSSProperties = { fontWeight: 800, fontSize: 16 };

const CP: Array<[ComponentKey, string]> = [
  ['api', 'API server'],
  ['etcd', 'etcd'],
  ['sched', 'Scheduler'],
  ['ctrl', 'Controller'],
];

/** Visitors are part of the scene from the Service beat on. */
const hasVisitorColumn = (s: SimState) => s.beat >= at('service');

export function Scene({ sim: s, now, outline, isHit, on }: Props) {
  const b = s.beat;
  const B = BEATS[b];
  const hot = (k: ComponentKey) => {
    const a = s.acts[k];
    return a && now - a.t < 1300 ? a : null;
  };
  const pending = s.pods.filter(p => !p.node && p.phase !== 'Terminating');
  const running = s.pods.filter(p => p.owner && p.app === 'products' && p.phase === 'Running').length;
  const versioned = b >= at('release');
  const tag = (v: number) => `1.${v}`;
  const tagOf = (p: Pod) =>
    p.restarts > 0
      ? { text: `↻${p.restarts}`, warn: true }
      : versioned && p.app === 'products'
        ? { text: tag(p.v), canary: p.v === s.canary }
        : null;
  const warmingOf = (p: Pod) => isWarming(p, s, now);
  const failedWhy = s.pods.find(p => p.failed && p.why)?.why;
  const owned = s.pods.filter(p => p.owner && p.app === 'products' && p.phase !== 'Terminating');
  const updating = versioned && owned.some(p => p.v !== s.ver && p.v !== s.canary);
  const onCanary = s.pods.filter(p => p.owner && p.app === 'products' && p.phase === 'Running' && p.v === s.canary).length;
  const settled = running === s.deps && !updating;
  const deployStatus = updating
    ? `updating to ${tag(s.ver)}…`
    : s.canary != null && onCanary
      ? `canary: ${onCanary} of ${s.deps} on ${tag(s.canary)} · paused`
      : `${running} of ${s.deps} running${running === s.deps ? (versioned ? ` · ${tag(s.ver)}` : '') : ' · fixing…'}`;
  // Pods only count as stuck once the scheduler found no room. Every new pod is
  // briefly pending, and showing the tile for that would reflow the whole grid.
  const stuck = pending.filter(p => p.failed).length;
  const addable = s.nodes.length < MAX_NODES && (b === at('scale') || b === at('node-fails') || stuck > 0);
  const canDelete = B.act === 'delete';
  const pulseDelete = (b === at('fragile') || b === at('break')) && !s.acted;

  const load = Math.round(LOAD[s.level] / Math.max(1, running));
  const cpu = `${Math.min(100, load)}%`;

  // The Service visitors call sits on the right, nearest them (the router once
  // it exists), so their line never crosses another Service.
  // The router goes last, nearest the visitors who call it.
  const services: Array<[AppName, string]> = [
    ['products', 'service'],
    ...(s.reviewsDeps != null ? [['reviews', 'service:reviews'] as [AppName, string]] : []),
    ...(s.routerDeps != null ? [['router', 'service:router'] as [AppName, string]] : []),
    ...(s.frontendDeps != null ? [['frontend', 'service:frontend'] as [AppName, string]] : []),
  ];
  // Three Services don't fit with their IPs; by then the IP has made its point (it's in the hover).
  const svcIps = services.length < 3;
  // Before server rendering, a first visit shows an empty page while the browser builds it.
  const page = b === at('empty') ? 'loading' : pageState(s);
  const cpChips = [...CP, ...(s.istio ? [['istiod', 'istiod'] as [ComponentKey, string]] : [])];

  const column = hasVisitorColumn(s);

  // Live: visitors sit right of the cluster. Paused: they fade out and the
  // track slides so the cluster is centred. The scene's size never changes.
  const track = ['kl-track', column && 'kl-track--column', column && !s.animations && 'kl-track--paused'].filter(Boolean).join(' ');

  return (
    <div className={track}>
      <div className="kl-scene__main">
      {b >= at('app') && (
        <div style={{ alignSelf: 'stretch', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            data-explain="container"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 96,
              height: 40,
              borderRadius: 4,
              background: 'var(--stark-blue-500)',
              color: '#fff',
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              fontWeight: 700,
              outline: outline('container'),
              outlineOffset: 3,
            }}
          >
            products
          </div>
          <span style={{ fontSize: 14, color: 'var(--fg-3)' }}>your app</span>
        </div>
      )}

      <div
        data-explain="cluster"
        className="stark-chalk"
        style={
          {
            '--stark-stroke-c': b >= 1 ? 'var(--stark-ink-400)' : 'transparent',
            borderRadius: 16,
            padding: '26px 24px 18px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
            background: b >= 1 ? 'var(--surface-canvas)' : 'transparent',
            outline: b >= 1 ? outline('cluster') : NO_RING,
            outlineOffset: 4,
            transition: 'background 500ms',
          } as CSSProperties
        }
      >
        {b >= 1 && <div className="kl-notch">cluster</div>}
        {column && <LiveToggle on={s.animations} onChange={on.setLive} outline={outline('live')} />}

        {b >= at('control-plane') && (
          <div style={{ display: 'flex', gap: 16, flexWrap: 'nowrap', justifyContent: 'center', alignItems: 'stretch' }}>
            <div data-explain="cp" className="stark-chalk" style={{ ...card, outline: outline('cp') }}>
              <span style={cardTitle}>Control plane</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {cpChips.map(([k, name]) => {
                  const a = hot(k);
                  const warn = !!a?.warn;
                  const key = `cp:${k}`;
                  return (
                    <div
                      key={k}
                      data-explain={key}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: `1.5px solid ${warn ? 'var(--danger)' : a ? 'var(--border-strong)' : 'var(--border-soft)'}`,
                        background: warn
                          ? 'color-mix(in oklab, var(--danger) 12%, var(--surface-raised))'
                          : a
                            ? 'var(--stark-yellow-300)'
                            : 'var(--surface-canvas)',
                        fontSize: 13,
                        fontWeight: 600,
                        outline: outline(key),
                        outlineOffset: 2,
                        transition: 'background 250ms, border-color 250ms',
                        whiteSpace: 'nowrap',
                        animation: k === 'istiod' ? 'kl-fade 500ms both' : undefined,
                      }}
                    >
                      {name}
                    </div>
                  );
                })}
              </div>
            </div>

            {b >= at('deployment') && s.deps != null && (
              <div data-explain={s.rollout ? 'rollout' : 'deployment'} className="stark-chalk" style={{ ...card, outline: outline(s.rollout ? 'rollout' : 'deployment') }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={cardTitle}>{s.rollout ? 'Rollout' : 'Deployment'}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fg-3)' }}>products</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 14, color: 'var(--fg-2)' }}>keep</span>
                  <Button variant="secondary" size="sm" iconOnly aria-label="Fewer copies" onClick={() => on.scale(-1)} className="kl-sq">
                    −
                  </Button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 20, minWidth: 22, textAlign: 'center' }}>
                    {s.deps}
                  </span>
                  <div className={pulse(b === at('scale') && !s.acted)} style={{ position: 'relative', borderRadius: 6 }}>
                    <Button variant="secondary" size="sm" iconOnly aria-label="More copies" onClick={() => on.scale(1)} className="kl-sq">
                      +
                    </Button>
                  </div>
                  <span style={{ fontSize: 14, color: 'var(--fg-2)' }}>copies running</span>
                </div>
                <div data-testid="deploy-status" style={{ fontSize: 13, color: settled ? 'var(--stark-green-600)' : 'var(--stark-orange-600)' }}>
                  {deployStatus}
                </div>
              </div>
            )}

            {s.hpa && (
              <div
                data-explain="hpa"
                className="stark-chalk"
                style={{
                  ...card,
                  background: hot('hpa') ? 'var(--stark-yellow-300)' : 'var(--surface-raised)',
                  minWidth: 190,
                  outline: outline('hpa'),
                  transition: 'background 400ms',
                  animation: 'kl-fade 500ms both',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={cardTitle}>Autoscaler</span>
                  <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>
                    min {HPA_MIN} · max {HPA_MAX}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, color: 'var(--fg-2)' }}>busy</span>
                  <div style={{ flex: 1, minWidth: 90, height: 8, borderRadius: 4, background: 'var(--stark-ink-100)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: cpu,
                        background: load > 70 ? 'var(--warning)' : 'var(--success)',
                        transition: 'width 600ms, background 600ms',
                      }}
                    />
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, minWidth: 36, textAlign: 'right' }}>{cpu}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--fg-3)' }}>target {HPA_TARGET}%</div>
              </div>
            )}
          </div>
        )}

        {b >= at('pod') && (
          <div
            data-explain="tray"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              justifyContent: 'center',
              minHeight: 32,
              padding: '4px 14px',
              borderRadius: 6,
              border: '1.5px dashed var(--border-soft)',
              outline: outline('tray'),
              outlineOffset: 2,
            }}
          >
            <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>
              waiting
              {b >= at('requests') && failedWhy && (
                <span data-testid="wait-why" style={{ color: 'var(--stark-orange-600)' }}>
                  {' · '}
                  {failedWhy === 'room' ? 'no free slot' : `not enough ${failedWhy === 'cpu' ? 'CPU' : 'memory'} on any computer`}
                </span>
              )}
            </span>
            {pending.map(p => {
              const key = `pending:${p.id}`;
              const P = APPS[p.app];
              return (
                <div
                  key={p.id}
                  data-explain={key}
                  style={{
                    padding: '3px 8px',
                    borderRadius: 4,
                    border: `1.5px dashed ${P.c}`,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: P.dark,
                    outline: outline(key),
                    outlineOffset: 2,
                  }}
                >
                  pod
                </div>
              );
            })}
          </div>
        )}

        {b >= at('service') && (
          // Full width, so the Ingress can sit on the cluster's right edge, level with the Services.
          <div style={{ alignSelf: 'stretch', position: 'relative', display: 'flex', gap: 16, justifyContent: 'center' }}>
            {s.traffic && (
              <div data-explain="ingress" className="kl-ingress stark-chalk" style={{ outline: outline('ingress'), outlineOffset: 3 }}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                  <path d="M3 14V4.5a5 5 0 0 1 10 0V14M1.5 14h13M10.5 9.5H6m0 0 2-2m-2 2 2 2" />
                </svg>
                Ingress
              </div>
            )}
            {services.map(([app, key]) => (
              <div
                key={key}
                data-explain={key}
                className="stark-chalk"
                style={{
                  borderRadius: 999,
                  background: 'var(--surface-raised)',
                  padding: '8px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  outline: outline(key),
                  outlineOffset: 3,
                  animation: 'kl-fade 500ms both',
                }}
              >
                <span style={{ width: 9, height: 9, borderRadius: 2, background: APPS[app].c }} />
                {/* Four don't fit with the word; the colour and the hover still say what they are. */}
                {services.length < 4 && <span style={{ fontWeight: 800, fontSize: 15 }}>Service</span>}
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                  {app}
                  {svcIps && ` · ${APPS[app].ip}`}
                </span>
                {app === 'router' && s.authz && (
                  <span data-explain="authz" className="kl-badge" style={{ outline: outline('authz') }}>
                    frontend only
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(3, s.nodes.length + (addable ? 1 : 0))}, 232px)`,
            gap: 28,
            justifyContent: 'center',
            alignItems: 'start',
          }}
        >
          {s.nodes.map(n => (
            <NodeMonitor
              key={n.id}
              node={n}
              pods={s.pods.filter(p => p.node === n.id)}
              showCount={b >= at('pod')}
              showIp={b >= at('moving')}
              ztunnel={s.ambient}
              powerLive={b >= at('node-fails')}
              pulsePower={b === at('node-fails') && !s.acted}
              canDelete={canDelete}
              pulseDelete={pulseDelete}
              isHit={isHit}
              onPower={on.power}
              onDeletePod={on.deletePod}
              outline={outline}
              tagOf={tagOf}
              warmingOf={warmingOf}
              meters={b >= at('requests')}
            />
          ))}
          {addable && (
            <div
              {...pressable(on.addNode)}
              data-explain="add-node"
              data-action="1"
              className={`kl-add ${pulse(stuck > 0)}`}
              style={{ outline: outline('add-node'), outlineOffset: 3 }}
            >
              + add a computer
            </div>
          )}
        </div>
      </div>
      </div>
      {column && (
        <aside data-explain="visitor" className="kl-visitors" style={{ outline: s.animations ? outline('visitor') : NO_RING }}>
          <div className="kl-visitors__screen" data-page={page}>
            <div className="kl-visitors__bar" />
            {page === 'error' ? (
              <span className="kl-page__error">error</span>
            ) : (
              <div className="kl-page">
                <i className="kl-page__title" />
                <i className="kl-page__price" />
                {s.reviewsDeps != null && <i className="kl-page__reviews" />}
              </div>
            )}
          </div>
          <span className="kl-visitors__label">visitors</span>
        </aside>
      )}
    </div>
  );
}
