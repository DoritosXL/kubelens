import { BEATS, expect, test, type App } from './fixtures';

/**
 * What to do on each beat and what must be true afterwards. Every beat must be
 * listed, so a new beat can't be added without saying how it's verified.
 */
const STEPS: Record<string, { act?: (app: App) => Promise<void>; check?: (app: App) => Promise<void> }> = {
  node: {
    check: async ({ page, nodes }) => {
      await expect(nodes()).toHaveCount(1);
      await expect(page.getByText('Rest your pointer on anything')).toBeVisible();
    },
  },
  cluster: {
    check: async ({ page, nodes }) => {
      await expect(nodes()).toHaveCount(3);
      await expect(page.locator('.kl-notch')).toHaveText('cluster');
      await expect(page.getByText('Rest your pointer on anything')).toHaveCount(0);
    },
  },
  'control-plane': {
    check: async ({ page }) => {
      for (const c of ['API server', 'etcd', 'Scheduler', 'Controller']) await expect(page.locator(`[data-explain^="cp:"]`, { hasText: c })).toBeVisible();
    },
  },
  app: { check: async ({ page }) => expect(page.locator('[data-explain="container"]')).toHaveText('products') },
  pod: {
    act: async ({ page }) => page.getByRole('button', { name: 'Run a pod' }).click(),
    check: async app => {
      await expect(app.pods('products', 'Running')).toHaveCount(1);
      await expect(app.pods().first()).toContainText('pod');
    },
  },
  fragile: {
    act: async ({ page }) => page.getByRole('button', { name: 'Delete a pod' }).click(),
    check: async app => {
      await app.wait(2000);
      await expect(app.pods()).toHaveCount(0);
    },
  },
  deployment: {
    check: async ({ page, pods }) => {
      await expect(pods('products', 'Running')).toHaveCount(3);
      await expect(page.locator('[data-explain="deployment"]')).toContainText('3 of 3 running');
    },
  },
  break: {
    act: async ({ page }) => page.getByRole('button', { name: 'Delete pod' }).first().click(),
    check: async app => {
      await app.until(async () => (await app.pods('products', 'Running').count()) === 3, 10_000, '3 running pods');
    },
  },
  scale: {
    act: async ({ page }) => {
      for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'More copies' }).click();
    },
    check: async app => {
      // 13 copies, 12 slots: one waits, and the after line says the computers are full.
      await expect(app.after).toContainText('The computers are full');
      await expect(app.page.locator('[data-explain^="pending:"]')).toHaveCount(1);
      await app.page.getByText('+ add a computer').click();
      await app.until(async () => (await app.pods('products', 'Running').count()) === 13, 10_000, '13 running pods');
      await expect(app.nodes()).toHaveCount(4);
    },
  },
  'node-fails': {
    act: async ({ page }) => page.getByRole('button', { name: 'Power node-1' }).click(),
    check: async app => {
      await expect(app.page.locator('[data-explain="node:node-1"]')).toContainText('off');
      await expect(app.page.locator('[data-explain="node:node-1"] [data-explain^="pod:"]')).toHaveCount(0);
      await expect(app.pods(undefined, 'Unknown')).toHaveCount(0);
      // 13 copies from the last beat but only 12 slots left: one waits, and the copy says so.
      await expect(app.page.locator('[data-explain^="pending:"]')).toHaveCount(1);
      await expect(app.after).toContainText('the other computers are full');
    },
  },
  foundation: {},
  moving: {
    act: async ({ page }) => {
      await expect(page.locator('[data-explain^="pod:"]').first()).toContainText(/10\.244\.\d+\.\d+/);
      await page.getByRole('button', { name: 'Delete a pod' }).click();
    },
    check: async app => {
      await app.until(async () => (await app.pods('products', 'Running').count()) === 3, 10_000, 'replacement');
    },
  },
  service: {
    check: async ({ page }) => {
      await expect(page.locator('[data-explain="service"]')).toContainText('products · 10.96.0.12');
      await expect(page.locator('[data-explain="visitor"]')).toBeVisible();
    },
  },
  visitors: {
    act: async ({ page }) => page.getByRole('button', { name: 'Add an Ingress' }).click(),
    check: async app => {
      await expect(app.page.locator('[data-explain="ingress"]')).toBeVisible();
      await app.until(async () => (await app.dots('visit').count()) > 0, 5000, 'visitor requests');
    },
  },
  unnoticed: {
    act: async ({ page }) => page.getByRole('button', { name: 'Delete a pod' }).click(),
    check: async app => {
      await app.until(async () => (await app.pods('products', 'Running').count()) === 3, 10_000, 'replacement');
    },
  },
  yaml: {
    act: async ({ page }) => {
      await expect(page.getByText('in sync')).toBeVisible();
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await expect(page.getByText('not applied')).toBeVisible();
      await page.getByRole('button', { name: 'kubectl apply -f shop.yaml' }).click();
    },
    check: async app => {
      await expect(app.page.getByText('in sync')).toBeVisible();
      await app.until(async () => (await app.pods('products', 'Running').count()) === 4, 10_000, '4 running pods');
    },
  },
  hpa: {
    act: async ({ page }) => page.getByRole('tab', { name: 'Rush' }).click(),
    check: async app => {
      await expect(app.page.locator('[data-explain="deployment"]')).toContainText('8');
      await app.until(async () => (await app.pods('products', 'Running').count()) === 8, 15_000, '8 running pods');
    },
  },
  router: {
    check: async app => {
      await app.until(async () => (await app.pods('router', 'Running').count()) === 2, 10_000, 'router pods');
      await expect(app.page.locator('[data-explain="service:router"]')).toContainText('router · 10.96.0.31');
    },
  },
  'by-name': {
    check: async app => {
      // Each visit that lands on the router makes it call products.
      await app.until(async () => (await app.dots('plain').count()) > 0, 5000, 'calls to products');
    },
  },
  reviews: {
    act: async ({ page }) => page.getByRole('button', { name: 'Deploy reviews' }).click(),
    check: async app => {
      await expect(app.pods('reviews', 'Running')).toHaveCount(2);
      await expect(app.page.locator('[data-explain="service:reviews"]')).toBeVisible();
      await expect(app.page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'ok');
      await expect(app.page.locator('.kl-page__reviews')).toBeVisible();
    },
  },
  cascade: {
    act: async ({ page }) => page.getByRole('button', { name: 'Scale reviews to 0' }).click(),
    check: async app => {
      await expect(app.pods('reviews')).toHaveCount(0);
      await expect(app.page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'error');
      await app.until(async () => (await app.dots('blocked').count()) > 0, 5000, 'calls to reviews going nowhere');
    },
  },
  degrade: {
    act: async ({ page }) => page.getByRole('button', { name: 'Make reviews optional' }).click(),
    check: async ({ page }) => {
      await expect(page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'partial');
    },
  },
  requests: {
    act: async ({ page }) => page.getByRole('button', { name: 'kubectl apply -f reviews.yaml' }).click(),
    check: async app => {
      await expect(app.page.getByTestId('wait-why')).toContainText('not enough CPU');
      await expect(app.pods('reviews', 'Running')).toHaveCount(2); // the old ones keep serving
      await expect(app.page.locator('.kl-meter')).not.toHaveCount(0);
    },
  },
  'right-size': {
    act: async ({ page }) => {
      for (let i = 0; i < 20; i++) await page.getByRole('button', { name: 'Less CPU' }).click();
      for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'More memory' }).click();
      await expect(page.getByTestId('yaml-cpu')).toHaveText('500m');
      await expect(page.getByTestId('yaml-mem')).toHaveText('512Mi');
      await page.getByRole('button', { name: 'kubectl apply -f reviews.yaml' }).click();
    },
    check: async app => {
      await expect(app.page.getByTestId('wait-why')).toHaveCount(0);
      await expect(app.pods('reviews', 'Running')).toHaveCount(2);
    },
  },
  limits: {
    act: async ({ page }) => {
      for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Raise the limit' }).click();
      await expect(page.getByTestId('yaml-limit')).toHaveText('256Mi');
      await page.getByRole('button', { name: 'kubectl apply -f reviews.yaml' }).click();
    },
    check: async app => {
      await expect(app.page.locator('[data-app="reviews"] .kl-tag--warn').first()).toBeVisible();
    },
  },
  warmup: {
    act: async ({ page }) => page.getByRole('button', { name: 'kubectl rollout restart' }).click(),
    check: async app => {
      await expect(app.pods('reviews', 'Running')).toHaveCount(2);
    },
  },
  readiness: {
    act: async ({ page }) => {
      await page.getByRole('button', { name: 'add', exact: true }).click();
      await expect(page.getByTestId('yaml-probe')).toHaveText('{ httpGet: /ready }');
      await page.getByRole('button', { name: 'kubectl apply -f reviews.yaml' }).click();
    },
    check: async app => {
      await expect(app.pods('reviews', 'Running')).toHaveCount(2);
    },
  },
  sized: {
    check: async ({ page }) => {
      await expect(page.getByTestId('reviews-yaml')).toBeVisible();
      await expect(page.getByTestId('goals')).toContainText('0 of 3');
    },
  },
  'mesh-ready': {
    check: async app => {
      await app.until(async () => (await app.pods('reviews', 'Running').count()) === 2, 10_000, 'reviews back');
      await expect(app.page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'ok');
    },
  },
  plain: {
    check: async app => {
      await app.until(async () => (await app.dots('plain').count()) > 0, 5000, 'plain calls');
    },
  },
  istio: {
    act: async ({ page }) => page.getByRole('button', { name: 'istioctl install' }).click(),
    check: async ({ page }) => expect(page.locator('[data-explain="cp:istiod"]')).toBeVisible(),
  },
  sidecar: {
    act: async ({ page }) => page.getByRole('button', { name: 'Enable sidecars' }).click(),
    check: async ({ page }) => {
      const owned = page.locator(['products', 'reviews', 'router'].map(a => `[data-explain^="pod:"][data-app="${a}"]`).join(', '));
      await expect(owned).toHaveCount(7);
      await expect(page.locator('.kl-envoy')).toHaveCount(7);
    },
  },
  proxies: {
    check: async app => {
      await app.until(async () => (await app.dots('mtls').count()) > 0, 5000, 'mTLS calls');
    },
  },
  strict: {
    act: async app => {
      await expect(app.pods('curl')).toHaveCount(1);
      await app.page.getByRole('button', { name: 'Require mTLS' }).click();
    },
    check: async app => {
      await app.until(async () => (await app.dots('blocked').count()) > 0, 5000, 'blocked calls');
    },
  },
  price: {},
  ambient: {
    act: async app => {
      await expect(app.pods('curl')).toHaveCount(0);
      await app.page.getByRole('button', { name: 'Switch to ambient' }).click();
    },
    check: async ({ page, nodes }) => {
      // One ztunnel per computer, whatever the playthrough added.
      await expect(page.locator('.kl-ztunnel')).toHaveCount(await nodes().count());
      await expect(page.locator('.kl-envoy')).toHaveCount(0);
    },
  },
  ztunnel: {
    check: async app => {
      await app.until(async () => (await app.dots('mtls').count()) > 0, 5000, 'mTLS calls via ztunnel');
    },
  },
  waypoint: {
    act: async ({ page }) => page.getByRole('button', { name: 'Add a waypoint for products' }).click(),
    check: async app => {
      await expect(app.pods('waypoint', 'Running')).toHaveCount(1);
      await expect(app.pods('waypoint').locator('.kl-envoy')).toHaveCount(0);
    },
  },
  compare: {
    act: async ({ page }) => {
      await expect(page.getByTestId('compare')).toBeVisible();
      await page.getByRole('button', { name: 'More copies' }).click();
    },
    check: async app => {
      const card = app.page.getByTestId('compare');
      await app.until(async () => (await app.pods('products', 'Running').count()) === 4, 10_000, '4 products pods');
      // Sidecars: 4 products + 2 reviews + 2 router. Ambient: one ztunnel per computer + 1 waypoint.
      const computers = await app.nodes().count();
      await expect(card).toContainText('8');
      await expect(card).toContainText(String(computers + 1));
      await expect(card).toContainText(`${computers} ztunnel + 1 waypoint`);
    },
  },
  choose: {
    check: async ({ page }) => {
      await expect(page.getByTestId('compare')).toBeVisible();
    },
  },
  release: {
    act: async ({ page }) => page.getByRole('button', { name: 'Ship products 1.5' }).click(),
    check: async ({ page }) => {
      await expect(page.locator('[data-app="products"] [data-tag="1.5"]')).toHaveCount(4);
      await expect(page.locator('[data-app="products"] [data-tag="1.4"]')).toHaveCount(0);
      await expect(page.getByTestId('deploy-status')).toHaveText('4 of 4 running · 1.5');
    },
  },
  rollout: {
    act: async ({ page }) => {
      await expect(page.locator('[data-explain="rollout"]')).toContainText('Rollout');
      await page.getByRole('button', { name: 'Ship 1.6 as a canary' }).click();
    },
    check: async ({ page }) => {
      await expect(page.locator('.kl-tag--canary')).toHaveCount(1);
      await expect(page.getByTestId('deploy-status')).toHaveText('canary: 1 of 4 on 1.6 · paused');
    },
  },
  decide: {
    act: async app => {
      await app.until(async () => (await app.page.locator('.kl-tag--canary').count()) === 1, 10_000, 'the canary pod');
      await app.page.getByRole('button', { name: 'Promote' }).click();
    },
    check: async app => {
      await app.until(async () => (await app.page.locator('[data-app="products"] [data-tag="1.6"]').count()) === 4, 30_000, 'all pods on 1.6');
      await app.until(() => app.after.isVisible(), 10_000, 'the after line');
      await expect(app.after).toHaveText(/Every pod runs 1.6/);
    },
  },
  empty: {
    check: async ({ page }) => {
      await expect(page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'loading');
    },
  },
  ssr: {
    act: async ({ page }) => page.getByRole('button', { name: 'Deploy the frontend' }).click(),
    check: async app => {
      await expect(app.pods('frontend', 'Running')).toHaveCount(2);
      await expect(app.page.locator('[data-explain="service:frontend"]')).toBeVisible();
      await expect(app.page.locator('.kl-visitors__screen')).toHaveAttribute('data-page', 'ok');
    },
  },
  authz: {
    act: async app => {
      await expect(app.pods('curl')).toHaveCount(1);
      await app.page.getByRole('button', { name: 'Allow only the frontend' }).click();
    },
    check: async app => {
      await expect(app.page.locator('[data-explain="authz"]')).toHaveText('frontend only');
      await app.until(async () => (await app.dots('blocked').count()) > 0, 5000, 'refused calls from the test pod');
    },
  },
  'start-simple': {
    check: async ({ page }) => {
      await expect(page.getByTestId('goals')).toContainText('0 of 2');
    },
  },
  'the-end': {
    check: async ({ page }) => {
      const recap = page.getByTestId('recap');
      await expect(recap.locator('li')).toHaveCount(8);
      await expect(page.getByTestId('goals-total')).toHaveText('0 of 8');
      await expect(recap.getByRole('button', { name: 'Try it' })).toHaveCount(3);
    },
  },
  playground: {
    check: async ({ page }) => {
      await expect(page.getByTestId('playground')).toBeVisible();
      await expect(page.locator('.kl-next')).toHaveCount(0);
    },
  },
};

test('every beat has a verification step', () => {
  expect(Object.keys(STEPS).sort()).toEqual(BEATS.map(b => b.id).sort());
});

test('plays the whole story start to finish', async ({ app }) => {
  test.setTimeout(240_000);
  await app.open();

  for (let i = 0; i < BEATS.length; i++) {
    const beat = BEATS[i];
    const step = STEPS[beat.id];
    await test.step(`${i + 1}. ${beat.t}`, async () => {
      await expect(app.kicker).toHaveText(beat.t);
      await expect(app.narration).toHaveText(beat.n);

      if (beat.act) {
        // Nothing to advance to until the action is done.
        await app.wait(5000);
        await expect(app.next).toHaveCount(0);
        await step.act!(app);
      }

      if (beat.end) {
        await step.check?.(app);
        await app.page.getByRole('button', { name: 'Start over' }).click();
        await app.wait(600);
        await expect(app.kicker).toHaveText(BEATS[0].t);
        await expect(app.nodes()).toHaveCount(1);
        return;
      }

      // The Next marker means the beat is complete and the cluster has settled.
      await app.waitForNext();
      await step.check?.(app);
      if (beat.after && beat.id !== 'node-fails') await expect(app.after).toHaveText(beat.after);
      const nextBeat = BEATS[i + 1];
      await expect(app.next).toContainText(nextBeat.ch ? `New chapter: ${nextBeat.ch}` : nextBeat.t);
      await app.advance();
    });
  }
});
