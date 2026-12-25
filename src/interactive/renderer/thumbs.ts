// The small pictures of films and images in the editor of a Timeline, and how long and how large a film is. Made one after the other, in the background: the films that play need the decoder more.
import { among } from './files.ts';
import type { Answer, Ask } from './hap.worker.ts';

const HIGH = 90, /** On the Content page. */ CARD = 180, POSTER = -1, /** ms: near ones are the same picture. */ GRID = 250, KEEP = 400, REST_MS = 40, CLOSE_MS = 2000, LATE_MS = 8000, IMAGE = /\.(png|jpe?g|webp|svg|gif|avif)$/i;
export interface About { ms: number; width: number; height: number }
interface Job { file: string; /** `POSTER`: where a film shows best what it is. */ ms: number; high: number; signal: AbortSignal; done: (b: ImageBitmap | null) => void }
/** A film that is open for this. */
interface Film { file: string; about: About; at(ms: number, high: number): Promise<ImageBitmap | null>; close(): void }

export function createThumbs(url: (file: string) => string | null, why: (file: string) => Promise<string>) {
  const abouts = new Map<string, Promise<About>>(), made = new Map<string, ImageBitmap>(), line: Job[] = [];
  let open: Film | null = null, busy = false, shut: ReturnType<typeof setTimeout> | undefined, stopped = false, /** Goes up when files change: what was begun before may be of the old one. */ age = 0;
  /** Everything here that waits for the browser goes through this line: never two decoders at once. */
  let last: Promise<unknown> = Promise.resolve();
  const turn = <T,>(f: () => Promise<T>): Promise<T> => { const p = last.then(f, f); last = p.catch(() => {}); return p; };
  const small = (e: HTMLVideoElement | HTMLImageElement, w: number, h: number, high: number) => createImageBitmap(e, { resizeHeight: Math.min(high, h), resizeWidth: Math.max(1, Math.round((w * Math.min(high, h)) / h)), resizeQuality: 'medium' });

  const image = async (file: string, src: string): Promise<Film> => {
    const e = new Image(); e.crossOrigin = 'anonymous'; e.src = src;
    await e.decode().catch(async () => { throw new Error(await why(file) || 'It cannot be shown.'); });
    const about = { ms: 0, width: e.naturalWidth || 300, height: e.naturalHeight || 150 };
    return { file, about, at: async (_, high) => { const k = Math.min(1, high / about.height), c = new OffscreenCanvas(Math.max(1, Math.round(about.width * k)), Math.max(1, Math.round(about.height * k))); c.getContext('2d')!.drawImage(e, 0, 0, c.width, c.height); return c.transferToImageBitmap(); }, close() { e.src = ''; } };
  };
  const hap = async (file: string, src: string): Promise<Film> => {
    const w = new Worker(new URL('./hap.worker.ts', import.meta.url), { type: 'module' });
    let is: Extract<Answer, { image: ImageBitmap }> | null = null;
    const ask = (ms: number, wide: number) => new Promise<ImageBitmap | null>((res, rej) => {
      const late = setTimeout(() => rej(new Error('It does not open.')), LATE_MS), end = (f: () => void) => { clearTimeout(late); f(); };
      w.onmessage = (m: MessageEvent<Answer>) => end(() => { const a = m.data; if ('why' in a) rej(new Error(a.why)); else { if ('image' in a) is = a; res(is?.image ?? null); } });
      w.onerror = () => end(() => rej(new Error('It cannot be shown.')));
      w.postMessage({ url: src, time: ms, wide } satisfies Ask);
    });
    try { await ask(0, 160); } catch (e) { w.terminate(); throw e; }
    const { w: width, h: height, ms } = is!;
    return { file, about: { ms, width, height }, at: (t, high) => ask(t, Math.max(1, Math.round((width * Math.min(high, height)) / height))), close: () => w.terminate() };
  };
  const film = async (file: string, src: string): Promise<Film> => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto'; v.playsInline = true;
    const close = () => { v.removeAttribute('src'); v.load(); };
    const wait = (event: string, go: () => void) => new Promise<void>((res, rej) => {
      const end = (f: () => void) => { clearTimeout(late); v.removeEventListener(event, ok); v.removeEventListener('error', bad); f(); }, ok = () => end(res), bad = () => end(() => rej(new Error('It cannot be shown.'))), late = setTimeout(bad, LATE_MS);
      v.addEventListener(event, ok); v.addEventListener('error', bad); go();
    });
    try { await wait('loadeddata', () => { v.src = src; }); } catch (e) { close(); const w = await why(file); if (w === 'HAP') return hap(file, src); throw w ? new Error(w) : e; }
    const about = { ms: v.duration * 1000, width: v.videoWidth, height: v.videoHeight };
    return { file, about, close, at: async (ms, high) => { const to = Math.min(ms / 1000, Math.max(0, v.duration - 0.05)); if (Math.abs(v.currentTime - to) > 1e-3) await wait('seeked', () => { v.currentTime = to; }); return small(v, about.width, about.height, high); } };
  };
  const get = async (file: string): Promise<Film> => {
    clearTimeout(shut);
    if (open?.file === file) return open;
    open?.close(); open = null;
    const src = url(file);
    if (src === null) throw new Error(`"${file}" is not in the project.`);
    const f = await (IMAGE.test(file) ? image : film)(file, src);
    if (stopped) { f.close(); throw new Error('stopped'); }
    return open = f;
  };
  const keyOf = (j: Pick<Job, 'file' | 'ms' | 'high'>) => `${j.file} ${j.ms} ${j.high}`;
  const queued = (file: string, ms: number, high: number, signal: AbortSignal) => new Promise<ImageBitmap | null>(done => { if (stopped || signal.aborted) { done(null); return; } line.push({ file, ms, high, signal, done }); void run(); });
  const later = () => { clearTimeout(shut); shut = setTimeout(() => { open?.close(); open = null; }, CLOSE_MS); };
  const run = async () => {
    if (busy) return;
    busy = true;
    // The one asked for last is most likely still in sight; and of its film first, which is open.
    for (;;) {
      for (let i = line.length - 1; i >= 0; i--) if (line[i]!.signal.aborted) line.splice(i, 1)[0]!.done(null);
      if (!line.length || stopped) break;
      const same = line.findLastIndex(j => j.file === open?.file), job = line.splice(same < 0 ? line.length - 1 : same, 1)[0]!, k = keyOf(job), had = made.get(k), born = age;
      if (had) { job.done(had); continue; }
      const b = await turn(async () => { const f = await get(job.file); return f.at(job.ms === POSTER ? f.about.ms / 10 : job.ms, job.high); }).catch(() => null);
      // The large ones become text at once, and are kept as that.
      if (b && born === age && job.high === HIGH) { made.set(k, b); if (made.size > KEEP) made.delete(made.keys().next().value!); }
      job.done(born === age ? b : null);
      await new Promise(r => setTimeout(r, REST_MS));
    }
    busy = false;
    later();
  };
  return {
    about(file: string): Promise<About> {
      let a = abouts.get(file);
      if (!a) { abouts.set(file, a = turn(async () => (await get(file)).about).finally(later)); const mine = a; /* Not for ever: the file may be put right. */ a.catch(() => { if (abouts.get(file) === mine) abouts.delete(file); }); }
      return a;
    },
    thumb(file: string, ms: number, signal: AbortSignal): Promise<ImageBitmap | null> {
      const at = IMAGE.test(file) ? 0 : Math.max(0, Math.round(ms / GRID) * GRID), k = keyOf({ file, ms: at, high: HIGH }), had = made.get(k);
      // The oldest goes first, so what is looked at becomes the youngest.
      if (had) { made.delete(k); made.set(k, had); return Promise.resolve(had); }
      return queued(file, at, HIGH, signal);
    },
    /** For a card of the Content page. Without `ms` where a film shows best what it is. The bitmap is for who asks. */
    card: (file: string, ms?: number) => queued(file, IMAGE.test(file) ? 0 : ms === undefined ? POSTER : Math.max(0, Math.round(ms / GRID) * GRID), CARD, new AbortController().signal),
    changed(files: readonly string[]) {
      if (!files.length) return;
      age++;
      for (const f of [...abouts.keys()]) if (among(f, files)) abouts.delete(f);
      for (const k of [...made.keys()]) if (among(k.replace(/ -?\d+ \d+$/, ''), files)) made.delete(k);
      if (open && among(open.file, files)) { open.close(); open = null; }
    },
    stop() { stopped = true; clearTimeout(shut); open?.close(); open = null; for (const j of line.splice(0)) j.done(null); made.clear(); },
  };
}
export type Thumbs = ReturnType<typeof createThumbs>;
