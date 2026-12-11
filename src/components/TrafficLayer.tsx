import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { SPAWN_MS } from '../config';
import { chainPath, hopPath, podToSvc, svcToPod, visitPath, visitorToSvc, type Geometry, type Point } from '../sim/geometry';
import { SPEED_FACTOR, isReady, isWarming } from '../sim/sim';
import type { AppName, Pod, SimState } from '../sim/types';
import { APPS } from '../story/palette';

type ReqKind = 'visit' | 'plain' | 'mtls' | 'blocked';

interface Request {
  id: number;
  born: number;
  dur: number;
  kind: ReqKind;
  d: string;
}

/** Pod id → time a request lands on it (drives the green "hit" flash). */
export type Hits = MutableRefObject<Record<string, number>>;

/** Unique request ids. (Date.now() + Math.random() collides at timestamp precision.) */
let nextRequestId = 0;

const VISIT_GAP = { Quiet: 900, Busy: 380, Rush: 170 } as const;

const DOT: Record<ReqKind, [string, string, string]> = {
  visit: ['var(--brand)', 'var(--stark-ink-900)', 'none'],
  plain: ['var(--surface-raised)', 'var(--stark-ink-900)', 'none'],
  mtls: ['var(--stark-green-500)', 'var(--stark-green-600)', '0 0 0 3px rgba(46,158,100,0.3)'],
  blocked: ['var(--danger)', 'var(--stark-red-600)', '0 0 0 3px rgba(215,68,62,0.3)'],
};

interface Props {
  geo: Geometry;
  sim: SimState;
  fit: number;
  hits: Hits;
  /** Fade out (while the scene slides). */
  hidden?: boolean;
}

/** Faint Service→pod lines plus request dots travelling along them. */
export function TrafficLayer({ geo, sim, fit, hits, hidden }: Props) {
  const [reqs, setReqs] = useState<Request[]>([]);
  const latest = useRef({ geo, sim });
  latest.current = { geo, sim };
  const rr = useRef<Partial<Record<AppName, number>>>({});
  const last = useRef<Record<string, number>>({});
  /** Calls products makes to router, each one when a visit lands on it. */
  const followUps = useRef<Array<{ at: number; from: string; to: 'router' | 'leaves' }>>([]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const { geo: g, sim: s } = latest.current;
      if (!s.traffic || !s.animations) {
        followUps.current = [];
        setReqs(prev => (prev.length ? [] : prev));
        return;
      }
      const now = Date.now();
      const k = SPEED_FACTOR[s.speed];
      const fresh: Request[] = [];

      const pick = (app: AppName): Pod | null => {
        // Pods behind a probe that haven't passed it get nothing.
        const ready = s.pods.filter(p => p.app === app && isReady(p, s, now) && g.pods[p.id]);
        if (!ready.length) return null;
        rr.current[app] = ((rr.current[app] ?? 0) + 1) % ready.length;
        return ready[rr.current[app]!];
      };
      const send = (key: string, gap: number, build: () => Omit<Request, 'id' | 'born'> | null) => {
        if (now - (last.current[key] ?? 0) <= gap * k) return;
        last.current[key] = now;
        const r = build();
        if (r) fresh.push({ id: ++nextRequestId, born: now, ...r });
      };

      const rs = g.svc.router;
      const fs = g.svc.frontend;
      const vgap = s.hpa ? VISIT_GAP[s.level] : 650;
      // Visitors reach whatever sits in front: products alone, then the router, then the frontend.
      const entry: AppName = s.frontendDeps != null && fs ? 'frontend' : s.routerDeps != null && rs ? 'router' : 'products';
      const es = g.svc[entry];
      const leaves: Array<'products' | 'reviews'> = s.reviewsDeps != null ? ['products', 'reviews'] : ['products'];

      if (g.visitor && es)
        send('visit', vgap, () => {
          const p = pick(entry);
          if (!p) return null;
          hits.current[p.id] = now + 1400 * k;
          // As soon as the visit lands, the pod asks the next service in line.
          if (entry !== 'products') followUps.current.push({ at: now + 1400 * k, from: p.id, to: entry === 'frontend' ? 'router' : 'leaves' });
          return { dur: 1400 * k, kind: 'visit', d: visitPath(g.visitor!, es, g.pods[p.id], g.ingress) };
        });

      const due = followUps.current.filter(c => c.at <= now);
      followUps.current = followUps.current.filter(c => c.at > now);
      const zt = (node: string | null) => (node ? g.zt[node] : undefined);
      /** One call from a pod to a Service, landing on one of its pods (or refused). */
      const ask = (app: AppName, from: Pod, refuse = false): { req: Omit<Request, 'id' | 'born'>; to: Pod | null } | null => {
        const sv = g.svc[app];
        if (!sv) return null;
        const p = pick(app);
        // Nothing behind the Service: the call goes nowhere.
        if (!p) return { req: { dur: 900 * k, kind: 'blocked', d: podToSvc(g.pods[from.id], sv) }, to: null };
        // No probe and still filling its cache: the call arrives and fails.
        const failing = isWarming(p, s, now);
        if (!s.ambient) {
          if (!refuse && !failing) hits.current[p.id] = now + 1500 * k;
          const kind = refuse || failing ? 'blocked' : from.mesh && p.mesh ? 'mtls' : 'plain';
          return { req: { dur: 1500 * k, kind, d: hopPath(g.pods[from.id], sv, g.pods[p.id]) }, to: refuse || failing ? null : p };
        }
        // Ambient: out through the source node's ztunnel, via the waypoint if
        // products has one, and in through the destination node's ztunnel,
        // which is where a refused call stops.
        const wp =
          app === 'products' && s.waypoint ? s.pods.find(q => q.app === 'waypoint' && q.phase === 'Running' && g.pods[q.id]) : undefined;
        const stops = [g.pods[from.id], zt(from.node), { x: sv.x, y: sv.b }, wp && g.pods[wp.id], zt(p.node), !refuse && g.pods[p.id]].filter(
          (x): x is Point => !!x,
        );
        const dur = (wp ? 2300 : 1900) * k;
        if (refuse) return { req: { dur, kind: 'blocked', d: chainPath(stops) }, to: null };
        if (failing) return { req: { dur, kind: 'blocked', d: chainPath([...stops, g.pods[p.id]]) }, to: null };
        hits.current[p.id] = now + dur;
        if (wp) hits.current[wp.id] = now + dur * 0.6;
        return { req: { dur, kind: 'mtls', d: chainPath(stops) }, to: p };
      };
      for (const c of due) {
        const f = s.pods.find(q => q.id === c.from && q.phase === 'Running' && g.pods[q.id]);
        if (!f) continue;
        for (const app of c.to === 'router' ? (['router'] as const) : leaves) {
          const r = ask(app, f);
          if (!r) continue;
          fresh.push({ id: ++nextRequestId, born: now, ...r.req });
          // The router, once reached, asks the services behind it.
          if (app === 'router' && r.to) followUps.current.push({ at: now + r.req.dur, from: r.to.id, to: 'leaves' });
        }
      }
      // The test pod: plain calls to products in the mTLS beats, later calls straight to the router.
      const target: AppName = s.frontendDeps != null ? 'router' : 'products';
      if (g.svc[target] && s.curl)
        send('curl', 1200, () => {
          const u = s.pods.find(p => p.app === 'curl' && p.phase === 'Running' && g.pods[p.id]);
          if (!u) return null;
          // Strict mTLS refuses it with sidecars (it has none); in ambient ztunnel
          // gives it an identity, so only the frontend-only rule stops it.
          const refused = (s.mtls && s.inject) || (target === 'router' && s.authz && s.istio) || (target === 'products' && s.mtls && !s.ambient);
          return ask(target, u, refused)?.req ?? null;
        });

      setReqs(prev => {
        const alive = prev.filter(r => now - r.born < r.dur + 60);
        if (!fresh.length && alive.length === prev.length) return prev;
        return [...alive, ...fresh];
      });
    }, SPAWN_MS);
    return () => window.clearInterval(id);
  }, [hits]);

  const lines: Array<{ key: string; d: string; stroke: string; opacity: number }> = [];
  Object.entries(geo.svc).forEach(([app, sv]) => {
    if (!sv) return;
    sim.pods
      .filter(p => p.app === app && p.phase === 'Running' && geo.pods[p.id])
      .forEach(p =>
        lines.push({
          key: app + p.id,
          d: svcToPod(sv, geo.pods[p.id]),
          stroke: app === 'products' ? 'var(--stark-ink-400)' : APPS[app as AppName].c,
          opacity: 0.4,
        }),
      );
  });
  const wp = sim.ambient && sim.waypoint ? sim.pods.find(p => p.app === 'waypoint' && p.phase === 'Running' && geo.pods[p.id]) : undefined;
  if (wp && geo.svc.products)
    lines.push({ key: 'waypoint', d: svcToPod(geo.svc.products, geo.pods[wp.id]), stroke: 'var(--stark-ink-800)', opacity: 0.5 });
  // Paused traffic hides the visitors, and their line with them.
  const entrySvc =
    sim.frontendDeps != null && geo.svc.frontend ? geo.svc.frontend : sim.routerDeps != null && geo.svc.router ? geo.svc.router : geo.svc.products;
  if (sim.traffic && sim.animations && geo.visitor && entrySvc)
    lines.push({ key: 'visitor', d: visitorToSvc(geo.visitor, entrySvc, geo.ingress), stroke: 'var(--stark-ink-400)', opacity: 0.5 });

  const size = Math.max(6, Math.round(10 * Math.min(1, fit)));

  return (
    <div className="kl-traffic" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3, opacity: hidden ? 0 : 1, transition: `opacity ${hidden ? 120 : 250}ms` }}>
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
        {lines.map(l => (
          <path key={l.key} d={l.d} fill="none" stroke={l.stroke} strokeWidth={1.5} opacity={l.opacity} />
        ))}
      </svg>
      {sim.animations &&
        reqs.map(r => (
          <Dot key={r.id} req={r} size={size} />
        ))}
    </div>
  );
}

/** Same curve as --ease-in-out, applied to the whole trip. */
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
const SAMPLES = 48;

let sampler: SVGPathElement | null = null;

/** Evenly spaced points along an SVG path (by length, like offset-distance). */
const sampled = new Map<string, Point[]>();

function samplePath(d: string): Point[] {
  const hit = sampled.get(d);
  if (hit) return hit;
  if (sampled.size > 200) sampled.clear(); // paths change when the layout does
  if (!sampler) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
    sampler = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.append(sampler);
    document.body.append(svg);
  }
  sampler.setAttribute('d', d);
  const len = sampler.getTotalLength();
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const p = sampler!.getPointAtLength((len * i) / SAMPLES);
    return { x: p.x, y: p.y };
  });
  sampled.set(d, points);
  return points;
}

/**
 * One request travelling along its path. Animated with transform and opacity
 * only, so the browser runs it on the compositor instead of re-styling and
 * repainting on the main thread every frame (offset-path can't be composited).
 */
function Dot({ req: r, size }: { req: Request; size: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const half = el.offsetWidth / 2;
    const frames = samplePath(r.d).map(p => ({ transform: `translate(${p.x - half}px, ${p.y - half}px)` }));
    el.style.transform = frames[0].transform;
    const anims = [el.animate(frames, { duration: r.dur, easing: EASE_IN_OUT, fill: 'forwards' })];
    if (r.kind === 'blocked') anims.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: r.dur * 0.7, fill: 'forwards' }));
    return () => anims.forEach(a => a.cancel());
    // A request never changes after it's created (it's keyed by id).
  }, []);
  const [bg, border, shadow] = DOT[r.kind];
  return (
    <div
      ref={ref}
      className="kl-dot"
      data-kind={r.kind}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: size,
        height: size,
        borderRadius: '50%',
        background: bg,
        border: `1.5px solid ${border}`,
        boxShadow: shadow,
        willChange: 'transform',
      }}
    />
  );
}
