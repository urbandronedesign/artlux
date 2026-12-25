// Which films and pictures a project has. Names only: what is in a film is nobody's business here. No link is followed, so nothing outside of the folder is ever seen.
import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_LISTED = 5000, MAX_DEEP = 40;

/** The files of `assets/`, as `assets/sea.mp4`. `more`: there are others, too many to list. */
export async function listAssets(root: string): Promise<{ files: string[]; more: boolean }> {
  const files: string[] = [], top = await lstat(join(root, 'assets')).catch(() => null);
  let more = false;
  if (top && !top.isDirectory()) throw new Error('"assets" leads outside the project folder, or is not a folder');
  const walk = async (dir: string, deep: number): Promise<void> => {
    for (const e of (await readdir(join(root, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (files.length >= MAX_LISTED) { more = true; return; }
      if (e.isFile()) files.push(`${dir}/${e.name}`); else if (e.isDirectory()) { if (deep < MAX_DEEP) await walk(`${dir}/${e.name}`, deep + 1); else more = true; }
    }
  };
  if (top) await walk('assets', 0);
  return { files, more };
}

/** Is this file of the project there? `file` is a text of the project, so it may say anything. */
export async function hasFile(root: string, file: string): Promise<boolean> {
  const way = file.replace(/\\/g, '/').split('/').filter(s => s !== '' && s !== '.');
  if (!way.length || way.some(s => s === '..' || s.includes(':'))) return false;
  const at = (n: number) => lstat(join(root, ...way.slice(0, n))).catch(() => null);
  for (let n = 1; n < way.length; n++) if (!(await at(n))?.isDirectory()) return false;
  const last = await at(way.length);
  if (last?.isFile()) return true;
  if (!last?.isDirectory()) return false;
  way.push('scene.json');   // the file of a SceneFile is a folder
  return (await at(way.length))?.isFile() === true;
}
