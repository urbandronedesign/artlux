// What every copy of large files into a project or a show needs: one way to compare, to copy and to wait. For other.ts, for ix-show (folder.ts) and for the app (main/bring.ts).
import { open, readdir, rm, stat } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, sep } from 'node:path';

const PIECE = 1 << 20;
/** Whole sentences for the author. */
export class Said extends Error {}
/** The author gave up, or the project went away under it. */
export class Stopped extends Error {}
/** One file of what is copied: where it is, and its place in the copy ('' : the thing itself). */
export interface Part { from: string; to: string; size: number; at: number }
export const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code;
export const sizeInWords = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
/** The way from a folder to something in it, '' for itself; null: it is not in it. */
export const within = (dir: string, p: string) => { const r = relative(dir, p); return r === '..' || r.startsWith(`..${sep}`) || isAbsolute(r) ? null : r; };
/** An antivirus or a cloud folder may hold a file for a moment. */
export async function patiently<T>(f: () => Promise<T>, tries = 6): Promise<T> {
  for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n >= tries || !['EPERM', 'EBUSY', 'EACCES'].includes(code(e) ?? '')) throw e; await new Promise(r => setTimeout(r, 40 * 2 ** n)); }
}
/** Two files, byte by byte. `go` throws when somebody has given up. */
export async function equal(one: string, other: string, go = () => {}, read: (n: number) => void = () => {}): Promise<boolean> {
  const a = await open(one, 'r');
  try {
    const b = await open(other, 'r');
    try {
      if ((await a.stat()).size !== (await b.stat()).size) return false;
      const x = Buffer.allocUnsafe(PIECE), y = Buffer.allocUnsafe(PIECE);
      for (let at = 0; ;) { go(); const n = (await a.read(x, 0, PIECE, at)).bytesRead, m = (await b.read(y, 0, PIECE, at)).bytesRead; if (m !== n || x.compare(y, 0, n, 0, n) !== 0) return false; if (!n) return true; at += n; read(n); }
    } finally { await b.close(); }
  } finally { await a.close(); }
}
/** All of it and on the disk, or an error. Never over a file that is there. */
export async function copy(p: Part, to: string, go: () => void, wrote: (n: number) => void): Promise<void> {
  const a = await open(p.from, 'r');
  try {
    const b = await open(to, 'wx');
    try {
      const x = Buffer.allocUnsafe(PIECE);
      let at = 0;
      for (;;) {
        go();
        const n = (await a.read(x, 0, PIECE, at)).bytesRead;
        if (!n) break;
        // A disk that gets full may take only a part, without an error.
        for (let k = 0; k < n;) k += (await b.write(x, k, n - k, at + k)).bytesWritten;
        at += n; wrote(n);
      }
      const s = await a.stat();
      if (at !== p.size || s.size !== p.size || s.mtimeMs !== p.at) throw new Said(`"${basename(p.from)}" was changed while it was copied. Is another program still writing it?`);
      await b.sync();
    } finally { await b.close(); }
  } finally { await a.close(); }
}
const HALF = /^\.artlux-bring-[0-9a-f-]{36}\.tmp$/;
/** Takes away the half copies of an app that ended in the middle. One that is still written is younger than `old` ms. */
export async function sweep(root: string, old: number): Promise<void> {
  for (const n of await readdir(root).catch(() => [] as string[])) if (HALF.test(n)) { const s = await stat(join(root, n)).catch(() => null); if (s && Date.now() - s.mtimeMs > old) await rm(join(root, n), { recursive: true, force: true }).catch(() => {}); }
}
