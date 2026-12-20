// The work behind the MCP tools. Everything runs on this computer; nothing is sent anywhere.
import {readFile, writeFile, mkdir, access, stat, realpath, readlink} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {basename, delimiter, dirname, extname, join, parse, relative, resolve, sep} from 'node:path';
import sharp from 'sharp';
import {PDFDocument, StandardFonts, rgb, degrees} from 'pdf-lib';

const exists = (p) => access(p).then(() => true, () => false);
const esc = (t) => t.replace(/[<>&"']/g, (c) => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'}[c]));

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
async function allowedPath(path) {
  const full = resolve(path);
  for (const root of ROOTS) {
    if (!(full + sep).startsWith(root + sep) || hidden(root, full)) continue;
    const target = await realTarget(full); // a link must not lead out
    if (ROOTS.some((r) => (target + sep).startsWith(r + sep) && !hidden(r, target))) return full;
  }
  throw new Error(`${full} is outside the folders Flisk Studio may use, or hidden. Move the file, or add its folder to FLISK_STUDIO_DIRS.`);
}

// Compare file identities so another path to an input is protected too.
async function fileIdentity(path) {
  const {dev, ino} = await stat(path, {bigint: true});
  return `${dev}:${ino}`;
}

async function isInput(path, inputs) {
  if (!inputs) return false;
  try { return inputs.has(await fileIdentity(path)); }
  catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

// Never overwrite a file unless asked, and skip any protected input even then.
export async function safeOut(dir, name, overwrite, inputs) {
  const folder = await allowedPath(dir);
  await mkdir(folder, {recursive: true});
  const file = basename(name), ext = extname(file), stem = basename(file, ext); let n = join(folder, file), k = 1;
  while (overwrite ? await isInput(n, inputs) : await exists(n)) n = join(folder, `${stem}-${++k}${ext}`);
  return allowedPath(n); // the file itself may be a link
}

/**
 * @param {string} text
 * @param {number} px
 * @param {{width: number, height: number}} [bounds]
 */
async function textPng(text, px, bounds) {
  const w = Math.ceil(text.length * px * 0.7) + 16, h = Math.ceil(px * 1.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="8" y="${px * 1.1}" font-family="sans-serif" font-weight="700" font-size="${px}" fill="#808080">${esc(text)}</text></svg>`;
  const image = sharp(Buffer.from(svg));
  if (bounds && (w > bounds.width || h > bounds.height)) {
    image.resize({...bounds, fit: 'inside'});
  }
  return image.png().toBuffer();
}

export async function resizePhotos({paths, outDir, size = 1200, square = false, format = 'jpg', quality = 82, watermark = '', overwrite = false}) {
  const results = [];
  const sources = await Promise.all(paths.map(allowedPath));
  const inputs = new Set();
  if (overwrite) for (const src of sources) inputs.add(await fileIdentity(src));
  for (const src of sources) {
    const meta = await sharp(src).metadata();
    let img = sharp(src).rotate(); // honour the camera's orientation
    const [w, h] = meta.orientation && meta.orientation >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
    if (square) { const s = Math.min(w, h, size); img = img.resize(s, s, {fit: 'cover'}); }
    else img = img.resize({width: size, height: size, fit: 'inside', withoutEnlargement: true});
    if (format === 'jpg') img = img.flatten({background: '#ffffff'}); // transparent PNGs become white, not black
    const {data, info: resized} = await img.toBuffer({resolveWithObject: true});
    let buf = data;
    if (watermark) {
      const {width, height} = resized;
      const mark = await textPng(watermark, Math.max(14, Math.round(width / 22)), {width, height});
      buf = await sharp(buf).composite([{input: mark, gravity: 'centre', blend: 'over'}]).toBuffer();
    }
    const out = await safeOut(outDir, basename(src, extname(src)) + (format === 'png' ? '.png' : '.jpg'), overwrite, inputs);
    const final = format === 'png' ? sharp(buf).png() : sharp(buf).jpeg({quality});
    const info = await final.toFile(out);
    results.push({input: src, output: out, width: info.width, height: info.height, bytes: info.size});
  }
  return results;
}

export async function mergePdfs({paths, out, overwrite = false}) {
  const doc = await PDFDocument.create();
  for (const p of paths) { const d = await PDFDocument.load(await readFile(await allowedPath(p)), {ignoreEncryption: true}); (await doc.copyPages(d, d.getPageIndices())).forEach((pg) => doc.addPage(pg)); }
  const target = await safeOut(resolve(out, '..'), basename(out), overwrite);
  await writeFile(target, await doc.save());
  return {output: target, pages: doc.getPageCount(), inputs: paths.length};
}

export async function watermarkPdf({path, text, out, overwrite = false}) {
  const doc = await PDFDocument.load(await readFile(await allowedPath(path)), {ignoreEncryption: true});
  const png = await doc.embedPng(await textPng(text, 120)); // drawn as an image so any language works
  for (const p of doc.getPages()) {
    const {width, height} = p.getSize(); const w = Math.min(width * 0.8, png.width), k = w / png.width;
    p.drawImage(png, {x: width * 0.12, y: height * 0.3, width: w, height: png.height * k, opacity: 0.25, rotate: degrees(35)});
  }
  const target = await safeOut(resolve(out, '..'), basename(out), overwrite);
  await writeFile(target, await doc.save());
  return {output: target, pages: doc.getPageCount()};
}

export async function pdfInfo({path}) {
  const file = await allowedPath(path);
  const bytes = await readFile(file); const d = await PDFDocument.load(bytes, {ignoreEncryption: true});
  return {path: file, pages: d.getPageCount(), bytes: bytes.length, title: d.getTitle() || null, author: d.getAuthor() || null};
}
