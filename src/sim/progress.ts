import { LAST_BEAT } from '../story/beats';
import { GOAL_IDS } from '../story/goals';
import { initialState, reducer } from './sim';
import type { SimState, Speed } from './types';

const KEY = 'kubelens:progress:v1';
const SPEEDS: Speed[] = ['Slow', 'Normal', 'Fast'];

export interface Progress {
  beat: number;
  seen: number;
  speed: Speed;
  animations: boolean;
  /** Completed extra goals. */
  goals?: string[];
}

const isBeat = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= LAST_BEAT;

/** Saved progress, or null if there is none or it doesn't fit the current story. */
export function loadProgress(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Progress | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Progress>;
    if (!isBeat(p.beat) || !isBeat(p.seen) || !SPEEDS.includes(p.speed as Speed)) return null;
    // Saves from before the animations toggle existed keep animations on.
    const goals = Array.isArray(p.goals) ? p.goals.filter(g => GOAL_IDS.includes(g)) : [];
    return { beat: p.beat, seen: Math.max(p.seen, p.beat), speed: p.speed as Speed, animations: p.animations !== false, goals };
  } catch {
    return null;
  }
}

export function saveProgress(p: Progress, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Private mode or storage full: progress just isn't kept.
  }
}

/** Initial simulation state, resumed at the saved beat if there is one. */
export function bootState(saved: Progress | null, now = Date.now()): SimState {
  let s = initialState(now);
  if (!saved) return s;
  s = { ...s, seen: saved.seen, speed: saved.speed, animations: saved.animations, goals: saved.goals ?? [] };
  return saved.beat > 0 ? reducer(s, { type: 'goTo', beat: saved.beat, now }) : s;
}
