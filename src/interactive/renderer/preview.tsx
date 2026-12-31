// The live pictures in the windows of the *Outputs* page: what each screen and strip shows at the time of the visit. The engine draws the real ones; here the browser does, small.
// Each film is decoded once, however many windows show it, and only while one of them is in sight.
import { memo, useEffect, useRef } from 'react';
import { inputOf, pictureSize } from '@artlux/ix-contracts';
import type { Id, Layer, Project, Sampled } from '@artlux/ix-contracts';
import { rowOf } from './band.ts';
import type { Look } from '@artlux/ix-scene/studio-link';
import { look } from './feeds.ts';
import { among } from './files.ts';
import { lay } from './lay.ts';
import type { Answer, Ask } from './hap.worker.ts';
import type { Running } from './visit.ts';

/** A window on the desktop of the app is rarely larger. */
const WIDEST = 960, /** Of a picture whose shape is not known, as in the engine. */ WIDE = 16 / 9, /** As the engine: a lamp takes the number as light (ix-engine, strip.ts). */ GAMMA = 2.2;
/** Seconds. Two images; farther than `JUMP` a film was wound, and catching up would be seen. */
const NEAR = 0.03, JUMP = 0.3, FORGET_MS = 1500, AGAIN_MS = 3000;
const own = <T,>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);
const base = (f: string) => f.slice(f.lastIndexOf('/') + 1), css = (c: { r: number; g: number; b: number }) => `rgb(${[c.r, c.g, c.b].map(v => Math.round(v * 255)).join(' ')})`;

interface Player { e: HTMLVideoElement | HTMLImageElement; file: string; used: number; wound: number; /** Why there is nothing to see. */ why: string | null; failed: number; /** An image that is read, and is one: drawing a broken one throws. */ ready?: true; hap?: Hap; /** Its last image before it was wound. */ still?: HTMLCanvasElement }
/** A film that the browser cannot play: its images come from a worker. `asks`: it has not answered yet. */
interface Hap { /** How many images came. */ n: number; work: Worker; image: ImageBitmap | null; w: number; h: number; asks: boolean }
export type Pictures = ReturnType<typeof createPictures>;
/** `why`: asks what is wrong with a file that the browser does not take. */
export function createPictures(url: (file: string) => string | null, why: (file: string) => Promise<string>, /** The picture of a node that draws, about so many pixels wide. */ scene: (run: number, node: string, width: number, mine?: boolean) => Look) {
  const all = new Map<string, Player>(), held = new Set<readonly string[]>(), /** Of each canvas, by the place of a layer: the image that stood there last. It stays while the next one is read. */ before = new WeakMap<object, (Player | undefined)[]>();
  const hap = (p: Player): Hap => {
    const h: Hap = { n: 0, work: new Worker(new URL('./hap.worker.ts', import.meta.url), { type: 'module' }), image: null, w: 0, h: 0, asks: false }, bad = (w: string) => { p.failed = performance.now(); p.why = `${base(p.file)} ${w}.`; };
    h.work.onmessage = (m: MessageEvent<Answer>) => { h.asks = false; const a = m.data; if ('why' in a) bad(a.why); else if ('image' in a) { h.image?.close(); h.image = a.image; h.n++; h.w = a.w; h.h = a.h; } };
    h.work.onerror = () => bad('cannot be shown');
    return h;
  };
  const drop = (k: string, p: Player) => { all.delete(k); if (p.hap) { p.hap.work.terminate(); p.hap.image?.close(); } if (p.e instanceof HTMLVideoElement) { p.e.pause(); p.e.removeAttribute('src'); p.e.load(); } else p.e.src = ''; };
  const clean = setInterval(() => { const t = performance.now(); for (const [k, p] of all) if (t - p.used > FORGET_MS || (p.why !== null && t - p.failed > AGAIN_MS)) drop(k, p); }, 500);
  const player = (key: string, file: string, film: boolean): Player => {
    let p = all.get(key);
    if (p?.file !== file) {
      if (p) drop(key, p);
      const e = film ? document.createElement('video') : new Image(), made: Player = p = { e, file, used: 0, wound: 0, why: null, failed: 0 };
      e.crossOrigin = 'anonymous';
      if (e instanceof HTMLVideoElement) { e.muted = true; e.preload = 'auto'; e.playsInline = true; }
      if (e instanceof HTMLImageElement) e.onload = () => { made.ready = true; };
      e.onerror = () => { made.failed = performance.now(); made.why = `${base(file)} cannot be shown.`; void why(file).then(w => { if (w === 'HAP') { made.why = null; if (all.get(key) === made) made.hap ??= hap(made); } else if (w) made.why = w; }); };
      const at = url(file);
      if (at === null) { made.failed = performance.now(); made.why = `${base(file)} is not in the project.`; } else e.src = at;
      all.set(key, p);
    }
    p!.used = performance.now();
    return p!;
  };
  /** A film that is wound has no image for a moment, also each time it begins again: until then its last one stays. */
  const keep = (p: Player, v: HTMLVideoElement) => {
    if (v.readyState < 2 || !v.videoWidth) return;
    const c = p.still ??= document.createElement('canvas'), k = Math.min(1, 960 / v.videoWidth);
    c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k)); c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
  };
  /** Kept in step by its speed: winding at each image would show nothing at all. */
  const step = (p: Player, v: HTMLVideoElement, time: number, playing: boolean) => {
    if (v.readyState < 1) return;
    const to = Math.min(time / 1000, Math.max(0, v.duration - 0.04)), off = v.currentTime - to, t = performance.now(), far = Math.abs(off) > (playing ? JUMP : 0.001);
    // One that stands is on the exact image, and follows a hand as fast as the browser finds it.
    if (far && !v.seeking && (!playing || t - p.wound > 120)) { p.wound = t; keep(p, v); v.currentTime = playing ? to + 0.05 : to; }
    if (!playing) { if (!v.paused) v.pause(); return; }
    if (v.paused) void v.play().catch(() => { /* It was wound or left meanwhile. */ });
    const rate = Math.abs(off) < NEAR / 2 ? 1 : Math.min(1.5, Math.max(0.6, 1 - off * 2));
    if (Math.abs(v.playbackRate - rate) > 0.02) v.playbackRate = rate;
  };
  return {
    /** Width by height of its file, once it is known. The engine lays the line of a strip on each picture in the shape of its own file. */
    wide({ picture: p, key }: Layer): number | null {
      if (p.kind === 'scene' && p.width && p.height) return p.width / p.height;
      if (p.kind === 'live') { const s = look(p.from, p.source); return s.width ? s.width / s.height : null; }
      const x = p.kind === 'film' || p.kind === 'image' ? all.get(key) : undefined, e = x?.e, [w, h] = !x ? [0, 0] : x.hap ? [x.hap.w, x.hap.h] : e instanceof HTMLVideoElement ? [e.videoWidth, e.videoHeight] : e instanceof HTMLImageElement ? [e.naturalWidth, e.naturalHeight] : [0, 0];
      return w && h ? w / h : null;
    },
    /** All layers, the lowest first, each stretched over the whole screen as the engine does it, also when its file has another shape. `whole`: on black. Returns why one of them is missing. */
    draw(c: CanvasRenderingContext2D, layers: readonly Layer[], whole: boolean, /** As the author turned it in its window. */ mine = false): string | null {
      const { width: w, height: h } = c.canvas;
      let says: string | null = null, i = -1; const stood = before.get(c) ?? []; before.set(c, stood); stood.length = Math.min(stood.length, layers.length);
      for (const { picture: p, opacity, key, transform, over } of layers) {
        i++;
        let e: Player['e'] | ImageBitmap | HTMLCanvasElement | null = null, size = { w: 0, h: 0 }, /** Its part of a larger image. */ cut: Look | null = null;
        if (p.kind === 'film' || p.kind === 'image') {
          if (held.size && [...held].some(l => among(p.file, l))) continue;
          // Also at opacity 0: it gets ready.
          const x = player(key, p.file, p.kind === 'film');
          e = x.e;
          if (x.hap) {
            const f = x.hap, src = url(p.file);
            if (!f.asks && x.why === null && src !== null) { f.asks = true; f.work.postMessage({ url: src, time: p.kind === 'film' ? p.time : 0, wide: WIDEST } satisfies Ask); }
            e = f.image; if (e) size = { w: f.w, h: f.h };
          } else if (e instanceof HTMLVideoElement) { if (p.kind === 'film') step(x, e, p.time, p.playing); if (e.readyState >= 2) size = { w: e.videoWidth, h: e.videoHeight }; else if (x.still) { e = x.still; size = { w: x.still.width, h: x.still.height }; } } else if (e instanceof HTMLImageElement) {
            const old = stood[i]; if (x.ready) stood[i] = x; else if (x.why === null && old?.ready && (old.e as HTMLImageElement).naturalWidth) { old.used = performance.now(); e = old.e as HTMLImageElement; }
            if (stood[i]?.e === e) size = { w: e.naturalWidth || w, h: e.naturalHeight || h };
          }
          if (x.why !== null && opacity > 0.005) says ??= x.why; else if (!size.w && opacity > 0.005) says ??= `${base(p.file)} is opening…`;
          if (x.e instanceof HTMLVideoElement) delete stood[i];
        } else if (p.kind === 'live' || p.kind === 'scene') {
          delete stood[i];
          // Also at opacity 0: it is ready before it is seen.
          const s = p.kind === 'live' ? look(p.from, p.source) : cut = scene(p.run, p.node, w, mine);
          e = s.image; size = { w: s.width, h: s.height };
          if (s.why !== null && opacity > 0.005) says ??= s.why;
        } else if (p.kind !== 'fill' && opacity > 0.005) says ??= 'The page of a puck is shown only on the table.';
        if (opacity <= 0.002) continue;
        c.globalAlpha = Math.min(1, opacity);
        if (whole && !over && (transform || p.kind !== 'fill')) { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
        if (transform) {
          // Seen from above, around the middle: a thousand stands for the height of the picture. The same numbers as in the engine.
          const m = transform.m, to = [m[0], m[2], m[8], m[10], (m[12]! * h) / 1000, (m[14]! * h) / 1000] as [number, number, number, number, number, number];
          if (!to.every(Number.isFinite)) continue;
          c.translate(w / 2, h / 2); c.transform(...to); c.translate(-w / 2, -h / 2);
        }
        if (p.kind === 'fill') { c.fillStyle = css(p.colour); c.fillRect(0, 0, w, h); }
        if (e && size.w && size.h) { if (cut) c.drawImage(e, cut.x, cut.y, cut.w, cut.h, 0, 0, w, h); else c.drawImage(e, 0, 0, w, h); }
        if (transform) c.resetTransform();
      }
      c.globalAlpha = 1;
      return says;
    },
    /** For the tests: how far each film is from the visit, in ms. */
    films: () => [...all.values()].flatMap((p): { file: string; at?: number; ready?: number; images?: number }[] => (p.hap ? [{ file: p.file, images: p.hap.n }] : p.e instanceof HTMLVideoElement ? [{ file: p.file, at: p.e.currentTime * 1000, ready: p.e.readyState }] : [])),
    /** Another version of these is on the disk. */
    changed(files: readonly string[]) { for (const [k, p] of all) if (among(p.file, files)) drop(k, p); },
    /** They are closed, and nobody opens them until the answer is called. */
    hold(files: readonly string[]) { held.add(files); for (const [k, p] of all) if (among(p.file, files)) drop(k, p); return () => { held.delete(files); }; },
    rest() { for (const p of all.values()) if (p.e instanceof HTMLVideoElement) p.e.pause(); },
    stop() { clearInterval(clean); for (const [k, p] of all) drop(k, p); },
  };
}

/** The whole picture of a screen as the piece gives it, or that of one input of a screen with several objects, before it is cut and bent onto a wall. Drawn when somebody asks, so it costs nothing before. */
export function screenPicture(running: Running, pictures: Pictures, output: Id, say?: (why: string | null) => void): (input?: string) => HTMLCanvasElement | null {
  // Several inputs may be asked for in one image: each has its own.
  const all = new Map<string | undefined, CanvasRenderingContext2D>();
  return input => {
    const o = own(running.play.project.room.outputs, output);
    if (o?.kind !== 'screen' && o?.kind !== 'sender') return null;
    const size = o.kind === 'sender' ? o : pictureSize(o), w = 1280, h = Math.max(1, Math.round((w * size.height) / size.width));
    const layers = (input === undefined ? own(running.out.room.screens, output) : own(own(running.out.room.pieces, output), input)) ?? [];
    // An object that gets nothing covers nothing.
    if (input !== undefined && !layers.length) return null;
    let c = all.get(input);
    if (c?.canvas.height !== h) { const e = document.createElement('canvas'); e.width = w; e.height = h; c = e.getContext('2d')!; all.set(input, c); }
    // On black, as in the engine: one that fades in covers what is behind it from the start.
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const why = pictures.draw(c, layers, true);
    say?.(why);
    return c.canvas;
  };
}

/** On the graphics card, although it is read: a film of 1080 lines drawn into a canvas of the processor costs 8 ms, one row read back almost nothing. */
const canvas = (w: number, h: number) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e.getContext('2d', { willReadFrequently: false })!; };
/** What the lights read, laid over their colour as the engine does it: colour × (1 − a) + gamma(picture) × a. */
function sampled(pictures: Pictures, s: Sampled, under: Uint8ClampedArray, n: number, small: Map<number, CanvasRenderingContext2D>, row: CanvasRenderingContext2D): string | null {
  let says: string | null = null;
  if (row.canvas.width !== n) row.canvas.width = n;
  row.setTransform(1, 0, 0, 1, 0, 0); row.clearRect(0, 0, n, 1); row.imageSmoothingQuality = 'high';
  for (const l of s.layers) {
    const wide = pictures.wide(l) ?? WIDE, w = Math.min(512, Math.max(16, Math.round(144 * wide)));
    // One for each shape: giving a canvas another size at each image is slow.
    let c = small.get(w);
    if (!c) { if (small.size > 8) small.clear(); small.set(w, c = canvas(w, 144)); }
    c.clearRect(0, 0, w, 144);
    says = pictures.draw(c, [l], false) ?? says;
    row.setTransform(...rowOf(s, wide, n));
    row.drawImage(c.canvas, 0, 0, wide, 1);
  }
  const over = row.getImageData(0, 0, n, 1).data;
  for (let i = 0; i < n * 4; i += 4) { const a = over[i + 3]! / 255; for (let k = 0; k < 3; k++) under[i + k] = under[i + k]! * (1 - a) + 255 * (over[i + k]! / 255) ** GAMMA * a; }
  return says;
}

/** One window: it fills its parent, and draws only while that has a size. */
export const Preview = memo(function Preview({ running, pictures, output, dark }: { running: Running; pictures: Pictures; output: Id; dark: { readonly current: boolean } }) {
  const ref = useRef<HTMLCanvasElement>(null), says = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const e = ref.current!, c = e.getContext('2d')!, small = new Map<number, CanvasRenderingContext2D>(), row = canvas(1, 1), box = { w: 0, h: 0 };
    const seen = new ResizeObserver(() => { box.w = e.clientWidth; box.h = e.clientHeight; });
    seen.observe(e);
    let told = '', missing: string | null = null;
    const whole = screenPicture(running, pictures, output, why => { missing ??= why; });
    const draw = () => {
      if (!box.w || !box.h) return;
      const o: Project['room']['outputs'][string] | undefined = own(running.play.project.room.outputs, output), f = running.out.room;
      let text: string | null = null;
      if (o?.kind === 'strip') {
        const n = Math.min(4096, Math.max(1, Math.floor(o.count))), v = own(f.strips, output) ?? [], at = [o.order.indexOf('r'), o.order.indexOf('g'), o.order.indexOf('b')], read = own(f.sampled, output);
        if (e.width !== n || e.height !== 1) { e.width = n; e.height = 1; }
        const img = c.createImageData(n, 1);
        for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) img.data[i * 4 + k] = v[i * 3 + at[k]!] ?? 0; img.data[i * 4 + 3] = 255; }
        if (read) text = sampled(pictures, read, img.data, n, small, row);
        if (dark.current) for (let i = 0; i < n * 4; i++) if (i % 4 !== 3) img.data[i] = 0;
        c.putImageData(img, 0, 0);
      } else if (o?.kind === 'screen' || o?.kind === 'sender') {
        const k = Math.min(1, WIDEST / box.w) * devicePixelRatio, w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k));
        if (e.width !== w || e.height !== h) { e.width = w; e.height = h; }
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
        if (o.kind === 'screen' && o.pieces) {
          missing = null;
          // One picture for all the slices that read it.
          const made = new Map<string, HTMLCanvasElement | null>();
          for (const p of o.pieces) { if (p.hidden) continue; const k = inputOf(p); if (!made.has(k)) made.set(k, whole(k)); const e = made.get(k); if (e) lay(c, e, p); }
          text = missing;
        } else if (o.kind === 'screen' && o.picture) { missing = null; const e = whole(); if (e) c.drawImage(e, 0, 0, w, h); text = missing; } else text = pictures.draw(c, own(f.screens, output) ?? [], true);
        if (dark.current) { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
      }
      if (dark.current) text = 'Blackout';
      if ((text ?? '') !== told) { told = text ?? ''; says.current!.textContent = told; says.current!.hidden = !told; }
    };
    const stop = running.subscribe(draw);
    return () => { stop(); seen.disconnect(); };
  }, [running, pictures, output, dark]);
  return <><canvas ref={ref} className="preview" data-kind={own(running.play.project.room.outputs, output)?.kind} /><span ref={says} className="preview-says" hidden /></>;
});

/** What a strip reads, not bent to its line: it fills its parent, and is transparent where nothing is. `onWide`: the shape of the uppermost picture that is seen. */
export const Reads = memo(function Reads({ running, pictures, output, onWide }: { running: Running; pictures: Pictures; output: Id; onWide: (wide: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), tell = useRef(onWide);
  tell.current = onWide;
  useEffect(() => {
    const e = ref.current!, c = e.getContext('2d')!, box = { w: 0, h: 0 }, seen = new ResizeObserver(() => { box.w = e.clientWidth; box.h = e.clientHeight; });
    seen.observe(e);
    let told = 0;
    const stop = running.subscribe(() => {
      if (!box.w || !box.h) return;
      const k = Math.min(1, WIDEST / box.w) * devicePixelRatio, w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k)), layers = own(running.out.room.sampled, output)?.layers ?? [];
      if (e.width !== w || e.height !== h) { e.width = w; e.height = h; }
      c.clearRect(0, 0, w, h); pictures.draw(c, layers, false);
      const top = layers.findLast(l => l.opacity > 0.005 && (l.picture.kind === 'film' || l.picture.kind === 'image' || l.picture.kind === 'live' || l.picture.kind === 'scene')), wide = top ? pictures.wide(top) : null;
      if (wide && Math.abs(wide - told) > 1e-4) { told = wide; tell.current(wide); }
    });
    return () => { stop(); seen.disconnect(); };
  }, [running, pictures, output]);
  return <canvas ref={ref} className="preview reading" />;
});
