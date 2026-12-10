import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { HOVER_DELAY_MS } from '../config';

export interface InspectState {
  /** Element under the pointer right now (drives the outline). */
  hoverKey: string | null;
  /** Hovered long enough to be explained. */
  peek: string | null;
  /** Clicked: explained until unpinned. */
  pin: string | null;
  /** Bumps whenever a new explanation should fade in. */
  stamp: number;
}

const EMPTY: InspectState = { hoverKey: null, peek: null, pin: null, stamp: 0 };

/**
 * Delegated hover/click inspection over every `[data-explain]` inside `rootRef`.
 * Clicks on buttons or `[data-action="1"]` never inspect, so actions stay usable.
 */
export function useInspect(
  rootRef: RefObject<HTMLElement | null>,
  narrRef: RefObject<HTMLElement | null>,
  onBackgroundClick: () => void,
) {
  const [state, setState] = useState<InspectState>(EMPTY);
  const bgClick = useRef(onBackgroundClick);
  bgClick.current = onBackgroundClick;

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let curKey: string | null = null;
    let timer: number | undefined;
    /** Set after using a control: no hover explanations until the pointer really moves. */
    let quietAt: { x: number; y: number } | null = null;

    const schedulePeek = (key: string | null) => {
      window.clearTimeout(timer);
      if (key && !quietAt) timer = window.setTimeout(() => setState(s => ({ ...s, peek: key, stamp: s.stamp + 1 })), HOVER_DELAY_MS);
    };
    const over = (e: MouseEvent) => {
      const t = (e.target as Element).closest?.('[data-explain]');
      const key = t ? t.getAttribute('data-explain') : null;
      if (key === curKey) return;
      curKey = key;
      setState(s => ({ ...s, hoverKey: key, peek: null }));
      schedulePeek(key);
    };
    const move = (e: MouseEvent) => {
      // The scene changes under a still pointer (a deleted pod leaves an empty
      // slot), so only a real movement ends the quiet period.
      if (quietAt && Math.hypot(e.clientX - quietAt.x, e.clientY - quietAt.y) > 6) {
        quietAt = null;
        schedulePeek(curKey);
      }
    };
    const leave = () => {
      curKey = null;
      window.clearTimeout(timer);
      setState(s => ({ ...s, hoverKey: null, peek: null }));
    };
    const click = (e: MouseEvent) => {
      const target = e.target as Element;
      if (!target.closest) return;
      if (target.closest('[data-menu]')) return;
      if (target.closest('button, [data-action="1"]')) {
        // Using a control is acting, not inspecting: drop any pending or shown
        // hover explanation so the story (and its after line) stays visible
        // until the pointer moves on.
        window.clearTimeout(timer);
        quietAt = { x: e.clientX, y: e.clientY };
        setState(s => (s.peek ? { ...s, peek: null } : s));
        return;
      }
      const t = target.closest('[data-explain]');
      if (t) {
        window.clearTimeout(timer);
        const key = t.getAttribute('data-explain');
        setState(s => ({ ...s, pin: key, peek: null, stamp: s.pin === key ? s.stamp : s.stamp + 1 }));
        bgClick.current();
        return;
      }
      if (narrRef.current?.contains(target)) return;
      setState(s => (s.pin ? { ...s, pin: null } : s));
      bgClick.current();
    };

    el.addEventListener('mouseover', over);
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    el.addEventListener('click', click);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('mouseover', over);
      el.removeEventListener('mousemove', move);
      el.removeEventListener('mouseleave', leave);
      el.removeEventListener('click', click);
    };
  }, [rootRef, narrRef]);

  const unpin = useCallback(() => setState(s => ({ ...s, pin: null })), []);
  const reset = useCallback(() => setState(s => ({ ...s, peek: null, pin: null })), []);
  /** Drop the peek/pin if its element has left the scene. */
  const prune = useCallback((exists: (key: string) => boolean) => {
    setState(s => {
      const peek = s.peek && !exists(s.peek) ? null : s.peek;
      const pin = s.pin && !exists(s.pin) ? null : s.pin;
      return peek === s.peek && pin === s.pin ? s : { ...s, peek, pin };
    });
  }, []);

  return { ...state, unpin, reset, prune };
}
