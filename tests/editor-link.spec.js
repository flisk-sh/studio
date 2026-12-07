import {test, expect} from '@playwright/test';
import {give} from './helpers.js';

test.beforeEach(async ({page}) => { await page.route(/flisk\.(si|sh)\//, (r) => r.abort()); });
const selected = (page) => page.getByRole('tab', {selected: true});
const photo = async (page) => { await give(page, [{name: 'pic.png', w: 400, h: 300, draw: 'subject'}]); await expect(page.locator('.ed-dims')).toBeVisible(); };
// Each address, the tool it names, and something only that tool's panel shows once there is a photo.
const LINKS = [['crop', 'Crop', 'Apply crop'], ['turn', 'Rotate & flip', 'Rotate right'], ['adjust', 'Adjust', 'Reset adjustments'], ['size', 'Resize', 'Apply size'], ['text', 'Text', 'Apply text']];

test.describe('an address picks the editor tool', () => {
  for (const [id, tab, button] of LINKS) {
    test(`#editor/${id} opens ${tab} and keeps it after a photo is added`, async ({page}) => {
      await page.goto(`/?embed=1&mode=dark#editor/${id}`);
      await expect(page.locator('.task-head h2')).toHaveText('Editor');
      await expect(selected(page)).toHaveText(tab);
      await photo(page);
      await expect(selected(page)).toHaveText(tab);
      await expect(page.getByRole('button', {name: button})).toBeVisible();
    });
  }
  test('a pasted link switches the tool and keeps the photo', async ({page}) => {
    await page.goto('/#editor'); await photo(page);
    await page.evaluate(() => { location.hash = 'editor/size'; });
    await expect(selected(page)).toHaveText('Resize');
    await expect(page.locator('.ed-dims')).toContainText('400 × 300 px');
  });
  for (const hash of ['editor', 'editor/nope', 'editor/brush']) {
    test(`#${hash} starts on Remove background`, async ({page}) => {
      await page.goto('/#' + hash);
      await expect(page.locator('.task-head h2')).toHaveText('Editor');
      await expect(selected(page)).toHaveText('Remove background');
    });
  }
});
