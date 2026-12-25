// For lay.cjs: the same slices drawn by the small windows of *Outputs* (lay.ts) and by *Map* (stack.ts), and how long the first takes.
import type { Piece } from '@artlux/ix-contracts';
import { Stack } from '../../../packages/ix-map/src/stack.ts';
import { cellsOf, lay } from '../../../src/interactive/renderer/lay.ts';
import { createPictures, screenPicture } from '../../../src/interactive/renderer/preview.tsx';
import type { Running } from '../../../src/interactive/renderer/visit.ts';

const W = 960, H = 540, paper = (w: number, h: number) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e.getContext('2d', { willReadFrequently: false })!; };
const picture = (t = 0) => { const c = paper(1280, 720), g = c.createLinearGradient(0, 0, 1280, 0), d = c.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, '#400'); g.addColorStop(1, '#f00'); d.addColorStop(0, '#040'); d.addColorStop(1, '#0f0'); c.fillStyle = g; c.fillRect(0, 0, 1280, 720); c.globalCompositeOperation = 'lighter'; c.fillStyle = d; c.fillRect(0, 0, 1280, 720); c.fillStyle = `rgb(0 0 ${120 + t % 80})`; c.fillRect(0, 0, 1280, 720); return c.canvas; };
const stack = new Stack();
const both = (pieces: Piece[]) => {
  const e = picture(), a = paper(W, H); a.fillRect(0, 0, W, H); for (const p of pieces) lay(a, e, p);
  const b = paper(W, H); b.drawImage(stack.draw(pieces.map(p => ({ m: p, picture: e, ...p.part && { part: p.part } })), { width: W, height: H }), 0, 0);
  document.body.replaceChildren(a.canvas, b.canvas); return [a, b].map(c => c.getImageData(0, 0, W, H).data) as [Uint8ClampedArray, Uint8ClampedArray];
};
/** Inside: more than two pixels from any edge of light. `holes`: a pixel there that is darker than both beside it, as a line between two cells would be. */
const compare = (pieces: Piece[]) => {
  const [a, b] = both(pieces), lit = (x: number, y: number) => b[(y * W + x) * 4 + 2]! > 60; let inside = 0, over = 0, most = 0, holes = 0, edge = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, d = Math.max(...[0, 1, 2].map(k => Math.abs(a[i + k]! - b[i + k]!))); let deep = x > 2 && y > 2 && x < W - 3 && y < H - 3;
    for (let q = -2; q <= 2 && deep; q++) for (let r = -2; r <= 2 && deep; r++) deep = lit(x + q, y + r);
    if (!deep) { if (d > 128) edge++; continue; } inside++; most = Math.max(most, d); if (d > 6) over++; if (a[i + 2]! < 112) holes++;
  }
  return { cells: pieces.map(p => cellsOf(p, W, H).length), inside, over, most, holes, edge };
};
/** ms of one image: what the page itself does, and until all of it is really drawn. */
const speed = (pieces: Piece[], n: number) => { const e = picture(), c = paper(W, H), js: number[] = [], all: number[] = []; for (let i = 0; i < n; i++) { const g = e.getContext('2d')!; g.fillStyle = `rgb(${i} 9 9)`; g.fillRect(0, 0, 9, 9); const t = performance.now(); c.fillRect(0, 0, W, H); for (const p of pieces) lay(c, e, p); js.push(performance.now() - t); c.getImageData(0, 0, 1, 1); all.push(performance.now() - t); } const mid = (l: number[]) => +l.slice(5).sort((x, y) => x - y)[(l.length - 5) >> 1]!.toFixed(2); return { js: mid(js), drawn: mid(all) }; };
/** What a slice reads while its picture is half there. */
const fading = () => { const all = createPictures(() => null, async () => '', () => { throw new Error('none'); }), F = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, running = { play: { project: { room: { outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, pieces: [{ name: 'A', input: 'Picture', part: [0, 0, 0.5, 1], cornerPin: F }] } } } } }, out: { room: { screens: {}, pieces: { wall: { Picture: [{ key: 'a', picture: { kind: 'fill', colour: { r: 1, g: 1, b: 1 } }, opacity: 0.5 }] } } } } } as unknown as Running, e = screenPicture(running, all, 'wall')('Picture')!; all.stop(); return [...e.getContext('2d')!.getImageData(9, 9, 1, 1).data]; };
Object.assign(window, { compare, speed, fading, ready: true });
