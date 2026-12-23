import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';

// Flisk Sans is the typeface of every page kind: the app shell (index.html) and the four static landing pages.
const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const pages = ['index.html', ...['merge-pdfs', 'resize-photos', 'shrink-pdf', 'watermark-pdf'].map((d) => `public/${d}/index.html`)];

for (const p of pages) {
  test(`${p} loads the Flisk Sans stylesheet before its styles and names the font first`, () => {
    const html = read(p);
    assert.ok(html.includes(LINK));
    assert.ok(html.indexOf(LINK) < html.indexOf('<style'));
    assert.match(html, /font(-family)?:[^;}]*"Flisk Sans",/);
    assert.doesNotMatch(html, /font:[^;}]*\d+px\/[\d.]+ system-ui/);
    assert.doesNotMatch(html, /googleapis|gstatic|Figtree|Inter|Mona Sans/);
    assert.match(html, /h1, ?h2, ?h3 ?\{[^}]*font-weight: ?450;[^}]*letter-spacing: ?-0?\.016em/);
  });
}
for (const p of pages.slice(1)) {
  test(`${p} says GitHub receives the visitor's IP address`, () => assert.match(read(p), /GitHub receives your IP address/));
}
test('the README privacy section says it too', () => assert.match(read('README.md'), /GitHub receives the visitor's IP address/));
test('the theme loads no Figtree files and its tokens name Flisk Sans', () => {
  assert.doesNotMatch(read('src/astryx-themes.js'), /fonts\.css/);
  const css = read('src/demos.css');
  assert.match(css, /--font-family-body:"Flisk Sans"/);
  assert.match(css, /--text-heading-1-weight:450/);
  assert.match(css, /h1,h2,h3,h4,h5,h6\{letter-spacing:-\.016em\}/);
});
test('a Content-Security-Policy, if one is added, allows the stylesheet and the font host and no Google fonts', () => {
  for (const p of ['public/_headers', ...pages].filter((f) => existsSync(new URL(`../${f}`, import.meta.url)))) {
    const m = read(p).match(/Content-Security-Policy[:"=]\s*"?([^\n"]*)/i);
    if (!m) continue;
    assert.match(m[1], /style-src[^;]*https:\/\/flisk\.si/);
    assert.match(m[1], /font-src[^;]*https:\/\/raw\.githubusercontent\.com/);
    assert.doesNotMatch(m[1], /googleapis|gstatic/);
  }
});
