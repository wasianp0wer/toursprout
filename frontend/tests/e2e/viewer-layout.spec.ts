import { expect, test } from '@playwright/test';
import { stubMapillary, stubTiles } from './fixtures';

/**
 * The stop panel scrolls inside its grid area; it never runs past it. When it
 * did, a long stop pushed the panel under the attribution bar, which then cut
 * across the panel's images and buttons, and the page grew taller than the
 * window. The first Fairfax stop with an image selected is long enough to
 * overflow at 1280x720.
 */
test('a long stop scrolls inside the panel instead of running under the footer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await stubMapillary(page);
  await stubTiles(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Old Town Fairfax/ }).click();
  await page.waitForURL(/\/edit/);
  await page.goto('/view');
  await expect(page.locator('[data-ready]')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-overlay-item]', { hasText: 'from the Library of Congress' }).click();
  await expect(page.locator('.overlay-detail img')).toBeVisible();

  const footerTop = (await page.locator('.attribution').boundingBox())!.y;
  const panel = (await page.locator('app-stop-panel').boundingBox())!;
  expect(panel.y + panel.height).toBeLessThanOrEqual(footerTop + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(720);
});
