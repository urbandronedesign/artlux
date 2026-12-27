// What test/fit-real.cjs asks: 3D pictures that are drawn smaller and enlarged (core/fit.ts, three-d/enlarge.ts), beside the whole ones.
import type { Drawn, Value } from '@artlux/ix-contracts';
import { createDrawer, VIEW, type Drawer, type Texture } from '../../src/index.ts';
import { scene } from './cases-three-d.ts';
import { files, key, n, rgb, tree, type Node } from './kit.ts';
import { harbour } from './sea.ts';

const ix = window.ix; let scale = 1;
const make = (fit: boolean): Drawer => createDrawer({ renderer: ix.renderer, ownCanvas: true, read: async p => { if (files[p]) return files[p]; throw new Error('There is no such file.'); }, ...(fit && { fit: () => scale }) });
const whole = make(false), fits = make(true);
const srt = (x: number, y: number, z: number, s = 1): Value => ({ kind: 'transform', m: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1] });
/** Until nothing is waited for. */
async function draw(d: Drawer, x: Node, id = key(x)): Promise<Texture> {
  d.tell(tree(x), []); let p: Texture | undefined, i = 0;
  do { p = d.pictures([id], { t: 0, dt: i ? 0 : 16, seed: 1 }).get(id); if (i++) await ix.wait(5); } while (i < 3000 && (d.waiting().length || i < 2)); return p!;
}
const forget = (d: Drawer, x: Node) => d.tell([], tree(x).map(key)), ink = (c: string, more: Record<string, Value> = {}) => n('pbr-material', { Colour: rgb(c), Roughness: 0.6, ...more });
/** Water, plants and masts as in the test of the water, and all that is thin: rods, words, a grid, dots. */
function bay(more: Record<string, Value | Node> = {}): Node {
  const x = harbour({ photo: true }), all = [...x.with.filter(w => /3d@1$|box|cylinder|sphere|light|path|group|fog/.test(w.use) && !/camera/.test(w.use))];
  const extra = [
    n('cylinder', { Radius: 1, Top: 1, Height: 420, Transform: Array.from({ length: 14 }, (_, k) => ({ kind: 'transform', m: [Math.cos(k * 0.11), Math.sin(k * 0.11), 0, 0, -Math.sin(k * 0.11), Math.cos(k * 0.11), 0, 0, 0, 0, 1, 0, 300 + k * 22, 250, -60, 1] })) as Value, Material: ink('#f4f4f4') }),
    n('text-3d', { Text: 'North pier 24', Size: 46, Transform: srt(-560, 420, 0), Material: ink('#16324a') }), n('text-3d', { Text: 'small words that somebody has to read', Size: 17, Transform: srt(-560, 370, 0), Material: ink('#16324a') }),
    n('particle-system', { Count: 1400, Size: 7, 'Size X': 900, 'Size Y': 160, 'Size Z': 200, Transform: srt(0, -180, 0), Colour: rgb('#fff2c0'), Time: 3 }),
    n('axis-and-grid', { Size: 1600, Transform: srt(0, 40, -500) }),
    n('plane', { Width: 260, Height: 260, Facing: 'Front', Transform: srt(-420, 190, -30), Material: n('pbr-material', { Picture: n('noise-fx', { Scale: 60, Detail: 8, Width: 1024, Height: 1024 }), Roughness: 0.9 }) }),
  ];
  return scene([...all, ...extra], { Camera: x.with.find(w => /camera/.test(w.use))!, Background: rgb('#cfeaf6'), Width: 1920, Height: 1080, ...more });
}
const url = (i: { data: Uint8ClampedArray; width: number; height: number }): string => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); return c.toDataURL(); };
type Img = Parameters<typeof url>[0];
/** The same part of each, three times as large, to look at. */
function close(all: Img[], x: number, y: number, w: number, h: number): string {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w * 6 + 6; c.height = Math.ceil(all.length / 2) * (h * 3 + 6); g.imageSmoothingEnabled = false;
  all.forEach((i, k) => { const s = document.createElement('canvas'); s.width = w; s.height = h; s.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), -x, -y); g.drawImage(s, k % 2 * (w * 3 + 6), Math.floor(k / 2) * (h * 3 + 6), w * 3, h * 3); }); return c.toDataURL();
}
const apart = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let sum = 0, most = 0; for (let k = 0; k < a.length; k++) { const d = Math.abs(a[k]! - b[k]!); sum += d; if (d > most) most = d; } return { mean: sum / a.length, most }; };
/** Simple things that move nothing: quick to draw. */
const plain = (more: Record<string, Value | Node> = {}, material = ink('#e08040')) => scene([n('box', { 'Size X': 300, 'Size Y': 300, 'Size Z': 300, Transform: { kind: 'transform', m: [0.8, 0.5, 0.33, 0, -0.5, 0.86, 0, 0, -0.3, -0.16, 0.94, 0, 0, 0, 0, 1] }, Material: material }), n('directional-light')], { Width: 1280, Height: 720, ...more });

/** Words, rods, the texture, the water line, dots, far masts. */
const PARTS = [[330, 60], [1240, 180], [480, 330], [900, 480], [700, 760]] as const;
const api = {
  look: n('effects', { Bloom: 0.8, 'Bloom From': 0.6, Vignette: 0.5, Grain: 0.3, Blur: 0.2, Shade: 0.6 }),
  async bay(scales: number[], more: Record<string, Value | Node> = {}) {
    const x = bay(more), out: Record<string, unknown> = {}, a = ix.pixels(await draw(whole, x)), all = [a]; out.whole = url(a); const said = whole.said().problems.map(p => p.text);
    for (const s of scales) { scale = s; const b = ix.pixels(await draw(fits, x)); if (s < 1) all.push(b); out[`at${s}`] = url(b); out[`apart${s}`] = apart(a.data, b.data); } PARTS.forEach(([x, y], k) => { out[`close${k}`] = close(all, x, y, 300, 190); }); out.sizes = fits.stats().sizes; forget(whole, x); forget(fits, x); return { ...out, said };
  },
  /** No shader is made when the size changes, and nothing is waited for. */
  async change() {
    const x = plain(); scale = 1; await draw(fits, x); const ids = () => (ix.renderer.info.programs as unknown as { id: number }[]).map(p => p.id).join(), before = ids(), out: { s: number; ms: number; waits: number }[] = []; let t = 0;
    for (const s of [0.85, 0.7, 0.5, 1]) { scale = s; const { with: _, ...d } = x; fits.tell([{ ...d, in: { ...d.in } } as Drawn], []); const a = performance.now(); fits.pictures([key(x)], { t: t += 16, dt: 16, seed: 1 }); out.push({ s, ms: performance.now() - a, waits: fits.waiting().length }); }
    const same = before === ids(); forget(fits, x); return { same, out };
  },
  /** Clear around: premultiplied, no fringe, and nothing where nothing is. */
  async clear() {
    const x = plain({ Opacity: 0 }); scale = 0.5; const b = ix.pixels(await draw(fits, x)), a = ix.pixels(await draw(whole, x)); let over = 0, edge = 0, dark = 0; const of = (d: Uint8ClampedArray, k: number) => [0, 1, 2].map(i => d[k + i]! / Math.max(1, d[k + 3]!));
    for (let k = 0; k < b.data.length; k += 4) { const al = b.data[k + 3]!; if (Math.max(b.data[k]!, b.data[k + 1]!, b.data[k + 2]!) > al) over++; if (al > 40 && al < 250) { edge++; const c = of(b.data, k); if (c[0]! < 0.05 || c[0]! < c[2]!) dark++; } }
    const out = { over, edge, dark, corner: [...b.data.slice(0, 4)], apart: apart(a.data, b.data) }; forget(whole, x); forget(fits, x); return out;
  },
  /** A finger and WorldToScreen at each size. */
  /** A card without a clock (some Macs, some drivers): only its fence says whether it is the slow one. `block`: so many ms the page itself is held up in each image. */
  async blind(wide: number, block: number) {
    const gl = ix.renderer.getContext() as WebGL2RenderingContext, ask = gl.getExtension as (n: string) => unknown; gl.getExtension = ((n: string) => /timer/.test(n) ? null : ask.call(gl, n)) as never; let d: Drawer; try { d = createDrawer({ renderer: ix.renderer, ownCanvas: true, read: async () => { throw new Error('no file'); }, fit: true }); } finally { gl.getExtension = ask as never; }
    const x = plain({ Width: wide, Height: wide * 9 / 16, Effects: api.look }), top = tree(x).find(k => key(k) === key(x))!; await draw(d, x); const gaps: number[] = []; let last = performance.now(), least = 1, t = 100;
    for (const end = last + 9000; performance.now() < end;) { const from = performance.now(); d.tell([{ ...top, in: { ...top.in, Background: rgb(t % 32 ? '#102030' : '#102031') } }], []); d.pictures([key(x)], { t: t += 16, dt: 16, seed: 1 }); while (performance.now() < from + block) { /* something else in the page */ } await new Promise<void>(q => requestAnimationFrame(() => q())); const s = d.stats().sizes[key(x)]; if (typeof s === 'number') least = Math.min(least, s); gaps.push(performance.now() - last); last = performance.now(); }
    d.dispose(); return { least, gap: gaps.sort((a, b) => a - b)[gaps.length >> 1]! };
  },
  async touch() {
    const all: unknown[] = [];
    for (const s of [1, 0.85, 0.7, 0.5]) {
      scale = s; const t = n('touch-3d', { Entities: [n('sphere', { Radius: 40, Transform: Array.from({ length: 24 }, (_, k) => srt(-500 + (k % 8) * 140, -200 + Math.floor(k / 8) * 200, k * 9)) as Value })] }, 't'), x = scene(t, { Width: 1280, Height: 720 }), l: unknown[] = []; x.node = 'x'; await draw(fits, x); fits.said();
      for (let k = 0; k < 60; k++) { const at = { x: -850 + (k % 12) * 153.7, y: -420 + Math.floor(k / 12) * 201.3 }; l.push(fits.tap(key(x), at, 'down', 1)); fits.tap(key(x), at, 'up', 1); l.push(fits.said().outs.map(o => [o.pin, o.value])); }
      all.push(JSON.stringify(l)); forget(fits, x);
    }
    return { same: all.every(a => a === all[0]), hits: (all[0] as string).split('true').length };
  },
  /** Who stays whole, and what is said of it. */
  async stays() {
    scale = 0.5; const out: Record<string, unknown> = {}, a = plain({}, ink('#ffffff', { Wireframe: true })), b = plain({ Resolution: 'Full' }), c = plain({ Width: 480, Height: 270 }), d = plain();
    for (const [name, x] of Object.entries({ wire: a, full: b, little: c, plain: d })) { const p = ix.pixels(await draw(fits, x)), q = ix.pixels(await draw(whole, x)); out[name] = { says: fits.stats().sizes[key(x)] ?? null, apart: apart(p.data, q.data).most }; forget(whole, x); if (name !== 'plain') forget(fits, x); }
    fits.view(key(d), { helpers: true }); whole.view(key(d), { helpers: true }); await draw(whole, d); const p = ix.pixels(await draw(fits, d, key(d) + VIEW)); whole.tell(tree(d), []); whole.view(key(d), { helpers: true }); const q = ix.pixels(await draw(whole, d, key(d) + VIEW)); out.view = { apart: apart(p.data, q.data).most };
    // A still picture gets whole by itself.
    scale = 1; fits.pictures([key(d)], { t: 50, dt: 16, seed: 1 }); out.again = apart(ix.pixels(await draw(fits, d)).data, ix.pixels(await draw(whole, d)).data).most; forget(fits, d); forget(whole, d); return out;
  },
};
(window as unknown as { fit: typeof api }).fit = api;
