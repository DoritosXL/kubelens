import { BEATS, expect, test } from './fixtures';

test.describe('inspect', () => {
  test('hovering explains after a second, and leaving returns to the story', async ({ app, page }) => {
    await app.open();
    const node = page.locator('[data-explain="node:node-1"]');
    await node.hover({ position: { x: 20, y: 200 } });
    await app.wait(600);
    await expect(app.info).toHaveCount(0);
    await app.wait(600);
    await expect(app.info).toContainText('Node');
    await expect(app.info).toContainText('node-1 · on · 0 of 4 slots used');
    await expect(app.info).toContainText('Click to pin');
    await page.mouse.move(2, 2);
    await app.wait(300);
    await expect(app.info).toHaveCount(0);
    await expect(app.kicker).toHaveText(BEATS[0].t);
  });

  test('clicking pins an explanation until Esc or a click on empty space', async ({ app, page }) => {
    await app.jumpTo('A Deployment');
    await page.keyboard.press('Escape');
    await app.wait(3000); // let the Deployment's pods start
    await page.locator('[data-explain="cp:sched"]').click();
    await expect(app.info).toContainText('Scheduler');
    await expect(app.info).not.toContainText('Click to pin');
    await page.mouse.move(2, 2);
    await app.wait(1500);
    await expect(app.info).toContainText('Scheduler');

    await page.keyboard.press('Escape');
    await expect(app.info).toHaveCount(0);

    await page.locator('[data-explain="deployment"]').click({ position: { x: 10, y: 10 } });
    await expect(app.info).toContainText('wants 3 · has 3 running');
    await page.locator('.kl-stage').click({ position: { x: 5, y: 5 } });
    await expect(app.info).toHaveCount(0);
  });

  test('actions stay usable while something is pinned', async ({ app, page }) => {
    await app.jumpTo('Into a pod');
    await page.keyboard.press('Escape');
    await page.locator('[data-explain="cluster"]').click({ position: { x: 8, y: 30 } });
    await expect(app.info).toContainText('Cluster');
    await page.getByRole('button', { name: 'Run a pod' }).click();
    await app.wait(3000);
    await expect(app.pods('products', 'Running')).toHaveCount(1);
    await expect(app.info).toContainText('Cluster');
  });

  test('a pinned pod that disappears returns the panel to the story', async ({ app, page }) => {
    await app.jumpTo('Pods are fragile');
    await page.keyboard.press('Escape');
    await app.pods().first().click({ position: { x: 10, y: 30 } });
    await expect(app.info).toContainText('No owner: if it dies, it stays dead.');
    await page.getByRole('button', { name: 'Delete a pod' }).click();
    await app.wait(2000);
    await expect(app.info).toHaveCount(0);
    await expect(app.after).toBeVisible();
  });

  test('using a control does not trigger an explanation until the pointer moves', async ({ app, page }) => {
    await app.jumpTo('A computer fails');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Power node-2' }).click();
    await app.wait(3000);
    await expect(app.info).toHaveCount(0);
    await expect(app.after).toBeVisible();
    const box = (await page.getByRole('button', { name: 'Power node-2' }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2 + 10, box.y - 60);
    await app.wait(1500);
    await expect(app.info).toBeVisible();
  });
});

test.describe('navigation', () => {
  test('→ only advances once the beat is complete, ← goes back', async ({ app, page }) => {
    await app.open();
    await page.keyboard.press('ArrowRight');
    await app.wait(900);
    await expect(app.kicker).toHaveText(BEATS[0].t);
    await app.waitForNext();
    await page.keyboard.press('ArrowRight');
    await app.wait(900);
    await expect(app.kicker).toHaveText(BEATS[1].t);
    await page.keyboard.press('ArrowLeft');
    await app.wait(300);
    await expect(app.kicker).toHaveText(BEATS[0].t);
  });

  test('double-clicking Next advances a single beat', async ({ app }) => {
    await app.open();
    await app.waitForNext();
    await app.next.dblclick();
    await app.wait(1500);
    await expect(app.kicker).toHaveText(BEATS[1].t);
  });

  test('action beats wait for the action', async ({ app, page }) => {
    await app.jumpTo('Into a pod');
    await page.keyboard.press('Escape');
    await app.wait(10_000);
    await expect(app.next).toHaveCount(0);
    await page.getByRole('button', { name: 'Run a pod' }).click();
    await app.waitForNext();
  });
});

test.describe('menu', () => {
  test('lists the story by chapter and only lets you jump one beat past what you have seen', async ({ app, page }) => {
    await app.open();
    await app.openMenu();
    const items = page.locator('.kl-story-item');
    await expect(items).toHaveCount(BEATS.length);
    for (const ch of ['The basics', ...BEATS.filter(b => b.ch).map(b => b.ch!)]) await expect(page.locator('.stk-card').getByText(ch, { exact: true })).toBeVisible();

    await items.nth(5).click({ force: true });
    await expect(app.kicker).toHaveText(BEATS[0].t);
    await items.nth(1).click();
    await expect(app.kicker).toHaveText(BEATS[1].t);
    await expect(page.locator('.stk-card')).toHaveCount(0);
  });

  test('closes with Esc, the button, or a click outside', async ({ app, page }) => {
    await app.open();
    await app.openMenu();
    await page.keyboard.press('Escape');
    await expect(page.locator('.stk-card')).toHaveCount(0);
    await app.openMenu();
    await app.menuButton.click();
    await expect(page.locator('.stk-card')).toHaveCount(0);
    await app.openMenu();
    await page.locator('.kl-stage').click({ position: { x: 5, y: 5 } });
    await expect(page.locator('.stk-card')).toHaveCount(0);
  });

  test('Esc three times or the Konami code unlocks every beat', async ({ app, page }) => {
    await app.open();
    await app.unlockAll();
    await page.locator('.kl-story-item').last().click();
    await expect(app.kicker).toHaveText(BEATS[BEATS.length - 1].t);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await app.wait(600);
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'])
      await page.keyboard.press(key);
    await expect(page.locator('.stk-card')).toBeVisible();
    await page.locator('.kl-story-item').nth(20).click();
    await expect(app.kicker).toHaveText(BEATS[20].t);
  });

  test('simulation speed changes how fast pods start', async ({ app, page }) => {
    for (const [speed, runningAfter1500] of [['Fast', 1], ['Slow', 0]] as const) {
      await app.jumpTo('Into a pod');
      await app.openMenu();
      await page.getByRole('tab', { name: speed }).click();
      await expect(page.getByRole('tab', { name: speed })).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Run a pod' }).click();
      await app.wait(1500);
      await expect(app.pods('products', 'Running')).toHaveCount(runningAfter1500);
    }
  });

  test('Start over returns to the first beat but keeps what you have seen', async ({ app, page }) => {
    await app.jumpTo('A Service');
    await app.openMenu();
    await page.locator('.stk-card').getByRole('button', { name: 'Start over' }).click();
    await expect(app.kicker).toHaveText(BEATS[0].t);
    await expect(app.nodes()).toHaveCount(1);
    await app.openMenu();
    await page.locator('.kl-story-item').filter({ hasText: 'A Service' }).click();
    await expect(app.kicker).toHaveText('A Service');
  });
});

test.describe('progress', () => {
  test('a reload resumes at the same beat with the same speed', async ({ app, page }) => {
    await app.jumpTo('The front door');
    await app.openMenu();
    await page.getByRole('tab', { name: 'Fast' }).click();
    await page.reload();
    await app.wait(600);
    await expect(app.kicker).toHaveText('The front door');
    await app.openMenu();
    await expect(page.getByRole('tab', { name: 'Fast' })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('keyboard', () => {
  test('scene controls and the Next marker work from the keyboard', async ({ app, page }) => {
    await app.jumpTo('A computer fails');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Power node-3' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-explain="node:node-3"]')).toContainText('off');
    await app.waitForNext();
    await app.next.focus();
    await page.keyboard.press(' ');
    await app.wait(900);
    await expect(app.kicker).toHaveText(BEATS[BEATS.findIndex(b => b.id === 'node-fails') + 1].t);
  });

  test('power buttons are not focusable before the beat that uses them', async ({ app, page }) => {
    await app.open();
    await expect(page.getByRole('button', { name: 'Power node-1' })).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('button', { name: 'Power node-1' })).toHaveAttribute('aria-disabled', 'true');
  });
});

test.describe('extra goals', () => {
  test('scaling products to zero completes a goal, and it stays done after a reload', async ({ app, page }) => {
    await app.jumpTo('Many moving parts');
    const goal = page.locator('[data-goal="critical"]');
    await expect(goal).toHaveAttribute('data-done', 'false');
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Fewer products copies' }).click();
    await expect(page.getByTestId('copies-products')).toHaveText('0');
    await app.until(async () => (await goal.getAttribute('data-done')) === 'true', 10_000, 'the goal');
    await expect(page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'error');
    await expect(page.getByTestId('goals')).toContainText('1 of 3');

    await page.reload();
    await app.wait(600);
    await expect(page.locator('[data-goal="critical"]')).toHaveAttribute('data-done', 'true');
  });
});

test.describe('the end', () => {
  test('“Try it” jumps back to a chapter’s extra goals', async ({ app, page }) => {
    await app.jumpTo('That’s the course');
    await page.getByTestId('recap').getByRole('button', { name: 'Try it' }).first().click();
    await app.wait(600);
    await expect(app.kicker).toHaveText('Many moving parts');
    await expect(page.getByTestId('goals')).toBeVisible();
  });

  test('the playground switches the mesh and its rules', async ({ app, page }) => {
    await app.jumpTo('Playground');
    const pg = page.getByTestId('playground');
    await expect(page.locator('.kl-ztunnel').first()).toBeVisible();

    // Sidecars: every app pod restarts with an envoy, and the waypoint rule needs ambient.
    await pg.getByRole('tab', { name: 'Sidecars' }).click();
    await app.until(async () => (await page.locator('.kl-envoy').count()) === 9, 30_000, 'sidecars everywhere');
    await expect(page.locator('.kl-ztunnel')).toHaveCount(0);
    await expect(pg.getByRole('button', { name: 'Waypoint' })).toBeDisabled();

    // Off: the sidecars go again, and rules that need a mesh can't be switched on.
    await pg.getByRole('tab', { name: 'Off' }).click();
    await app.until(async () => (await page.locator('.kl-envoy').count()) === 0, 30_000, 'no sidecars');
    await expect(pg.getByRole('button', { name: 'Strict mTLS' })).toBeDisabled();
    await expect(page.locator('[data-explain="authz"]')).toHaveCount(0);
  });
});
