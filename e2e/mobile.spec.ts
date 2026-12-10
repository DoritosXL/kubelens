import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const notice = (page: Page) => page.getByRole('heading', { name: 'Kubelens is made for a computer screen.' });

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('shows the notice instead of the app, with no way into the app', async ({ app, page }) => {
    await page.goto('/');
    await expect(notice(page)).toBeVisible();
    await expect(page.locator('.kl-root')).toHaveCount(0);
    await expect(page.getByRole('button')).toHaveCount(0);
    const fits = await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth);
    expect(fits, 'nothing scrolls sideways').toBe(true);
    await app.wait(300);
  });
});

test.describe('touch tablet', () => {
  test.use({ viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true });

  test('a wide touch screen still gets the notice', async ({ page }) => {
    await page.goto('/');
    await expect(notice(page)).toBeVisible();
  });
});

test.describe('desktop', () => {
  test('a desktop never sees the notice', async ({ app, page }) => {
    await app.open();
    await expect(notice(page)).toHaveCount(0);
  });

  test('a window narrower than 1000px shows the notice; widening brings the app back where it was', async ({ app, page }) => {
    await app.jumpTo('A Service');
    await page.setViewportSize({ width: 999, height: 800 });
    await expect(notice(page)).toBeVisible();
    await expect(page.getByText('at least 1000 pixels wide')).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(notice(page)).toHaveCount(0);
    await expect(app.kicker).toHaveText('A Service');
  });
});
