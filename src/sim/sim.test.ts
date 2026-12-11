import { describe as group, expect, it } from 'vitest';
import { PODS_PER_NODE } from '../config';
import { BEATS, at } from '../story/beats';
import { describe as explain } from '../story/info';
import { bootState, loadProgress, saveProgress } from './progress';
import { initialState, reducer, type Action } from './sim';
import type { SimState } from './types';

const T0 = 1_000_000;

/** Jump to a beat at T0. */
function atBeat(id: string): SimState {
  return reducer(initialState(T0), { type: 'goTo', beat: at(id), now: T0 });
}

/** Tick the simulation for `ms`, like the app does every 300 ms. */
function run(s: SimState, ms: number, from = T0): SimState {
  for (let t = from + 300; t <= from + ms; t += 300) s = reducer(s, { type: 'tick', now: t });
  return s;
}

const act = (s: SimState, a: Action) => reducer(s, a);
const running = (s: SimState, app = 'products') => s.pods.filter(p => p.app === app && p.phase === 'Running');

group('story', () => {
  it('has unique beat ids and ends on exactly one end beat', () => {
    expect(new Set(BEATS.map(b => b.id)).size).toBe(BEATS.length);
    expect(BEATS.filter(b => b.end).map(b => b.id)).toEqual([BEATS[BEATS.length - 1].id]);
  });

  it('can enter every beat from any earlier one', () => {
    let s = initialState(T0);
    BEATS.forEach((_, i) => {
      s = reducer(s, { type: 'goTo', beat: i, now: T0 });
      expect(s.beat).toBe(i);
      s = run(s, 3000);
    });
  });

  it('every beat links to official docs', async () => {
    const { DOCS } = await import('../story/docs');
    expect(Object.keys(DOCS).sort()).toEqual(BEATS.map(b => b.id).sort());
    Object.values(DOCS).flat().forEach(([label, url]) => {
      expect(label).toBeTruthy();
      expect(url).toMatch(/^https:\/\//);
    });
  });

  it('ignores out-of-range beats', () => {
    const s = initialState(T0);
    expect(reducer(s, { type: 'goTo', beat: -1, now: T0 })).toBe(s);
    expect(reducer(s, { type: 'goTo', beat: BEATS.length, now: T0 })).toBe(s);
  });
});

group('the basics', () => {
  it('schedules a pod onto a node and starts it', () => {
    let s = act(atBeat('pod'), { type: 'runPod', now: T0 });
    expect(s).toMatchObject({ acted: true, did: false });
    expect(s.pods[0]).toMatchObject({ phase: 'Pending', node: null });
    s = run(s, 1200);
    expect(s.pods[0].phase).toBe('ContainerCreating');
    expect(s.did).toBe(false); // the after line waits for the container to start
    s = run(s, 1800, T0 + 1200);
    expect(s.pods[0].phase).toBe('Running');
    expect(s.did).toBe(true);
    expect(s.pods[0].node).toMatch(/^node-/);
    expect(s.pods[0].ip).toMatch(/^10\.244\./);
  });

  it('does not replace a lone pod', () => {
    let s = atBeat('fragile');
    s = act(s, { type: 'deletePod', id: s.pods[0].id, now: T0 });
    expect(s).toMatchObject({ acted: true, did: false });
    s = run(s, 3000);
    expect(s.pods).toHaveLength(0);
    expect(s.did).toBe(true);
  });

  it('a Deployment replaces a deleted pod', () => {
    let s = run(atBeat('break'), 4000);
    expect(running(s)).toHaveLength(3);
    s = act(s, { type: 'deletePod', id: running(s)[0].id, now: T0 + 4000 });
    s = run(s, 4000, T0 + 4000);
    expect(running(s)).toHaveLength(3);
  });

  it('spreads pods across nodes and leaves extras pending when full', () => {
    let s = run(atBeat('scale'), 4000);
    expect(new Set(running(s).map(p => p.node)).size).toBe(3);
    s = act(s, { type: 'scale', delta: 11, now: T0 + 4000 }); // 14 copies, 12 slots
    expect(s.acted).toBe(true);
    s = run(s, 6000, T0 + 4000);
    expect(s.did).toBe(true); // settled: everything runs or is stuck waiting for room
    expect(running(s)).toHaveLength(3 * PODS_PER_NODE);
    const waiting = s.pods.filter(p => !p.node);
    expect(waiting).toHaveLength(2);
    expect(waiting.every(p => p.failed)).toBe(true);

    s = act(s, { type: 'addNode' });
    s = run(s, 4000, T0 + 10000);
    expect(running(s)).toHaveLength(14);
  });

  it('recreates pods from a node that was switched off', () => {
    let s = run(atBeat('node-fails'), 4000);
    const victim = running(s)[0].node!;
    s = act(s, { type: 'power', id: victim, now: T0 + 4000 });
    expect(s).toMatchObject({ acted: true, did: false });
    s = run(s, 2000, T0 + 4000);
    expect(s.did).toBe(false); // pods are still unreachable, not yet recreated
    s = run(s, 6000, T0 + 6000);
    expect(s.did).toBe(true);
    expect(running(s)).toHaveLength(3);
    expect(s.pods.some(p => p.node === victim)).toBe(false);
  });
});

group('talking to each other', () => {
  it('apply only counts when the replicas change', () => {
    let s = atBeat('yaml');
    s = act(s, { type: 'apply', now: T0 });
    expect(s.acted).toBe(false);
    s = act(s, { type: 'setDraft', delta: 2 });
    s = act(s, { type: 'apply', now: T0 });
    expect(s).toMatchObject({ acted: true, deps: 5 });
  });

  it('the autoscaler beat waits for the user to change the load', () => {
    let s = run(atBeat('hpa'), 6000);
    expect(s.deps).toBe(2); // settles for Quiet on its own...
    expect(s.did).toBe(false); // ...which doesn't count
    s = act(s, { type: 'setLevel', level: 'Quiet' });
    expect(s.levelChanged).toBe(false);
  });

  it('the autoscaler follows the load', () => {
    let s = atBeat('hpa');
    s = act(s, { type: 'setLevel', level: 'Rush' });
    s = run(s, 3000);
    expect(s.deps).toBe(8);
    expect(s).toMatchObject({ acted: true, did: false }); // new pods still starting
    s = run(s, 4000, T0 + 3000);
    expect(s.did).toBe(true);
  });
});

group('istio', () => {
  it('the sidecar beat completes only when every pod has an envoy', () => {
    let s = run(atBeat('sidecar'), 4000);
    s = act(s, { type: 'enableSidecars', now: T0 + 4000 });
    expect(s.did).toBe(false);
    s = run(s, 1500, T0 + 4000);
    expect(s.did).toBe(false);
    s = run(s, 20000, T0 + 5500);
    expect(s.did).toBe(true);
    expect(s.pods.filter(p => p.owner).every(p => p.mesh)).toBe(true);
  });

  it('the curl test pod only exists for the mTLS beats', () => {
    expect(atBeat('proxies').pods.some(p => p.app === 'curl')).toBe(false);
    expect(atBeat('strict').pods.some(p => p.app === 'curl')).toBe(true);
    expect(atBeat('price').pods.some(p => p.app === 'curl')).toBe(true);
    expect(atBeat('ambient').pods.some(p => p.app === 'curl')).toBe(false);
  });
});

group('ambient', () => {
  it('switching to ambient removes every sidecar', () => {
    let s = run(atBeat('ambient'), 4000);
    expect(s.pods.filter(p => p.owner).every(p => p.mesh)).toBe(true);
    s = act(s, { type: 'enableAmbient', now: T0 + 4000 });
    expect(s).toMatchObject({ ambient: true, inject: false, did: false });
    s = run(s, 25000, T0 + 4000);
    expect(s.did).toBe(true);
    expect(s.pods.some(p => p.mesh)).toBe(false);
  });

  it('a waypoint is one pod without a sidecar, and the beat waits for it', () => {
    let s = run(atBeat('waypoint'), 4000);
    s = act(s, { type: 'addWaypoint', now: T0 + 4000 });
    expect(s.did).toBe(false);
    s = run(s, 4000, T0 + 4000);
    const wps = s.pods.filter(p => p.app === 'waypoint');
    expect(wps).toHaveLength(1);
    expect(wps[0]).toMatchObject({ phase: 'Running', mesh: false });
    expect(s.did).toBe(true);
  });

  it('later beats keep ambient on and the waypoint around', () => {
    const s = run(atBeat('compare'), 4000);
    expect(s).toMatchObject({ ambient: true, waypoint: true, inject: false });
    expect(s.pods.filter(p => p.app === 'waypoint')).toHaveLength(1);
  });

  it('scaling on the comparison beat completes it', () => {
    let s = act(run(atBeat('compare'), 4000), { type: 'scale', delta: 1, now: T0 + 4000 });
    expect(s.acted).toBe(true);
    s = run(s, 4000, T0 + 4000);
    expect(s.did).toBe(true);
  });
});

group('inspect copy', () => {
  it('explains the things on screen', () => {
    const s = run(atBeat('waypoint'), 1000);
    const withWp = run(act(s, { type: 'addWaypoint', now: T0 + 1000 }), 4000, T0 + 1000);
    const wp = withWp.pods.find(p => p.app === 'waypoint')!;
    expect(explain('node:node-1', s)?.term).toBe('Node');
    expect(explain('ztunnel:node-1', s)?.status).toMatch(/^node-1 · serving \d+ pods$/);
    expect(explain(`pod:${wp.id}`, withWp)?.term).toBe('Waypoint proxy');
    expect(explain('cp:istiod', s)?.term).toBe('istiod');
    expect(explain('node:node-9', s)).toBeNull();
    expect(explain('nonsense', s)).toBeNull();
  });
});

group('progress', () => {
  const mem = () => {
    const data: Record<string, string> = {};
    return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
  };

  it('round-trips and resumes at the saved beat', () => {
    const store = mem();
    saveProgress({ beat: at('visitors'), seen: at('hpa'), speed: 'Fast', animations: false }, store);
    const p = loadProgress(store);
    expect(p).toEqual({ beat: at('visitors'), seen: at('hpa'), speed: 'Fast', animations: false, goals: [] });
    const s = bootState(p, T0);
    expect(s).toMatchObject({ beat: at('visitors'), seen: at('hpa'), speed: 'Fast', animations: false, deps: 3 });
  });

  it('keeps animations on for saves made before the toggle existed', () => {
    const store = mem();
    store.setItem('kubelens:progress:v1', JSON.stringify({ beat: 3, seen: 3, speed: 'Normal' }));
    expect(loadProgress(store)?.animations).toBe(true);
  });

  it('turning animations off survives moving between beats', () => {
    let s = act(atBeat('visitors'), { type: 'setAnimations', on: false });
    s = act(s, { type: 'goTo', beat: at('unnoticed'), now: T0 });
    expect(s.animations).toBe(false);
  });
});

group('more services', () => {
  it('reviews: deploy it, break it, make it optional', async () => {
    const { pageState } = await import('./sim');
    let s = run(atBeat('reviews'), 4000);
    expect(s.reviewsDeps).toBeNull();
    s = act(s, { type: 'deployReviews', now: T0 + 4000 });
    s = run(s, 5000, T0 + 4000);
    expect(s.did).toBe(true);
    expect(running(s, 'reviews')).toHaveLength(2);
    expect(pageState(s)).toBe('ok');

    s = act(s, { type: 'goTo', beat: at('cascade'), now: T0 + 9000 });
    s = run(s, 4000, T0 + 9000);
    s = act(s, { type: 'breakReviews', now: T0 + 13_000 });
    s = run(s, 3000, T0 + 13_000);
    expect(s.did).toBe(true);
    expect(s.pods.filter(p => p.app === 'reviews')).toHaveLength(0);
    expect(pageState(s)).toBe('error');

    s = act(s, { type: 'goTo', beat: at('degrade'), now: T0 + 16_000 });
    expect(pageState(s)).toBe('error');
    s = act(s, { type: 'makeOptional', now: T0 + 16_000 });
    expect(pageState(s)).toBe('partial');
  });

  it('extra goals: one copy, surviving a failure, products down', async () => {
    const { pageState } = await import('./sim');
    let s = run(atBeat('mesh-ready'), 5000);
    expect(s.goals).toEqual([]);

    // Two copies of reviews on different computers: switching one off keeps reviews up.
    const host = running(s, 'reviews')[0].node!;
    expect(running(s, 'reviews')[1].node).not.toBe(host);
    s = act(s, { type: 'power', id: host, now: T0 + 5000 });
    s = run(s, 600, T0 + 5000);
    expect(s.goals).toEqual(['survive']);
    expect(pageState(s)).toBe('ok');
    s = act(s, { type: 'power', id: host, now: T0 + 5600 });
    s = run(s, 4000, T0 + 5600);

    // One copy: switching its computer off loses reviews for a while.
    s = act(s, { type: 'setReplicas', app: 'reviews', delta: -1 });
    s = run(s, 3000, T0 + 9600);
    const only = running(s, 'reviews')[0].node!;
    s = act(s, { type: 'power', id: only, now: T0 + 12_600 });
    s = run(s, 600, T0 + 12_600);
    expect(s.goals).toContain('one-copy');
    expect(pageState(s)).toBe('partial');

    // No products: optional reviews don't help.
    s = act(s, { type: 'setReplicas', app: 'products', delta: -3 });
    s = run(s, 3000, T0 + 13_200);
    expect(s.goals).toContain('critical');
    expect(pageState(s)).toBe('error');

    // Completed goals survive moving between beats.
    s = act(s, { type: 'goTo', beat: at('plain'), now: T0 + 20_000 });
    expect(s.goals.sort()).toEqual(['critical', 'one-copy', 'survive']);
  });

  it('saves completed goals and drops unknown ones', () => {
    const data: Record<string, string> = {};
    const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
    saveProgress({ beat: 3, seen: 3, speed: 'Normal', animations: true, goals: ['survive', 'nope'] }, store);
    expect(loadProgress(store)?.goals).toEqual(['survive']);
  });

  it('reviews only exists from its own beat on', () => {
    expect(run(atBeat('by-name'), 4000).pods.some(p => p.app === 'reviews')).toBe(false);
    expect(running(run(atBeat('istio'), 4000), 'reviews')).toHaveLength(2);
  });
});

group('sizing it right', () => {
  const rv = (s: SimState) => s.pods.filter(p => p.app === 'reviews' && p.phase !== 'Terminating');

  it('a request no computer can meet stalls the update; the old pods keep serving', () => {
    let s = run(atBeat('requests'), 5000);
    expect(running(s, 'reviews')).toHaveLength(2);
    s = act(s, { type: 'applyReviews', now: T0 + 5000 });
    expect(s.acted).toBe(true);
    s = run(s, 6000, T0 + 5000);
    expect(s.did).toBe(true);
    const waiting = s.pods.filter(p => p.app === 'reviews' && p.failed);
    expect(waiting).toHaveLength(1); // one extra pod at a time, and it can't fit
    expect(waiting[0]).toMatchObject({ why: 'cpu', cpu: 2500 });
    expect(running(s, 'reviews')).toHaveLength(2);
  });

  it('right-sized requests let the update finish', () => {
    let s = run(atBeat('right-size'), 6000);
    expect(s.pods.some(p => p.app === 'reviews' && p.failed)).toBe(true);
    s = act(s, { type: 'setRDraft', patch: { cpu: 400, mem: 512 } });
    s = act(s, { type: 'applyReviews', now: T0 + 6000 });
    expect(s.acted).toBe(true);
    s = run(s, 20_000, T0 + 6000);
    expect(s.did).toBe(true);
    expect(rv(s).every(p => p.cpu === 400 && p.mem === 512 && p.phase === 'Running')).toBe(true);
  });

  it('a memory limit below the cache crash-loops, and without a probe the update breaks every pod', async () => {
    const { pageState } = await import('./sim');
    let s = run(atBeat('limits'), 6000);
    s = act(s, { type: 'setRDraft', patch: { limit: 256 } });
    s = act(s, { type: 'applyReviews', now: T0 + 6000 });
    s = run(s, 15_000, T0 + 6000);
    expect(s.did).toBe(true);
    s = run(s, 15_000, T0 + 21_000);
    expect(rv(s)).toHaveLength(2);
    expect(rv(s).every(p => p.limit === 256 && p.restarts >= 1)).toBe(true);
    expect(pageState(s)).toBe('partial'); // reviews is optional: pages load without it
  });

  it('a readiness probe keeps warming pods out and holds the update until they are ready', async () => {
    const { isReady, isWarming } = await import('./sim');
    let s = run(atBeat('readiness'), 6000);
    s = act(s, { type: 'setRDraft', patch: { probe: true } });
    s = act(s, { type: 'applyReviews', now: T0 + 6000 });
    s = run(s, 2400, T0 + 6000);
    const fresh = rv(s).find(p => p.probe && p.phase === 'Running')!;
    expect(isWarming(fresh, s, T0 + 8400)).toBe(true);
    expect(isReady(fresh, s, T0 + 8400)).toBe(false);
    expect(rv(s).filter(p => !p.probe)).toHaveLength(2); // nothing old went yet
    s = run(s, 20_000, T0 + 8400);
    expect(s.did).toBe(true);
    expect(rv(s).every(p => p.probe)).toBe(true);
  });

  it('the goals: waiting on memory, and fixing a crash loop', () => {
    let s = run(atBeat('sized'), 6000);
    s = act(s, { type: 'setRDraft', patch: { mem: 4096 } });
    s = act(s, { type: 'applyReviews', now: T0 + 6000 });
    s = run(s, 3000, T0 + 6000);
    expect(s.goals).toContain('mem-wait');

    s = act(s, { type: 'setRDraft', patch: { mem: 512, limit: 256 } });
    s = act(s, { type: 'applyReviews', now: T0 + 9000 });
    s = run(s, 8000, T0 + 9000);
    expect(s.goals).toContain('crash-seen');
    s = act(s, { type: 'setRDraft', patch: { limit: 768 } });
    s = act(s, { type: 'applyReviews', now: T0 + 17_000 });
    s = run(s, 30_000, T0 + 17_000);
    expect(s.goals).toContain('crash-fix');
  });
});

group('shipping changes', () => {
  const versions = (s: SimState) => running(s).map(p => p.v).sort();
  const alive = (s: SimState) => s.pods.filter(p => p.app === 'products' && p.phase !== 'Terminating');

  it('a rolling update swaps every pod without dropping below the wanted copies', () => {
    let s = run(atBeat('release'), 5000);
    expect(versions(s)).toEqual([4, 4, 4, 4]);
    s = act(s, { type: 'release', now: T0 + 5000 });
    expect(s.acted).toBe(true);
    for (let t = T0 + 5300; t <= T0 + 40_000; t += 300) {
      s = reducer(s, { type: 'tick', now: t });
      expect(running(s).length).toBeGreaterThanOrEqual(4);
      expect(alive(s).length).toBeLessThanOrEqual(5);
    }
    expect(s.did).toBe(true);
    expect(versions(s)).toEqual([5, 5, 5, 5]);
  });

  it('a canary runs one copy of the new version and waits', () => {
    let s = run(atBeat('rollout'), 5000);
    expect(s.rollout).toBe(true);
    expect(versions(s)).toEqual([5, 5, 5, 5]);
    s = act(s, { type: 'startCanary', now: T0 + 5000 });
    s = run(s, 15_000, T0 + 5000);
    expect(s.did).toBe(true);
    expect(versions(s)).toEqual([5, 5, 5, 6]);
  });

  it('promote finishes the rollout, abort goes back', () => {
    const start = run(atBeat('decide'), 8000);
    expect(versions(start)).toEqual([5, 5, 5, 6]);

    let p = act(start, { type: 'promote', now: T0 + 8000 });
    p = run(p, 30_000, T0 + 8000);
    expect(p).toMatchObject({ did: true, decision: 'promote', canary: null });
    expect(versions(p)).toEqual([6, 6, 6, 6]);

    let a = act(start, { type: 'abort', now: T0 + 8000 });
    a = run(a, 30_000, T0 + 8000);
    expect(a).toMatchObject({ did: true, decision: 'abort', canary: null });
    expect(versions(a)).toEqual([5, 5, 5, 5]);
  });

  it('going back resets the version', () => {
    let s = run(atBeat('decide'), 8000);
    s = act(s, { type: 'goTo', beat: at('scale'), now: T0 + 8000 });
    expect(s).toMatchObject({ ver: 4, canary: null, rollout: false });
    expect(s.pods.every(p => p.v === 4)).toBe(true);
  });
});

group('rendering on the server', () => {
  it('the frontend goes in front, the router is locked down, and both are critical', async () => {
    const { pageState } = await import('./sim');
    let s = run(atBeat('ssr'), 5000);
    expect(s.frontendDeps).toBeNull();
    expect(s.canary).toBeNull(); // the canary is over: everything runs 1.6
    expect(running(s).every(p => p.v === 6)).toBe(true);
    s = act(s, { type: 'deployFrontend', now: T0 + 5000 });
    s = run(s, 5000, T0 + 5000);
    expect(s.did).toBe(true);
    expect(running(s, 'frontend')).toHaveLength(2);

    s = act(s, { type: 'goTo', beat: at('authz'), now: T0 + 10_000 });
    s = run(s, 3000, T0 + 10_000);
    expect(running(s, 'curl')).toHaveLength(1);
    s = act(s, { type: 'allowOnlyFrontend', now: T0 + 13_000 });
    expect(s.authz).toBe(true);

    s = act(s, { type: 'goTo', beat: at('start-simple'), now: T0 + 14_000 });
    s = run(s, 4000, T0 + 14_000);
    expect(pageState(s)).toBe('ok');
    s = act(s, { type: 'setReplicas', app: 'router', delta: -2 });
    s = run(s, 3000, T0 + 18_000);
    expect(pageState(s)).toBe('error');
    expect(s.goals).toContain('router-down');
    s = act(s, { type: 'setReplicas', app: 'frontend', delta: -2 });
    s = run(s, 3000, T0 + 21_000);
    expect(s.goals).toContain('frontend-down');
  });

  it('the whole cluster still fits on three computers', () => {
    const s = run(atBeat('start-simple'), 6000);
    expect(s.pods.filter(p => !p.node)).toHaveLength(0);
  });
});

group('playground', () => {
  it('only the playground takes direct changes', () => {
    const before = atBeat('start-simple');
    expect(act(before, { type: 'play', patch: { mtls: false } })).toBe(before);
    const s = act(atBeat('playground'), { type: 'play', patch: { mtls: false } });
    expect(s.mtls).toBe(false);
  });

  it('turning the mesh off takes its rules along and strips sidecars', async () => {
    const { meshPatch } = await import('./sim');
    let s = run(atBeat('playground'), 5000);
    expect(s).toMatchObject({ ambient: true, authz: true, waypoint: true });
    s = act(s, { type: 'play', patch: meshPatch('Sidecars') });
    s = run(s, 40_000, T0 + 5000);
    expect(s.pods.filter(p => p.owner && p.app !== 'waypoint').every(p => p.mesh)).toBe(true);
    expect(s.pods.some(p => p.app === 'waypoint')).toBe(false);
    s = act(s, { type: 'play', patch: meshPatch('Off') });
    s = run(s, 40_000, T0 + 45_000);
    expect(s).toMatchObject({ istio: false, mtls: false, authz: false });
    expect(s.pods.some(p => p.mesh)).toBe(false);
  });
});

group('after lines', () => {
  it('describe what is actually on screen', async () => {
    const { afterText } = await import('../story/beats');
    expect(afterText(at('node-fails'), true, 0)).toBe(BEATS[at('node-fails')].after);
    expect(afterText(at('node-fails'), true, 1)).toMatch(/computers are full/);
    expect(afterText(at('scale'), true, 2)).toMatch(/computers are full/);
    expect(afterText(at('scale'), false, 2)).toBeNull();
  });
});
