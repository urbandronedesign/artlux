// The live pictures (NDI, Spout) for everything in this window that shows them: the previews, the strips, the editor of a Timeline, the help. One receiver for each sender, however many look at it, and only while somebody does.
import type { FeedsSide } from '@artlux/ix-canvas';
import { FEEDS_PORT, FROMS } from '../preload/feeds.ts';
import type { FeedsAsk, FeedsSay, From } from '../preload/feeds.ts';

const FORGET_MS = 1500, OPENING_MS = 2500, AGAIN_MS = [500, 1000, 2000, 5000];
interface One { from: From; source: string; used: number; since: number; c: CanvasRenderingContext2D | null; /** Of what is sent, not of the small one. */ w: number; h: number; why: string | null; n: number }
interface Line { port: MessagePort | null; said: string; died: number; at: number }
export interface Seen { image: HTMLCanvasElement | null; width: number; height: number; /** Why there is nothing to see. */ why: string | null; /** One more with each new picture. */ n: number }

const all = new Map<string, One>(), lines: Record<From, Line> = { ndi: { port: null, said: '', died: 0, at: 0 }, spout: { port: null, said: '', died: 0, at: 0 } };
const key = (from: From, source: string) => `${from}/${source}`;
let clock: ReturnType<typeof setInterval> | undefined;

function hear(from: From, m: FeedsSay) {
  const x = all.get(key(from, m.source)), p = m.picture;
  if (x) {
    x.why = m.why;
    if (!p) { x.c = null; x.w = x.h = 0; } else {
      if (x.c?.canvas.width !== p.width || x.c.canvas.height !== p.height) { const e = document.createElement('canvas'); e.width = p.width; e.height = p.height; x.c = e.getContext('2d', { alpha: false })!; }
      x.c.putImageData(new ImageData(new Uint8ClampedArray(p.data.buffer as ArrayBuffer, p.data.byteOffset, p.data.byteLength), p.width, p.height), 0, 0);
      x.w = p.srcWidth; x.h = p.srcHeight; x.n++; lines[from].died = 0;
    }
  }
  if (p) lines[from].port?.postMessage({ got: m.source } satisfies FeedsAsk);
}
function tell() {
  const t = performance.now();
  for (const [k, x] of all) if (t - x.used > FORGET_MS) all.delete(k);
  for (const from of FROMS) {
    const l = lines[from], want = [...all.values()].filter(x => x.from === from).map(x => x.source).sort(), text = JSON.stringify(want);
    if (!want.length) { l.port?.close(); l.port = null; l.said = ''; l.died = 0; continue; }
    if (!l.port) {
      if (t < l.at) continue;
      const c = new MessageChannel(), mine = l.port = c.port1;
      l.said = '';
      mine.onmessage = e => hear(from, e.data as FeedsSay);
      // Its process has died: the pictures are not of now any more.
      mine.addEventListener('close', () => { if (l.port !== mine) return; l.port = null; l.at = performance.now() + AGAIN_MS[Math.min(l.died++, AGAIN_MS.length - 1)]!; for (const x of all.values()) if (x.from === from) { x.c = null; x.w = x.h = 0; x.since = performance.now(); } });
      window.postMessage({ is: FEEDS_PORT, from }, location.origin, [c.port2]);
    }
    if (text !== l.said) { l.said = text; l.port.postMessage({ want } satisfies FeedsAsk); }
  }
  if (!all.size) { clearInterval(clock); clock = undefined; }
}
/** Asking is what keeps it open. */
export function look(from: From, source: string): Seen {
  if (!source.trim()) return { image: null, width: 0, height: 0, why: 'Write the name of the sender into Source.', n: 0 };
  const k = key(from, source), t = performance.now();
  let x = all.get(k);
  if (!x) { all.set(k, x = { from, source, used: t, since: t, c: null, w: 0, h: 0, why: null, n: 0 }); queueMicrotask(tell); clock ??= setInterval(tell, 250); }
  x.used = t;
  return x.c ? { image: x.c.canvas, width: x.w, height: x.h, why: null, n: x.n } : { image: null, width: 0, height: 0, why: x.why ?? (t - x.since < OPENING_MS ? `${source} is opening…` : `${source} does not send now.`), n: x.n };
}
/** For the tests: how many pictures of each have come. */
export const received = () => Object.fromEntries([...all].map(([k, x]) => [k, x.n]));
export const feeds: FeedsSide = {
  senders: from => window.ix.senders(from),
  picture(from, source) { const x = look(from, source); return x.image && { image: x.image, width: x.width, height: x.height }; },
};
