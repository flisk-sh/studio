import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, parse} from 'node:path';
import {allowedPath} from '../access.js';

test('allows files and not yet existing folders in temp, and keeps the path as given', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await writeFile(join(dir, 'a.txt'), 'a');
  await symlink(join(dir, 'a.txt'), join(dir, 'link.txt'));
  for (const path of [dir, join(dir, 'a.txt'), join(dir, 'link.txt'), join(dir, 'new', 'folder')]) assert.equal(await allowedPath(path), path);
});

test('refuses the disk root, hidden names and links that lead out', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await symlink(parse(dir).root, join(dir, 'root'));
  await symlink(join(dir, '.hidden'), join(dir, 'to-hidden'));
  for (const path of [parse(dir).root, join(dir, '.ssh', 'key'), join(dir, 'root', 'etc', 'hosts'), join(dir, 'to-hidden')]) {
    await assert.rejects(allowedPath(path), /may use/, path);
  }
});
