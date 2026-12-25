// Reads HAP films for the browser output (native/hap), in a process of its own: a damaged file ends this one, and neither the app nor the lamps. browser-output.ts starts it.
// The page asks for one image after the other by its number, and gives numbers for files too: which file that is, only the main process says.
import { createRequire } from 'node:module';
import type { HapAsk, HapSay } from '@artlux/ix-browser/hap';

interface Info { width: number; height: number; frameCount: number; fps: number }
interface Frame { width: number; height: number; format?: string; data: Uint8Array }
interface Hap { open(path: string): Info; decodeFrameBlocks(path: string, i: number): Promise<Frame>; decodeFrame(path: string, i: number): Promise<Frame>; close(path: string): void }

const [addon] = JSON.parse(process.argv[2]!) as [string], load = createRequire(__filename);
let hap: Hap | string, files = new Map<string, string>(), late: (() => void)[] = [];
try { hap = load(addon) as Hap; } catch (e) { console.error('[hap]', e); hap = 'a part of the app is missing (HAP). Install the app again'; }
/** One file may be open for several layers. */
const films = new Map<string, { path: string; plain: boolean }>();
const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

process.parentPort.on('message', ({ data, ports }) => {
  const m = data as { files?: [string, string][] };
  if (m.files) { files = new Map(m.files); for (const f of late.splice(0)) f(); }
  const p = ports[0]; if (!p) return;
  const say = (x: HapSay) => p.postMessage(x);
  const open = (a: Extract<HapAsk, { open: string }>, again: boolean): void => {
    const path = files.get(a.open);
    if (typeof hap === 'string') return say({ film: a.film, why: hap });
    // The list of the files comes by another way, and may be a moment behind.
    if (path === undefined) { if (again) say({ film: a.film, why: 'the file is not a part of this project' }); else late.push(() => open(a, true)); return; }
    try { const i = hap.open(path); films.set(a.film, { path, plain: a.plain }); if (!i.frameCount || !(i.fps > 0)) throw new Error('it has no images'); say({ film: a.film, w: i.width, h: i.height, count: i.frameCount, fps: i.fps }); } catch (e) { films.delete(a.film); say({ film: a.film, why: words(e) }); }
  };
  p.on('message', ({ data }) => {
    const a = data as HapAsk;
    if ('open' in a) return open(a, false);
    if ('close' in a) { const f = films.get(a.close); films.delete(a.close); if (f && typeof hap !== 'string' && ![...films.values()].some(x => x.path === f.path)) hap.close(f.path); return; }
    const f = films.get(a.film); if (!f || typeof hap === 'string') return;
    (f.plain ? hap.decodeFrame(f.path, a.i) : hap.decodeFrameBlocks(f.path, a.i)).then(x => {
      if (!films.has(a.film)) return;
      const format = f.plain ? 'rgba' : x.format;
      // The engine refuses these two as well: they are no pictures by themselves.
      if (format !== 'rgba' && format !== 'dxt1' && format !== 'dxt5' && format !== 'ycocg') return say({ film: a.film, why: `HAP of the kind ${format} is not played` });
      say({ film: a.film, i: a.i, format, data: x.data });
    }, e => { if (films.has(a.film)) say({ film: a.film, why: words(e) }); });
  });
  p.start();
});
