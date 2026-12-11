/** Optional extra challenges, shown on a chapter's last beat. Completing them is saved. */
export interface Goal {
  id: string;
  text: string;
  /** What it taught, shown once it's done. */
  done: string;
}

import type { ScalableApp } from '../sim/types';

export interface GoalSet {
  list: Goal[];
  /** Deployments the card lets you scale (down to zero). */
  controls: ScalableApp[];
  /** Where the tools for these goals are. */
  hint?: string;
}

export const GOALS: Record<string, GoalSet> = {
  'mesh-ready': {
    controls: ['reviews', 'products'],
    list: [
    {
      id: 'one-copy',
      text: 'Run reviews on 1 copy, then switch off the computer it runs on.',
      done: 'One copy is one failure away from no reviews at all.',
    },
    {
      id: 'survive',
      text: 'Switch off a computer that runs reviews, and keep the reviews on the page.',
      done: 'Two copies on two computers: one can fail and nobody notices.',
    },
    {
      id: 'critical',
      text: 'Scale products to 0. Why doesn’t “optional” save the page this time?',
      done: 'A product page without products is no page. Only make optional what the page can live without.',
    },
    ],
  },
  sized: {
    controls: [],
    hint: 'Edit reviews.yaml above and apply it.',
    list: [
      {
        id: 'mem-wait',
        text: 'Make a reviews pod wait for memory instead of CPU.',
        done: 'Memory works the same way: the scheduler counts what pods ask for.',
      },
      {
        id: 'unready',
        text: 'Remove the probe, apply, and catch a pod getting calls before it’s ready.',
        done: 'That’s every deploy without a readiness probe: a few seconds of failed calls.',
      },
      {
        id: 'crash-fix',
        text: 'Make reviews crash-loop, then get it running again.',
        done: 'With the probe on, the update stopped at the first broken pod, so the old ones kept serving. A limit that fits let it finish.',
      },
    ],
  },
  'start-simple': {
    controls: ['frontend', 'router'],
    list: [
      {
        id: 'frontend-down',
        text: 'Scale the frontend to 0.',
        done: 'No frontend, no site. It’s now the one service every visitor depends on.',
      },
      {
        id: 'router-down',
        text: 'Scale the router to 0. What do visitors get now?',
        done: 'The frontend is up but has no data to render, so it serves an error page. It needs the router just like the browser did.',
      },
    ],
  },
};

export const GOAL_IDS = Object.values(GOALS).flatMap(g => g.list.map(x => x.id));
