// Starts the processes that receive live pictures (feeds.worker.ts) when somebody looks at one, and lets them end when nobody does. When one dies, the window asks again (renderer/feeds.ts).
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type { MessagePortMain, UtilityProcess } from 'electron';
import { MAC } from './os.ts';
import { MOST } from '../preload/feeds.ts';
import type { From, Senders } from '../preload/feeds.ts';

const HUNG_MS = 15_000, ASK_MS = 8000;
/** `fake`: a test. NDI is then what that file does, or nothing: the real one would speak on the network. `most`: how wide its pictures are at most. */
export function createFeeds(fake: { ndi: string | null } | null, most = MOST) {
  const all = new Map<From | 'names', { p: UtilityProcess; heard: number }>(), asked = new Map<number, (s: Senders) => void>();
  let n = 0, stopped = false;
  // Packaged, the addons lie beside the app.
  const native = (dir: string, file: string) => (app.isPackaged ? join(process.resourcesPath, 'feeds', file) : join(__dirname, '../../../native', dir, file));
  const start = (role: From | 'names'): UtilityProcess => {
    const had = all.get(role);
    if (had) return had.p;
    const p = utilityProcess.fork(join(__dirname, 'feeds.js'), [JSON.stringify({ role, native: { ndi: native(MAC ? 'ndi/macos' : 'ndi', 'ndi.node'), spout: native('spout-preview', 'spout-preview.node') }, fake, most })], { serviceName: `ArtLux Interactive live pictures (${role})`, stdio: 'inherit' }), mine = { p, heard: Date.now() };
    all.set(role, mine);
    p.on('message', (m: { n?: number; is?: Senders }) => { mine.heard = Date.now(); if (m.n !== undefined && m.is) { asked.get(m.n)?.(m.is); asked.delete(m.n); } });
    p.on('exit', code => { if (all.get(role) === mine) all.delete(role); if (code && !stopped) console.error(`[feeds] ${role} ended: ${code}`); });
    return p;
  };
  // A driver that hangs would keep its senders, and the window would wait for ever.
  const watch = setInterval(() => { for (const [role, x] of all) if (Date.now() - x.heard > HUNG_MS) { console.error(`[feeds] ${role} does not answer`); all.delete(role); x.p.kill(); } }, 3000);
  return {
    port(from: From, port: MessagePortMain) { if (stopped) port.close(); else start(from).postMessage(null, [port]); },
    senders: (from: From) => new Promise<Senders>(res => {
      const k = ++n, late = setTimeout(() => { asked.delete(k); res({ names: [], why: 'The list of the senders does not come.' }); }, ASK_MS);
      asked.set(k, s => { clearTimeout(late); res(s); });
      start('names').postMessage({ names: from, n: k });
    }),
    /** For the tests. */
    pids: () => Object.fromEntries([...all].map(([k, x]) => [k, x.p.pid])),
    stop() { stopped = true; clearInterval(watch); for (const x of all.values()) x.p.kill(); all.clear(); },
  };
}
