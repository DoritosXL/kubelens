import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const live = (page: Page) => page.getByRole('button', { name: /^Live traffic/ });
const screen = (page: Page) => page.locator('.kl-visitors__screen');

/** Cluster centre relative to the stage centre, and the cluster's size. */
const layout = (page: Page) =>
  page.evaluate(() => {
    const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const stage = box('.kl-stage');
    const cluster = box('[data-explain="cluster"]');
    return {
      offset: (cluster.left + cluster.right) / 2 - (stage.left + stage.right) / 2,
      size: `${Math.round(cluster.width)}x${Math.round(cluster.height)}`,
    };
  });

/** CSS transitions run on real time, not the test clock. */
const settle = (page: Page) => page.waitForTimeout(900);

test('the live switch sits on the cluster frame, starts live, and explains itself', async ({ app, page }) => {
  await app.jumpTo('A Deployment');
  await expect(live(page)).toHaveCount(0);
  await app.jumpTo('A Service');
  await expect(page.locator('[data-explain="cluster"]').getByRole('button', { name: /^Live traffic/ })).toBeVisible();
  await expect(live(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(live(page)).toHaveText('');
  await live(page).hover();
  await app.wait(1300);
  await expect(app.info).toContainText('Live traffic');
});

test('live: visitors right of the cluster, requests move as dots', async ({ app, page }) => {
  await app.jumpTo('Failure, unnoticed');
  const visitors = (await screen(page).boundingBox())!;
  const cluster = (await page.locator('[data-explain="cluster"]').boundingBox())!;
  expect(visitors.x).toBeGreaterThan(cluster.x + cluster.width);
  expect((await layout(page)).offset, 'cluster left of centre, making room').toBeLessThan(-10);
  await app.until(async () => (await app.dots('visit').count()) > 0, 5000, 'visitor requests');
});

test('pausing slides the cluster to the centre without resizing it, and is remembered', async ({ app, page }) => {
  await app.jumpTo('Failure, unnoticed');
  await app.until(async () => (await app.dots().count()) > 0, 5000, 'requests');
  const before = await layout(page);
  await expect(page.locator('.kl-track')).toHaveCSS('transition-property', /transform/);

  await live(page).click();
  await page.mouse.move(2, 2);
  await settle(page);
  await expect(live(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(live(page), 'the light stays, to switch back').toBeVisible();
  await expect(screen(page)).toBeHidden();
  await app.wait(2000);
  await expect(app.dots()).toHaveCount(0);
  await expect(page.locator('.kl-traffic'), 'traffic lines back after the slide').toHaveCSS('opacity', '1');
  const after = await layout(page);
  expect(after.size, 'same size: no re-zoom').toBe(before.size);
  expect(Math.abs(after.offset), 'cluster centred').toBeLessThan(2);

  await page.reload();
  await expect(app.kicker).toHaveText('Failure, unnoticed');
  await settle(page);
  await expect(live(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(screen(page)).toBeHidden();

  await live(page).click();
  await settle(page);
  await expect(screen(page)).toBeVisible();
  expect((await layout(page)).offset).toBeCloseTo(before.offset, 0);
  await app.until(async () => (await app.dots('visit').count()) > 0, 5000, 'visitor requests');
});

test('paused, the mesh has no moving requests either', async ({ app, page }) => {
  await app.jumpTo('No sidecar, no entry');
  await live(page).click();
  await app.wait(3000);
  await expect(app.dots()).toHaveCount(0);
});
