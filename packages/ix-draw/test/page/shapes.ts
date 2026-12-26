// What test/shapes-real.cjs asks: how smooth the edges of a Renderer [3D] are, and what they cost.
import type { Value } from '@artlux/ix-contracts';
import { at, scene } from './cases-three-d.ts';
import { key, n, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix, forget = (x: Node) => ix.drawer.tell([], tree(x).map(key));
type Img = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
let problems: string[] = [];
const draw = async (x: Node): Promise<Img> => { const i = ix.pixels((await ix.draw(x))!); problems = ix.drawer.said().problems.map(q => q.text); forget(x); return i; };
const url = (i: Img) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!, d = g.createImageData(i.width, i.height); for (let k = 0; k < i.data.length; k += 4) { const a = i.data[k + 3]! / 255 || 1; for (let q = 0; q < 3; q++) d.data[k + q] = i.data[k + q]! / a; d.data[k + 3] = i.data[k + 3]!; } g.putImageData(d, 0, 0); return c.toDataURL(); };
const front = () => n('camera', { Y: 0, Z: 1000, Flat: true, Angle: 2 * Math.atan(0.5) * 180 / Math.PI }), flat = (c: string, o = 1) => n('colour-material', { Colour: rgb(c), Opacity: o });
/** Rays, thin and thick, light on dark and dark on light, and one that is half see-through. */
const rays = () => [n('box', { 'Size X': [500, 420, 460, 380, 440, 400], 'Size Y': [60, 6, 30, 3, 80, 12], 'Size Z': 2, Transform: [0, 1, 2, 3, 4, 5].map(k => { const a = k * 0.55 + 0.06, c = Math.cos(a), s = Math.sin(a); return { kind: 'transform', m: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, -450 + 230 * c * (k % 2 ? -1 : 1), 230 * s * (k % 2 ? -1 : 1), k * 3, 1] }; }) as never, Material: flat('#ffffff') }),
  n('plane', { Facing: 'Front', Width: 560, Height: 700, Transform: at(500, 0, -50), Material: flat('#ffd166') }), n('sphere', { Radius: 170, Transform: at(480, 120, 0), Material: flat('#26547c') }), n('torus', { Radius: 160, Thickness: 8, Transform: at(480, -150, 0), Material: flat('#000000') }),
  n('box', { 'Size X': 700, 'Size Y': 40, 'Size Z': 1, Transform: { kind: 'transform', m: [0.96, 0.28, 0, 0, -0.28, 0.96, 0, 0, 0, 0, 1, 0, 200, -330, 100, 1] } as never, Material: flat('#ef476f', 0.5) })];
const toLight = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, toScreen = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const smooth = async () => {
  const W = 960, H = 540, out: Record<string, unknown> = {};
  for (const [name, Opacity] of [['solid', 1], ['clear', 0]] as const) {
    const of = (Edges: string, k: number) => scene(rays(), { Camera: front(), Opacity, Width: W * k, Height: H * k, Edges, Background: rgb('#101820') });
    const big = await draw(of('Best', 3)), want = new Float32Array(W * H * 4), hard = new Uint8ClampedArray(W * H * 4);
    // The mean of nine, in light, as an eye takes them together; and the middle one alone: no smoothing at all.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let q = 0; q < 4; q++) {
      let s = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const o = ((y * 3 + j) * W * 3 + x * 3 + i) * 4, v = big.data[o + q]!, a = big.data[o + 3]!; s += q === 3 ? v : a ? toLight(v / a * 255) * a / 255 : 0; }
      const o = (y * W + x) * 4; want[o + q] = s / 9; hard[o + q] = big.data[((y * 3 + 1) * W * 3 + x * 3 + 1) * 4 + q]!;
    }
    for (let o = 0; o < want.length; o += 4) { const a = want[o + 3]! / 255; for (let q = 0; q < 3; q++) want[o + q] = a ? toScreen(want[o + q]! / a) * a : 0; }
    const off = (d: ArrayLike<number>) => { let s = 0, m = 0, more = 0; for (let o = 0; o < want.length; o += 4) { let e = 0, w = 0; for (let q = 0; q < 4; q++) { e = Math.max(e, Math.abs(d[o + q]! - want[o + q]!)); w = Math.max(w, Math.abs(hard[o + q]! - want[o + q]!)); } if (w > 6) { s += e; m++; } else if (e > 24) more++; if (d[o]! > d[o + 3]! + 1 || d[o + 1]! > d[o + 3]! + 1 || d[o + 2]! > d[o + 3]! + 1) more += 1e6; } return { mean: +(s / m).toFixed(1), elsewhere: more }; };
    const fast = await draw(of('Fast', 1)), best = await draw(of('Best', 1)), auto = await draw(of('Automatic', 1));
    out[name] = { hard: off(hard), fast: off(fast.data), best: off(best.data), auto: off(auto.data) }; out[`${name} pictures`] = { hard: url({ data: hard, width: W, height: H }), fast: url(fast), best: url(best) };
  }
  return out;
};
/** Above 4.5 million pixels: the edge of a white shape has pixels between black and white. */
const large = async () => { const i = await draw(scene([n('sphere', { Radius: 300, Material: flat('#ffffff') })], { Camera: front(), Width: 3000, Height: 1600 })); let between = 0; for (let k = 0; k < i.data.length; k += 4) if (i.data[k]! > 40 && i.data[k]! < 215) between++; return { between }; };

const px = (i: Img, x: number, y: number) => { const o = (Math.round(i.height / 2 - y * i.height / 1000) * i.width + Math.round(i.width / 2 + x * i.height / 1000)) * 4; return [...i.data.subarray(o, o + 3)]; };
const square = 'M0 0H100V100H0ZM25 25V75H75V25Z', pbr = (c: string) => n('pbr-material', { Colour: rgb(c), Roughness: 0.4 });
const path = async () => {
  const out: Record<string, unknown> = {}, S = { Camera: front(), Width: 800, Height: 800 }, of = (o: Record<string, Value | Node>) => n('path-3d', { 'SVG Path': square, Depth: 0, Material: flat('#ffffff'), ...o }), see = async (x: Node | Node[], ...w: [number, number][]) => { const i = await draw(scene(x, S)); return w.map(([a, b]) => px(i, a, b)[0]! > 128); };
  out.written = await see(of({}), [10, -10], [50, -50], [90, -90], [-10, 10]); out.sized = await see(of({ Size: 400 }), [-170, 170], [0, 0], [170, -170]); out.thick = await see(of({ Size: 400, Depth: 80 }), [-170, 170], [0, 0], [170, -170]);
  out.lists = await see(of({ 'SVG Path': [square, 'M0 0H10V10H0Z'], Size: 200, Transform: [at(-250, 0, 0), at(250, 0, 0)] }), [-330, 0], [-250, 0], [250, 0], [0, 0]); out.off = await see(of({ Size: 400, Enabled: false }), [-170, 170]); out.none = await see(of({ Size: 400, Transform: [] }), [-170, 170]);
  out.group = await see(n('group-3d', { Transform: at(200, 0, 0), Entities: [of({ Size: 200 })] }), [200, 0], [280, 0], [0, 0]);
  out.wrong = {}; for (const d of ['', 'hello', 'M0 0L100 0', 'M0 -100L59 81L-95 -31L95 -31L-59 81z', square]) { await draw(scene(of({ 'SVG Path': d, Size: 400 }), S)); (out.wrong as Record<string, string[]>)[d] = problems; }
  const leaf = n('path-3d', { 'SVG Path': 'M0 0C20 -20 20 -60 0 -90C-20 -60 -20 -20 0 0Z', Size: 90, Depth: 4, Material: pbr('#8fc05a') }), hill = n('plane', { Width: 900, Height: 900, Transform: at(0, -150, 0), Material: pbr('#4b3a2a') }), pts = n('scatter', { Entities: [hill], Count: 400 }), lean = (places: Value) => n('copy-to-points', { Entities: [leaf], Points: n('move-points', { Points: pts, Move: 'Lean Away', Amount: 80, Reach: 300, Places: places }), 'Random Turn': 1 }), cam = n('camera', { Y: 260, Z: 900, 'Target Y': -120 });
  const still = await draw(scene([hill, lean([])], { Camera: cam })), pushed = await draw(scene([hill, lean([at(0, -150, 0)])], { Camera: cam })); let moved = 0; for (let k = 0; k < still.data.length; k += 4) if (Math.abs(still.data[k + 1]! - pushed.data[k + 1]!) > 20) moved++; out.moved = moved; out.meadow = url(pushed);
  const t = scene([n('touch-3d', { Entities: [of({ Size: 400, Depth: 40, Transform: [at(-250, 0, 0), at(250, 0, 0)] })] })], S), k = key(t); await ix.draw(t); ix.drawer.said(); const tap = (x: number, y: number, f: number) => { const p = { x, y: -y }; const r = ix.drawer.tap(k, p, 'down', f); ix.drawer.tap(k, p, 'up', f); return r; };
  out.which = []; for (const [x, y] of [[-420, 0], [420, 0], [250, 0]] as const) { tap(x, y, 1); (out.which as unknown[]).push(ix.drawer.said().outs.filter(o => o.pin === 'Which').map(o => o.value).join()); } forget(t);
  out.look = url(await draw(scene([n('path-3d', { Size: 700, Depth: 90, Material: pbr('#2f9bff') })], { Width: 960, Height: 540, Background: rgb('#101820') })));
  return out;
};
const cost = async (images = 24) => {
  const gl = ix.renderer.getContext(), one = new Uint8Array(4), out: Record<string, unknown> = {};
  for (const [w, h] of [[1920, 1080], [3840, 2160]] as const) for (const Edges of ['Automatic', 'Fast', 'Best']) {
    const b = n('box', { 'Size X': 90, 'Size Y': 90, 'Size Z': 90 }), x = scene([b, n('plane', { Width: 3000, Height: 3000, Transform: at(0, -200, 0) })], { Width: w, Height: h, Edges }); await ix.draw(x); const all: number[] = [];
    for (let i = 0; i < images; i++) { ix.drawer.tell([{ run: b.run, node: b.node, use: b.use, set: b.set, since: 0, in: { ...b.in, Transform: Array.from({ length: 60 }, (_, k) => at((k % 10 - 4.5) * 130, 0, (Math.floor(k / 10) - 3) * 150, 1, k + i)) as Value } }], []); const a = performance.now(); ix.drawer.pictures([key(x)], { t: i * 16, dt: 16, seed: 1 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); all.push(performance.now() - a); await ix.wait(0); }
    const s = ix.drawer.stats(); ix.drawer.said(); forget(x); all.sort((p, q) => p - q); out[`${h} ${Edges}`] = { mid: +all[images >> 1]!.toFixed(1), slow: +all.at(-3)!.toFixed(1), gpu: s.gpu };
  }
  return out;
};
(window as unknown as { shapes: unknown }).shapes = { smooth, large, path, cost };
