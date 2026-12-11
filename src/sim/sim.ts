import { MAX_NODES, NODE_CPU, NODE_MEM, PODS_PER_NODE, REVIEWS_USES_MEM, WARM_MS } from '../config';
import { BEATS, LAST_BEAT, at } from '../story/beats';
import { GOALS } from '../story/goals';
import type { Activity, AppName, ComponentKey, Level, Node, Phase, Pod, ReviewsSpec, ScalableApp, SimState, Speed } from './types';

export const SPEED_FACTOR: Record<Speed, number> = { Slow: 1.8, Normal: 1, Fast: 0.5 };
export const LOAD: Record<Level, number> = { Quiet: 100, Busy: 250, Rush: 400 };
export const HPA_MIN = 2;
export const HPA_MAX = 10;
export const HPA_TARGET = 50;

/** What each app's pods ask for: [CPU millicores, memory MiB]. */
export const REQUESTS: Record<AppName, [number, number]> = {
  products: [250, 256],
  reviews: [250, 256],
  router: [100, 128],
  frontend: [250, 256],
  curl: [50, 64],
  waypoint: [100, 128],
};
export const DEFAULT_RSPEC: ReviewsSpec = { cpu: 250, mem: 256, limit: null, probe: false };
/** Where "Sizing it right" ends up. */
export const GOOD_RSPEC: ReviewsSpec = { cpu: 100, mem: 512, limit: 768, probe: true };
/** The copied-over request that fits on no computer. */
export const BAD_CPU = 2500;

const sameSpec = (a: ReviewsSpec, b: ReviewsSpec) => a.cpu === b.cpu && a.mem === b.mem && a.limit === b.limit && a.probe === b.probe;
const specFields = (r: ReviewsSpec) => ({ cpu: r.cpu, mem: r.mem, limit: r.limit, probe: r.probe });

/** reviews is still filling its cache (only modelled from "Warming up" on). */
export const isWarming = (p: Pod, s: Pick<SimState, 'warmup' | 'speed'>, now: number) =>
  s.warmup && p.app === 'reviews' && p.phase === 'Running' && now - p.t < WARM_MS * SPEED_FACTOR[s.speed];

/** Killed for going over its memory limit at least once, and it will be again. */
export const isCrashLooping = (p: Pod) =>
  p.phase === 'CrashLoopBackOff' || (p.restarts > 0 && p.limit != null && p.limit < REVIEWS_USES_MEM);

/** Serving: running, and past its readiness probe if it has one. */
export const isReady = (p: Pod, s: Pick<SimState, 'warmup' | 'speed'>, now: number) =>
  p.phase === 'Running' && !(p.probe && isWarming(p, s, now));

/** shop/products:1.4, as in the YAML. */
export const BASE_VER = 4;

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
  const [cpu, mem] = REQUESTS[app];
  return {
    id: `${app}-${rid()}`,
    app,
    mesh,
    owner,
    node,
    phase,
    t: now,
    failed: false,
    why: null,
    ip: node ? podIp(node) : null,
    v: BASE_VER,
    cpu,
    mem,
    limit: null,
    probe: false,
    restarts: 0,
  };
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
    reviewsDeps: null,
    optional: false,
    frontendDeps: null,
    authz: false,
    rspec: DEFAULT_RSPEC,
    rdraft: DEFAULT_RSPEC,
    rgen: 1,
    warmup: false,
    goals: [],
    ver: BASE_VER,
    rollout: false,
    canary: null,
    decision: null,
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
  | { type: 'setAnimations'; on: boolean }
  | { type: 'setReplicas'; app: ScalableApp; delta: number }
  | { type: 'play'; patch: PlayPatch }
  | { type: 'setRDraft'; patch: Partial<ReviewsSpec> }
  | { type: 'applyReviews'; now: number }
  | { type: 'restartReviews'; now: number }
  | { type: 'deployFrontend'; now: number }
  | { type: 'allowOnlyFrontend'; now: number }
  | { type: 'deployReviews'; now: number }
  | { type: 'breakReviews'; now: number }
  | { type: 'makeOptional'; now: number }
  | { type: 'release'; now: number }
  | { type: 'startCanary'; now: number }
  | { type: 'promote'; now: number }
  | { type: 'abort'; now: number };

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
    case 'setReplicas': {
      // The goals card can scale all the way to zero, unlike the Deployment card.
      const clamp = (n: number) => Math.max(0, Math.min(6, n + a.delta));
      const key = ({ products: 'deps', reviews: 'reviewsDeps', router: 'routerDeps', frontend: 'frontendDeps' } as const)[a.app];
      const n = s[key];
      return n == null ? s : { ...s, [key]: clamp(n) };
    }
    case 'setRDraft':
      return { ...s, rdraft: { ...s.rdraft, ...a.patch } };
    case 'applyReviews': {
      if (s.reviewsDeps == null || sameSpec(s.rdraft, s.rspec)) return s;
      const d = s.rdraft;
      const counts =
        (isAct(s, 'res-requests') && d.cpu > NODE_CPU) ||
        (isAct(s, 'res-size') && d.cpu <= 500 && d.mem >= 512) ||
        (isAct(s, 'res-limit') && d.limit != null && d.limit < REVIEWS_USES_MEM) ||
        (isAct(s, 'res-probe') && d.probe);
      return { ...s, rspec: d, rgen: s.rgen + 1, ...(counts ? ACTED : {}), acts: flashOf(s.acts, a.now, 'api', 'etcd') };
    }
    case 'restartReviews':
      if (s.reviewsDeps == null) return s;
      return { ...s, rgen: s.rgen + 1, ...(isAct(s, 'res-restart') ? ACTED : {}), acts: flashOf(s.acts, a.now, 'api') };
    case 'play':
      // The playground can change anything the story built up beat by beat.
      return BEATS[s.beat].id === 'playground' ? { ...s, ...a.patch } : s;
    case 'deployFrontend':
      if (!isAct(s, 'ssr') || s.frontendDeps != null) return s;
      return { ...s, frontendDeps: 2, ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'allowOnlyFrontend':
      if (!isAct(s, 'authz') || s.authz) return s;
      return { ...s, authz: true, ...ACTED, acts: flashOf(s.acts, a.now, 'istiod', 'api') };
    case 'deployReviews':
      if (!isAct(s, 'reviews') || s.reviewsDeps != null) return s;
      return { ...s, reviewsDeps: 2, ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'breakReviews':
      if (!isAct(s, 'break') || !s.reviewsDeps) return s;
      return { ...s, reviewsDeps: 0, ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'makeOptional':
      if (!isAct(s, 'optional') || s.optional) return s;
      return { ...s, optional: true, ...ACTED };
    case 'release':
      if (!isAct(s, 'release')) return s;
      return { ...s, ver: s.ver + 1, ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'startCanary':
      if (!isAct(s, 'canary') || s.canary != null) return s;
      return { ...s, canary: s.ver + 1, ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'promote':
      if (s.canary == null) return s;
      return { ...s, ver: s.canary, canary: null, decision: 'promote', ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
    case 'abort':
      if (s.canary == null) return s;
      return { ...s, canary: null, decision: 'abort', ...ACTED, acts: flashOf(s.acts, a.now, 'api') };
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
    // Once its cache grows past a memory limit, the container is OOMKilled
    // and restarted, waiting longer each time (1s, 2s, 4s, up to 8s).
    if (p.phase === 'Running' && p.app === 'reviews' && p.limit != null && p.limit < REVIEWS_USES_MEM && age > 1200 * k) {
      p.phase = 'CrashLoopBackOff';
      p.restarts += 1;
      p.t = now;
    } else if (p.phase === 'CrashLoopBackOff' && age > Math.min(1000 * 2 ** (p.restarts - 1), 8000) * k) {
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
    ['router', s.routerDeps],
    ['frontend', s.frontendDeps],
    // 0, not null: turning the waypoint off must remove its pod.
    ['waypoint', s.waypoint ? 1 : 0],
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
      byRemoval(live)
        .slice(0, live.length - want)
        .forEach(p => {
          p.phase = 'Terminating';
          p.t = now;
        });
      flash('ctrl');
    }
  });

  // Rolling updates for products (image versions) and reviews (its pod
  // template). Each wants so many copies of each version; pods of any other
  // version are replaced one at a time: an extra pod first, and an old one
  // only goes once the new one serves. A new pod that never serves (no room,
  // crash-looping, failing its probe) stalls the update, and the old pods
  // keep serving.
  const end = (p: Pod) => {
    p.phase = 'Terminating';
    p.t = now;
    flash('ctrl');
  };
  const roll = (app: 'products' | 'reviews', spec: Array<[number, number]>, make: (v: number) => Pod) => {
    const inSpec = (v: number) => spec.some(([sv]) => sv === v);
    const own = () => pods.filter(p => p.owner && p.app === app && p.phase !== 'Terminating');
    const total = spec.reduce((n, [, w]) => n + w, 0);
    spec.forEach(([v, w]) => {
      const have = own().filter(p => p.v === v);
      if (have.length > w) byRemoval(have).slice(0, have.length - w).forEach(end);
    });
    // Like a real Deployment (minReadySeconds 0): ready counts as serving,
    // so without a probe even a pod about to crash lets the update go on.
    const serving = (p: Pod) => isReady(p, s, now);
    // Pods of an outdated version that never served (no room, crash-looping)
    // go first: rolling forward past a broken update doesn't wait for them.
    own()
      .filter(p => !inSpec(p.v) && !serving(p))
      .forEach(end);
    const starting = own().some(p => !serving(p));
    const old = own().filter(p => !inSpec(p.v));
    if (old.length && !starting && own().length > total) end(byRemoval(old)[0]);
    const live = own();
    const missing = spec.flatMap(([v, w]) => Array<number>(Math.max(0, w - live.filter(p => p.v === v).length)).fill(v));
    const updating = live.some(p => !inSpec(p.v));
    (updating ? (starting ? [] : missing.slice(0, 1)) : missing).forEach(v => {
      pods.push(make(v));
      flash('ctrl');
      if (s.inject) flash('istiod');
    });
    const stalled = live.some(p => p.failed || p.phase === 'CrashLoopBackOff');
    return { spec, updating, missing, stalled, done: !spec.length || (!updating && !missing.length) };
  };
  const products = roll('products', productSpec(s, deps), v => ({ ...makePod(true, null, 'Pending', now, 'products', s.inject), v }));
  const reviews = roll('reviews', s.reviewsDeps == null ? [] : [[s.rgen, s.reviewsDeps]], v => ({
    ...makePod(true, null, 'Pending', now, 'reviews', s.inject),
    v,
    ...specFields(s.rspec),
  }));

  // Rolling restart, one pod at a time: adds sidecars when injection is on,
  // removes them again when switching to ambient.
  // (Also strips sidecars when the playground turns the mesh off.)
  if (!pods.some(p => p.owner && (p.phase === 'Pending' || p.phase === 'ContainerCreating'))) {
    const old = pods.find(p => p.owner && p.app !== 'waypoint' && p.mesh !== s.inject && p.phase === 'Running');
    if (old) {
      old.phase = 'Terminating';
      old.t = now;
      flash('ctrl');
    }
  }

  // Scheduler: the emptiest running computer with a free slot and enough
  // CPU and memory left for the pod's requests.
  const used = (node: string) =>
    pods
      .filter(q => q.node === node && q.phase !== 'Terminating')
      .reduce((u, q) => ({ cpu: u.cpu + q.cpu, mem: u.mem + q.mem }), { cpu: 0, mem: 0 });
  pods
    .filter(p => !p.node && p.phase === 'Pending' && now - p.t > 700 * k)
    .forEach(p => {
      const withSlot = s.nodes
        .filter(n => n.on)
        .map(n => ({ n, c: pods.filter(q => q.node === n.id).length, u: used(n.id) }))
        .filter(x => x.c < PODS_PER_NODE);
      const fits = withSlot.filter(x => x.u.cpu + p.cpu <= NODE_CPU && x.u.mem + p.mem <= NODE_MEM).sort((a, b) => a.c - b.c);
      if (fits.length) {
        p.node = fits[0].n.id;
        p.ip = podIp(p.node);
        p.phase = 'ContainerCreating';
        p.t = now;
        p.failed = false;
        p.why = null;
        flash('sched');
      } else {
        const why = !withSlot.length ? 'room' : withSlot.some(x => x.u.cpu + p.cpu <= NODE_CPU) ? 'memory' : 'cpu';
        if (!p.failed || p.why !== why) flash('sched', true);
        p.failed = true;
        p.why = why;
      }
    });

  // An action beat is complete once the cluster has caught up with it, so the
  // after line never describes something that isn't on screen yet: every pod
  // running (or stuck waiting for room), rollouts finished, the waypoint up.
  if (acted && !did) {
    const settled = pods.every(p => p.phase === 'Running' || p.phase === 'CrashLoopBackOff' || (p.phase === 'Pending' && p.failed));
    const rollout = (isAct(s, 'inject') && s.inject) || (isAct(s, 'ambient') && s.ambient);
    const rolledOut = !rollout || pods.every(p => !p.owner || p.app === 'waypoint' || p.mesh === s.inject);
    const waypointUp = !(isAct(s, 'waypoint') && s.waypoint) || pods.some(p => p.app === 'waypoint' && p.phase === 'Running');
    const shipped = products.done && (reviews.done || reviews.stalled);
    const crashed = !isAct(s, 'res-limit') || pods.some(p => p.app === 'reviews' && p.restarts >= 2);
    if (settled && rolledOut && waypointUp && shipped && crashed) {
      did = true;
      didAt = now;
    }
  }

  return { ...s, pods, acts, deps, hpaAt, acted, did, didAt, goals: goalsMet(s, pods, deps, now, reviews.updating) };
}

/** Extra goals on this beat that the cluster just satisfied. */
function goalsMet(s: SimState, pods: Pod[], deps: number | null, now: number, reviewsUpdating: boolean): string[] {
  const list = GOALS[BEATS[s.beat].id]?.list;
  if (!list) return s.goals;
  const rv = pods.filter(p => p.app === 'reviews' && p.phase !== 'Terminating');
  const off = new Set(s.nodes.filter(n => !n.on).map(n => n.id));
  const running = (app: AppName) => pods.filter(p => p.app === app && p.phase === 'Running').length;
  const met = new Set(s.goals);
  const check: Record<string, boolean> = {
    'one-copy': off.size > 0 && s.reviewsDeps === 1 && running('reviews') === 0,
    survive: pods.some(p => p.app === 'reviews' && p.node != null && off.has(p.node)) && running('reviews') > 0,
    critical: deps === 0 && running('products') === 0,
    'frontend-down': s.frontendDeps === 0 && running('frontend') === 0,
    'router-down': s.routerDeps === 0 && running('router') === 0 && running('frontend') > 0,
    'mem-wait': rv.some(p => p.failed && p.why === 'memory'),
    unready: s.traffic && rv.some(p => !p.probe && isWarming(p, s, now)),
    'crash-fix':
      met.has('crash-seen') &&
      !reviewsUpdating &&
      rv.length === s.reviewsDeps &&
      rv.every(p => isReady(p, s, now) && p.limit != null && p.limit >= REVIEWS_USES_MEM),
  };
  // A marker, not a goal: a crash loop happened on this beat.
  if (list.some(g => g.id === 'crash-fix') && rv.some(p => p.phase === 'CrashLoopBackOff')) met.add('crash-seen');
  list.forEach(g => check[g.id] && met.add(g.id));
  return met.size === s.goals.length ? s.goals : [...met];
}

/** Settings the playground may change directly. */
export type PlayPatch = Partial<
  Pick<SimState, 'istio' | 'inject' | 'ambient' | 'mtls' | 'waypoint' | 'authz' | 'optional' | 'hpa' | 'ver' | 'canary'>
>;

export type MeshMode = 'Off' | 'Sidecars' | 'Ambient';

export const meshMode = (s: SimState): MeshMode => (s.ambient ? 'Ambient' : s.inject ? 'Sidecars' : 'Off');

/** Switching mesh mode: rules that need a mesh, or ambient, go with it. */
export function meshPatch(mode: MeshMode): PlayPatch {
  if (mode === 'Off') return { istio: false, inject: false, ambient: false, mtls: false, waypoint: false, authz: false };
  if (mode === 'Sidecars') return { istio: true, inject: true, ambient: false, waypoint: false };
  return { istio: true, inject: false, ambient: true };
}

/** What visitors see: the page, an error, or the page without reviews. */
export function pageState(s: SimState): 'ok' | 'error' | 'partial' {
  // Up: running or on its way. Pods on a switched-off computer or shutting down don't count.
  const up = (app: AppName) => s.pods.some(p => p.app === app && ['Running', 'Pending', 'ContainerCreating'].includes(p.phase) && !isCrashLooping(p));
  if (!up('products') || (s.routerDeps != null && !up('router')) || (s.frontendDeps != null && !up('frontend'))) return 'error';
  if (s.reviewsDeps == null || up('reviews')) return 'ok';
  return s.optional ? 'partial' : 'error';
}

/** Which pods to remove first: unscheduled ones, then the newest. */
function byRemoval(pods: Pod[]): Pod[] {
  return [...pods].sort((a, b) => (a.node ? 1 : 0) - (b.node ? 1 : 0) || b.t - a.t);
}

/** Copies of each products version the Deployment or Rollout wants. */
export function productSpec(s: Pick<SimState, 'ver' | 'canary'>, deps: number | null): Array<[number, number]> {
  if (deps == null) return [];
  return s.canary != null ? [[s.ver, deps - 1], [s.canary, 1]] : [[s.ver, deps]];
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
    // Four copies for the canary chapter, so one canary is a quarter.
    if (reset) deps = b >= at('release') && b <= at('decide') ? 4 : 3;
  }
  // Versions: 1.4 until "A new version" ships 1.5; "Promote or abort" opens on a 1.6 canary, promoted after.
  const ver = b > at('decide') ? BASE_VER + 2 : b > at('release') ? BASE_VER + 1 : BASE_VER;
  const canary = b === at('decide') ? ver + 1 : null;
  pods = pods.map(p => (p.app === 'products' ? { ...p, v: ver } : p));
  if (b < at('router')) pods = pods.filter(p => p.app === 'products');
  // reviews: deployed on its own beat, down for "Fail gracefully", back after.
  const reviewsDeps = b < at('cascade') ? null : b === at('degrade') ? 0 : 2;
  if (reviewsDeps == null) pods = pods.filter(p => p.app !== 'reviews');
  // reviews' settings through "Sizing it right": copied from products, then
  // stalled on a 2.5-CPU request, right-sized, crash-looping on a limit, fixed.
  const rspec: ReviewsSpec =
    b < at('right-size')
      ? DEFAULT_RSPEC
      : b === at('right-size')
        ? { ...DEFAULT_RSPEC, cpu: BAD_CPU }
        : b === at('limits')
          ? { cpu: 100, mem: 512, limit: null, probe: false }
          : b <= at('readiness')
            ? { cpu: 100, mem: 512, limit: 768, probe: false }
            : GOOD_RSPEC;
  const rdraft = b === at('requests') ? { ...DEFAULT_RSPEC, cpu: BAD_CPU } : rspec;
  const rgen = 1;
  // "Ask for what you use" opens mid-update: the old pods still serve, the new ones can't fit.
  pods = pods.map(p =>
    p.app !== 'reviews'
      ? p
      : b === at('right-size')
        ? { ...p, v: rgen - 1, ...specFields(DEFAULT_RSPEC) }
        : { ...p, v: rgen, ...specFields(rspec) },
  );
  if (b === at('right-size') && !pods.some(p => p.app === 'reviews'))
    pods = [...pods, ...['node-2', 'node-3'].map(n => ({ ...makePod(true, n, 'Running', now - 10_000, 'reviews'), v: rgen - 1 }))];
  const frontendDeps = b > at('ssr') ? 2 : null;
  if (frontendDeps == null) pods = pods.filter(p => p.app !== 'frontend');
  // Sidecars exist from "Talking through proxies" until the switch to ambient.
  const sidecars = b >= at('proxies') && b <= at('ambient');
  pods = pods.map(p => ({ ...p, mesh: sidecars && p.owner && p.app !== 'waypoint' }));
  if (b <= at('waypoint')) pods = pods.filter(p => p.app !== 'waypoint');
  // The test pod takes part in the mTLS beats, and later tries to call the router.
  const curl = (b >= at('strict') && b < at('ambient')) || b >= at('authz');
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
    hpa: b === at('hpa'),
    hpaAt: now,
    levelChanged: false,
    routerDeps: b >= at('router') ? 2 : null,
    reviewsDeps,
    optional: b > at('degrade'),
    frontendDeps,
    authz: b > at('authz'),
    rspec,
    rdraft,
    rgen,
    warmup: b >= at('warmup'),
    istio: b > at('istio'),
    inject: b > at('sidecar') && b <= at('ambient'),
    mtls: b > at('strict'),
    ambient: b > at('ambient'),
    waypoint: b > at('waypoint'),
    curl,
    draft: deps ?? 3,
    ver,
    rollout: b >= at('rollout'),
    canary,
    decision: null,
  };
}
