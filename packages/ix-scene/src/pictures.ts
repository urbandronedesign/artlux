// The pictures that arrive on the inputs of a scene (a film, an image, a live feed, a mix of them), as textures for its code.
// A picture is a description (ix-contracts, values.ts). Films and images are opened once, however many layers show them; what is mixed,
// moved or laid over each other is drawn on a sheet of its own with the 2D canvas, in the same colours and by the same rules as the preview of a screen.
import * as THREE from 'three';
import type { Id, Picture, RunId } from '@artlux/ix-contracts';
import { pictureUrl, type SceneFiles } from './assets.ts';
import { Film, type Screen } from './film.ts';
import { large, photo, upsideDown, type Upright } from './photo.ts';

/** `camera`: only for a *VideoIn*. No picture of the document says so: which camera is open is not for the code of a scene to choose.
 *  `code`: on the table, the picture of a *ThreeJS* (`<run>/<node>`), which the page of the studio draws. */
export interface LiveName { from: 'ndi' | 'spout' | 'camera' | 'code'; source: string }
/** What the app sends for a live source: its newest picture, or why there is none ('': the node has said it itself). */
export type LiveSaid = LiveName & { kind: 'live'; image: ImageBitmap | null; why: string | null };
type Drawable = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
interface Leaf { texture: THREE.Texture; image: Drawable | null; w: number; h: number; wrong: string | null }
interface Kept { used: number; close(): void }
/** `of`: what a large photo is decoded from. `sent`: its texture for ix-draw, once somebody asked; null while it is made. */
interface Still extends Kept, Leaf { of: Upright | null; type: string; sent?: THREE.Texture | null; drop?: () => void }
interface Reel extends Kept { film: Film | null; wrong: string | null }
interface Played extends Kept { screen: Screen | null; reel: Reel }
interface Fed extends Kept, Leaf { why: string | null }
interface Sheet extends Kept { c: CanvasRenderingContext2D; texture: THREE.Texture; /** What is on it, when nothing in it moves. */ told: string }
/** The picture that another node draws. Null: it is not there (yet). A text: why it cannot be shown. */
export type OtherScene = (run: RunId, node: Id) => HTMLCanvasElement | string | null;
export interface Size { width: number; height: number }

/** Some seconds: a mix that goes back and forth must not open a film each time. */
const KEEP_MS = 4000;
const DEEP = 8, MANY = 24;
const TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif' };
const short = (f: string): string => f.slice(f.lastIndexOf('/') + 1), css = (c: { r: number; g: number; b: number }) => `rgb(${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(' ')})`;
const paper = (w: number, h: number): CanvasRenderingContext2D => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e.getContext('2d')!; };
/** A canvas as a texture. three.js keeps the size a texture had first, so another size begins again. */
const look = (e: HTMLCanvasElement): THREE.Texture => { const t = new THREE.Texture(e); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; size(t, e.width, e.height); return t; };
/** For the author: `inputs.Film.userData.width`. The image of a texture says it differently for a film, a canvas and a picture. */
const size = (t: THREE.Texture, width: number, height: number) => { if (t.userData.width === width && t.userData.height === height) return; if (t.userData.width) t.dispose(); t.userData.width = width; t.userData.height = height; };

export class Pictures {
  private readonly stills = new Map<string, Still>();
  private readonly reels = new Map<string, Reel>();
  private readonly played = new Map<string, Played>();
  private readonly fed = new Map<string, Fed>();
  private readonly sheets = new Map<string, Sheet>();
  private now = performance.now();
  private many = 0;
  private readonly files: SceneFiles;
  /** On the table a page of its own draws them. */
  other: OtherScene = () => 'A 3D scene cannot be a picture on the table.';
  constructor(files: SceneFiles) { this.files = files; }

  /** Once for each image, before anything is asked. */
  begin(): void {
    this.now = performance.now();
    for (const all of [this.sheets, this.played, this.stills, this.fed, this.reels] as Map<string, Kept>[]) for (const [k, x] of all) if (this.now - x.used > KEEP_MS) { all.delete(k); x.close(); }
  }
  /** The texture of this input, always the same one while the same thing is shown, or null: nothing arrives, or it is still being opened. `refresh` fills it. */
  texture(p: Picture | null, key: string, area: Size, say: (text: string) => void): THREE.Texture | null {
    if (!p) return null;
    this.many = 0;
    if (p.kind === 'fill' || p.kind === 'mix' || p.kind === 'placed' || p.kind === 'stack' || p.kind === 'scene') {
      // Opened now, so that all of it gets ready together.
      this.ask(p, 0, say);
      return this.sheet(key, p.kind === 'fill' ? { width: 4, height: 4 } : area).texture;
    }
    const l = this.leaf(p, say);
    return l?.image ? l.texture : null;
  }
  /** Draws what is mixed. In the studio this comes after the scenes it shows were drawn. */
  refresh(p: Picture | null, key: string, say: (text: string) => void): void {
    const s = this.sheets.get(key);
    if (!p || !s) return;
    const told = this.still(p) ? JSON.stringify(p) : '';
    if (told && told === s.told) return;
    this.many = 0;
    s.told = this.draw(s.c, p, key, 0, say) ? told : '';
    s.texture.needsUpdate = true;
  }
  /** Nothing in it changes by itself. */
  private still(p: Picture | null): boolean { return !p || p.kind === 'image' || p.kind === 'fill' || p.kind === 'mix' && this.still(p.a) && this.still(p.b) || p.kind === 'placed' && this.still(p.picture) || p.kind === 'stack' && p.layers.every(l => this.still(l.picture)); }
  private ask(p: Picture | null, deep: number, say: (text: string) => void): void {
    if (!p || deep > DEEP || ++this.many > MANY) return;
    if (p.kind === 'mix') { this.ask(p.a, deep + 1, say); this.ask(p.b, deep + 1, say); }
    else if (p.kind === 'placed') this.ask(p.picture, deep + 1, say);
    else if (p.kind === 'stack') for (const l of p.layers) this.ask(l.picture, deep + 1, say);
    else if (p.kind !== 'fill' && p.kind !== 'scene') this.leaf(p, say);
  }
  private sheet(key: string, { width, height }: Size): Sheet {
    let s = this.sheets.get(key);
    if (!s) { const c = paper(width, height), texture = look(c.canvas); this.sheets.set(key, s = { c, texture, told: '', used: 0, close: () => texture.dispose() }); }
    if (s.c.canvas.width !== width || s.c.canvas.height !== height) { s.c.canvas.width = width; s.c.canvas.height = height; size(s.texture, width, height); s.told = ''; }
    s.used = this.now;
    return s;
  }
  /** Gives false when a part of it is not there yet. */
  private draw(c: CanvasRenderingContext2D, p: Picture | null, key: string, deep: number, say: (text: string) => void): boolean {
    const { width: w, height: h } = c.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
    if (deep > DEEP || ++this.many > MANY) { say('This mix is too large: a part of it is not shown.'); return true; }
    let whole = true;
    /** One part of it, as it stands on a screen: whole, in the middle. A part that is a mix itself has a sheet of its own first, or fading it would show what lies under it. */
    const put = (q: Picture | null, alpha: number, n: number) => {
      if (!q) return;
      let e: Drawable | null = null, ew = w, eh = h;
      if (q.kind === 'mix' || q.kind === 'placed' || q.kind === 'stack') { if (alpha > 0.002) { const s = this.sheet(`${key}/${n}`, { width: w, height: h }); whole = this.draw(s.c, q, `${key}/${n}`, deep + 1, say) && whole; e = s.c.canvas; } }
      else if (q.kind === 'fill') { if (alpha > 0.002) { c.globalAlpha = alpha; c.fillStyle = css(q.colour); c.fillRect(0, 0, w, h); } return; }
      else if (q.kind === 'scene') { const o = this.other(q.run, q.node); if (typeof o === 'string') say(o); else if (o) { e = o; ew = o.width; eh = o.height; } else whole = false; }
      else { const l = this.leaf(q, say); if (l?.image) { e = l.image; ew = l.w; eh = l.h; } else whole = false; }
      if (!e || !ew || !eh || alpha <= 0.002) return;
      const k = Math.min(w / ew, h / eh);
      c.globalAlpha = Math.min(1, alpha); c.drawImage(e, (w - ew * k) / 2, (h - eh * k) / 2, ew * k, eh * k);
    };
    if (p?.kind === 'mix') {
      const k = Number.isFinite(p.amount) ? Math.min(1, Math.max(0, p.amount)) : 0;
      put(p.a, 1 - k, 0);
      // Added, not laid over: so in the middle of a change there is no dark moment, and what is see-through stays so.
      c.globalCompositeOperation = 'lighter'; put(p.b, k, 1); c.globalCompositeOperation = 'source-over';
    } else if (p?.kind === 'stack') p.layers.forEach((l, n) => put(l.picture, l.opacity, n));
    else if (p?.kind === 'placed') {
      // Seen from above, around the middle: a thousand stands for the height of the picture. The same numbers as in the engine.
      const m = p.transform.m, to = [m[0], m[2], m[8], m[10], m[12]! * h / 1000, m[14]! * h / 1000] as [number, number, number, number, number, number];
      if (to.every(Number.isFinite)) { c.translate(w / 2, h / 2); c.transform(...to); c.translate(-w / 2, -h / 2); put(p.picture, 1, 0); c.setTransform(1, 0, 0, 1, 0, 0); }
    } else put(p, 1, 0);
    c.globalAlpha = 1;
    return whole;
  }

  /** A film, an image, a feed as it is now. `card`: ix-draw asks, which only puts it on the card: a large photo has a texture of its own for that. */
  single(p: Picture, say: (text: string) => void, card = false): { texture: THREE.Texture; width: number; height: number } | null {
    const l = this.leaf(p, say);
    if (!l?.image) return null;
    const texture = card && p.kind === 'image' ? this.sent(this.stills.get(p.file)!) : l.texture;
    return texture && { texture, width: l.w, height: l.h };
  }
  private sent(s: Still): THREE.Texture | null {
    if (s.sent !== undefined) return s.sent;
    if (!s.of || !large(s.w, s.h) || typeof createImageBitmap !== 'function') return s.sent = s.texture;
    s.sent = null;
    let over = false;
    s.drop = () => { over = true; };
    // Where no bitmap can be made, the `<img>` as before.
    void photo(s.image as HTMLImageElement, s.of, s.type).then(x => { if (over) { x.close(); return; } s.drop = x.close; s.sent = x.texture; }, () => { s.sent = s.texture; });
    s.of = null;
    return null;
  }
  private leaf(p: Picture, say: (text: string) => void): Leaf | null {
    const l = p.kind === 'image' ? this.image(p.file) : p.kind === 'film' ? this.film(p) : p.kind === 'live' ? this.live(p) : null;
    if (!l) { if (p.kind === 'page') say('The page of a puck cannot be a picture in a scene.'); return null; }
    if (l.wrong) say(l.wrong);
    return l;
  }
  private image(file: string): Leaf {
    let s = this.stills.get(file);
    if (!s) {
      const e = new Image(), texture = new THREE.Texture(e);
      let free = () => {}, over = false;
      texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
      const ext = file.split('.').at(-1)!.toLowerCase(), type = TYPES[ext] ?? '';
      const made: Still = s = { used: 0, texture, image: null, w: 0, h: 0, wrong: null, of: null, type, close() { over = true; made.drop?.(); texture.dispose(); free(); e.src = ''; } };
      this.stills.set(file, s);
      void this.files.read(file).then(async b => {
        if (over) return;
        const bytes = new Uint8Array(b), at = await pictureUrl(bytes, type); if (over) { at.free(); return; } free = at.free;
        // Not `decode()`: in a window that nobody sees it never ends.
        const there = new Promise<void>((yes, no) => { e.onload = () => yes(); e.onerror = () => no(new Error('This is no image a browser can show.')); });
        e.src = at.url;
        await there;
        if (over) return;
        // A drawing (SVG) may say no size.
        made.w = e.naturalWidth || 1024; made.h = e.naturalHeight || 1024; size(texture, made.w, made.h); made.of = upsideDown(bytes, ext); made.image = e; texture.needsUpdate = true;
      }).catch(x => { if (!over) made.wrong = `${short(file)}: ${x instanceof Error ? x.message : String(x)}`; });
    }
    s.used = this.now;
    return s;
  }
  private film(p: Extract<Picture, { kind: 'film' }>): Leaf {
    let r = this.reels.get(p.file);
    if (!r) {
      let url = '', over = false, film: Film | null = null;
      const made: Reel = r = { used: 0, film: null, wrong: null, close() { over = true; film?.dispose(); URL.revokeObjectURL(url); } };
      this.reels.set(p.file, r);
      void (async () => {
        if (!this.files.url) url = URL.createObjectURL(new Blob([new Uint8Array(await this.files.read(p.file))], { type: /\.webm$/i.test(p.file) ? 'video/webm' : 'video/mp4' }));
        if (over) { URL.revokeObjectURL(url); return; }
        film = new Film(this.files.url?.(p.file) ?? url, short(p.file), () => {});
        await film.open();
        if (!over) made.film = film;
      })().catch(x => { if (!over) made.wrong = x instanceof Error ? x.message : String(x); });
    }
    r.used = this.now;
    // The same player in two places is the same moment: one is enough.
    const key = `${p.player} ${p.file}`, reel = r;
    let s = this.played.get(key);
    // Its film was thrown away and opened again (saved on the disk).
    if (s && s.reel !== reel) { s.close(); this.played.delete(key); s = undefined; }
    if (!s) { const made: Played = s = { used: 0, screen: null, reel, close() { made.screen?.close(); } }; this.played.set(key, s); }
    s.used = this.now;
    if (!s.screen && r.film) s.screen = r.film.screen();
    const x = s.screen;
    x?.at(p.time / 1000, p.playing);
    if (x && r.film) size(x.texture, r.film.width, r.film.height);
    return { texture: x?.texture as THREE.Texture, image: x?.seen ? x.video : null, w: r.film?.width ?? 0, h: r.film?.height ?? 0, wrong: r.wrong ?? r.film?.wrong ?? null };
  }

  // ── Live: the app receives them, and sends the newest picture of each (link-parts.ts) ──
  private live(p: LiveName): Leaf {
    const key = `${p.from}/${p.source}`;
    let s = this.fed.get(key);
    if (!s) { const c = paper(1, 1), texture = look(c.canvas); this.fed.set(key, s = { used: 0, texture, image: null, w: 0, h: 0, why: null, wrong: null, close: () => texture.dispose() }); }
    s.used = this.now;
    s.wrong = s.why;
    return s;
  }
  /** The picture of this code is still on its way: it was never here, and nobody has said that it will not come. */
  comes(key: string): boolean { const s = this.fed.get(`code/${key}`); return !s || !s.image && s.why === null; }
  /** What the app should send now. */
  get wants(): LiveName[] { return [...this.fed.keys()].sort().map(k => { const i = k.indexOf('/'); return { from: k.slice(0, i) as LiveName['from'], source: k.slice(i + 1) }; }); }
  hear(m: LiveSaid): void {
    const s = this.fed.get(`${m.from}/${m.source}`);
    if (s) {
      s.why = m.why;
      if (m.image) { const e = s.texture.image as HTMLCanvasElement; if (e.width !== m.image.width || e.height !== m.image.height) { e.width = m.image.width; e.height = m.image.height; size(s.texture, e.width, e.height); } const c = e.getContext('2d')!; c.clearRect(0, 0, e.width, e.height); c.drawImage(m.image, 0, 0); s.image = e; s.w = e.width; s.h = e.height; s.texture.needsUpdate = true; } else { s.image = null; s.w = s.h = 0; }
    }
    m.image?.close();
  }

  /** All films that play: for the tests, and to wait for the exact image. */
  get screens(): Screen[] { return [...this.played.values()].flatMap(x => x.used === this.now && x.screen ? [x.screen] : []); }
  /** Something that was asked for in this image is still being opened. */
  get opening(): boolean { return [...this.stills.values()].some(x => x.used === this.now && (!x.image || x.sent === null) && !x.wrong) || [...this.played.values()].some(x => x.used === this.now && !x.screen?.seen && !x.reel.wrong && !x.reel.film?.wrong); }
  /** Another version of these is on the disk. */
  changed(files: readonly string[]): void {
    for (const f of files) for (const all of [this.stills, this.reels] as Map<string, Kept>[]) { all.get(f)?.close(); all.delete(f); }
    for (const s of this.sheets.values()) s.told = '';
  }
  dispose(): void { for (const all of [this.sheets, this.played, this.stills, this.fed, this.reels] as Map<string, Kept>[]) { for (const x of all.values()) x.close(); all.clear(); } }
}

/** With these the shaders are made ready before a real picture arrives: one like an image, one like a film, which has another shader. */
export function samples(): THREE.Texture[] {
  return [false, true].map(film => { const c = paper(4, 4); c.fillStyle = '#888'; c.fillRect(0, 0, 4, 4); const t = look(c.canvas); if (film) Object.assign(t, { isVideoTexture: true, update() {} }); t.needsUpdate = true; return t; });
}
