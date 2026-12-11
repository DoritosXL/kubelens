import { MAX_NODES, PODS_PER_NODE } from '../config';
import { BEATS, LAST_BEAT, at } from '../story/beats';
import type { Activity, AppName, ComponentKey, Level, Node, Phase, Pod, SimState, Speed } from './types';

export const SPEED_FACTOR: Record<Speed, number> = { Slow: 1.8, Normal: 1, Fast: 0.5 };
export const LOAD: Record<Level, number> = { Quiet: 100, Busy: 250, Rush: 400 };
export const HPA_MIN = 2;
export const HPA_MAX = 10;
export const HPA_TARGET = 50;

const rid = () => Math.random().toString(36).slice(2, 7);

export function podIp(node: string): string {
  return `10.244.${node.split('-')[1]}.${2 + Math.floor(Math.random() * 250)}`;
}

export function makeNode(i: number): Node {
  return { id: `node-${i}`, on: true };
}

export function makePod(
  owner: boolean,
  node: string | null,
  phase: Phase,
  now: number,
  app: AppName = 'products',
  mesh = false,
): Pod {
  return { id: `${app}-${rid()}`, app, mesh, owner, node, phase, t: now, failed: false, ip: node ? podIp(node) : null };
}

export function initialState(now = Date.now()): SimState {
  return {
    beat: 0,
    seen: 0,
    acted: false,
    did: false,
    didAt: 0,
    beatAt: now,
    nodes: [makeNode(1)],
    nodeSeq: 1,
    pods: [],
    deps: null,
    routerDeps: null,
    acts: {},
    istio: false,
    inject: false,
    mtls: false,
    ambient: false,
    waypoint: false,
    curl: false,
    traffic: false,
    level: 'Busy',
    hpa: false,
    hpaAt: 0,
    levelChanged: false,
    draft: 3,
    speed: 'Normal',
    animations: true,
  };
}

export type Action =
  | { type: 'tick'; now: number }
  | { type: 'goTo'; beat: number; now: number }
  | { type: 'unlockAll' }
  | { type: 'runPod'; now: number }
  | { type: 'deletePod'; id: string; now: number }
  | { type: 'scale'; delta: number; now: number }
  | { type: 'addNode' }
  | { type: 'power'; id: string; now: number }
  | { type: 'startTraffic'; now: number }
  | { type: 'installIstio'; now: number }
  | { type: 'enableSidecars'; now: number }
  | { type: 'requireMtls'; now: number }
  | { type: 'enableAmbient'; now: number }
  | { type: 'addWaypoint'; now: number }
  | { type: 'setLevel'; level: Level }
  | { type: 'setDraft'; delta: number }
  | { type: 'apply'; now: number }
  | { type: 'setSpeed'; speed: Speed }
  | { type: 'setAnimations'; on: boolean };

/** The user did this beat's action; the beat completes once the cluster settles (see tick). */
const ACTED = { acted: true } as const;
const flashOf = (acts: SimState['acts'], now: number, ...keys: ComponentKey[]) => {
  const next = { ...acts };
  keys.forEach(k => (next[k] = { t: now }));
  return next;
};
const isAct = (s: SimState, act: string) => BEATS[s.beat].act === act;

export function reducer(s: SimState, a: Action): SimState {
  switch (a.type) {
    case 'tick':
      return tick(s, a.now);
    case 'goTo':
      return goTo(s, a.beat, a.now);
    case 'unlockAll':
      return { ...s, seen: LAST_BEAT };
    case 'runPod':
      return { ...s, pods: [...s.pods, makePod(false, null, 'Pending', a.now)], ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'deletePod': {
      const p = s.pods.find(x => x.id === a.id);
      if (!p || p.phase !== 'Running') return s;
      return {
        ...s,
        pods: s.pods.map(x => (x.id === a.id ? { ...x, phase: 'Terminating', t: a.now } : x)),
        ...(isAct(s, 'delete') ? ACTED : {}),
        acts: flashOf(s.acts, a.now, 'api'),
      };
    }
    case 'scale': {
      if (s.deps == null) return s;
      const n = Math.max(1, Math.min(14, s.deps + a.delta));
      const counts = isAct(s, 'scale') || isAct(s, 'compare');
      return { ...s, deps: n, ...(counts && n > 3 ? ACTED : {}) };
    }
    case 'addNode':
      if (s.nodes.length >= MAX_NODES) return s;
      return { ...s, nodes: [...s.nodes, makeNode(s.nodeSeq + 1)], nodeSeq: s.nodeSeq + 1 };
    case 'power': {
      const n = s.nodes.find(x => x.id === a.id);
      if (!n) return s;
      return {
        ...s,
        nodes: s.nodes.map(x => (x.id === a.id ? { ...x, on: !x.on } : x)),
        ...(isAct(s, 'power') && n.on ? ACTED : {}),
      };
    }
    case 'startTraffic':
      return { ...s, traffic: true, ...(isAct(s, 'traffic') ? ACTED : {}) };
    case 'installIstio':
      return { ...s, istio: true, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod', 'api') };
    case 'enableSidecars':
      return { ...s, inject: true, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod') };
    case 'requireMtls':
      return { ...s, mtls: true, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod') };
    case 'enableAmbient':
      return { ...s, ambient: true, inject: false, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod', 'api') };
    case 'addWaypoint':
      return { ...s, waypoint: true, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod', 'api') };
    case 'setLevel':
      return a.level === s.level ? s : { ...s, level: a.level, levelChanged: true };
    case 'setDraft':
      return { ...s, draft: Math.max(1, Math.min(12, s.draft + a.delta)) };
    case 'apply':
      return {
        ...s,
        deps: s.draft,
        ...(isAct(s, 'apply') && s.draft !== s.deps ? ACTED : {}),
        acts: flashOf(s.acts, a.now, 'api', 'etcd'),
      };
    case 'setSpeed':
      return { ...s, speed: a.speed };
    case 'setAnimations':
      return { ...s, animations: a.on };
  }
}

/** One simulation step: pod lifecycles, controllers, sidecar rollout, scheduler, autoscaler. */
function tick(s: SimState, now: number): SimState {
  const k = SPEED_FACTOR[s.speed];
  const acts: SimState['acts'] = { ...s.acts };
  const flash = (key: ComponentKey, warn?: boolean) => {
    acts[key] = { t: now, warn } satisfies Activity;
    acts.api = { t: now };
    acts.etcd = { t: now };
  };
  const nodeOf = (id: string | null) => (id ? s.nodes.find(n => n.id === id) : undefined);

  let pods = s.pods.map(p => ({ ...p }));

  // A node switched off makes its pods unreachable.
  pods.forEach(p => {
    const n = nodeOf(p.node);
    if (n && !n.on && p.phase !== 'Unknown' && p.phase !== 'Terminating') {
      p.phase = 'Unknown';
      p.t = now;
    }
  });

  // Lifecycle transitions.
  pods = pods.filter(p => {
    const age = now - p.t;
    if (p.phase === 'Terminating' && age > 700 * k) return false;
    if (p.phase === 'Unknown' && age > 2600 * k) {
      flash('ctrl');
      return false;
    }
    if (p.phase === 'Unknown' && nodeOf(p.node)?.on) {
      p.phase = 'Running';
      p.t = now;
    }
    if (p.phase === 'ContainerCreating' && age > 1000 * k) {
      p.phase = 'Running';
      p.t = now;
    }
    return true;
  });

  // Autoscaler.
  let { deps, hpaAt, acted, did, didAt } = s;
  if (s.hpa) {
    const want = Math.max(HPA_MIN, Math.min(HPA_MAX, Math.ceil(LOAD[s.level] / HPA_TARGET)));
    if (want !== deps && now - hpaAt > 2200 * k) {
      deps = want;
      hpaAt = now;
      flash('hpa');
      // Only a reaction to the user's change completes the beat, not the
      // autoscaler settling on its own when the beat opens.
      if (isAct(s, 'hpa') && s.levelChanged) acted = true;
    }
  }

  // Deployment controllers.
  const wanted: Array<[AppName, number | null]> = [
    ['products', deps],
    ['router', s.routerDeps],
    ['waypoint', s.waypoint ? 1 : null],
  ];
  wanted.forEach(([app, want]) => {
    if (want == null) return;
    const live = pods.filter(p => p.owner && p.app === app && p.phase !== 'Terminating');
    if (live.length < want) {
      // A waypoint is itself an Envoy proxy, so it never gets a sidecar.
      const mesh = s.inject && app !== 'waypoint';
      for (let i = live.length; i < want; i++) pods.push(makePod(true, null, 'Pending', now, app, mesh));
      flash('ctrl');
      if (s.inject) flash('istiod');
    } else if (live.length > want) {
      // Remove unscheduled pods first, then the newest.
      [...live]
        .sort((a, b) => (a.node ? 1 : 0) - (b.node ? 1 : 0) || b.t - a.t)
        .slice(0, live.length - want)
        .forEach(p => {
          p.phase = 'Terminating';
          p.t = now;
        });
      flash('ctrl');
    }
  });

  // Rolling restart, one pod at a time: adds sidecars when injection is on,
  // removes them again when switching to ambient.
  const rolling = s.inject || s.ambient;
  if (rolling && !pods.some(p => p.owner && (p.phase === 'Pending' || p.phase === 'ContainerCreating'))) {
    const old = pods.find(p => p.owner && p.app !== 'waypoint' && p.mesh !== s.inject && p.phase === 'Running');
    if (old) {
      old.phase = 'Terminating';
      old.t = now;
      flash('ctrl');
    }
  }

  // Scheduler: emptiest ready node with room.
  pods
    .filter(p => !p.node && p.phase === 'Pending' && now - p.t > 700 * k)
    .forEach(p => {
      const options = s.nodes
        .filter(n => n.on)
        .map(n => ({ n, c: pods.filter(q => q.node === n.id).length }))
        .filter(x => x.c < PODS_PER_NODE)
        .sort((a, b) => a.c - b.c);
      if (options.length) {
        p.node = options[0].n.id;
        p.ip = podIp(p.node);
        p.phase = 'ContainerCreating';
        p.t = now;
        flash('sched');
      } else if (!p.failed) {
        p.failed = true;
        flash('sched', true);
      }
    });

  // An action beat is complete once the cluster has caught up with it, so the
  // after line never describes something that isn't on screen yet: every pod
  // running (or stuck waiting for room), rollouts finished, the waypoint up.
  if (acted && !did) {
    const settled = pods.every(p => p.phase === 'Running' || (p.phase === 'Pending' && p.failed));
    const rollout = (isAct(s, 'inject') && s.inject) || (isAct(s, 'ambient') && s.ambient);
    const rolledOut = !rollout || pods.every(p => !p.owner || p.app === 'waypoint' || p.mesh === s.inject);
    const waypointUp = !(isAct(s, 'waypoint') && s.waypoint) || pods.some(p => p.app === 'waypoint' && p.phase === 'Running');
    if (settled && rolledOut && waypointUp) {
      did = true;
      didAt = now;
    }
  }

  return { ...s, pods, acts, deps, hpaAt, acted, did, didAt };
}

/** Build the world for a beat, keeping what makes sense from the current one. */
function goTo(s: SimState, b: number, now: number): SimState {
  if (b < 0 || b > LAST_BEAT) return s;
  let { nodes, pods, deps, nodeSeq } = s;

  if (b === 0) {
    nodes = [makeNode(1)];
    nodeSeq = 1;
  } else if (nodes.length < 3 || b <= at('control-plane')) {
    nodes = [1, 2, 3].map(makeNode);
    nodeSeq = 3;
  }
  if (b !== at('node-fails')) nodes = nodes.map(n => ({ ...n, on: true }));

  if (b <= at('pod')) {
    pods = [];
    deps = null;
  }
  if (b === at('fragile')) {
    deps = null;
    pods = pods.filter(p => !p.owner && p.phase !== 'Terminating');
    if (!pods.length) pods = [makePod(false, 'node-1', 'Running', now)];
  }
  if (b >= at('deployment')) {
    pods = pods.filter(p => p.owner);
    const reset =
      deps == null ||
      b <= at('break') ||
      (b >= at('moving') && b <= at('yaml')) ||
      b >= at('router');
    if (reset) deps = 3;
  }
  if (b < at('router')) pods = pods.filter(p => p.app === 'products');
  // Sidecars exist from "Talking through proxies" until the switch to ambient.
  const sidecars = b >= at('proxies') && b <= at('ambient');
  pods = pods.map(p => ({ ...p, mesh: sidecars && p.owner && p.app !== 'waypoint' }));
  if (b <= at('waypoint')) pods = pods.filter(p => p.app !== 'waypoint');
  // The un-meshed test pod only takes part in the mTLS beats.
  const curl = b >= at('strict') && b < at('ambient');
  pods = pods.filter(p => p.app !== 'curl');
  if (curl) pods = [...pods, makePod(false, 'node-3', 'Running', now, 'curl')];

  return {
    ...s,
    beat: b,
    seen: Math.max(s.seen, b),
    acted: false,
    did: false,
    beatAt: now,
    nodes,
    nodeSeq,
    pods,
    deps,
    traffic: b > at('visitors'),
    level: b >= at('hpa') ? 'Quiet' : 'Busy',
    hpa: b === at('hpa') || b === at('mesh-ready'),
    hpaAt: now,
    levelChanged: false,
    routerDeps: b >= at('router') ? 2 : null,
    istio: b > at('istio'),
    inject: b > at('sidecar') && b <= at('ambient'),
    mtls: b > at('strict'),
    ambient: b > at('ambient'),
    waypoint: b > at('waypoint'),
    curl,
    draft: deps ?? 3,
  };
}
