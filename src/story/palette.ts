import type { AppName } from '../sim/types';

export interface AppColors {
  c: string;
  soft: string;
  dark: string;
  /** Text on the container block (default white). */
  fg?: string;
  /** ClusterIP of the app's Service. */
  ip?: string;
}

export const APPS: Record<AppName, AppColors> = {
  products: { c: 'var(--stark-blue-500)', soft: 'var(--stark-blue-50)', dark: 'var(--stark-blue-700)', ip: '10.96.0.12' },
  router: {
    c: 'var(--stark-purple-500)',
    soft: 'color-mix(in oklab, var(--stark-purple-500) 12%, var(--surface-raised))',
    dark: 'var(--stark-purple-600)',
    ip: '10.96.0.31',
  },
  curl: { c: 'var(--stark-ink-500)', soft: 'var(--stark-ink-100)', dark: 'var(--stark-ink-700)' },
  // Istio's own proxies are drawn dark with yellow text, like the envoy sidecar.
  waypoint: { c: 'var(--stark-ink-800)', soft: 'var(--stark-ink-100)', dark: 'var(--stark-ink-800)', fg: 'var(--stark-yellow-300)' },
};

export const RING = '3px solid var(--stark-yellow-300)';
export const NO_RING = '3px solid transparent';
/** Class for the "touch this next" pulse. Use `small` on tiny controls so the ring still reads. */
export const pulse = (on: boolean, small = false) => (on ? (small ? 'kl-pulse kl-pulse--sm' : 'kl-pulse') : '');
