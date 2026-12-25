// Several pictures on one projector, and masks, as the engine puts them together: each in its place, opaque where its shape, its soft edge and its mask let it be, over those behind it.
// Show's own drawing bends each one; the canvas lays them over each other.
import type { Mapping } from '@artlux/ix-contracts';
import { ProjectorGL } from './show-view.js';
import { mesh } from './mapping.ts';
import type { Size } from './mapping.ts';

export interface Sheet { m: Pick<Mapping, 'cornerPin' | 'warp' | 'softEdge' | 'projMask'>; picture: TexImageSource; /** Only this part of it: x, y, width, height, 0 to 1. */ part?: readonly [number, number, number, number]; /** A test picture over it, and how dark it is behind. */ over?: { canvas: HTMLCanvasElement; dim: number } }
type Pen = CanvasRenderingContext2D;
const paper = (): Pen => document.createElement('canvas').getContext('2d')!;
const clear = (c: Pen, { width, height }: Size, colour: string) => { if (c.canvas.width !== width || c.canvas.height !== height) { c.canvas.width = width; c.canvas.height = height; } c.globalCompositeOperation = 'source-over'; c.fillStyle = colour; c.fillRect(0, 0, width, height); };
const lay = (c: Pen, what: TexImageSource, how: GlobalCompositeOperation) => { c.globalCompositeOperation = how; c.drawImage(what as CanvasImageSource, 0, 0, c.canvas.width, c.canvas.height); };
type Box = readonly [x: number, y: number, w: number, h: number];
/** Only where the picture lies: beside it nothing changes, and sixteen slices together cost little more than one. `at`: where the box begins in `what`. */
const within = (c: Pen, what: HTMLCanvasElement, how: GlobalCompositeOperation, b: Box, at: readonly [number, number] = [b[0], b[1]]) => { c.globalCompositeOperation = how; c.drawImage(what, ...at, b[2], b[3], ...b); };
function boxOf(p: readonly (readonly [number, number])[], { width, height }: Size): Box | null {
  let l = 1, t = 1, r = 0, b = 0; for (const [x, y] of p) { l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x); b = Math.max(b, y); }
  const x = Math.max(0, Math.floor(l * width) - 1), y = Math.max(0, Math.floor(t * height) - 1), w = Math.min(width, Math.ceil(r * width) + 1) - x, h = Math.min(height, Math.ceil(b * height) + 1) - y; return w > 0 && h > 0 ? [x, y, w, h] : null;
}

const sizeOf = (p: TexImageSource): Size => (p instanceof HTMLVideoElement ? { width: p.videoWidth, height: p.videoHeight } : p instanceof HTMLImageElement ? { width: p.naturalWidth, height: p.naturalHeight } : p as Size);

export class Stack {
  /** One for each slice: a canvas that gets another size at each image is slow. */
  private cuts: Pen[] = [];
  private cut(k: number, picture: TexImageSource, [x, y, w, h]: readonly [number, number, number, number]): HTMLCanvasElement {
    const c = this.cuts[k] ??= paper(), { width: a, height: b } = sizeOf(picture), width = Math.max(1, Math.round(w * a)), height = Math.max(1, Math.round(h * b)); if (c.canvas.width !== width || c.canvas.height !== height) { c.canvas.width = width; c.canvas.height = height; }
    c.globalCompositeOperation = 'copy'; if (a && b) c.drawImage(picture as CanvasImageSource, x * a, y * b, w * a, h * b, 0, 0, width, height); return c.canvas;
  }
  private view = document.createElement('canvas'); private gl = new ProjectorGL(this.view); private size = '';
  private sum = paper(); private rest = paper(); private mask = paper(); private content = paper(); private white = paper(); private unlit = paper(); private bare = paper();
  /** The graphics driver took it away: it draws no more, and another one must be made. */
  lost = false;
  constructor() { this.view.addEventListener('webglcontextlost', () => { this.lost = true; }); clear(this.white, { width: 2, height: 2 }, '#fff'); }
  /** `light`: the black of the projector is lifted where a picture lies and is faded, once, however many lie there; the rest of the machine's light comes after this. `size`: in real pixels. The canvas it gives is drawn into again the next time. */
  draw(sheets: Sheet[], size: Size, light: Pick<Mapping, 'colorGain' | 'blackLift'> = {}): HTMLCanvasElement {
    const { sum, rest, gl, view } = this, all = sheets.map(s => { const bend = mesh(s.m as Mapping), { tl, tr, br, bl } = s.m.cornerPin; return { ...s, bend, b: boxOf(bend?.points ?? [tl, tr, br, bl], size) }; });
    // Each is bent on a canvas as large as the largest of them, in steps, so that a drag does not make a new one for each image. Moved by whole pixels: the same light to the last one.
    const side = (i: 2 | 3, most: number) => Math.min(most, Math.ceil(Math.max(1, ...all.map(s => s.b?.[i] ?? 0)) / 64) * 64), wide = side(2, size.width), high = side(3, size.height), key = `${wide} ${high}`; if (key !== this.size) { gl.setSize(wide, high, 1); this.size = key; }
    const lift = light.blackLift?.some(v => v > 0) ? light.blackLift.map((v, i) => Math.round(Math.min(1, v / Math.max(0.01, light.colorGain?.[i] ?? 1)) * 255)) : null;
    clear(sum, size, '#000'); clear(rest, size, '#fff'); if (lift) { clear(this.unlit, size, '#fff'); clear(this.bare, size, '#fff'); }
    for (const [k, { m, picture: from, part, over, bend, b }] of all.entries()) {
      if (!b) continue;
      const { tl, tr, br, bl } = m.cornerPin, go = ([x, y]: readonly [number, number]): [number, number] => [(x * size.width - b[0]) / wide, (y * size.height - b[1]) / high];
      const picture = part ? this.cut(k, from, part) : from, white = () => { rest.globalCompositeOperation = 'source-over'; rest.fillStyle = '#fff'; rest.fillRect(...b); };
      const at = { cornerPin: { tl: go(tl), tr: go(tr), br: go(br), bl: go(bl) }, warp: bend && { ...bend, points: bend.points.map(go) }, softEdge: m.softEdge, aa: 4 }, polys = m.projMask?.polys.filter(p => p.length > 2) ?? [];
      let shows = picture, lets: TexImageSource = this.white.canvas;
      if (polys.length) {
        const c = this.mask, keep = m.projMask!.keep; clear(c, size, keep ? '#000' : '#fff'); c.fillStyle = keep ? '#fff' : '#000';
        for (const p of polys) { c.beginPath(); for (const [x, y] of p) c.lineTo(x * size.width, y * size.height); c.closePath(); c.fill('evenodd'); }
        lets = c.canvas;
      }
      if (over || polys.length) {
        const c = this.content; clear(c, over ? over.canvas : size, '#000'); lay(c, picture, 'source-over');
        if (over) { c.fillStyle = `rgb(0 0 0 / ${over.dim})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); lay(c, over.canvas, 'source-over'); }
        if (polys.length) lay(c, lets, 'multiply');
        shows = c.canvas;
      }
      // What it covers, taken away from those behind; then its own light on top of that.
      gl.draw(lets, at); white(); within(rest, view, 'difference', b, [0, 0]); within(sum, rest.canvas, 'multiply', b); if (lift) within(this.unlit, rest.canvas, 'multiply', b);
      gl.draw(shows, at); within(sum, view, 'lighter', b, [0, 0]);
      if (lift) { gl.draw(this.white.canvas, { ...at, softEdge: undefined }); white(); within(rest, view, 'difference', b, [0, 0]); within(this.bare, rest.canvas, 'multiply', b); }
    }
    if (lift) { const d = this.unlit; lay(d, this.bare.canvas, 'difference'); d.globalCompositeOperation = 'multiply'; d.fillStyle = `rgb(${lift.join(' ')})`; d.fillRect(0, 0, size.width, size.height); lay(sum, d.canvas, 'lighter'); }
    return sum.canvas;
  }
  dispose() { this.gl.dispose(); }
}
