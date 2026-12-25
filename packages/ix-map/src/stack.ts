// Several pictures on one projector, and masks, as the engine puts them together: each in its place, opaque where its shape, its soft edge and its mask let it be, over those behind it.
// Show's own drawing bends each one; the canvas lays them over each other.
import type { Mapping } from '@artlux/ix-contracts';
import { ProjectorGL } from './show-view.js';
import { mesh } from './mapping.ts';
import type { Size } from './mapping.ts';

export interface Sheet { m: Pick<Mapping, 'cornerPin' | 'warp' | 'softEdge' | 'projMask'>; picture: TexImageSource; /** A test picture over it, and how dark it is behind. */ over?: { canvas: HTMLCanvasElement; dim: number } }
type Pen = CanvasRenderingContext2D;
const paper = (): Pen => document.createElement('canvas').getContext('2d')!;
const clear = (c: Pen, { width, height }: Size, colour: string) => { if (c.canvas.width !== width || c.canvas.height !== height) { c.canvas.width = width; c.canvas.height = height; } c.globalCompositeOperation = 'source-over'; c.fillStyle = colour; c.fillRect(0, 0, width, height); };
const lay = (c: Pen, what: TexImageSource, how: GlobalCompositeOperation) => { c.globalCompositeOperation = how; c.drawImage(what as CanvasImageSource, 0, 0, c.canvas.width, c.canvas.height); };

export class Stack {
  private view = document.createElement('canvas'); private gl = new ProjectorGL(this.view); private size = '';
  private sum = paper(); private rest = paper(); private mask = paper(); private content = paper(); private white = paper(); private unlit = paper(); private bare = paper();
  /** The graphics driver took it away: it draws no more, and another one must be made. */
  lost = false;
  constructor() { this.view.addEventListener('webglcontextlost', () => { this.lost = true; }); clear(this.white, { width: 2, height: 2 }, '#fff'); }
  /** `light`: the black of the projector is lifted where a picture lies and is faded, once, however many lie there; the rest of the machine's light comes after this. `size`: in real pixels. The canvas it gives is drawn into again the next time. */
  draw(sheets: Sheet[], size: Size, light: Pick<Mapping, 'colorGain' | 'blackLift'> = {}): HTMLCanvasElement {
    const { sum, rest, gl, view } = this, key = `${size.width} ${size.height}`; if (key !== this.size) { gl.setSize(size.width, size.height, 1); this.size = key; }
    const lift = light.blackLift?.some(v => v > 0) ? light.blackLift.map((v, i) => Math.round(Math.min(1, v / Math.max(0.01, light.colorGain?.[i] ?? 1)) * 255)) : null;
    clear(sum, size, '#000'); if (lift) { clear(this.unlit, size, '#fff'); clear(this.bare, size, '#fff'); }
    for (const { m, picture, over } of sheets) {
      const at = { cornerPin: m.cornerPin, warp: mesh(m as Mapping), softEdge: m.softEdge, aa: 4 }, polys = m.projMask?.polys.filter(p => p.length > 2) ?? [];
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
      gl.draw(lets, at); clear(rest, size, '#fff'); lay(rest, view, 'difference'); lay(sum, rest.canvas, 'multiply'); if (lift) lay(this.unlit, rest.canvas, 'multiply');
      gl.draw(shows, at); lay(sum, view, 'lighter');
      if (lift) { gl.draw(this.white.canvas, { ...at, softEdge: undefined }); clear(rest, size, '#fff'); lay(rest, view, 'difference'); lay(this.bare, rest.canvas, 'multiply'); }
    }
    if (lift) { const d = this.unlit; lay(d, this.bare.canvas, 'difference'); d.globalCompositeOperation = 'multiply'; d.fillStyle = `rgb(${lift.join(' ')})`; d.fillRect(0, 0, size.width, size.height); lay(sum, d.canvas, 'lighter'); }
    return sum.canvas;
  }
  dispose() { this.gl.dispose(); }
}
