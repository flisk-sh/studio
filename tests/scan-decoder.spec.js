import {test, expect} from '@playwright/test';
import {task} from './helpers.js';

// One page filled by a black 64 x 64 JBIG2 image, the way many scanners write pages.
function jbig2Pdf() {
  const u32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const segment = (n, type, data) => [...u32(n), type, 0, 1, ...u32(data.length), ...data];
  // MMR: the first line is one black run of 64, and every later line repeats it.
  const bits = '001' + '00110101' + '0000001111' + '0000110111' + '11'.repeat(63);
  const mmr = bits.match(/.{1,8}/g).map((b) => parseInt(b.padEnd(8, '0'), 2));
  const image = Buffer.from([
    ...segment(0, 48, [...u32(64), ...u32(64), ...u32(0), ...u32(0), 0, 0, 0]),
    ...segment(1, 38, [...u32(64), ...u32(64), ...u32(0), ...u32(0), 0, 1, ...mmr]),
  ]);
  const draw = 'q 200 0 0 200 0 0 cm /Im0 Do Q';
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>',
    `<</Type/XObject/Subtype/Image/Width 64/Height 64/ColorSpace/DeviceGray/BitsPerComponent 1/Filter/JBIG2Decode/Length ${image.length}>>stream\n${image.toString('latin1')}\nendstream`,
    `<</Length ${draw.length}>>stream\n${draw}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const offset = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return offset; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

test('a scanned page stored as JBIG2 is drawn, not left blank', async ({page}) => {
  await page.route(/flisk\.(si|sh)\//, (r) => r.abort());
  await page.goto('/');
  await task(page, 'Shrink PDFs');
  await page.locator('input[type=file]').setInputFiles({name: 'scan.pdf', mimeType: 'application/pdf', buffer: jbig2Pdf()});
  const thumb = page.locator('.picked-thumb img');
  await expect(thumb).toBeVisible();
  const red = await thumb.evaluate(async (im) => {
    await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    return g.getImageData(c.width / 2, c.height / 2, 1, 1).data[0];
  });
  expect(red).toBeLessThan(60);
});
