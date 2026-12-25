// Receives live pictures for the previews, in a process of its own: a fault of a driver or of the network ends this one, and neither the app nor the visit. main/feeds.ts starts it and watches it.
// One process for NDI and one for Spout, so that looking for a sender that is off never holds up the other kind. A third one, `names`, only lists the senders: NDI listens for a second for that.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { MessagePortMain } from 'electron';
import { MAC, WIN } from './os.ts';
import { MOST } from '../preload/feeds.ts';
import type { FeedsAsk, FeedsSay, From, Senders } from '../preload/feeds.ts';

interface Small { width: number; height: number; data: Uint8Array; srcWidth: number; srcHeight: number }
interface Driver { senders(): string[]; /** null: nothing new. Throws in words. */ frame(source: string): Small | null; close(source: string): void }
/** native/ndi, as ArtLux Show uses it. */
interface Ndi { runtimeAvailable(): boolean; setRecvCap(w: number, h: number): void; listSources(): string[]; recvOpen(id: string, name: string): void; recvClose(id: string): void; recvFrameOf(id: string): Small | null }
/** native/spout-preview */
interface Spout { senders(): string[]; frame(name: string, most: number): Small | null; close(name: string): void }

const { role, native, fake } = JSON.parse(process.argv[2]!) as { role: From | 'names'; native: Record<From, string>; fake: { ndi: string | null } | null };
const load = createRequire(__filename), /** Asked twice as often as pictures are shown: one that the graphics card has not given yet is there a moment later. */ TICK_MS = 15, EACH_MS = 28, IDLE_MS = 10_000, SILENT_MS: Record<From, number> = { ndi: 5000, spout: 600 };

function ndi(): Driver | string {
  // Only on Windows the runtime comes from somebody else; on a Mac it is packed with the app.
  const no = WIN ? 'NDI is not on this PC. It comes with the free NDI Tools (ndi.video).' : MAC ? 'NDI does not start here: a part of the app is missing. Install the app again.' : 'NDI cannot be received on Linux yet.';
  // The real one announces itself on the network: a test never does that.
  if (fake && !fake.ndi) return no;
  if (!fake && !WIN && !MAC) return no;
  const sdk = process.env.NDI_SDK_DIR, dirs = !WIN ? [] : [process.env.NDI_RUNTIME_DIR_V6, process.env.NDI_RUNTIME_DIR_V5, 'C:\\Program Files\\NDI\\NDI 6 Runtime\\v6', sdk && join(sdk, 'Bin', 'x64')].filter((d): d is string => !!d && existsSync(d));
  if (dirs.length && !fake) process.env.PATH = `${dirs.join(';')};${process.env.PATH ?? ''}`;
  let n: Ndi;
  try { n = load(fake?.ndi ?? native.ndi) as Ndi; if (!n.runtimeAvailable()) return no; } catch (e) { console.error('[feeds] ndi:', e); return no; }
  n.setRecvCap(MOST, MOST);
  /** When to look for it again: a sender that is off costs a moment each time, in which the others stand still. */
  const open = new Set<string>(), next = new Map<string, { at: number; tries: number }>();
  return {
    senders: () => n.listSources(),
    frame(s) {
      if (!open.has(s)) {
        const w = next.get(s) ?? { at: 0, tries: 0 };
        if (Date.now() < w.at) return null;
        try { n.recvOpen(s, s); open.add(s); next.delete(s); } catch { next.set(s, { at: Date.now() + (w.tries < 6 ? 3000 : 10_000), tries: w.tries + 1 }); return null; }
      }
      return n.recvFrameOf(s);
    },
    close(s) { next.delete(s); if (open.delete(s)) n.recvClose(s); },
  };
}
function spout(): Driver | string {
  if (!WIN) return 'Spout exists only on Windows.';
  try { const s = load(native.spout) as Spout; return { senders: () => s.senders(), frame: n => s.frame(n, MOST), close: n => s.close(n) }; } catch (e) { console.error('[feeds] spout:', e); return 'Spout is not on this PC.'; }
}
const drivers: Partial<Record<From, Driver | string>> = {}, driver = (f: From) => (drivers[f] ??= f === 'ndi' ? ndi() : spout());

let idle: ReturnType<typeof setTimeout> | undefined;
const rest = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), IDLE_MS); };
setInterval(() => process.parentPort.postMessage({ alive: true }), 2000);

function pictures(from: From, port: MessagePortMain): () => void {
  interface One { /** Its last picture is drawn. */ free: boolean; seen: number; said: string | null }
  const all = new Map<string, One>(), say = (m: FeedsSay) => port.postMessage(m);
  const tick = () => {
    const d = driver(from), t = Date.now();
    for (const [source, x] of all) {
      const tell = (why: string | null) => { if (x.said !== (why ?? '')) { x.said = why ?? ''; say({ source, picture: null, why }); } };
      if (typeof d === 'string') { tell(d); continue; }
      if (!x.free || t - x.seen < EACH_MS) continue;
      try {
        const p = d.frame(source);
        if (p) { x.free = false; x.seen = t; x.said = null; say({ source, picture: { width: p.width, height: p.height, data: p.data, srcWidth: p.srcWidth, srcHeight: p.srcHeight }, why: null }); } else if (t - x.seen > SILENT_MS[from]) tell(null);
      } catch (e) { tell(`${source}: ${e instanceof Error ? e.message : String(e)}.`); }
    }
  };
  const h = setInterval(tick, TICK_MS);
  port.on('message', ({ data }) => {
    const m = data as FeedsAsk;
    if ('got' in m) { const x = all.get(m.got); if (x) x.free = true; return; }
    for (const s of [...all.keys()]) if (!m.want.includes(s)) { all.delete(s); const d = driver(from); if (typeof d !== 'string') d.close(s); }
    for (const s of m.want) if (!all.has(s)) all.set(s, { free: true, seen: 0, said: null });
  });
  port.start();
  return () => { clearInterval(h); const d = drivers[from]; if (d && typeof d !== 'string') for (const s of all.keys()) d.close(s); all.clear(); };
}

let stop: (() => void) | null = null;
rest();
process.parentPort.on('message', ({ data, ports }) => {
  const m = data as { names?: From; n?: number } | null, p = ports[0];
  if (role === 'names') {
    if (!m?.names) return;
    rest();
    const d = driver(m.names);
    let is: Senders;
    try { is = typeof d === 'string' ? { names: [], why: d } : { names: [...new Set(d.senders())].sort(), why: null }; } catch (e) { is = { names: [], why: String(e) }; }
    process.parentPort.postMessage({ n: m.n, is });
    return;
  }
  if (!p) return;
  clearTimeout(idle);
  // A window that was loaded again: the one before is gone.
  stop?.();
  const mine = stop = pictures(role, p);
  p.on('close', () => { mine(); if (stop === mine) { stop = null; rest(); } });
});
