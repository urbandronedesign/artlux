// Starts the processes that receive live pictures, and those that send ours to other programs (feeds.worker.ts), when somebody needs one, and lets them end when nobody does. When one dies, the window asks again (renderer/feeds.ts).
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type { MessagePortMain, UtilityProcess } from 'electron';
import { MAC } from './os.ts';
import { MOST } from '../preload/feeds.ts';
import type { From, Senders } from '../preload/feeds.ts';

const HUNG_MS = 15_000, ASK_MS = 8000;
/** `send-…`: out, to other programs. */
type Role = From | 'names' | `send-${From}`;
/** How it goes with one that is sent. `why`: it does not go out. */
export interface Sent { by: From; /** Null: all of them, their process has ended. */ name: string | null; why: string | null; /** Pictures so far. */ n: number }
/** `fake`: a test. NDI is then what that file does, or nothing: the real one would speak on the network. `most`: how wide its pictures are at most. */
export function createFeeds(fake: { ndi: string | null } | null, most = MOST, sent?: (s: Sent) => void) {
  const all = new Map<Role, { p: UtilityProcess; heard: number }>(), asked = new Map<number, (s: Senders) => void>();
  let n = 0, stopped = false;
  // Packaged, the addons lie beside the app.
  const native = (dir: string, file: string) => (app.isPackaged ? join(process.resourcesPath, 'feeds', file) : join(__dirname, '../../../native', dir, file));
  const start = (role: Role): UtilityProcess => {
    const had = all.get(role);
    if (had) return had.p;
    const p = utilityProcess.fork(join(__dirname, 'feeds.js'), [JSON.stringify({ role, native: { ndi: native(MAC ? 'ndi/macos' : 'ndi', 'ndi.node'), spout: native('spout-preview', 'spout-preview.node') }, fake, most })], { serviceName: `ArtLux Interactive live pictures (${role})`, stdio: 'inherit' }), mine = { p, heard: Date.now() };
    all.set(role, mine);
    p.on('message', (m: { n?: number; is?: Senders; sent?: Sent }) => { mine.heard = Date.now(); if (m.sent && all.get(role) === mine) sent?.(m.sent); if (m.n !== undefined && m.is) { asked.get(m.n)?.(m.is); asked.delete(m.n); } });
    p.on('exit', code => { if (all.get(role) === mine) { all.delete(role); if (role === 'send-ndi' || role === 'send-spout') sent?.({ by: role === 'send-ndi' ? 'ndi' : 'spout', name: null, why: null, n: 0 }); } if (code && !stopped) console.error(`[feeds] ${role} ended: ${code}`); });
    return p;
  };
  // A driver that hangs would keep its senders, and the window would wait for ever.
  const watch = setInterval(() => { for (const [role, x] of all) if (Date.now() - x.heard > HUNG_MS) { console.error(`[feeds] ${role} does not answer`); all.delete(role); x.p.kill(); } }, 3000);
  return {
    port(from: Role, port: MessagePortMain) { if (stopped) port.close(); else start(from).postMessage(null, [port]); },
    senders: (from: From) => new Promise<Senders>(res => {
      const k = ++n, late = setTimeout(() => { asked.delete(k); res({ names: [], why: 'The list of the senders does not come.' }); }, ASK_MS);
      asked.set(k, s => { clearTimeout(late); res(s); });
      start('names').postMessage({ names: from, n: k });
    }),
    /** Nothing is sent any more, and nobody finds the names: at once, not when the process has nothing to do. */
    unsend() { for (const by of ['send-ndi', 'send-spout'] as const) { const x = all.get(by); if (x) { all.delete(by); /* It takes its names back itself: Spout would keep them in the lists of the others. */ x.p.postMessage({ end: true }); setTimeout(() => x.p.kill(), 1000).unref(); } } },
    /** For the tests. */
    pids: () => Object.fromEntries([...all].map(([k, x]) => [k, x.p.pid])),
    stop() { stopped = true; clearInterval(watch); for (const x of all.values()) x.p.kill(); all.clear(); },
  };
}
