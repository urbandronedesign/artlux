// The files of another project that comes into this one. What is equal is kept once, what only has the same name gets a new one, and nothing here is ever written over. No link is followed, on either side.
import { randomUUID } from 'node:crypto';
import { constants, copyFile, link, lstat, mkdir, open, readdir, rename, rm, statfs } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';

const PIECE = 1 << 20, MOST = 4000, code = (e: unknown) => (e as NodeJS.ErrnoException)?.code;
const kind = (p: string) => lstat(p).catch(e => { if (['ENOENT', 'ENOTDIR'].includes(code(e) ?? '')) return null; throw e; });
/** The parts of `assets/sea.mp4`. Null: a project may say any text, and this one leads somewhere else. */
const wayOf = (file: string): string[] | null => { const w = file.split('/'); return w[0] === 'assets' && w.length > 1 && w.every(s => s !== '' && !/^\.{1,2}$|[\\:*?"<>|\0-\x1f]|[. ]$/.test(s)) && w[1]!.toLowerCase() !== '.references' ? w : null; };
/** Where it lies in the folder of a project, by its own name there. Null: nothing, a link, or something odd. */
async function find(root: string, way: string[]): Promise<{ path: string; folder: boolean } | null> {
  let at = root;
  for (const [i, w] of way.entries()) {
    // For Windows `Sea` and `sea` are one, and a project goes from one PC to another.
    const n = await kind(join(at, w)) ? w : (await readdir(at).catch(() => [] as string[])).find(x => x.toLowerCase() === w.toLowerCase()); if (n === undefined) return null;
    at = join(at, n); const s = await kind(at); if (!s) return null;
    if (i < way.length - 1 ? !s.isDirectory() : !s.isDirectory() && !s.isFile()) return null;
    if (i === way.length - 1) return { path: at, folder: s.isDirectory() };
  }
  return null;
}
/** What lies in a folder (a 3D scene is one), with the sizes. A link in it is an error: half a scene would be no scene. */
async function inside(dir: string, at = '', out: { to: string; size: number }[] = []): Promise<{ to: string; size: number }[]> {
  for (const e of (await readdir(join(dir, at), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const to = at ? `${at}/${e.name}` : e.name;
    if (out.length > MOST) throw new Error(`"${basename(dir)}" holds more than ${MOST} files`);
    if (e.isDirectory()) await inside(dir, to, out); else if (e.isFile()) out.push({ to, size: (await lstat(join(dir, to))).size }); else throw new Error(`"${e.name}" in "${basename(dir)}" is a link to another place`);
  }
  return out;
}
async function equal(a: string, b: string): Promise<boolean> {
  const x = await open(a, 'r');
  try {
    const y = await open(b, 'r');
    try {
      if ((await x.stat()).size !== (await y.stat()).size) return false;
      const p = Buffer.allocUnsafe(PIECE), q = Buffer.allocUnsafe(PIECE);
      for (let at = 0; ;) { const n = (await x.read(p, 0, PIECE, at)).bytesRead, m = (await y.read(q, 0, PIECE, at)).bytesRead; if (n !== m || p.compare(q, 0, n, 0, n) !== 0) return false; if (!n) return true; at += n; }
    } finally { await y.close(); }
  } finally { await x.close(); }
}
type Found = { path: string; folder: boolean };
async function alike(a: Found, b: Found): Promise<boolean> {
  if (a.folder !== b.folder) return false; if (!a.folder) return equal(a.path, b.path);
  const l = await inside(a.path), m = await inside(b.path).catch(() => null);
  if (!m || JSON.stringify(l) !== JSON.stringify(m)) return false;
  for (const f of l) if (!await equal(join(a.path, ...f.to.split('/')), join(b.path, ...f.to.split('/')))) return false;
  return true;
}

/** The projects that lie in the same folder as this one, by the names of their folders. */
export async function projectsBeside(root: string): Promise<string[]> {
  const up = dirname(root), me = basename(root).toLowerCase(), l = up === root ? [] : (await readdir(up, { withFileTypes: true })).filter(e => e.isDirectory() && e.name.toLowerCase() !== me && !e.name.startsWith('.')).slice(0, 2000), out: string[] = [];
  for (const e of l) if ((await kind(join(up, e.name, 'project.json')))?.isFile()) out.push(e.name);
  return out.sort();
}
/** `names`: what each file of the project at `from` is called here: the same name if it is free or holds the same, else another one. `missing`: not there, or behind a link. */
export async function namesFor(from: string, root: string, files: readonly string[], /** Names that something else will have soon. */ taken: (file: string) => boolean = () => false): Promise<{ names: Record<string, string>; missing: string[] }> {
  const names: Record<string, string> = {}, missing: string[] = [], given = new Map<string, string>();
  for (const file of [...new Set(files)].filter(f => /^assets\//.test(f)).sort()) {
    const way = wayOf(file), is = way && await find(from, way); if (!is) { missing.push(file); continue; }
    // A light one says in its name what it was made from: "gull (512).glb" beside another gull would be taken for that one.
    const dir = way.slice(0, -1).join('/'), name = way.at(-1)!, end = is.folder ? '' : extname(name), stem = end ? name.slice(0, -end.length) : name, light = /^(.*\S)( \(\d+[^()]*\))$/.exec(stem), first = light ? light[1]! : stem, tail = light ? light[2]! : '';
    for (let n = 1; ; n++) {
      const to = `${dir}/${first}${n === 1 ? '' : `-${n}`}${tail}${end}`, low = to.toLowerCase(), mine = given.get(low); if (mine !== undefined && mine.toLowerCase() !== file.toLowerCase() || taken(to)) continue;
      const there = await find(root, to.split('/'));
      if (there ? !await alike(is, there) : (await kind(join(root, ...to.split('/')))) !== null) continue;
      if (!there && light) { const a = await find(root, `${dir}/${first}${n === 1 ? '' : `-${n}`}${end}`.split('/')), b = a && await find(from, `${dir}/${first}${end}`.split('/')); if (a && !(b && await alike(a, b))) continue; }
      names[file] = to; given.set(low, file); break;
    }
  }
  return { names, missing };
}
/** Copies them, by the names of `namesFor`. All of them, or an error that says which one not: then what was copied for this is taken away again. Gives what is new here. */
export async function copyFrom(from: string, root: string, names: Readonly<Record<string, string>>): Promise<string[]> {
  const todo: { from: Found; to: string; way: string[] }[] = []; let size = 0;
  for (const [a, b] of Object.entries(names)) {
    const x = wayOf(a), y = wayOf(b), is = x && await find(from, x); if (!y || !is) throw new Error(`"${a}" is not there any more`);
    const there = await find(root, y); if (there) { if (await alike(is, there)) continue; throw new Error(`"${b}" is another file here since`); }
    size += is.folder ? (await inside(is.path)).reduce((n, f) => n + f.size, 0) : (await lstat(is.path)).size; todo.push({ from: is, to: b, way: y });
  }
  const room = await statfs(root).then(s => s.bavail * s.bsize, () => Infinity); if (room < size + 1e6) throw new Error(`the disk of the project is too full: ${Math.ceil(size / 1e6)} MB are needed`);
  const done: string[] = [], half = join(root, `.artlux-bring-${randomUUID()}.tmp`);
  try {
    for (const t of todo) {
      let dir = root; for (const w of t.way.slice(0, -1)) { dir = join(dir, w); await mkdir(dir).catch(e => { if (code(e) !== 'EEXIST') throw e; }); if (!(await lstat(dir)).isDirectory()) throw new Error(`"${w}" in the folder of the project is not a real folder`); }
      const to = join(dir, t.way.at(-1)!);
      if (t.from.folder) { await mkdir(half); for (const f of await inside(t.from.path)) { const way = f.to.split('/'); await mkdir(join(half, ...way.slice(0, -1)), { recursive: true }); await copyFile(join(t.from.path, ...way), join(half, ...way), constants.COPYFILE_EXCL); } } else await copyFile(t.from.path, half, constants.COPYFILE_EXCL);
      if (await kind(to)) throw new Error(`"${t.to}" is another file here since`);
      // A second name of the file: a rename would write over what came in this moment. A stick knows no second names.
      if (t.from.folder) await rename(half, to); else await link(half, to).catch(e => { if (code(e) === 'EEXIST') throw new Error(`"${t.to}" is another file here since`); return copyFile(half, to, constants.COPYFILE_EXCL); });
      done.push(t.to); await rm(half, { recursive: true, force: true });
    }
    return done;
  } catch (e) { for (const f of done) await rm(join(root, ...f.split('/')), { recursive: true, force: true }).catch(() => {}); throw e; } finally { await rm(half, { recursive: true, force: true }).catch(() => {}); }
}
