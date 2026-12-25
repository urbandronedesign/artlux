// The window must never stand there empty. Whatever stops its page before the first picture, it is loaded again, and after three times somebody is asked. What can happen:
//   the page is not found, or its script fails, hangs, or never gets an answer   → no `shown` in time
//   its process dies before the first picture, again and again                  → `render-process-gone`
//   the page stands, but the graphics card was lost and nothing is painted      → `look`: the picture of the window is one colour
import { powerMonitor } from 'electron';
import type { BrowserWindow, NativeImage } from 'electron';
import { blank } from './blank.ts';

export type Sick = 'silent' | 'dead' | 'missing';
export interface Wake { /** The page is being loaded. */ loading(): void; /** Its first picture is made. */ shown(): void; /** True: this one loads it again, or asks. */ failed(what: Sick, why: string): void; /** The card was lost, or the PC slept: is there still something to see? */ look(): void; readonly up: boolean; stop(): void }
const TRIES = 3, PATIENCE = 15_000, HURT = 2500, LOOK_MS = [1500, 5000];

export function createWake(w: BrowserWindow, o: { load: () => void; /** Three times in a row. True: try again. */ ask: (why: string) => Promise<boolean>; /** Takes longer: Vite builds it at the first look. */ dev: boolean; hidden: boolean }): Wake {
  let tries = 0, up = false, over = false, asking = false, timer: ReturnType<typeof setTimeout> | undefined, bad = 0, checking = false;
  const looks = new Set<ReturnType<typeof setTimeout>>();
  const wait = (ms: number, why: string) => { clearTimeout(timer); timer = setTimeout(() => failed('silent', why), ms); };
  const failed = (what: Sick, why: string) => {
    if (over || asking) return;
    clearTimeout(timer); up = false;
    console.error(`[window] shows nothing (${what}): ${why}`);
    if (++tries < TRIES) { again(what); return; }
    asking = true;
    void o.ask(why).then(yes => { asking = false; if (yes && !over && !w.isDestroyed()) { tries = 0; again(what); } });
  };
  /** One that hangs would never hear of a new address: its process is ended, and `render-process-gone` loads the page. */
  const again = (what: Sick) => { if (what === 'silent' && !w.webContents.isCrashed()) { ending = true; w.webContents.forcefullyCrashRenderer(); } else setTimeout(() => { if (!over && !w.isDestroyed()) o.load(); }, what === 'missing' ? 1000 : 50); };
  let ending = false;
  // A fault in the console before the first picture: it will hardly come any more.
  // After a crash Electron itself reports one in the empty page before ours: that one means nothing, and it killed pages that were only slow to come.
  w.webContents.on('console-message', e => { if (e.frame?.url && !up && !over && !asking && timer && e.level === 'error') wait(HURT, e.message.slice(0, 300)); });
  w.webContents.on('preload-error', (_e, _path, e) => { console.error('[window] preload', e); });
  const check = async () => {
    if (over || checking || !up || w.isDestroyed() || (!o.hidden && (!w.isVisible() || w.isMinimized()))) return;
    checking = true;
    try {
      const p: NativeImage | null = await Promise.race([w.webContents.capturePage(), new Promise<null>(r => setTimeout(() => r(null), 4000))]).catch(() => null);
      if (!p || p.isEmpty() || over || !up || w.isDestroyed()) return;
      if (blank(p.toBitmap()) !== true) { bad = 0; return; }
      console.error(`[window] is empty (${++bad})`);
      // First the cheap way: the page is asked for its picture again. When that does not help, it is loaded again, and the work comes back from the recovery.
      if (bad === 1) { w.webContents.invalidate(); later(1000); } else { bad = 0; failed('silent', 'The window stayed empty.'); }
    } finally { checking = false; }
  };
  const later = (ms: number) => { const t = setTimeout(() => { looks.delete(t); void check(); }, ms); looks.add(t); };
  const look = () => { for (const ms of LOOK_MS) later(ms); };
  powerMonitor.on('resume', look); powerMonitor.on('unlock-screen', look);
  return {
    loading() { up = false; ending = false; if (!asking) wait(o.dev ? PATIENCE * 6 : PATIENCE, 'Its page does not say that it is there.'); },
    shown() { clearTimeout(timer); timer = undefined; if (asking) return; up = true; tries = 0; look(); },
    failed(what, why) { if (ending) { ending = false; if (!over) o.load(); } else if (what === 'dead' && up) { up = false; o.load(); } else failed(what, why); },
    look, get up() { return up; },
    stop() { over = true; clearTimeout(timer); for (const t of looks) clearTimeout(t); powerMonitor.off('resume', look); powerMonitor.off('unlock-screen', look); },
  };
}
