import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';

// pdfjs-dist moves its files between majors (4 ships .mjs only), and a missing one breaks only the production build.
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');

test('every pdfjs-dist file src/engine.js imports exists in the installed package', () => {
  const paths = [...engine.matchAll(/from '(pdfjs-dist\/[^'?]+)/g)].map((m) => m[1]);
  assert.ok(paths.length >= 2, 'engine.js imports pdfjs and its worker');
  for (const p of paths) assert.ok(existsSync(new URL(`../node_modules/${p}`, import.meta.url)), `${p} is missing`);
});
