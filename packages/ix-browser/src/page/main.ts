// The page that draws the outputs. One context of the graphics card for all windows, so a film is there once, however many projectors show it. The windows are empty pages of the same process that this one
// opens itself: a finished picture goes into them as an ImageBitmap, without a copy. It draws when a tick comes, never by a clock of its own, and answers each tick.
import { HELLO, PORT } from '../wire.ts';
import type { Doc, FromPage, PortFor, Projector, Reads, Tick, ToPage } from '../wire.ts';
import { AT_REST, Painter, placeOf, plain, tooLarge } from './gl.ts';
import type { BakedMap, Layer, Tex } from './gl.ts';
import { hearFingers } from './glass.ts';
import { hapTurns } from './hap-turns.ts';
import { byteOf, cellOf, ledsOf } from './leds.ts';
import { isOpen, open } from './sources.ts';
import { createSends } from './sends.ts';
import type { Line, Source } from './sources.ts';

/** New images are waited for so long; until then the old picture stays. The engine reads them at once, so it waits as well. */
const READING = 1000, IMAGE_KEPT = 10_000, BUSY = 3, AGAIN = [500, 1000, 2000, 5000];
/** The processor draws here: too slow for a room, and an author would look for the fault elsewhere. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i;

let port: MessagePort | null = null;
const queue: FromPage[] = [], tell = (m: FromPage, give: Transferable[] = []) => { if (port) port.postMessage(m, give); else queue.push(m); };
const canvas = new OffscreenCanvas(16, 16);
let paint: Painter | null = null;

const lines = new Map<string, { line: Line; take(p: MessagePort): void; lose(): void }>();
/** Another process may end and come again: then all that is wanted is asked for once more. */
function lineTo(what: 'hap' | 'ndi' | 'spout'): Line {
  const had = lines.get(what); if (had) return had.line;
  let p: MessagePort | null = null, fell = 0; const ears = new Map<string, Set<(m: unknown) => void>>(), late: unknown[] = [], feeds = what !== 'hap', put = (m: unknown) => { if (p) p.postMessage(m); else if (!feeds) late.push(m); }, want = () => put({ want: [...ears.keys()] });
  const line: Line = {
    send(m) { put(m); },
    hear(key, f) { const all = ears.get(key) ?? new Set(); ears.set(key, all.add(f)); if (feeds && all.size === 1) want(); return () => { all.delete(f); if (!all.size) { ears.delete(key); if (feeds) want(); } }; },
  };
  const need = () => setTimeout(() => tell({ kind: 'needs', port: what }), AGAIN[Math.min(fell++, AGAIN.length - 1)]), turns = feeds ? null : hapTurns(line);
  lines.set(what, { line: turns ?? line,
  // The process for HAP has ended (the app says so): another one is asked for, and the film that ends it is looked for.
  lose() { p?.close(); p = null; late.length = 0; turns?.lost(); need(); }, take(n) { p?.close(); p = n;
    // The process that receives live pictures may die.
    n.addEventListener('close', () => { if (p !== n || !feeds) return; p = null; need(); });
    n.onmessage = e => { const m = e.data as { source?: string; film?: string; picture?: unknown; data?: unknown }; if (m.picture || m.data) fell = 0; for (const f of [...ears.get(m.source ?? m.film ?? '') ?? []]) f(m); }; if (feeds) want(); else for (const m of late.splice(0)) n.postMessage(m); } });
  tell({ kind: 'needs', port: what });
  return turns ?? line;
}

// ── the document ──
interface Play { doc: Doc; src: Map<string, Source>; since: number }
let now: Play | null = null, next: Play | null = null, held: Tick | null = null;
/** Images that left a document a moment ago: the next one often has them again. */
const spare = new Map<string, { s: Source; until: number }>();
const nameOf = (key: string, s: { kind: string; path?: string; name?: string }) => `${s.kind}|${s.kind === 'image' ? '' : key}|${s.path ?? s.name}`;
function begin(doc: Doc): void {
  const src = new Map<string, Source>(), had = (id: string) => { const k = spare.get(id); if (k) { spare.delete(id); return k.s; } return next?.src.get(id) ?? now?.src.get(id); };
  for (const [key, s] of Object.entries(doc.sources)) if (isOpen(s)) { const id = nameOf(key, s); if (!src.has(id)) src.set(id, had(id) ?? open({ paint: paint!, tell, port: lineTo }, key, s)); }
  // One that was never shown.
  if (next) leave(next, new Set([...src.values(), ...now?.src.values() ?? []]));
  next = { doc, src, since: performance.now() };
}
function leave(old: Play, keep: ReadonlySet<Source>): void { for (const [id, s] of old.src) if (!keep.has(s)) { if (id.startsWith('image|') && s.tex) spare.set(id, { s, until: performance.now() + IMAGE_KEPT }); else s.close(); } }
function change(): void {
  const old = now; now = next; next = null; if (old) leave(old, new Set(now!.src.values()));
  const { sources, projectors } = now!.doc;
  for (const [k, c] of comps) if (sources[k]?.kind !== 'comp') { paint!.drop(c.tex); comps.delete(k); }
  for (const [k, b] of maps) if (!projectors.some(p => p.baked?.key === k)) { if (b.map) paint!.dropBaked(b.map); maps.delete(k); }
  paint!.forget(k => projectors.some(p => k.startsWith(`${p.id}/`)));
  asked = null; sends.want(now!.doc.sends);
}
const waits = () => !!next && [...next.src.values()].some(s => !s.ready) && performance.now() - next.since < READING;

// ── what is drawn ──
const comps = new Map<string, { tex: Tex; is: string; gen: number }>(), fills = new Map<string, { tex: Tex; is: string; gen: number }>(), scenes = new Map<string, { tex: Tex; gen: number }>();
let gens = 0;
function pictureOf(key: string, t: Tick): { tex: Tex; gen: number } | null {
  const s = now!.doc.sources[key]; if (!s) return null;
  if (s.kind === 'fill') {
    const c = t.colour[key] ?? [0, 0, 0, 1], is = c.join(); let f = fills.get(key);
    if (f?.is !== is) { const px = Uint8Array.from(c, v => byteOf(Math.fround(Math.min(1, Math.max(0, v))) * 255)); f = { tex: f?.tex ?? paint!.texture(1, 1), is, gen: ++gens }; fills.set(key, f); paint!.put(f.tex, px); }
    return f;
  }
  if (s.kind === 'scene') return scenes.get(s.name) ?? null;
  if (s.kind === 'comp') return comps.get(key) ?? null;
  const x = now!.src.get(nameOf(key, s)); return x?.tex ? { tex: x.tex, gen: x.gen } : null;
}
/** One screen, or the small picture that a strip reads. Drawn again only when something in it is new. */
function compose(key: string, t: Tick): void {
  const s = now!.doc.sources[key]; if (s?.kind !== 'comp') return;
  const alpha = t.comp[key] ?? {}, place = t.place[key], layers: Layer[] = [], is: unknown[] = [s.w, s.h];
  for (const l of s.layers) {
    const p = pictureOf(l.key, t), a = Math.min(1, Math.max(0, alpha[l.key] ?? 1)); if (!p || a <= 0) continue;
    const at = place && placeOf(place[l.key]) || (place && tooLarge(p.tex, s.w, s.h) ? AT_REST : null);
    layers.push({ tex: p.tex, alpha: a, blend: l.blend, place: at }); is.push(l.key, p.gen, a, l.blend, at);
  }
  const text = JSON.stringify(is); let c = comps.get(key); if (c?.is === text) return;
  if (!c || c.tex.w !== s.w || c.tex.h !== s.h) { if (c) paint!.drop(c.tex); c = { tex: paint!.texture(s.w, s.h), is: '', gen: 0 }; comps.set(key, c); }
  paint!.compose(c.tex, layers); c.is = text; c.gen = ++gens;
}

/** The files of a calibration. Until they are read the window stays black: beside its place a picture is worse than none. */
const maps = new Map<string, { map: BakedMap | null }>();
function bakedOf(b: NonNullable<Projector['baked']>): BakedMap | null {
  let m = maps.get(b.key);
  if (!m) {
    maps.set(b.key, m = { map: null }); const mine = m, bytes = async (url: string, n: number) => { const r = await fetch(url), x = r.ok ? await r.arrayBuffer() : null; if (x?.byteLength !== n) throw new Error('the calibration file is not complete'); return x; };
    void (async () => { const uv = new Float32Array(await bytes(b.uv, b.w * b.h * 12)), a = b.alpha && { w: b.alpha.w, h: b.alpha.h, px: new Uint8Array(await bytes(b.alpha.file, b.alpha.w * b.alpha.h)) }; if (maps.get(b.key) === mine) mine.map = paint!.bakedMap(b.w, b.h, uv, a); })().catch(e => tell({ kind: 'bad', key: b.key, path: b.uv, why: String(e?.message ?? e), film: false }));
  }
  return m.map;
}

interface Out { id: string; name: string; w: number; h: number; win: Window | null; ctx: ImageBitmapRenderingContext | null; el: HTMLCanvasElement | null; is: string; first: boolean; /** Its fingers are not heard any more. */ deaf: (() => void) | null }
const outs = new Map<string, Out>(); let hidden = false;
function windows(list: { id: string; name: string; w: number; h: number }[]): void {
  for (const [name, o] of outs) if (!list.some(x => x.name === name)) { o.deaf?.(); if (o.win && !o.win.closed) o.win.close(); outs.delete(name); }
  for (const x of list) {
    let o = outs.get(x.name);
    if (!o) {
      outs.set(x.name, o = { ...x, win: open_(x.name), ctx: null, el: null, is: '', first: false, deaf: null });
      const d = o.win?.document;
      if (d) { o.deaf = hearFingers(o.win!, x.name, tell); d.body.style.cssText = 'margin:0;background:#000;overflow:hidden;cursor:none'; o.el = d.createElement('canvas'); o.el.style.display = 'block'; d.body.append(o.el); o.ctx = o.el.getContext('bitmaprenderer', { alpha: false }); }
    }
    Object.assign(o, { id: x.id, w: x.w, h: x.h, is: '' });
  }
  paint!.sizes([...outs.values()]);
  const w = Math.max(16, ...[...outs.values()].map(o => o.w)), h = Math.max(16, ...[...outs.values()].map(o => o.h));
  // The largest for all of them: another size for each window would make the card's memory new at every picture.
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}
const open_ = (name: string) => window.open('about:blank', name);

function project(o: Out): boolean {
  const p = now!.doc.projectors.find(x => x.id === o.id); if (!p) { paint!.dark(); return false; }
  const seen = (surface: string) => comps.get(surface);
  if (p.pieces) {
    const all = p.pieces.flatMap(q => { const c = seen(q.surface); return c ? [{ p: q, tex: c.tex }] : []; }), only = all.length === 1 && plain(all[0]!.p) ? all[0]! : null;
    if (only) paint!.warp(p.id, only.tex, only.p, p.machine, null, o.w, o.h); else if (all.length) paint!.stack(p.id, all, p.machine, o.w, o.h); else paint!.dark();
    return true;
  }
  const c = seen(p.surface), b = p.baked && bakedOf(p.baked);
  if (!c || (p.baked && !b)) paint!.dark(); else if (b) paint!.baked(p.id, c.tex, b, p.lay, p.machine, p.mask, o.w, o.h); else paint!.warp(p.id, c.tex, p.lay, p.machine, p.mask, o.w, o.h);
  return true;
}
const isOf = (o: Out) => { const p = now!.doc.projectors.find(x => x.id === o.id); return `${now!.doc.rev} ${o.w} ${o.h} ${p?.baked ? !!bakedOf(p.baked) : ''} ${(p?.pieces ? p.pieces.map(q => q.surface) : [p?.surface ?? '']).map(s => comps.get(s)?.gen ?? 0)}`; };
function present(o: Out): void {
  const is = isOf(o); if (o.is === is || !project(o)) return;
  o.is = is; paint!.show(canvas, o.w, o.h);
  const b = canvas.transferToImageBitmap();
  if (o.el && o.win) { const k = 1 / (o.win.devicePixelRatio || 1); o.el.style.width = `${b.width * k}px`; o.el.style.height = `${b.height * k}px`; }
  // A window that nobody sees frees its pictures only once a second, sixty at a time, and all others wait for that.
  if (o.ctx && !hidden) o.ctx.transferFromImageBitmap(b); else b.close();
  if (!o.first) { o.first = true; tell({ kind: 'first', name: o.name }); }
}

// ── the lamps that read a picture ──
interface Reading { rev: number; n: number; fence: WebGLSync | null; of: { r: Reads; c: { cells: number; w: number }; buf: WebGLBuffer | null; from: number }[] }
const reading: Reading[] = []; let asked: string | null = null;
function read(t: Tick): void {
  const { reads, rev } = now!.doc; if (!reads.length) return;
  const { gl } = paint!, is = reads.map(r => comps.get(r.surface)?.gen ?? 0).join();
  if (is === asked) { reading.push({ rev, n: t.n, fence: null, of: [] }); return; }
  asked = is; const bufs = new Map<string, number>(), of: Reading['of'] = [];
  for (const r of reads) {
    const c = comps.get(r.surface); if (!c) continue;
    const from = bufs.get(r.surface); if (from === undefined) bufs.set(r.surface, of.length);
    of.push({ r, c: { cells: cellOf(r), w: c.tex.w }, buf: from === undefined ? paint!.ask(c.tex, c.tex.h / 2 - 2, 4) : null, from: from ?? of.length });
  }
  reading.push({ rev, n: t.n, fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), of }); gl.flush();
}
let looking = false;
const sends = createSends({ paint: () => paint!, need: by => tell({ kind: 'needs', port: `send-${by}` }) });
function look(): void {
  const { gl } = paint!, more = sends.look();
  while (reading.length) {
    const x = reading[0]!;
    if (x.fence) { const s = gl.clientWaitSync(x.fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) break; gl.deleteSync(x.fence); if (s === gl.WAIT_FAILED) { reading.shift(); continue; } }
    reading.shift();
    if (!x.fence) { tell({ kind: 'leds', rev: x.rev, n: x.n, leds: null }); continue; }
    const rows = x.of.map(y => (y.buf ? paint!.take(y.buf, y.c.w * 16) : null));
    tell({ kind: 'leds', rev: x.rev, n: x.n, leds: Object.fromEntries(x.of.map(y => [y.r.id, ledsOf(rows[y.from]!, y.c.w, y.c.cells, y.r)])) });
  }
  if ((reading.length || more) && !looking) { looking = true; setTimeout(() => { looking = false; safely(look); }, 1); }
}

// ── a frame ──
const fences: WebGLSync[] = [];
/** The card is behind: more work only makes all of it late. */
function busy(): boolean { const { gl } = paint!; while (fences.length && gl.getSyncParameter(fences[0]!, gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(fences.shift()!); return fences.length >= BUSY; }
function tick(t: Tick): void {
  if (held) { tell({ kind: 'drew', n: held.n, drawn: false }); held = null; }
  if (next && t.rev === next.doc.rev) { if (waits()) { held = t; for (const [key, s] of Object.entries(next.doc.sources)) if (s.kind === 'hap') next.src.get(nameOf(key, s))!.now(t.at[key]); setTimeout(safely, 5, again); return; } change(); }
  if (!now || t.rev !== now.doc.rev || busy()) return tell({ kind: 'drew', n: t.n, drawn: false });
  const { gl } = paint!, { sources, projectors, reads, sends: sent } = now.doc;
  for (const [key, s] of Object.entries(sources)) if (isOpen(s)) now.src.get(nameOf(key, s))!.now(t.at[key]);
  for (const key of new Set([...projectors.flatMap(p => (p.pieces ? p.pieces.map(q => q.surface) : [p.surface])), ...reads.map(r => r.surface), ...sent.map(s => s.surface)])) compose(key, t);
  // First: they are waited for, and the windows are not.
  read(t); sends.go(s => comps.get(s.surface));
  for (const o of outs.values()) present(o);
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (f) fences.push(f); gl.flush();
  for (const [id, x] of spare) if (x.until < performance.now()) { spare.delete(id); x.s.close(); }
  tell({ kind: 'drew', n: t.n, drawn: true }); look();
}
function again(): void { if (!held) return; if (waits()) { setTimeout(safely, 5, again); return; } const t = held; held = null; tick(t); }

// ── what the hidden page draws ──
/** ix-engine holds three (scenes.ts). When it is slow to give them back, the hidden page gets no word and waits. */
const HELD = 6, LARGEST = 16_384;
const images = new Map<number, ImageBitmap>(); let imaged = 0, sheet: Tex | null = null, from: MessagePort | null = null, owed = false;
function studio(p: MessagePort): void {
  from?.close(); from = p; owed = false;
  p.onmessage = e => {
    // That page runs code of the project: whatever else comes from it is nothing.
    const b = (e.data as { image?: unknown } | null)?.image; if (!(b instanceof ImageBitmap)) return;
    if (p !== from || !b.width || b.width > LARGEST || b.height > LARGEST || images.size >= HELD * 2) return b.close();
    images.set(++imaged, b); tell({ kind: 'painted', image: imaged, w: b.width, h: b.height });
    if (images.size < HELD) p.postMessage('taken'); else owed = true;
  };
}
function free(image: number): void { images.get(image)?.close(); images.delete(image); if (owed && images.size < HELD) { owed = false; from?.postMessage('taken'); } }
function scene(n: number, image: number, of: Extract<ToPage, { kind: 'scene' }>['of']): void {
  const b = images.get(image); if (!b) return tell({ kind: 'sceneFree', n, why: 'its image is gone' });
  if (sheet?.w !== b.width || sheet.h !== b.height) { paint!.drop(sheet); sheet = paint!.texture(b.width, b.height, 1); }
  paint!.put(sheet, b);
  for (const { key, x, y, w, h } of of) { let s = scenes.get(key); if (!s || s.tex.w !== w || s.tex.h !== h) { if (s) paint!.drop(s.tex); s = { tex: paint!.texture(w, h), gen: 0 }; scenes.set(key, s); } paint!.cut(sheet, x, y, s.tex); s.gen = ++gens; }
  tell({ kind: 'sceneFree', n, why: '' });
}

/** An error that nobody catches would leave a tick without its answer: the outputs stay as they are, and nobody knows why. A lost card also makes errors, sometimes before it is said. */
function safely(f: () => void): void {
  try { f(); } catch (e) { console.error(e); tell(paint?.gl.isContextLost() ? { kind: 'lost' } : { kind: 'failed', why: e instanceof Error ? e.message : String(e) }); }
}
function hear(m: ToPage, ports: readonly MessagePort[]): void {
  if (m.kind === 'tick') tick(m.tick); else if (m.kind === 'doc') begin(m.doc); else if (m.kind === 'ping') tell({ kind: 'pong', n: m.n });
  else if (m.kind === 'windows') { hidden = m.hidden; windows(m.list); }
  else if (m.kind === 'scene') scene(m.n, m.image, m.of); else if (m.kind === 'sceneGone') { paint!.drop(scenes.get(m.key)?.tex); scenes.delete(m.key); }
  else if (m.kind === 'free') free(m.image);
  else if (m.kind === 'hapGone') lines.get('hap')?.lose();
  else if (m.kind === 'port') { if (m.for === 'studio') studio(ports[0]!); else if (m.for === 'send-ndi' || m.for === 'send-spout') sends.port(m.for === 'send-ndi' ? 'ndi' : 'spout', ports[0]!); else { lineTo(m.for); lines.get(m.for)!.take(ports[0]!); } }
  else if (m.kind === 'shoot') { const o = [...outs.values()].find(x => x.id === m.id); if (!o || !now || !project(o)) tell({ kind: 'shot', ask: m.ask, w: 0, h: 0, rgba: null }); else tell({ kind: 'shot', ask: m.ask, w: o.w, h: o.h, rgba: paint!.read(o.w, o.h) }); }
}

function start(): void {
  // No answer to the project's code or to anybody else: only the preload has the word, and only once.
  addEventListener('message', e => {
    if (e.source !== window || e.data !== PORT || !e.ports[0] || port) return;
    port = e.ports[0]; port.onmessage = x => safely(() => hear(x.data as ToPage, x.ports)); for (const m of queue.splice(0)) tell(m);
  });
  postMessage(HELLO, '*');
  const no = (why: string) => tell({ kind: 'refused', why });
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return no('This PC has no graphics card that Chromium can use (WebGL2).');
  // `contextlost` is the name for 2D pictures; WebGL has its own, also here.
  canvas.addEventListener('webglcontextlost', () => tell({ kind: 'lost' }));
  const names = gl.getExtension('WEBGL_debug_renderer_info'), adapter = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (SOFTWARE.test(adapter) && !new URLSearchParams(location.search).has('software')) return no(`No graphics card is used here, only the processor (${adapter}): too slow for the outputs.`);
  try { paint = new Painter(gl); } catch (e) { return no(e instanceof Error ? e.message : String(e)); }
  tell({ kind: 'up', adapter });
}
start();
export type { PortFor };
