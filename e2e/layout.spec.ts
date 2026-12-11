import type { Page } from '@playwright/test';
import { BEATS, expect, test, type App } from './fixtures';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'laptop', width: 1100, height: 700 },
  { name: 'small laptop', width: 1280, height: 650 },
  // Narrowest window the app runs in; below this the not-desktop notice shows.
  { name: 'narrowest window', width: 1000, height: 700 },
];

/** Scene size before zoom, plus the zoom itself. Rounded to ignore sub-pixel noise. */
async function sceneShape(page: Page) {
  return page.evaluate(() => {
    const sc = document.querySelector('.kl-scene') as HTMLElement;
    const zoom = parseFloat(sc.style.zoom || '1');
    const r = sc.getBoundingClientRect();
    return `${Math.round(r.width / zoom)}x${Math.round(r.height / zoom)}@${zoom.toFixed(3)}`;
  });
}

/** Sample the scene shape on every tick for `ms` of simulated time. */
async function sampleShapes(app: App, ms: number) {
  const shapes = [await sceneShape(app.page)];
  for (let t = 0; t < ms; t += 300) {
    await app.page.clock.runFor(300);
    shapes.push(await sceneShape(app.page));
  }
  // Collapse runs of the same value: [A, A, B, B, A] -> [A, B, A].
  return shapes.filter((s, i) => s !== shapes[i - 1]);
}

const DELETE_BEATS = BEATS.filter(b => b.act === 'delete').map(b => b.t);

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name} ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('deleting a pod never resizes or rescales the scene', async ({ app }) => {
      await app.open();
      for (const title of DELETE_BEATS) {
        await app.jumpTo(title);
        await app.page.keyboard.press('Escape'); // close the menu
        await app.wait(3000);
        await app.page.getByRole('button', { name: 'Delete a pod' }).click();
        const shapes = await sampleShapes(app, 5000);
        expect(shapes, `scene shape over time on "${title}"`).toHaveLength(1);
      }
    });

    test('rollouts and scaling never make the scene flicker', async ({ app }) => {
      test.setTimeout(120_000);
      const actions: Array<[string, () => Promise<void>]> = [
        ['Let it run itself', () => app.page.getByRole('tab', { name: 'Rush' }).click()],
        ['Write it down', async () => {
          await app.page.getByRole('button', { name: 'More', exact: true }).click();
          await app.page.getByRole('button', { name: 'kubectl apply -f shop.yaml' }).click();
        }],
        ['The sidecar', () => app.page.getByRole('button', { name: 'Enable sidecars' }).click()],
        ['Ambient mode', () => app.page.getByRole('button', { name: 'Switch to ambient' }).click()],
        ['Rules per request', () => app.page.getByRole('button', { name: 'Add a waypoint for products' }).click()],
      ];
      await app.open();
      for (const [title, act] of actions) {
        await app.jumpTo(title);
        await app.page.keyboard.press('Escape');
        await app.wait(3000);
        await act();
        const shapes = await sampleShapes(app, 20_000);
        // It may settle into a new shape, but never return to an earlier one.
        expect(new Set(shapes).size, `shapes on "${title}": ${shapes.join(' → ')}`).toBe(shapes.length);
        expect(shapes.length, `shapes on "${title}": ${shapes.join(' → ')}`).toBeLessThanOrEqual(2);
      }
    });

    test('every beat fits the screen without overlaps', async ({ app }) => {
      test.setTimeout(120_000);
      await app.open();
      for (const beat of BEATS) {
        await app.jumpTo(beat.t);
        await app.page.keyboard.press('Escape');
        await app.wait(5000); // passive beats show the Next marker after 4 s
        const problems = await app.page.evaluate(() => {
          const out: string[] = [];
          const rect = (el: Element | null) => (el ? el.getBoundingClientRect() : null);
          const overlap = (a: DOMRect | null, b: DOMRect | null, slack = 1) =>
            !!a && !!b && a.width > 0 && b.width > 0 &&
            a.left < b.right - slack && b.left < a.right - slack && a.top < b.bottom - slack && b.top < a.bottom - slack;
          const doc = document.scrollingElement!;
          if (doc.scrollWidth > innerWidth + 1) out.push(`page scrolls sideways (${doc.scrollWidth} > ${innerWidth})`);

          const stage = rect(document.querySelector('.kl-stage'));
          const scene = rect(document.querySelector('.kl-scene'));
          if (stage && scene && (scene.left < stage.left - 1 || scene.right > stage.right + 1 || scene.top < stage.top - 1 || scene.bottom > stage.bottom + 1))
            out.push(`scene ${Math.round(scene.width)}×${Math.round(scene.height)} is clipped by the stage ${Math.round(stage.width)}×${Math.round(stage.height)}`);

          const narrative = document.querySelector('.kl-narrative')!;
          const texts = [...narrative.querySelectorAll('[data-testid], button, .stk-tabs')].map(rect);
          if (texts.some(t => overlap(t, scene))) out.push('narrative overlaps the scene');

          const next = rect(document.querySelector('.kl-next'));
          if (next) {
            if (texts.some(t => overlap(t, next))) out.push('Next marker covers the narrative');
            const controls = [...document.querySelectorAll('.kl-scene [role="button"], .kl-scene button, .kl-scene [data-explain^="pod:"]')].map(rect);
            if (controls.some(c => overlap(c, next))) out.push('Next marker covers a scene control');
          }
          const menu = rect(document.querySelector('[aria-label="Menu"]'));
          if (texts.some(t => overlap(t, menu))) out.push('menu button covers the narrative');
          if (overlap(menu, scene)) out.push('menu button covers the scene');
          return out;
        });
        expect.soft(problems, `${beat.t}`).toEqual([]);
      }
    });
  });
}
