import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { BEATS } from '../src/story/beats';

export { expect, BEATS };

/**
 * Every test runs on Playwright's fake clock, so the 300 ms simulation tick,
 * hover delays and beat timers only move when the test says so. Any console
 * error or uncaught exception fails the test.
 */
const T0 = new Date('2026-01-01T09:00:00Z').getTime();

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });
    // Installed clocks keep running in real time; pause it so time only moves
    // when a test advances it, whatever the machine's load.
    await page.clock.install({ time: T0 });
    await page.clock.pauseAt(T0 + 1000);
    const app = new App(page);
    await use(app);
    expect(errors, 'no console errors or uncaught exceptions').toEqual([]);
  },
});

export class App {
  constructor(readonly page: Page) {}

  async open(path = '/') {
    await this.page.goto(path);
    await expect(this.page.locator('.kl-root')).toBeVisible();
    await this.wait(600);
  }

  /** Advance fake time in simulation-sized steps so each tick renders. */
  async wait(ms: number) {
    for (let t = 0; t < ms; t += 300) await this.page.clock.runFor(Math.min(300, ms - t));
  }

  /** Advance time until `check` passes, failing after `max` ms of fake time. */
  async until(check: () => Promise<boolean>, max = 30_000, label = 'condition') {
    for (let t = 0; t <= max; t += 300) {
      if (await check()) return;
      await this.page.clock.runFor(300);
    }
    throw new Error(`Timed out after ${max} ms of simulated time waiting for ${label}`);
  }

  get kicker() {
    return this.page.getByTestId('kicker');
  }
  get narration() {
    return this.page.getByTestId('narration');
  }
  get after() {
    return this.page.getByTestId('after');
  }
  get info() {
    return this.page.getByTestId('info');
  }
  get next() {
    return this.page.locator('.kl-next');
  }
  get menuButton() {
    return this.page.getByRole('button', { name: 'Menu' });
  }

  // Arrow properties so steps can destructure them.
  pods = (app?: string, phase?: string): Locator => {
    let sel = '[data-explain^="pod:"]';
    if (app) sel += `[data-app="${app}"]`;
    if (phase) sel += `[data-phase="${phase}"]`;
    return this.page.locator(sel);
  };
  nodes = () => this.page.locator('[data-explain^="node:"]');
  dots = (kind?: string) => this.page.locator(kind ? `.kl-dot[data-kind="${kind}"]` : '.kl-dot');

  async waitForNext() {
    await this.until(() => this.next.isVisible(), 30_000, 'the Next marker');
  }

  /** Click Next and let the travel transition finish. */
  async advance() {
    await this.waitForNext();
    await this.next.click();
    await this.wait(900);
  }

  async openMenu() {
    if (!(await this.page.locator('.stk-card').isVisible())) await this.menuButton.click();
    await expect(this.page.locator('.stk-card')).toBeVisible();
  }

  /** Esc ×3: unlock every beat (opens the menu). */
  async unlockAll() {
    for (let i = 0; i < 3; i++) await this.page.keyboard.press('Escape');
    await expect(this.page.locator('.stk-card')).toBeVisible();
  }

  /** Jump to a beat by title through the menu (unlocking first). */
  async jumpTo(title: string) {
    if (this.page.url() === 'about:blank') await this.open();
    await this.unlockAll();
    // Park the pointer over the narrative and pick the beat with the keyboard,
    // so the pointer never rests on the scene and triggers an explanation.
    await this.page.mouse.move(2, 2);
    await this.page
      .locator('.kl-story-item')
      .filter({ has: this.page.getByText(title, { exact: true }) })
      .focus();
    await this.page.keyboard.press('Enter');
    await expect(this.kicker).toHaveText(title);
    await this.wait(600);
  }
}
