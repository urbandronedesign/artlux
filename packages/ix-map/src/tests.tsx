// The test pictures, as an image the engine can lay on a screen. The drawing is that of ArtLux Show (AlignAids), made at the size of the projector: one pixel of it is one pixel of the light.
import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import type { Mapping } from '@artlux/ix-contracts';
import { AlignAids, aidHue, rasterizeAidSvg } from './show-view.js';
import { edges, points } from './mapping.ts';
import type { Size } from './mapping.ts';

export type Pattern = 'grid' | 'blend' | 'focus' | 'grey' | 'bars' | 'checker' | 'white' | 'black';
export type Test = { pattern: Pattern; follow: boolean };
/** These measure the machine itself: bent, they would say nothing. */
export const canFollow = (p: Test['pattern']) => !['checker', 'white', 'black'].includes(p);
export const follows = (t: Test) => t.follow && canFollow(t.pattern);
/** How dark the screen is behind a picture that follows it. As Show. */
export const DIM = 0.9;

/** What the picture depends on: the same words, the same picture. */
export const testKey = (t: Test, name: string, size: Size, m: Mapping, object?: string, index = 0) => JSON.stringify([index, t.pattern, follows(t), name, size.width, size.height, t.pattern === 'blend' && edges(m), object, object !== undefined && small(m)]);
/** How small an object is on the projector, in halves: 1, 2, 4 or 8 times. In steps, so that a drag does not need a new picture each time. */
function small(m: Mapping): number { const p = points(m), wide = (i: 0 | 1) => { const v = p.map(q => q[i]); return Math.max(...v) - Math.min(...v); }; return 2 ** Math.min(3, Math.max(0, Math.round(-Math.log2(Math.max(wide(0), wide(1), 0.01))))); }

export async function drawTest(t: Test, name: string, { width: w, height: h }: Size, m: Mapping, object?: string, index = 0): Promise<HTMLCanvasElement | null> {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = w; canvas.height = h;
  if (!c) return null;
  const p = t.pattern;
  // Black behind it, except where the screen shall be seen through.
  if (!follows(t)) { c.fillStyle = p === 'white' ? '#fff' : '#000'; c.fillRect(0, 0, w, h); }
  if (p === 'white' || p === 'black') return canvas;
  if (p === 'checker') {
    const two = document.createElement('canvas'), d = two.getContext('2d')!; two.width = two.height = 2;
    d.fillStyle = '#fff'; d.fillRect(0, 0, 1, 1); d.fillRect(1, 1, 1, 1); d.fillStyle = '#000'; d.fillRect(1, 0, 1, 1); d.fillRect(0, 1, 1, 1);
    c.fillStyle = c.createPattern(two, 'repeat')!; c.fillRect(0, 0, w, h);
    return canvas;
  }
  // On one object among others: Show's fine red lines would be lost there. White, thicker the smaller it is, with its own name.
  if (p === 'grid' && object !== undefined) {
    const k = small(m), thin = Math.max(2, h / 540) * k, wide = Math.max(40, h * 0.16); c.strokeStyle = '#fff'; c.lineWidth = thin; c.beginPath();
    for (let i = 1; i < 8; i++) { c.moveTo(w * i / 8, 0); c.lineTo(w * i / 8, h); if (i < 6) { c.moveTo(0, h * i / 6); c.lineTo(w, h * i / 6); } }
    c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1; c.lineWidth = thin * 2; c.strokeRect(thin, thin, w - thin * 2, h - thin * 2);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${wide}px "IBM Plex Sans", system-ui, sans-serif`; const long = c.measureText(object).width, fits = Math.min(wide, wide * w * 0.84 / long); c.font = `700 ${fits}px "IBM Plex Sans", system-ui, sans-serif`;
    c.lineJoin = 'round'; c.lineWidth = fits * 0.35; c.strokeStyle = '#000'; c.strokeText(object, w / 2, h / 2); c.fillStyle = '#fff'; c.fillText(object, w / 2, h / 2);
    return canvas;
  }
  // React draws it into an element that is on no page, once.
  const root = createRoot(document.createElement('div')) as { render(n: ReactNode): void; unmount(): void };
  try {
    const svg = await new Promise<SVGSVGElement>(done => root.render(<AlignAids aid={{ pattern: p, hue: aidHue(index), label: name, soft: edges(m), dim: 1, warp: follows(t) }} size={{ w, h }} warped={false} dpr={1} svgOut={e => { if (e) done(e); }} />));
    const image = await rasterizeAidSvg(svg, w, h, 1);
    if (!image) return null;
    c.drawImage(image, 0, 0, w, h);
    return canvas;
  } finally { root.unmount(); }
}
export const toPng = (c: HTMLCanvasElement) => new Promise<Uint8Array | null>(done => c.toBlob(b => { if (b) void b.arrayBuffer().then(a => done(new Uint8Array(a))); else done(null); }, 'image/png'));
