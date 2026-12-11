import type { CSSProperties, ReactNode } from 'react';
import { Button, Tabs } from 'dstark';
import { BEATS, afterText } from '../story/beats';
import type { InfoView } from '../story/info';
import { pulse } from '../story/palette';
import type { Level, SimState } from '../sim/types';

export interface NarrativeHandlers {
  runPod: () => void;
  deleteAny: () => void;
  startTraffic: () => void;
  installIstio: () => void;
  enableSidecars: () => void;
  requireMtls: () => void;
  enableAmbient: () => void;
  addWaypoint: () => void;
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

/** Live cost of meshing the same app with sidecars vs ambient. */
function CompareCard({ sim }: { sim: SimState }) {
  const appPods = sim.pods.filter(p => p.owner && (p.app === 'products' || p.app === 'router') && p.phase !== 'Terminating').length;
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

/** Left panel: the story text, or an explanation of whatever is inspected, plus the beat's actions. */
export function Narrative({ sim: s, info, infoPinned, infoStamp, on }: Props) {
  const B = BEATS[s.beat];
  const pending = s.pods.filter(p => !p.node && p.phase !== 'Terminating').length;
  const after = afterText(s.beat, s.did, pending);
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
      {(B.act === 'compare' || B.id === 'choose') && !info && <CompareCard sim={s} />}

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
            <Button onClick={on.startTraffic}>Let visitors in</Button>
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
        {B.act === 'hpa' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={kicker}>How busy is it?</span>
            <Pulsing on={actPulse} style={{ alignSelf: 'flex-start' }}>
              <Tabs<Level> options={['Quiet', 'Busy', 'Rush']} value={s.level} onChange={on.setLevel} />
            </Pulsing>
          </div>
        )}
        {B.end && (
          <Button variant="secondary" onClick={on.restart}>
            Start over
          </Button>
        )}
      </div>

      {s.beat === 0 && !info && <div style={{ fontSize: 13, color: 'var(--fg-3)', marginTop: 4 }}>Rest your pointer on anything</div>}
    </>
  );
}
