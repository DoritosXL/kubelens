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
const running = (s: SimState, app = 'frontend') => s.pods.filter(p => p.app === app && p.phase === 'Running');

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
    expect(p).toEqual({ beat: at('visitors'), seen: at('hpa'), speed: 'Fast', animations: false });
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

group('after lines', () => {
  it('describe what is actually on screen', async () => {
    const { afterText } = await import('../story/beats');
    expect(afterText(at('node-fails'), true, 0)).toBe(BEATS[at('node-fails')].after);
    expect(afterText(at('node-fails'), true, 1)).toMatch(/computers are full/);
    expect(afterText(at('scale'), true, 2)).toMatch(/computers are full/);
    expect(afterText(at('scale'), false, 2)).toBeNull();
  });
});
