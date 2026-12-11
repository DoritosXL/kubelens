import type { CSSProperties, ReactNode } from 'react';
import { Button, Tabs } from 'dstark';
import { BEATS, FIRST_CHAPTER, afterText, at } from '../story/beats';
import { meshMode, meshPatch, type MeshMode, type PlayPatch } from '../sim/sim';
import { DOCS } from '../story/docs';
import { GOALS, type GoalSet } from '../story/goals';
import type { InfoView } from '../story/info';
import { pulse } from '../story/palette';
import type { Level, ReviewsSpec, SimState, ScalableApp } from '../sim/types';

export interface NarrativeHandlers {
  runPod: () => void;
  deleteAny: () => void;
  startTraffic: () => void;
  installIstio: () => void;
  enableSidecars: () => void;
  requireMtls: () => void;
  enableAmbient: () => void;
  addWaypoint: () => void;
  setReplicas: (app: ScalableApp, delta: number) => void;
  play: (patch: PlayPatch) => void;
  setRDraft: (patch: Partial<ReviewsSpec>) => void;
  applyReviews: () => void;
  restartReviews: () => void;
  jumpTo: (beat: number) => void;
  deployFrontend: () => void;
  allowOnlyFrontend: () => void;
  deployReviews: () => void;
  breakReviews: () => void;
  makeOptional: () => void;
  release: () => void;
  startCanary: () => void;
  promote: () => void;
  abort: () => void;
  setLevel: (l: Level) => void;
  setDraft: (delta: number) => void;
  apply: () => void;
  restart: () => void;
}

interface Props {
  sim: SimState;
  /** Explanation to show instead of the story, if any. */
  info: InfoView | null;
  infoPinned: boolean;
  infoStamp: string;
  on: NarrativeHandlers;
}

const kicker: CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--fg-3)',
};

const highlight = (size: string, anim: string): CSSProperties => ({
  backgroundImage: 'linear-gradient(var(--stark-yellow-300), var(--stark-yellow-300))',
  backgroundRepeat: 'no-repeat',
  backgroundPosition: '0 88%',
  backgroundSize: `0% ${size}`,
  animation: anim,
  boxDecorationBreak: 'clone',
  WebkitBoxDecorationBreak: 'clone',
});

const fade = (delay: number, dur = 500): CSSProperties => ({ animation: `kl-fade ${dur}ms ${delay}ms var(--ease-out) both` });

function Pulsing({ on, children, style }: { on: boolean; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={pulse(on)} style={{ position: 'relative', borderRadius: 6, ...style }}>
      {children}
    </div>
  );
}

function InfoPanel({ info, pinned }: { info: InfoView; pinned: boolean }) {
  return (
    <div data-testid="info" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ ...kicker, animation: 'kl-fade 300ms both' }}>{info.kicker}</div>
      <div>
        <span
          style={{
            fontSize: 40,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            lineHeight: 1.15,
            ...highlight('40%', 'kl-fade 300ms both, kl-swipe 360ms 140ms var(--ease-out) forwards'),
          }}
        >
          {info.term}
        </span>
      </div>
      <p className="kl-serif" style={{ fontSize: 22 }}>
        <span style={fade(120)}>{info.text}</span>
      </p>
      {info.status && (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--fg-3)', animation: 'kl-fade 400ms 200ms both' }}>{info.status}</div>
      )}
      {info.hint && (
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--brand-press)', animation: 'kl-fade 400ms 260ms both' }}>{info.hint}</div>
      )}
      {!pinned && <div style={{ fontSize: 13, color: 'var(--fg-4)', animation: 'kl-fade 400ms 320ms both' }}>Click to pin</div>}
    </div>
  );
}

function YamlCard({ sim, on }: { sim: SimState; on: NarrativeHandlers }) {
  const dirty = sim.draft !== sim.deps;
  const line = (indent: number, children: ReactNode, style?: CSSProperties) => (
    <div style={{ paddingLeft: `${indent}ch`, ...style }}>{children}</div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, animation: 'kl-fade 400ms both' }}>
      <div
        style={{
          borderRadius: 8,
          background: 'var(--stark-ink-900)',
          color: 'var(--stark-paper)',
          padding: '10px 14px',
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          lineHeight: 1.5,
        }}
      >
        <div style={{ color: 'var(--stark-ink-400)' }}># shop.yaml</div>
        {line(0, 'kind: Deployment')}
        {line(0, 'metadata:')}
        {line(2, 'name: products')}
        {line(0, 'spec:')}
        {line(
          2,
          <>
            <span>replicas:</span>
            <Button variant="secondary" size="sm" iconOnly aria-label="Fewer" onClick={() => on.setDraft(-1)} className="kl-sq kl-sq--sm">
              −
            </Button>
            <span style={{ background: 'var(--stark-yellow-300)', color: 'var(--stark-ink-900)', padding: '0 8px', borderRadius: 3, fontWeight: 800 }}>
              {sim.draft}
            </span>
            <Button variant="secondary" size="sm" iconOnly aria-label="More" onClick={() => on.setDraft(1)} className="kl-sq kl-sq--sm">
              +
            </Button>
          </>,
          { display: 'flex', alignItems: 'center', gap: 6, margin: '3px 0' },
        )}
        {line(2, 'template:')}
        {line(4, 'labels: { app: products }')}
        {line(4, 'image: shop/products:1.4')}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Pulsing on={dirty}>
          <Button onClick={on.apply}>kubectl apply -f shop.yaml</Button>
        </Pulsing>
        <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>{dirty ? 'not applied' : 'in sync'}</span>
      </div>
    </div>
  );
}

type ResField = 'cpu' | 'mem' | 'limit' | 'probe';
/** Which fields of reviews.yaml each "Sizing it right" beat lets you edit. */
const RES_FIELDS: Record<string, ResField[]> = {
  requests: [],
  'right-size': ['cpu', 'mem'],
  limits: ['limit'],
  warmup: [],
  readiness: ['probe'],
  sized: ['cpu', 'mem', 'limit', 'probe'],
};

/** reviews.yaml: its resources and readiness probe, editable where the beat allows. */
function ReviewsYaml({ sim: s, fields, restart, on }: { sim: SimState; fields: ResField[]; restart: boolean; on: NarrativeHandlers }) {
  const d = s.rdraft;
  const dirty = d.cpu !== s.rspec.cpu || d.mem !== s.rspec.mem || d.limit !== s.rspec.limit || d.probe !== s.rspec.probe;
  const changed = (f: ResField) => d[f] !== s.rspec[f];
  const line = (indent: number, children: ReactNode, style?: CSSProperties) => (
    <div style={{ paddingLeft: `${indent}ch`, ...style }}>{children}</div>
  );
  const value = (f: ResField, text: string) => (
    <span
      data-testid={`yaml-${f}`}
      style={{ whiteSpace: 'nowrap', fontWeight: 800, ...(changed(f) ? { background: 'var(--stark-yellow-300)', color: 'var(--stark-ink-900)', padding: '0 6px', borderRadius: 3 } : {}) }}
    >
      {text}
    </span>
  );
  const NAMES: Record<ResField, [string, string]> = {
    cpu: ['Less CPU', 'More CPU'],
    mem: ['Less memory', 'More memory'],
    limit: ['Lower the limit', 'Raise the limit'],
    probe: ['', ''],
  };
  const knob = (f: ResField, label: string, text: string, down: () => void, up: () => void) =>
    line(
      6,
      <>
        <span>{label}:</span>
        {fields.includes(f) && (
          <Button variant="secondary" size="sm" iconOnly aria-label={NAMES[f][0]} onClick={down} className="kl-sq kl-sq--xs">
            −
          </Button>
        )}
        {value(f, text)}
        {fields.includes(f) && (
          <Button variant="secondary" size="sm" iconOnly aria-label={NAMES[f][1]} onClick={up} className="kl-sq kl-sq--xs">
            +
          </Button>
        )}
      </>,
      { display: 'flex', alignItems: 'center', gap: 5, minHeight: 22 },
    );
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
  return (
    <div data-testid="reviews-yaml" style={{ display: 'flex', flexDirection: 'column', gap: 10, animation: 'kl-fade 400ms both' }}>
      <div className="kl-yaml">
        <div style={{ color: 'var(--stark-ink-400)' }}># reviews.yaml · {s.reviewsDeps ?? 0} replicas</div>
        {line(0, 'containers:')}
        {line(0, '- name: reviews')}
        {line(2, 'resources:')}
        {line(4, 'requests:')}
        {knob('cpu', 'cpu', `${d.cpu}m`, () => on.setRDraft({ cpu: clamp(d.cpu - 100, 100, 3000) }), () => on.setRDraft({ cpu: clamp(d.cpu + 100, 100, 3000) }))}
        {knob('mem', 'memory', `${d.mem}Mi`, () => on.setRDraft({ mem: clamp(d.mem - 128, 128, 4096) }), () => on.setRDraft({ mem: clamp(d.mem + 128, 128, 4096) }))}
        {d.limit == null && !fields.includes('limit') ? (
          line(4, 'limits: {}')
        ) : (
          <>
            {line(4, 'limits:')}
            {knob(
              'limit',
              'memory',
              d.limit == null ? 'none' : `${d.limit}Mi`,
              () => on.setRDraft({ limit: d.limit == null || d.limit <= 128 ? null : d.limit - 128 }),
              () => on.setRDraft({ limit: d.limit == null ? 128 : Math.min(4096, d.limit + 128) }),
            )}
          </>
        )}
        {line(
          2,
          <>
            <span>readinessProbe:</span>
            {fields.includes('probe') ? (
              <Button variant="secondary" size="sm" aria-pressed={d.probe} onClick={() => on.setRDraft({ probe: !d.probe })} className="kl-yaml__toggle">
                {d.probe ? 'remove' : 'add'}
              </Button>
            ) : null}
            {value('probe', d.probe ? '{ httpGet: /ready }' : 'none')}
          </>,
          { display: 'flex', alignItems: 'center', gap: 6, minHeight: 22 },
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Pulsing on={dirty}>
          <Button size="sm" onClick={on.applyReviews} disabled={!dirty}>
            kubectl apply -f reviews.yaml
          </Button>
        </Pulsing>
        {restart && (
          <Pulsing on={s.beat === at('warmup') && !s.acted}>
            <Button variant="secondary" size="sm" onClick={on.restartReviews}>
              kubectl rollout restart
            </Button>
          </Pulsing>
        )}
        <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>{dirty ? 'not applied' : 'in sync'}</span>
      </div>
    </div>
  );
}

/** Live cost of meshing the same app with sidecars vs ambient. */
function CompareCard({ sim }: { sim: SimState }) {
  const appPods = sim.pods.filter(p => p.owner && p.app !== 'waypoint' && p.phase !== 'Terminating').length;
  const nodes = sim.nodes.filter(n => n.on).length;
  const waypoints = sim.waypoint ? 1 : 0;
  const head: CSSProperties = { ...kicker, letterSpacing: '0.06em' };
  const label: CSSProperties = { fontSize: 13, color: 'var(--fg-3)' };
  const num: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 800, lineHeight: 1 };
  const small: CSSProperties = { fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.35 };
  return (
    <div
      data-testid="compare"
      className="stark-chalk"
      style={{
        borderRadius: 10,
        background: 'var(--surface-raised)',
        padding: '14px 16px',
        display: 'grid',
        gridTemplateColumns: 'auto 1fr 1fr',
        columnGap: 16,
        rowGap: 10,
        alignItems: 'baseline',
        animation: 'kl-fade 400ms both',
      }}
    >
      <span />
      <span style={head}>Sidecars</span>
      <span style={head}>Ambient</span>

      <span style={label}>Proxies</span>
      <span key={`s${appPods}`} style={{ ...num, animation: 'kl-fade 300ms both' }}>{appPods}</span>
      <span key={`a${nodes + waypoints}`} style={{ ...num, animation: 'kl-fade 300ms both' }}>{nodes + waypoints}</span>

      <span />
      <span style={small}>one per pod</span>
      <span style={small}>
        {nodes} ztunnel{waypoints ? ` + ${waypoints} waypoint` : ''}
      </span>

      <span style={label}>In a pod</span>
      <span style={small}>app + envoy</span>
      <span style={small}>just your app</span>

      <span style={label}>Upgrading</span>
      <span style={small}>restarts every pod</span>
      <span style={small}>pods keep running</span>
    </div>
  );
}

/** One service's copy count with − and + (down to zero). */
function Stepper({ app, n, on }: { app: ScalableApp; n: number | null; on: NarrativeHandlers }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, marginRight: 2 }}>{app}</span>
      <Button variant="secondary" size="sm" iconOnly aria-label={`Fewer ${app} copies`} onClick={() => on.setReplicas(app, -1)} className="kl-sq kl-sq--sm">
        −
      </Button>
      <span data-testid={`copies-${app}`} style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 16, minWidth: 10, textAlign: 'center' }}>
        {n ?? 0}
      </span>
      <Button variant="secondary" size="sm" iconOnly aria-label={`More ${app} copies`} onClick={() => on.setReplicas(app, 1)} className="kl-sq kl-sq--sm">
        +
      </Button>
    </div>
  );
}

const copiesOf = (s: SimState): Record<ScalableApp, number | null> => ({
  products: s.deps,
  reviews: s.reviewsDeps,
  router: s.routerDeps,
  frontend: s.frontendDeps,
});

/** Chapters in story order, with the beat each starts on. */
const CHAPTERS = BEATS.flatMap((b, i) => (i === 0 ? [{ name: FIRST_CHAPTER, beat: 0 }] : b.ch ? [{ name: b.ch, beat: i }] : []));
const chapterOf = (beat: number) => [...CHAPTERS].reverse().find(c => c.beat <= beat)!.name;

/** The recap after the last lesson: every chapter, and the extra goals still open. */
function RecapCard({ sim: s, on }: { sim: SimState; on: NarrativeHandlers }) {
  const sets = Object.entries(GOALS).map(([id, set]) => ({ beat: at(id), set, done: set.list.filter(g => s.goals.includes(g.id)).length }));
  const total = sets.reduce((n, x) => n + x.set.list.length, 0);
  const done = sets.reduce((n, x) => n + x.done, 0);
  return (
    <div data-testid="recap" className="stark-chalk kl-goals">
      <span style={kicker}>What you covered</span>
      <ol className="kl-recap">
        {CHAPTERS.filter(c => c.beat < s.beat).map(c => (
          <li key={c.name}>
            <span className="kl-goal__check kl-goal__check--done" aria-hidden>
              ✓
            </span>
            {c.name}
          </li>
        ))}
      </ol>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 4 }}>
        <span style={kicker}>Extra goals</span>
        <span data-testid="goals-total" style={{ fontSize: 13, color: 'var(--fg-3)' }}>
          {done} of {total}
        </span>
      </div>
      {sets.map(x => (
        <div key={x.beat} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span>
            {chapterOf(x.beat)}{' '}
            <span style={{ color: 'var(--fg-3)' }}>
              · {x.done} of {x.set.list.length}
            </span>
          </span>
          {x.done < x.set.list.length && (
            <Button variant="secondary" size="sm" onClick={() => on.jumpTo(x.beat)}>
              Try it
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Every control from the course at once. */
function PlaygroundCard({ sim: s, on }: { sim: SimState; on: NarrativeHandlers }) {
  const copies = copiesOf(s);
  const mode = meshMode(s);
  const row: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
  const label: CSSProperties = { ...kicker, fontSize: 11 };
  const toggle = (name: string, pressed: boolean, patch: PlayPatch, disabled = false) => (
    <Button
      variant={pressed ? 'primary' : 'secondary'}
      size="sm"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => on.play(patch)}
    >
      {name}
    </Button>
  );
  const next = `1.${s.ver + 1}`;
  return (
    <div data-testid="playground" className="stark-chalk kl-goals">
      <div style={row}>
        <span style={label}>Copies</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '6px 12px' }}>
          {(['products', 'reviews', 'router', 'frontend'] as const).map(app => (
            <Stepper key={app} app={app} n={copies[app]} on={on} />
          ))}
        </div>
      </div>
      <div style={row}>
        <span style={label}>Load</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Tabs<Level> options={['Quiet', 'Busy', 'Rush']} value={s.level} onChange={on.setLevel} />
          {toggle('Autoscale', s.hpa, { hpa: !s.hpa })}
        </div>
      </div>
      <div style={row}>
        <span style={label}>Mesh</span>
        <div>
          <Tabs<MeshMode> options={['Off', 'Sidecars', 'Ambient']} value={mode} onChange={m => on.play(meshPatch(m))} />
        </div>
      </div>
      <div style={row}>
        <span style={label}>Rules</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {toggle('Strict mTLS', s.mtls, { mtls: !s.mtls }, !s.istio)}
          {toggle('Waypoint', s.waypoint, { waypoint: !s.waypoint }, !s.ambient)}
          {toggle('Frontend only', s.authz, { authz: !s.authz }, !s.istio)}
          {toggle('Optional reviews', s.optional, { optional: !s.optional })}
        </div>
      </div>
      <div style={row}>
        <span style={label}>Ship</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {s.canary == null ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => on.play({ ver: s.ver + 1 })}>
                Roll out {next}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => on.play({ canary: s.ver + 1 })}>
                Canary {next}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => on.play({ ver: s.canary!, canary: null })}>
                Promote 1.{s.canary}
              </Button>
              <Button variant="danger" size="sm" onClick={() => on.play({ canary: null })}>
                Abort
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Optional extra challenges, with the controls they need. */
function GoalsCard({ sim: s, set, on }: { sim: SimState; set: GoalSet; on: NarrativeHandlers }) {
  const goals = set.list;
  const copies = copiesOf(s);
  const done = goals.filter(g => s.goals.includes(g.id)).length;
  return (
    <div data-testid="goals" className="stark-chalk kl-goals">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={kicker}>Extra goals</span>
        <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>
          {done} of {goals.length}
        </span>
      </div>
      {goals.map(g => {
        const ok = s.goals.includes(g.id);
        return (
          <div key={g.id} data-goal={g.id} data-done={ok} className="kl-goal">
            <span className="kl-goal__check" aria-hidden>
              {ok ? '✓' : ''}
            </span>
            <div>
              <div style={ok ? { color: 'var(--fg-3)' } : undefined}>{g.text}</div>
              {ok && <div className="kl-goal__done">{g.done}</div>}
            </div>
          </div>
        );
      })}
      {set.controls.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px 12px', paddingTop: 2 }}>
          {set.controls.map(app => (
            <Stepper key={app} app={app} n={copies[app]} on={on} />
          ))}
        </div>
      )}
      <div style={{ fontSize: 13, color: 'var(--fg-3)' }}>{set.hint ?? 'Switch computers off with their power buttons.'}</div>
    </div>
  );
}

/** Left panel: the story text, or an explanation of whatever is inspected, plus the beat's actions. */
export function Narrative({ sim: s, info, infoPinned, infoStamp, on }: Props) {
  const B = BEATS[s.beat];
  const pending = s.pods.filter(p => !p.node && p.phase !== 'Terminating').length;
  const after = afterText(s.beat, s.did, pending, s.decision);
  const actPulse = !s.acted;

  return (
    <>
      {info ? (
        <InfoPanel key={infoStamp} info={info} pinned={infoPinned} />
      ) : (
        <div key={`story-${s.beat}`} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div data-testid="kicker" style={kicker}>{B.t}</div>
          <div key={`n-${!!after}`} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p data-testid="narration" className="kl-serif" style={{ fontSize: 24 }}>
              <span style={fade(80)}>{B.n}</span>
            </p>
            {after && (
              <p data-testid="after" style={{ margin: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.5, color: 'var(--fg-1)' }}>
                <span style={highlight('38%', 'kl-swipe 900ms 300ms var(--ease-out) forwards')}>{after}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* The YAML card holds this beat's action, so like the buttons it stays usable while inspecting. */}
      {B.act === 'apply' && <YamlCard sim={s} on={on} />}
      {RES_FIELDS[B.id] && <ReviewsYaml sim={s} fields={RES_FIELDS[B.id]} restart={B.id === 'warmup' || B.id === 'sized'} on={on} />}
      {(B.act === 'compare' || B.id === 'choose') && !info && <CompareCard sim={s} />}
      {/* Like the YAML card, the goals stay usable while inspecting: they hold controls. */}
      {GOALS[B.id] && <GoalsCard sim={s} set={GOALS[B.id]} on={on} />}
      {B.id === 'the-end' && !info && <RecapCard sim={s} on={on} />}
      {B.id === 'playground' && <PlaygroundCard sim={s} on={on} />}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, minHeight: 0 }}>
        {B.act === 'run' && (
          <Pulsing on={actPulse}>
            <Button onClick={on.runPod}>Run a pod</Button>
          </Pulsing>
        )}
        {B.act === 'delete' && (
          <Pulsing on={actPulse}>
            <Button variant="danger" onClick={on.deleteAny}>
              Delete a pod
            </Button>
          </Pulsing>
        )}
        {B.act === 'traffic' && !s.traffic && (
          <Pulsing on={actPulse}>
            <Button onClick={on.startTraffic}>Add an Ingress</Button>
          </Pulsing>
        )}
        {B.act === 'install' && !s.istio && (
          <Pulsing on={actPulse}>
            <Button onClick={on.installIstio}>istioctl install</Button>
          </Pulsing>
        )}
        {B.act === 'inject' && !s.inject && (
          <Pulsing on={actPulse}>
            <Button onClick={on.enableSidecars}>Enable sidecars</Button>
          </Pulsing>
        )}
        {B.act === 'mtls' && !s.mtls && (
          <Pulsing on={actPulse}>
            <Button onClick={on.requireMtls}>Require mTLS</Button>
          </Pulsing>
        )}
        {B.act === 'ambient' && !s.ambient && (
          <Pulsing on={actPulse}>
            <Button onClick={on.enableAmbient}>Switch to ambient</Button>
          </Pulsing>
        )}
        {B.act === 'waypoint' && !s.waypoint && (
          <Pulsing on={actPulse}>
            <Button onClick={on.addWaypoint}>Add a waypoint for products</Button>
          </Pulsing>
        )}
        {B.act === 'reviews' && s.reviewsDeps == null && (
          <Pulsing on={actPulse}>
            <Button onClick={on.deployReviews}>Deploy reviews</Button>
          </Pulsing>
        )}
        {B.act === 'break' && !!s.reviewsDeps && (
          <Pulsing on={actPulse}>
            <Button variant="danger" onClick={on.breakReviews}>
              Scale reviews to 0
            </Button>
          </Pulsing>
        )}
        {B.act === 'optional' && !s.optional && (
          <Pulsing on={actPulse}>
            <Button onClick={on.makeOptional}>Make reviews optional</Button>
          </Pulsing>
        )}
        {B.act === 'ssr' && s.frontendDeps == null && (
          <Pulsing on={actPulse}>
            <Button onClick={on.deployFrontend}>Deploy the frontend</Button>
          </Pulsing>
        )}
        {B.act === 'authz' && !s.authz && (
          <Pulsing on={actPulse}>
            <Button onClick={on.allowOnlyFrontend}>Allow only the frontend</Button>
          </Pulsing>
        )}
        {B.act === 'release' && !s.acted && (
          <Pulsing on={actPulse}>
            <Button onClick={on.release}>Ship products 1.5</Button>
          </Pulsing>
        )}
        {B.act === 'canary' && s.canary == null && (
          <Pulsing on={actPulse}>
            <Button onClick={on.startCanary}>Ship 1.6 as a canary</Button>
          </Pulsing>
        )}
        {B.act === 'decide' && s.canary != null && (
          <>
            <Pulsing on={actPulse}>
              <Button onClick={on.promote}>Promote</Button>
            </Pulsing>
            <Button variant="danger" onClick={on.abort}>
              Abort
            </Button>
          </>
        )}
        {B.act === 'hpa' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={kicker}>How busy is it?</span>
            <Pulsing on={actPulse} style={{ alignSelf: 'flex-start' }}>
              <Tabs<Level> options={['Quiet', 'Busy', 'Rush']} value={s.level} onChange={on.setLevel} />
            </Pulsing>
          </div>
        )}
        {B.end && (!B.act || s.did) && (
          <Button variant="secondary" onClick={on.restart}>
            Start over
          </Button>
        )}
      </div>

      {!info && DOCS[B.id] && (
        <div className="kl-docs" style={fade(250)}>
          <span>Read more</span>
          {DOCS[B.id].map(([label, url]) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              {label}
              <span aria-hidden> ↗</span>
            </a>
          ))}
        </div>
      )}

      {s.beat === 0 && !info && <div style={{ fontSize: 13, color: 'var(--fg-3)', marginTop: 4 }}>Rest your pointer on anything</div>}
    </>
  );
}
