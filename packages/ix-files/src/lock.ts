// One writer at a time in a folder, whichever program it is: the app and Claude may work on the same project.
import { randomUUID } from 'node:crypto';
import { link, open, readFile, rename, stat, unlink, utimes } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';

export const LOCK = '.artlux-lock';
const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code, wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** The writer shows that it lives, and one that does not for so long is dead. Watched from here, so the clocks of two PCs may differ. */
const BEAT = 1000, DEAD = 6000;
/** Longer than a lock can be left, so the reason is always a writer that lives. One limit for all the waits of a call: `end`. */
export const patience = () => performance.now() + 20_000;
export const BUSY = 'another program is writing this project. Try again in a moment';

interface Seen { text: string; beat: number; dead: boolean }
/** null: there is none. `dead`: its program has ended, on this PC. */
async function look(file: string): Promise<Seen | null> {
  try {
    const { mtimeMs: beat } = await stat(file), text = await readFile(file, 'utf8');
    let dead = false;
    try {
      const { pid, host } = JSON.parse(text) as { pid: number; host: string };
      if (host === hostname() && Number.isInteger(pid) && pid > 0) try { process.kill(pid, 0); } catch (e) { dead = code(e) === 'ESRCH'; }
    } catch { /* half written: only the time can tell */ }
    return { text, beat, dead };
  } catch (e) { if (code(e) === 'ENOENT' || code(e) === 'ENOTDIR') return null; throw e; }
}
/** For who reads: a lock that cannot be read is one. Windows says EPERM while it comes or goes, and that is just when the files change. */
const seen = (dir: string): Promise<Seen | 'hidden' | null> => look(join(dir, LOCK)).catch(() => 'hidden' as const);
/** Locks that did not move for so long: who comes next need not wait again. */
const still = new Set<string>();
/** Tells of the same lock, each time it is asked, whether its writer is dead. */
function watcher() {
  let seen = '', since = 0;
  return (l: { text: string; beat: number; dead: boolean }) => {
    const now = `${l.beat} ${l.text}`;
    if (now !== seen) { seen = now; since = performance.now(); }
    if (performance.now() - since > DEAD) still.add(now);
    return l.dead || still.has(now);
  };
}
/** For who reads: until nobody writes. A lock that was left stays where it is, the folder may be write-protected. */
export async function quiet(dir: string, end: number): Promise<void> {
  const dead = watcher();
  for (;;) { const l = await seen(dir); if (!l || (l !== 'hidden' && dead(l))) return; if (performance.now() > end) throw new Error(BUSY); await wait(25); }
}

/** Now, by a program that lives as far as one can see at once. */
export const locked = async (dir: string): Promise<boolean> => { const l = await seen(dir); return l === 'hidden' || (l !== null && !l.dead && !still.has(`${l.beat} ${l.text}`)); };

export interface Held { /** False: this program was stopped for so long that another one took the folder. */ mine: () => Promise<boolean>; free: () => Promise<void> }
export async function lock(dir: string, end: number): Promise<Held> {
  const file = join(dir, LOCK), me = JSON.stringify({ pid: process.pid, host: hostname(), id: randomUUID() }), dead = watcher();
  // More than once: one who takes a dead lock may hold ours for a moment, by mistake, and puts it back.
  const mine = async () => { for (let n = 0; n < 4; n++) { if ((await readFile(file, 'utf8').catch(() => null)) === me) return true; await wait(20); } return false; };
  let denied = 0;
  /** Two may find the same dead lock, and the slower one must not remove the new lock of the faster: a rename takes only one, and then one sees which. */
  const take = async (dead: string) => {
    const mark = `${file}.${randomUUID()}`;
    if ((await readFile(file, 'utf8').catch(() => null)) !== dead) return;
    try { await rename(file, mark); } catch { return; }
    if ((await readFile(mark, 'utf8').catch(() => null)) !== dead) await link(mark, file).catch(() => {});
    await unlink(mark).catch(() => {});
  };
  for (;;) {
    try {
      const f = await open(file, 'wx');
      try { await f.writeFile(me); } catch (e) { await f.close(); await unlink(file).catch(() => {}); throw e; }
      await f.close();
      break;
    } catch (e) {
      // Windows says EPERM for a moment while the lock of the one before goes away, and always when nobody may write here.
      if (code(e) === 'EPERM' || code(e) === 'EACCES' || code(e) === 'EBUSY') { if (++denied > 60) throw e; await wait(25); continue; }
      if (code(e) !== 'EEXIST') throw e;
    }
    const l = await look(file).catch(() => null);
    if (l && dead(l)) await take(l.text);
    else if (performance.now() > end) throw new Error(BUSY);
    await wait(15 + Math.random() * 20);
  }
  const beat = setInterval(() => { const now = new Date(); void utimes(file, now, now).catch(() => {}); }, BEAT);
  beat.unref();
  return { mine, async free() { clearInterval(beat); for (let n = 0; n < 8 && await mine(); n++) { try { await unlink(file); return; } catch { await wait(25 * 2 ** n); } } } };
}
