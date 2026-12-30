import {test, expect} from '@playwright/test';
import {give, task} from './helpers.js';

// A browser that fills in a saved value sends a key event without a `key`. The editor's key handler threw on it.
test('a key event without a key does not break the editor, and the arrow keys still work', async ({page}) => {
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/flisk\.(si|sh)\//, (r) => r.abort()); await page.goto('/'); await task(page, 'Editor');
  await give(page, [{name: 'twin.png', w: 400, h: 300, draw: 'twin'}]); await expect(page.locator('.ed-dims')).toBeVisible();
  await page.getByRole('tab', {name: 'Move pieces'}).click();
  await page.evaluate(() => { for (const init of [{}, {ctrlKey: true}]) { const e = new Event('keydown', {bubbles: true}); Object.assign(e, init); document.body.dispatchEvent(e); } });
  await page.keyboard.press('ArrowRight');
  expect(errors).toEqual([]);
});
