// Which films and pictures a project has. Names only: what is in a film is nobody's business here. No link is followed, so nothing outside of the folder is ever seen.
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_LISTED = 5000, MAX_DEEP = 40;
/** The sketches that somebody builds from. No content, so they are in no list of it (`isReference` of ix-contracts says the same of a name). */
const SKETCHES = 'assets/.references', DRAWN = /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i, MAX_SKETCHES = 100;
const isSketch = (way: string[]) => way[0]?.toLowerCase() === 'assets' && way[1]?.toLowerCase().replace(/[. ]+$/, '') === '.references';

/** The files of `assets/`, as `assets/sea.mp4`. `more`: there are others, too many to list. */
export async function listAssets(root: string): Promise<{ files: string[]; more: boolean }> {
  const files: string[] = [], top = await lstat(join(root, 'assets')).catch(() => null);
  let more = false;
  if (top && !top.isDirectory()) throw new Error('"assets" leads outside the project folder, or is not a folder');
  const walk = async (dir: string, deep: number): Promise<void> => {
    for (const e of (await readdir(join(root, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (files.length >= MAX_LISTED) { more = true; return; }
      if (e.isFile()) files.push(`${dir}/${e.name}`); else if (e.isDirectory() && !isSketch([...dir.split('/'), e.name])) { if (deep < MAX_DEEP) await walk(`${dir}/${e.name}`, deep + 1); else more = true; }
    }
  };
  if (top) await walk('assets', 0);
  return { files, more };
}

/** Pictures that lie there now, brought by the app or by hand. No folder in it is looked into, and no link followed. */
export async function listReferences(root: string): Promise<{ file: string; size: number }[]> {
  const dirs = await Promise.all(['assets', SKETCHES].map(d => lstat(join(root, ...d.split('/'))).catch(() => null)));
  if (!dirs.every(d => d?.isDirectory())) return [];
  const all = (await readdir(join(root, ...SKETCHES.split('/')), { withFileTypes: true })).filter(e => e.isFile() && DRAWN.test(e.name)).slice(0, MAX_SKETCHES);
  return (await Promise.all(all.map(async e => ({ file: `${SKETCHES}/${e.name}`, size: (await lstat(join(root, ...SKETCHES.split('/'), e.name)).catch(() => null))?.size ?? 0 })))).sort((a, b) => (a.file < b.file ? -1 : 1));
}

/** A small file of the project, whole. Null: it is not there, no file, or larger than `most`. */
export async function smallFile(root: string, file: string, most: number): Promise<Uint8Array | null> {
  if (!(await hasFile(root, file))) return null;
  const at = join(root, ...file.replace(/\\/g, '/').split('/')), s = await lstat(at);
  return s.isFile() && s.size <= most ? readFile(at) : null;
}
/** Is this file of the project there? `file` is a text of the project, so it may say anything. */
export async function hasFile(root: string, file: string): Promise<boolean> {
  const way = file.replace(/\\/g, '/').split('/').filter(s => s !== '' && s !== '.');
  if (!way.length || way.some(s => s === '..' || s.includes(':')) || isSketch(way)) return false;
  const at = (n: number) => lstat(join(root, ...way.slice(0, n))).catch(() => null);
  for (let n = 1; n < way.length; n++) if (!(await at(n))?.isDirectory()) return false;
  const last = await at(way.length);
  if (last?.isFile()) return true;
  if (!last?.isDirectory()) return false;
  way.push('scene.json');   // the file of a SceneFile is a folder
  // And a PictureFolder names one with pictures in it.
  return (await at(way.length))?.isFile() === true || (await readdir(join(root, ...way.slice(0, -1))).catch(() => [])).some(n => /\.(png|jpe?g|webp)$/i.test(n) && !n.startsWith('.'));
}
