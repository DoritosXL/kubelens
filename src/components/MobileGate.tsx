import type { ReactNode } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';

/** Narrowest window the desktop layout stays readable in. */
export const MIN_DESKTOP_WIDTH = 1000;

/**
 * "Not desktop": a window too narrow for the side-by-side layout, or a device
 * whose main input is touch (no hover), where hover-to-explain can't work.
 */
export const NOT_DESKTOP_QUERY = `(max-width: ${MIN_DESKTOP_WIDTH - 1}px), (hover: none) and (pointer: coarse)`;

/** Kubelens is desktop-only: everything else gets a short notice instead of the app. */
export function MobileGate({ children }: { children: ReactNode }) {
  const notDesktop = useMediaQuery(NOT_DESKTOP_QUERY);
  if (!notDesktop) return <>{children}</>;

  return (
    <main className="kl-gate" aria-labelledby="kl-gate-title">
      <div className="kl-gate__body">
        <div className="kl-gate__mark" aria-label="kubelens">
          <span>kube</span>
          <span style={{ color: 'var(--brand)' }}>lens</span>
        </div>
        <h1 id="kl-gate-title" className="kl-gate__title">
          Kubelens is made for a computer screen.
        </h1>
        <p className="kl-gate__text">
          It’s a scene you explore with a mouse: rest the pointer on anything to learn what it is. Open it on a desktop or laptop,
          in a window at least {MIN_DESKTOP_WIDTH} pixels wide.
        </p>
      </div>
    </main>
  );
}
