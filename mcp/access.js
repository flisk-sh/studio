// Which files and folders the tools may touch.
import {realpath, readlink} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {basename, delimiter, dirname, join, parse, relative, resolve, sep} from 'node:path';

// The paths come from a model, which a web page or a document can talk into asking for any file. So the tools only
// touch the home folder, the temp folders, the folder the server was started in and those in FLISK_STUDIO_DIRS, and
// inside them nothing hidden (keys, tokens and shell settings live in dot files).
const realOrSame = (dir) => { try { return realpathSync(dir); } catch { return dir; } };
const ROOTS = [...new Set([homedir(), tmpdir(), '/tmp', process.cwd(), ...(process.env.FLISK_STUDIO_DIRS || '').split(delimiter)]
  .filter(Boolean)
  .map((dir) => resolve(dir))
  .filter((dir) => dir !== parse(dir).root) // a server started in / must not open the whole disk
  .flatMap((dir) => [dir, realOrSame(dir)]))];
const hidden = (root, path) => relative(root, path).split(sep).some((part) => part.startsWith('.'));

// Where a path really leads, following links, also a link to a file that does not exist yet.
async function realTarget(path) {
  try { return await realpath(path); }
  catch (error) {
    if (error.code !== 'ENOENT' || dirname(path) === path) throw error;
    const parent = await realTarget(dirname(path));
    const link = await readlink(path).catch(() => null);
    return link === null ? join(parent, basename(path)) : realTarget(resolve(parent, link));
  }
}

// The absolute form of a path the tools may use; throws for any other.
export async function allowedPath(path) {
  const full = resolve(path);
  for (const root of ROOTS) {
    if (!(full + sep).startsWith(root + sep) || hidden(root, full)) continue;
    const target = await realTarget(full); // a link must not lead out
    if (ROOTS.some((r) => (target + sep).startsWith(r + sep) && !hidden(r, target))) return full;
  }
  throw new Error(`${full} is outside the folders Flisk Studio may use, or hidden. Move the file, or add its folder to FLISK_STUDIO_DIRS.`);
}
