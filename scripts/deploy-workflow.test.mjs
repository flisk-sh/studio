import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const yml = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

test('the deploy goes through the shared deploy-worker workflow at main, so its fixes arrive with nothing to re-pin', () =>
  assert.match(yml, /uses: flisk-sh\/\.github\/\.github\/workflows\/deploy-worker\.yml@main$/m));
test('the site is built and the script tests run before the deploy', () => {
  assert.match(yml, /build: bun run build/);
  assert.match(yml, /test: node --test scripts\/\*\.test\.mjs/);
});
test('studio has no database for the shared workflow to touch', () => assert.match(yml, /database: false/));
