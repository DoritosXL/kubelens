import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ACTION_SETTLE_MS, PATH_DELAY_MS, SLIDE_MS, TICK_MS, TRAVEL_IN_MS, TRAVEL_OUT_MS } from './config';
import { Menu } from './components/Menu';
import { Narrative, type NarrativeHandlers } from './components/Narrative';
import { NextMarker } from './components/NextMarker';
import { Scene, type SceneHandlers } from './components/Scene';
import { TrafficLayer } from './components/TrafficLayer';
import { useInspect } from './hooks/useInspect';
import { measureGeometry, type Geometry } from './sim/geometry';
import { reducer } from './sim/sim';
import { bootState, loadProgress, saveProgress } from './sim/progress';
import type { SimState } from './sim/types';
import { BEATS, LAST_BEAT, at } from './story/beats';
import { describe } from './story/info';
import { NO_RING, RING } from './story/palette';

type Travel = 'out' | 'in' | null;

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

function isNextReady(s: SimState, travel: Travel, now: number) {
  const B = BEATS[s.beat];
  if (B.end || travel) return false;
  return B.act ? s.did && now - s.didAt > ACTION_SETTLE_MS : now - s.beatAt > PATH_DELAY_MS;
}

export function App() {
  const [sim, dispatch] = useReducer(reducer, undefined, () => bootState(loadProgress()));
  const [fit, setFit] = useState(1);
  const [travel, setTravel] = useState<Travel>(null);
  const [menu, setMenu] = useState(false);
  const [geo, setGeo] = useState<Geometry | null>(null);

  const rootRef = useRef<HTMLElement>(null);
  const narrRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const hits = useRef<Record<string, number>>({});

  const closeMenu = useCallback(() => setMenu(false), []);
  const inspect = useInspect(rootRef, narrRef, closeMenu);

  // Pick up where you left off after a refresh.
  useEffect(
    () => saveProgress({ beat: sim.beat, seen: sim.seen, speed: sim.speed, animations: sim.animations, goals: sim.goals }),
    [sim.beat, sim.seen, sim.speed, sim.animations, sim.goals],
  );

  // Latest values for timers and listeners.
  const latest = useRef({ sim, fit, travel });
  latest.current = { sim, fit, travel };

  /** Fit the scene to the stage, pick the layout, and read traffic anchors. */
  const measure = useCallback((fitOnly = false) => {
    const root = rootRef.current;
    const scene = sceneRef.current;
    const stage = stageRef.current;
    if (!root || !scene || !stage) return;
    const { sim: s, fit: cur, travel: tr } = latest.current;

    // Mid-travel the scene is moved, so only its size can be trusted (the
    // arriving position is a pure translate, which doesn't change size).
    if (tr && !fitOnly) return;

    const r = scene.getBoundingClientRect();
    const natH = r.height / cur;
    const natW = r.width / cur;
    const cs = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const max = s.beat === 0 ? 1.5 : 1.15;
    const f = Math.max(0.3, Math.min(max, ah / natH, aw / natW));
    if (natH > 0 && Math.abs(f - cur) > 0.04) setFit(f);
    if (fitOnly) return;

    setGeo(s.beat >= at('service') ? measureGeometry(root) : null);
    inspect.prune(key => !!root.querySelector(`[data-explain="${CSS.escape(key)}"]`));
  }, [inspect.prune]);

  // Simulation tick + measurement.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return; // nothing to watch in a background tab
      dispatch({ type: 'tick', now: Date.now() });
      measure();
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [measure]);

  // Re-measure on resize and right after a beat change.
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => measure());
    if (rootRef.current) ro.observe(rootRef.current);
    if (sceneRef.current) ro.observe(sceneRef.current);
    return () => ro.disconnect();
  }, [measure]);
  useLayoutEffect(measure, [sim.beat, measure]);

  // Switching live traffic slides the scene sideways. Hide the traffic lines
  // while it moves and re-measure once it lands, rather than chasing it.
  const [sliding, setSliding] = useState(false);
  const firstLive = useRef(true);
  useEffect(() => {
    if (firstLive.current) {
      firstLive.current = false;
      return;
    }
    setSliding(true);
    const id = window.setTimeout(() => {
      measure();
      setSliding(false);
    }, SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [sim.animations, measure]);

  const goTo = useCallback(
    (beat: number) => {
      dispatch({ type: 'goTo', beat, now: Date.now() });
      inspect.reset();
      setMenu(false);
      setGeo(null);
    },
    [inspect.reset],
  );

  const advance = useCallback(() => {
    const { sim: s, travel: tr } = latest.current;
    if (tr || s.beat >= LAST_BEAT) return;
    setTravel('out');
    window.setTimeout(() => {
      goTo(latest.current.sim.beat + 1);
      setTravel('in');
      // Wait until the new beat has painted in its starting spot, size it to
      // the stage, then let it glide in, so it doesn't re-zoom mid-motion.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          measure(true);
          setTravel(null);
        }),
      );
    }, TRAVEL_OUT_MS);
  }, [goTo, measure]);

  // Keyboard: → next, ← back, Esc unpin/close; Esc×3 or Konami unlocks every beat.
  useEffect(() => {
    let escs: number[] = [];
    let kon: string[] = [];
    const unlock = () => {
      dispatch({ type: 'unlockAll' });
      setMenu(true);
      inspect.unpin();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /input|textarea/i.test(e.target.tagName)) return;
      const { sim: s, travel: tr } = latest.current;
      if (e.key === 'ArrowRight' && isNextReady(s, tr, Date.now())) advance();
      if (e.key === 'ArrowLeft' && s.beat > 0) goTo(s.beat - 1);
      if (e.key === 'Escape') {
        const now = Date.now();
        escs = escs.filter(t => now - t < 900).concat(now);
        if (escs.length >= 3) {
          escs = [];
          unlock();
          return;
        }
        setMenu(false);
        inspect.unpin();
      }
      kon = kon.concat(e.key).slice(-KONAMI.length);
      if (kon.join() === KONAMI.join()) {
        kon = [];
        unlock();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, goTo, inspect.unpin]);

  const sceneHandlers = useMemo<SceneHandlers>(
    () => ({
      deletePod: id => dispatch({ type: 'deletePod', id, now: Date.now() }),
      power: id => dispatch({ type: 'power', id, now: Date.now() }),
      scale: delta => dispatch({ type: 'scale', delta, now: Date.now() }),
      addNode: () => dispatch({ type: 'addNode' }),
      setLive: on => dispatch({ type: 'setAnimations', on }),
    }),
    [],
  );

  const narrativeHandlers = useMemo<NarrativeHandlers>(
    () => ({
      runPod: () => dispatch({ type: 'runPod', now: Date.now() }),
      deleteAny: () => {
        const running = latest.current.sim.pods.filter(p => p.phase === 'Running');
        if (running.length) dispatch({ type: 'deletePod', id: running[Math.floor(Math.random() * running.length)].id, now: Date.now() });
      },
      startTraffic: () => dispatch({ type: 'startTraffic', now: Date.now() }),
      installIstio: () => dispatch({ type: 'installIstio', now: Date.now() }),
      enableSidecars: () => dispatch({ type: 'enableSidecars', now: Date.now() }),
      requireMtls: () => dispatch({ type: 'requireMtls', now: Date.now() }),
      enableAmbient: () => dispatch({ type: 'enableAmbient', now: Date.now() }),
      addWaypoint: () => dispatch({ type: 'addWaypoint', now: Date.now() }),
      setReplicas: (app, delta) => dispatch({ type: 'setReplicas', app, delta }),
      setRDraft: patch => dispatch({ type: 'setRDraft', patch }),
      applyReviews: () => dispatch({ type: 'applyReviews', now: Date.now() }),
      restartReviews: () => dispatch({ type: 'restartReviews', now: Date.now() }),
      play: patch => dispatch({ type: 'play', patch }),
      jumpTo: beat => goTo(beat),
      deployFrontend: () => dispatch({ type: 'deployFrontend', now: Date.now() }),
      allowOnlyFrontend: () => dispatch({ type: 'allowOnlyFrontend', now: Date.now() }),
      deployReviews: () => dispatch({ type: 'deployReviews', now: Date.now() }),
      breakReviews: () => dispatch({ type: 'breakReviews', now: Date.now() }),
      makeOptional: () => dispatch({ type: 'makeOptional', now: Date.now() }),
      release: () => dispatch({ type: 'release', now: Date.now() }),
      startCanary: () => dispatch({ type: 'startCanary', now: Date.now() }),
      promote: () => dispatch({ type: 'promote', now: Date.now() }),
      abort: () => dispatch({ type: 'abort', now: Date.now() }),
      setLevel: level => dispatch({ type: 'setLevel', level }),
      setDraft: delta => dispatch({ type: 'setDraft', delta }),
      apply: () => dispatch({ type: 'apply', now: Date.now() }),
      restart: () => goTo(0),
    }),
    [goTo],
  );

  const now = Date.now();
  const outline = (key: string) => (inspect.hoverKey === key || inspect.pin === key ? RING : NO_RING);
  const isHit = (id: string) => {
    const h = hits.current[id];
    return !!h && now >= h && now - h < 500;
  };

  const shownKey = inspect.peek ?? inspect.pin;
  const info = shownKey ? describe(shownKey, sim) : null;
  const nextReady = isNextReady(sim, travel, now);
  const nextBeat = BEATS[sim.beat + 1];

  const cam: [string, number, string] =
    travel === 'out'
      ? ['translate(-36px, -14px) scale(0.98)', 0, `transform ${TRAVEL_OUT_MS}ms cubic-bezier(0.4, 0, 1, 1), opacity ${TRAVEL_OUT_MS}ms`]
      : travel === 'in'
        ? ['translate(36px, 14px)', 0, 'none']
        : ['none', 1, `transform ${TRAVEL_IN_MS}ms var(--ease-out), opacity ${TRAVEL_IN_MS * 0.75}ms var(--ease-out)`];


  return (
    <main ref={rootRef} className="kl-root">
      <section ref={narrRef} className="kl-narrative">
        <Narrative
          sim={sim}
          info={info}
          infoPinned={!inspect.peek && !!inspect.pin}
          infoStamp={`${inspect.stamp}-${shownKey}`}
          on={narrativeHandlers}
        />
      </section>

      <section ref={stageRef} className="kl-stage">
        <div
          ref={sceneRef}
          className="kl-scene"
          style={{ zoom: fit, transform: cam[0], opacity: cam[1], transition: cam[2], willChange: 'transform, opacity' }}
        >
          <Scene sim={sim} now={now} outline={outline} isHit={isHit} on={sceneHandlers} />
        </div>
      </section>

      {geo && !travel && sim.beat >= at('service') && <TrafficLayer key={sim.beat} geo={geo} sim={sim} fit={fit} hits={hits} hidden={sliding} />}

      {nextReady && nextBeat && <NextMarker title={nextBeat.ch ? `New chapter: ${nextBeat.ch}` : nextBeat.t} onNext={advance} />}

      <Menu
        open={menu}
        beat={sim.beat}
        seen={sim.seen}
        speed={sim.speed}
        onToggle={() => setMenu(m => !m)}
        onGoTo={goTo}
        onSpeed={speed => dispatch({ type: 'setSpeed', speed })}
        onRestart={() => goTo(0)}
      />
    </main>
  );
}
