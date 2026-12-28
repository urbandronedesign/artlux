// The pictures for other programs (NDI, Spout): read back from the card, and given to the process that sends them. Nothing here ever waits for the card or for that process: who is slow gets fewer pictures, and none late.
import type { SendAsk, Sends } from '../wire.ts';
import type { Painter, Tex } from './gl.ts';

type By = Sends['by'];
/** Ms between two pictures at least, a little less than it should be: a tick comes now and then too early. NDI: thirty a second, as the native engine sends a screen. */
const EVERY: Record<By, number> = { ndi: 1000 / 30 - 6, spout: 1000 / 60 - 6 };
/** Of one sender on the way: some are read, some are being sent. */
const ON_WAY = 4, AGAIN = [500, 1000, 2000, 5000];

interface One { s: Sends; gen: number; at: number; way: number; reading: { fence: WebGLSync; buf: WebGLBuffer; w: number; h: number }[] }
interface Line { port: MessagePort | null; asked: boolean; fell: number }

export function createSends(o: { paint: () => Painter; need: (by: By) => void }) {
  let all = new Map<string, One>(); const lines: Record<By, Line> = { ndi: { port: null, asked: false, fell: 0 }, spout: { port: null, asked: false, fell: 0 } }, key = (s: Sends) => `${s.by} ${s.name}`;
  const free = (x: One) => { const { gl } = o.paint(); for (const r of x.reading.splice(0)) { gl.deleteSync(r.fence); gl.deleteBuffer(r.buf); } };
  const say = (by: By, m: SendAsk) => lines[by].port?.postMessage(m), names = (by: By) => [...all.values()].filter(x => x.s.by === by).map(x => x.s.name);
  const ask = (by: By) => { const l = lines[by]; if (!l.port && !l.asked && names(by).length) { l.asked = true; o.need(by); } };
  return {
    want(list: readonly Sends[]) {
      const was = all; all = new Map();
      for (const s of list) { const x = was.get(key(s)); was.delete(key(s)); all.set(key(s), x ? Object.assign(x, { s }) : { s, gen: -1, at: -Infinity, way: 0, reading: [] }); }
      for (const x of was.values()) free(x);
      for (const by of ['ndi', 'spout'] as const) { say(by, { want: names(by) }); ask(by); }
    },
    port(by: By, p: MessagePort) {
      const l = lines[by]; l.port?.close(); l.port = p; l.asked = false;
      p.onmessage = e => { const got = (e.data as { got?: string }).got, x = got === undefined ? undefined : all.get(`${by} ${got}`); l.fell = 0; if (x) x.way = Math.max(0, x.way - 1); };
      // The process that sends may die. Its pictures are lost, and the newest one goes again to the next one.
      p.addEventListener('close', () => { if (l.port !== p) return; l.port = null; l.asked = true; setTimeout(() => { l.asked = false; ask(by); }, AGAIN[Math.min(l.fell++, AGAIN.length - 1)]); });
      for (const x of all.values()) if (x.s.by === by) { x.way = 0; x.gen = -1; }
      say(by, { want: names(by) });
    },
    /** With each image of the piece. Only what is new: that process says a picture that stands still again by itself. */
    go(of: (s: Sends) => { tex: Tex; gen: number } | undefined) {
      const t = performance.now();
      for (const x of all.values()) {
        const c = of(x.s); if (!c || c.gen === x.gen || !lines[x.s.by].port || x.way + x.reading.length >= ON_WAY || t - x.at < EVERY[x.s.by]) continue;
        const { gl } = o.paint(), { tex } = c; o.paint().solid(tex);
        const buf = o.paint().ask(tex, 0, tex.h), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); x.gen = c.gen; x.at = t;
        if (fence) x.reading.push({ fence, buf, w: tex.w, h: tex.h }); else gl.deleteBuffer(buf);
      }
    },
    /** What the card has ready goes out. True: something is still on its way. */
    look(): boolean {
      const { gl } = o.paint(); let more = false;
      for (const x of all.values()) {
        while (x.reading.length) {
          const r = x.reading[0]!, s = gl.clientWaitSync(r.fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) break;
          x.reading.shift(); gl.deleteSync(r.fence); if (s === gl.WAIT_FAILED || !lines[x.s.by].port) { gl.deleteBuffer(r.buf); continue; }
          // Copied, not given away: what is given away never arrives in a process that is no page.
          const data = o.paint().take(r.buf, r.w * r.h * 4); x.way++; say(x.s.by, { name: x.s.name, w: r.w, h: r.h, data });
        }
        more ||= x.reading.length > 0;
      }
      return more;
    },
  };
}
