import {test, expect} from '@playwright/test';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';
import {give, process, setSize} from './helpers.js';

test('resizes and downloads photos that round to less than one pixel on the short side', async ({page}) => {
  await page.route(/flisk\.(si|sh)\//, (route) => route.abort());
  await page.goto('/');
  await give(page, [
    {name: 'wide.png', w: 3000, h: 1, draw: 'transparent'},
    {name: 'tall.png', w: 1, h: 3000, draw: 'transparent'},
  ]);
  await setSize(page, 'Thumbnail 500');
  await process(page);
  const downloadButton = page.getByRole('button', {name: /Download photos\.zip/});
  await expect(downloadButton).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const zip = await JSZip.loadAsync(await readFile(await download.path()));

  for (const [name, dimensions] of [['wide.jpg', [500, 1]], ['tall.jpg', [1, 500]]]) {
    const image = await zip.file(name).async('base64');
    const size = await page.evaluate(async (base64) => {
      const img = new Image();
      img.src = 'data:image/jpeg;base64,' + base64;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, image);
    expect(size).toEqual(dimensions);
  }
});
