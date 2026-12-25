// The pictures of a document: images, films, HAP films, live feeds and what the hidden page draws. Each gives a texture, and `gen` goes up with each new picture in it.
import type { HapAsk, HapSay } from '../hap.ts';
import type { FromPage, Source as Said } from '../wire.ts';
import type { Painter, Tex } from './gl.ts';

export interface Source {
  tex: Tex | null; gen: number;
  /** Its first picture is there, or it never will be: a document waits a moment for its images. */ ready: boolean;
  /** Before a frame is drawn. `at`: the moment of a film, in µs. */ now(at: number | undefined): void;
  close(): void;
}
export interface Ways { paint: Painter; tell(m: FromPage): void; port(what: 'hap' | 'ndi' | 'spout'): Line }
/** A way to another process, for pictures that come from there. */
export interface Line { send(m: unknown): void; hear(key: string, f: (m: any) => void): () => void }

const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

function image(o: Ways, key: string, path: string): Source {
  let closed = false;
  const me: Source = { tex: null, gen: 0, ready: false, now() {}, close() { closed = true; o.paint.drop(me.tex); me.tex = null; } };
  void (async () => {
    const r = await fetch(path); if (!r.ok) throw new Error('the file cannot be read');
    // Its numbers as they are, as the engine takes them: a colour profile in the file is not looked at.
    const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
    if (closed) return b.close();
    const most = o.paint.gl.getParameter(o.paint.gl.MAX_TEXTURE_SIZE) as number;
    if (Math.max(b.width, b.height) > most) { b.close(); throw new Error(`it has ${b.width} × ${b.height} pixels, more than the ${most} of this graphics card`); }
    me.tex = o.paint.texture(b.width, b.height); o.paint.put(me.tex, b); b.close(); me.gen++; me.ready = true;
  })().catch(e => { if (!closed) { me.ready = true; o.tell({ kind: 'bad', key, path, why: words(e), film: false }); } });
  return me;
}

/** Seconds. Below: the speed is changed a little, which nobody sees. Above: a jump. (As packages/ix-scene/src/film.ts, which plays the films of a scene.) */
const JUMP = 0.2, FASTER = 0.3, SAME = 3, END = 0.005;
function film(o: Ways, key: string, path: string): Source {
  const v = document.createElement('video'); let dirty = false, want = NaN, same = 0, sought = NaN, lead = 0.05, jumped = -Infinity, told = performance.now(), taken = NaN, call = 0, seen = false, failed = false;
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = path;
  const image = () => { told = performance.now(); if (!v.seeking) dirty = true; call = v.requestVideoFrameCallback(image); }; call = v.requestVideoFrameCallback(image);
  v.onseeked = () => { dirty = true; if (jumped > -Infinity && !v.paused) lead = Math.min(0.5, Math.max(0, lead + (performance.now() - jumped) / 1000 * 0.5 - lead * 0.5)); };
  v.onerror = () => { if (!failed) { failed = true; o.tell({ kind: 'bad', key, path, why: v.error?.message || 'its format is not known', film: true }); } };
  const me: Source = {
    // A document never waits for a film: ix-engine keeps the old picture under it.
    tex: null, gen: 0, ready: true,
    now(at) {
      if (failed || v.readyState < 1 || at === undefined) return;
      const end = Math.max(0, v.duration - END), t = Math.min(end, Math.max(0, at / 1e6));
      same = t === want ? same + 1 : 0; want = t;
      const miss = t - v.currentTime, clock = performance.now();
      if (t >= end || same >= SAME) {
        if (!v.paused) v.pause();
        if (!v.seeking && Math.abs(miss) > 1e-3 && sought !== t) { sought = t; v.currentTime = t; }
      } else {
        sought = NaN;
        // One jump at a time: a new one would cut the one before, and nothing would ever be shown.
        if (Math.abs(miss) > JUMP) { if (!v.seeking && clock - jumped > 500) { jumped = clock; v.currentTime = Math.min(end, t + (v.paused ? 0 : lead)); } }
        else if (!v.seeking) { const rate = Math.abs(miss) < 0.01 ? 1 : 1 + Math.min(FASTER, Math.max(-FASTER, miss * 2)); if (Math.abs(rate - v.playbackRate) > 0.01) v.playbackRate = rate; }
        if (v.paused) v.play().catch(() => { /* Stopped meanwhile; a film that cannot play says so by itself. */ });
      }
      // In a window that nobody sees the browser may be silent about new images.
      if (!v.paused && !v.seeking && clock - told > 100 && v.currentTime !== taken) dirty = true;
      if (!dirty || v.seeking || v.readyState < 2 || !v.videoWidth) return;
      // Not the first image of the file while another moment is looked for: it would flash.
      if (!seen && Math.abs(v.currentTime - t) > 0.1) return;
      if (me.tex?.w !== v.videoWidth || me.tex.h !== v.videoHeight) { o.paint.drop(me.tex); me.tex = o.paint.texture(v.videoWidth, v.videoHeight); }
      o.paint.put(me.tex, v); me.gen++; dirty = false; taken = v.currentTime;
      if (!seen) { seen = true; o.tell({ kind: 'film', key, path }); }
    },
    close() { failed = true; v.cancelVideoFrameCallback(call); v.onseeked = v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); o.paint.drop(me.tex); me.tex = null; },
  };
  return me;
}

let films = 0;
function hap(o: Ways, key: string, path: string): Source {
  const { gl } = o.paint, s3 = gl.getExtension('WEBGL_compressed_texture_s3tc'), film = `${++films}`, line = o.port('hap'), have = new Map<number, Extract<HapSay, { i: number }>>(), asked = new Set<number>();
  let info: { w: number; h: number; count: number; fps: number } | null = null, shown = -1, dead = false, moment = 0;
  const dxt = { dxt1: s3?.COMPRESSED_RGBA_S3TC_DXT1_EXT, dxt5: s3?.COMPRESSED_RGBA_S3TC_DXT5_EXT, ycocg: s3?.COMPRESSED_RGBA_S3TC_DXT5_EXT, rgba: 0 };
  const ask = (i: number) => { if (!have.has(i) && !asked.has(i) && asked.size < 3) { asked.add(i); line.send({ film, i } satisfies HapAsk); } };
  const indexAt = (at: number) => Math.floor(Math.max(0, at / 1e6) * info!.fps + 1e-6) % info!.count;
  const deaf = line.hear(film, (m: HapSay) => {
    if ('why' in m) { dead = me.ready = true; o.tell({ kind: 'bad', key, path, why: m.why, film: false }); }
    else if ('i' in m) { asked.delete(m.i); have.set(m.i, m); me.ready = true; }
    else { info = m; me.tex = null; ask(indexAt(moment)); }
  });
  line.send({ open: path, film, plain: !s3 } satisfies HapAsk);
  const me: Source = {
    tex: null, gen: 0, ready: false,
    // No moment: it stays where it was, so its first image never flashes up.
    now(at = moment) {
      moment = at; if (!info || dead) return;
      const i = indexAt(at), next = (i + 1) % info.count;
      ask(i); ask(next);
      // Late: the nearest one before it, rather than standing still.
      const is = have.get(i) ?? have.get(i - 1);
      if (is && is.i !== shown) { me.tex ??= o.paint.texture(info.w, info.h); o.paint.hap(me.tex, is.data, dxt[is.format] ?? 0, is.format === 'ycocg' ? 1 : is.format === 'dxt1' ? 2 : 0); shown = is.i; me.gen++; }
      for (const k of have.keys()) if (k !== i && k !== next && k !== i - 1) have.delete(k);
    },
    close() { dead = true; deaf(); line.send({ close: film } satisfies HapAsk); o.paint.drop(me.tex); me.tex = null; },
  };
  return me;
}

/** As feeds.rs: a feed may take three seconds to come before that is said. */
const ABSENT = 3000;
interface Fed { source: string; picture: { width: number; height: number; data: Uint8Array } | null; why: string | null }
function feed(o: Ways, key: string, from: 'ndi' | 'spout', name: string): Source {
  const line = o.port(from), since = performance.now(); let last = since, said: string | null = null, there = false;
  const say = (is: boolean, text: string) => { if (said !== text || there !== is) { said = text; there = is; o.tell({ kind: 'feed', key, name, there: is, text }); } };
  const deaf = line.hear(name, (m: Fed) => {
    line.send({ got: name });
    if (m.picture) {
      const { width: w, height: h, data } = m.picture;
      // Many senders leave the transparency at nothing: a feed is never see-through, here as in the engine.
      if (from === 'spout') for (let i = 3; i < data.length; i += 4) data[i] = 255;
      if (me.tex?.w !== w || me.tex.h !== h) { o.paint.drop(me.tex); me.tex = o.paint.texture(w, h); }
      o.paint.put(me.tex, data); me.gen++; last = performance.now(); say(true, '');
    } else if (m.why) say(false, m.why);
  });
  const me: Source = {
    tex: null, gen: 0, ready: true,
    now() { if (performance.now() - last > ABSENT) { if (!said || there) say(false, 'nobody sends'); if (me.tex) { o.paint.drop(me.tex); me.tex = null; me.gen++; } } },
    close() { deaf(); o.paint.drop(me.tex); me.tex = null; },
  };
  return me;
}

type Opened = Extract<Said, { kind: 'mp4' | 'hap' | 'image' } | { kind: 'ndi' | 'spout' }>;
export const isOpen = (s: Said): s is Opened => s.kind !== 'fill' && s.kind !== 'comp' && s.kind !== 'scene';
export function open(o: Ways, key: string, s: Opened): Source {
  return 'name' in s ? feed(o, key, s.kind, s.name) : s.kind === 'image' ? image(o, key, s.path) : s.kind === 'mp4' ? film(o, key, s.path) : hap(o, key, s.path);
}
