import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('the page says what it does before any script runs, and names Flisk', async ({request}) => {
  const html = await (await request.get('/')).text();
  expect(html).toMatch(/<title>[^<]*Flisk/);
  expect(html).toContain('<a href="/resize-photos/">');
  expect(html).toContain('<meta property="og:image" content="https://studio.flisk.si/og.png">');
});

test('the build has a not-found page that leads back, and the site is told to use it', async ({request}) => {
  expect(await (await request.get('/404.html')).text()).toContain('<a href="/">');
  expect(readFileSync('wrangler.toml', 'utf8')).toContain('not_found_handling = "404-page"');
});
