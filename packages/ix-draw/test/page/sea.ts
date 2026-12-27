// What test/sea-real.cjs asks: a small harbour that is cut open, with a mast, a boat, dolphins, plants and sand.
import { wavesOf, waveAt, type Value } from '@artlux/ix-contracts';
import { scene } from './cases-three-d.ts';
import { files, key, n, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix, LEVEL = -67, FLOOR = -287, forget = (x: Node) => ix.drawer.tell([], tree(x).map(key));
type Img = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
const url = (i: Img) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); return c.toDataURL(); };
let seed = 7; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a: number, b: number) => a + (b - a) * chance();
const T = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, turn = 0, yaw = 0): Value => { const c = Math.cos(turn), s = Math.sin(turn), a = Math.cos(yaw), b = Math.sin(yaw); return { kind: 'transform', m: [c * a * sx, s * sx, -c * b * sx, 0, -s * a * sy, c * sy, s * b * sy, 0, b * sz, 0, a * sz, 0, x, y, z, 1] }; };
let photo = false, ground = ''; const grey = (c: string) => { if (!photo) return rgb(c); const { r, g, b } = rgb(c), m = (r + g + b) / 3; return { r: (m + (r - m) * 0.45) * 0.62, g: (m + (g - m) * 0.45) * 0.62, b: (m + (b - m) * 0.45) * 0.62 }; };
const pbr = (c: string, r = 0.7, sand = false) => n('pbr-material', { Colour: grey(c), Roughness: r, ...(photo && sand && { Picture: ground ? { kind: 'image', file: ground } as Value : n('noise-fx', { Scale: 14, Detail: 8, 'Colour A': rgb('#6a5a45'), 'Colour B': rgb('#fff4dc'), Width: 1024, Height: 1024 }), Repeat: 0.004 }) }), group = (kids: Node[], t: Value) => n('group-3d', { Entities: kids, Transform: t });
const LEAF = 'M0 0C-14 -40 -12 -90 2 -150C16 -90 14 -40 4 0Z', FROND = 'M0 0C-4 -30 -30 -44 -26 -80C-14 -56 -4 -50 0 -100C6 -50 18 -58 28 -84C30 -46 8 -30 4 0Z', DOLPHIN = 'M-80 4C-60 -2 -44 -14 -22 -20C-14 -34 -10 -40 -18 -46C2 -44 10 -34 16 -24C40 -22 54 -14 64 -4L84 -1C86 4 80 8 66 9C40 18 4 20 -30 12C-50 8 -62 8 -78 9L-98 24C-96 14 -92 8 -90 5C-98 0 -102 -8 -104 -16Z';
interface Look { rich?: number; t?: number; water?: boolean; more?: Record<string, Value>; camera?: Record<string, Value>; width?: number; height?: number; edges?: string; opacity?: number; /** Quieter colours, sand and a sky with clouds: to judge the real look. */ photo?: boolean; /** Names in `files`, put there by who looks: a sky, a picture of sand, a dolphin, a fish. */ sky?: string; sand?: string; dolphin?: string; fish?: string; effects?: Record<string, Value>; /** Nothing but the water, over a dark ground. */ only?: boolean; /** Models from `files` instead of all that is built here: where each stands (x, y, z, size, turned around y, leaning). */ things?: { file: string; at: number[][] }[]; fog?: Record<string, Value>; lamp?: Record<string, Value> | false; turn?: number }
let high = 40, long = 270;
export const place = (x: number, z: number, t: number) => LEVEL + waveAt(wavesOf({ height: high, scale: long, time: t, speed: 1, direction: 0 }), x, z, { right: 587, soft: long * 0.4 }).y;
export function harbour(o: Look = {}): Node {
  seed = 7; photo = o.photo === true; ground = o.sand ?? ''; high = Number(o.more?.['Wave Height'] ?? 40); long = Number(o.more?.Scale ?? 270); const rich = o.rich ?? 1, t = o.t ?? 4, quiet = rich === 0, c = (a: string, q: string) => quiet ? q : a, night = '#201945', all: Node[] = [], put = (use: string, more: Parameters<typeof n>[1]) => { const x = n(use, more); all.push(x); return x; };
  put('directional-light', { X: -700, Y: 1100, Z: 1500, 'Target Y': -100, 'Target Z': -200, Colour: rgb('#fff6e6'), Intensity: quiet ? 1.35 : 1.8 }); put('ambient-light', { Sky: rgb('#ffffff'), Ground: rgb('#b9dbe6'), Intensity: quiet ? 0.85 : 0.95 }); put('skybox-light', o.sky ? { File: o.sky, Background: true, Intensity: 1, Turn: o.turn ?? 0 } : photo ? { Picture: n('noise-fx', { Scale: 5, Detail: 8, 'Colour A': rgb('#f4f6f7'), 'Colour B': rgb('#6f9cc4'), Width: 2048, Height: 1024 }), Background: true, Intensity: 0.9 } : { Intensity: 0.35 });
  // The land: cut at the glass, and going back behind it.
  put('path-3d', { 'SVG Path': 'M-1700 520L-1700 291C-1100 295 -950 281 -900 289C-820 281 -700 290 -610 286C-480 293 -420 276 -330 285C-200 295 -60 290 60 283C160 292 300 281 496 287L587 66L1700 66L1700 520Z', Depth: 1400, Transform: T(0, 0, -700), Material: pbr(c('#dcc796', '#a9c3d4'), 0.95, true) });
  put('box', { 'Size X': 3400, 'Size Y': 420, 'Size Z': 2, Transform: T(0, -499, 1), Material: pbr(night, 0.9) });
  put('box', { 'Size X': 1100, 'Size Y': 4, 'Size Z': 1398, Transform: T(1140, -64, -700), Material: pbr(c('#8fae5a', '#b9d3d6'), 0.95) });
  put('cylinder', { Radius: 11, Top: 11, Height: 230, Transform: T(-197, 50, -40), Material: pbr('#f4d82f', 0.45) }); put('cylinder', { Radius: 11.5, Top: 11.5, Height: 236, Transform: T(-197, -182, -40), Material: pbr('#574539') }); put('cylinder', { Radius: 9, Top: 5, Height: 400, Transform: T(-197, 360, -44), Material: pbr('#e8e4df', 0.55) });
  put('cylinder', { Radius: 7, Top: 5, Height: 520, Transform: [T(-640, 0, -120), T(-720, 0, -340), T(-120, 20, -1500), T(120, 20, -1700)], Material: pbr(c('#3b3266', night), 0.8) });
  // A frame of rods, and growth on the steel.
  put('box', { 'Size X': 7, 'Size Y': 330, 'Size Z': 7, Transform: [T(170, -130, -30, 1, 1, 1, -0.12), T(290, -130, -30, 1, 1, 1, 0.12), T(200, -130, -30, 0.8, 1, 0.8, 0.5), T(260, -130, -30, 0.8, 1, 0.8, -0.5)], Material: pbr('#4a3a30') });
  put('sphere', { Radius: 6, Detail: 12, Transform: Array.from({ length: 130 }, () => { const a = between(0, 6.28); return T(-197 + 11 * Math.cos(a), between(-280, -85), -40 + 11 * Math.sin(a), 0.9, 0.7, 0.9); }), Material: pbr(c('#e2708a', night)) });
  const fish = c('#e39a4c', night), DZ = -26, dy = place(-430, DZ, t), dx = -430;
  const dolphin = (y: Value) => o.dolphin ? n('model-file', { File: o.dolphin, Size: 230, Transform: y }) : group([n('path-3d', { 'SVG Path': DOLPHIN, Depth: 3, Material: pbr(c('#5a7f9c', night), 0.4) }), n('sphere', { Radius: 20, Transform: T(8, 1, 0, 3.1, 0.95, 0.75, -0.02), Material: pbr(c('#6f94b0', night), 0.35) })], y);
  all.push(dolphin(T(dx, dy + 2, DZ, 0.95, 0.95, 0.95, 0.42)), dolphin(T(420, place(420, -130, t) + 34, -130, 0.8, 0.8, 0.8, 0.2)), dolphin(T(60, -150, -70, 0.8, 0.8, 0.8, 0.12)));
  const by = place(520, -60, t); all.push(group([n('path-3d', { 'SVG Path': 'M-46 12L-52 -14L50 -14L42 12Z', Depth: 26, Material: pbr(night) }), n('box', { 'Size X': 30, 'Size Y': 26, 'Size Z': 18, Transform: T(14, 26, 0), Material: pbr(c('#f0f4f6', night)) })], T(500, by + 4, -60, 0.8)));
  // Plants, stones, fish.
  const rows = (count: number, z0: number, z1: number, s0: number, s1: number, squash = 1): Value => Array.from({ length: count }, () => { const z = between(z0, z1), k = (1744 - z) / 1744, s = between(s0, s1); return T(between(-900, 470) * k, FLOOR, z, s, s * squash, s, between(-0.12, 0.12), between(-0.6, 0.6)); }) as Value;
  for (const [d, colour, many, s] of [[LEAF, '#6f9a3a', 60, 0.62], [LEAF, '#b0365c', 70, 0.45], [FROND, '#c98d2e', 46, 0.9], [FROND, '#d9563f', 50, 0.5]] as const) put('path-3d', { 'SVG Path': d, Depth: 4, Transform: rows(quiet ? many / 3 : many, -14, quiet ? -90 : -620, s * 0.7, s * 1.25), Material: pbr(c(colour, night)) });
  put('sphere', { Radius: 30, Transform: rows(26, -30, -560, 0.5, 1.5, 0.6), Material: pbr(c('#6d6157', night), 0.95) });
  if (!o.fish) for (const [colour, many] of [[fish, 20], [c('#c3d3da', night), 20]] as const) { const at = Array.from({ length: many }, () => { const q = chance(), z = between(-20, -380); return [(q < 0.5 ? between(-420, -240) : between(-150, 420)), between(-250, -120), z, between(0.7, 1.15)] as const; }); put('sphere', { Radius: 11, Transform: at.map(([x, y, z, s]) => T(x, y, z, 1.7 * s, 0.75 * s, 0.45 * s)) as Value, Material: pbr(colour, 0.4) }); put('path-3d', { 'SVG Path': 'M0 0L-12 -8L-9 0L-12 8Z', Depth: 2, Transform: at.map(([x, y, z, s]) => T(x - 15 * s, y, z, s)) as Value, Material: pbr(colour, 0.4) }); }
  if (o.fish) put('model-file', { File: o.fish, Size: 42, Transform: Array.from({ length: 40 }, () => T(between(-560, 480), between(-250, -120), between(-20, -420), between(0.7, 1.2), undefined, undefined, between(-0.1, 0.1), between(-0.5, 0.5))) as Value });
  if (o.water !== false) put('sea-3d', { Level: LEVEL, 'Wave Height': high, Scale: long, Right: 587, Time: t, Richness: rich, Clear: quiet ? 900 : photo ? 260 : 520, Look: photo ? 'Real' : 'Drawn', ...o.more });
  if (o.only) { const sea = all.at(-1)!; for (let k = all.length - 1; k >= 0; k--) if (!/light@1$/.test(all[k]!.use)) all.splice(k, 1); put('box', { 'Size X': 90000, 'Size Y': 10, 'Size Z': 90000, Transform: T(0, -3000, -30000), Material: pbr('#203038') }); all.push(sea); }
  if (o.things) {
    const sea = all.at(-1)!; for (let k = all.length - 1; k >= 0; k--) if (!/light@1$/.test(all[k]!.use) || o.lamp !== undefined && /directional/.test(all[k]!.use)) all.splice(k, 1);
    for (const { file, at } of o.things) put('model-file', { File: file, Transform: at.map(([x = 0, y = 0, z = 0, s = 1, yaw = 0, lean = 0]) => T(x, y, z, s, s, s, lean * Math.PI / 180, yaw * Math.PI / 180)) as Value });
    if (o.lamp) put('directional-light', o.lamp); if (o.fog) put('fog', o.fog); all.push(sea);
  }
  return scene(all, { Camera: n('camera', { X: 0, Y: 95, Z: 1744, 'Target Y': 95, Angle: 32, 'Shift Y': -0.095, ...o.camera }), Background: rgb(quiet ? '#f7fbfd' : '#cfeaf6'), Opacity: o.opacity ?? 1, Width: o.width ?? 1920, Height: o.height ?? 1080, Edges: o.edges ?? 'Automatic', ...(o.effects && { Effects: n('effects', o.effects) }) });
}
const look = async (o: Look = {}): Promise<Img> => { const x = harbour(o), i = ix.pixels((await ix.draw(x))!); forget(x); return i; };
const see = async (o: Look = {}) => { const s = performance.now(), x = harbour(o), i = ix.pixels((await ix.draw(x))!), said = ix.drawer.said().problems.map(q => q.text); forget(x); return { url: url(i), said, ms: Math.round(performance.now() - s) }; };
/** What a picture costs, in ms, with the water moving: ten of them in a row, until the card has them done. So the pause of a card that waits is not counted. */
const cost = async (rounds = 6, only = '') => {
  const gl = ix.renderer.getContext(), one = new Uint8Array(4), out: Record<string, unknown> = {}, big = { width: 3840, height: 2160, photo: true }, lens = { width: 1024, height: 1024, photo: true, camera: { X: -120, Y: -177, Z: 700, 'Target X': -120, 'Target Y': -177, 'Shift Y': 0, Angle: 38 } };
  const second = { ...lens, camera: { ...lens.camera, X: 240, 'Target X': 240 } };
  for (const [name, o] of Object.entries<Look | Look[]>({ 'dry 4K': { ...big, water: false }, 'real 4K': big, 'real 4K, quiet': { ...big, rich: 0 }, 'drawn 4K': { ...big, more: { Look: 'Drawn' } }, 'real 4K, Best': { ...big, edges: 'Best' }, 'dry 4K, Best': { ...big, water: false, edges: 'Best' }, 'dry lens': { ...lens, water: false }, 'real lens': lens, 'real 4K and two lenses': [big, lens, second], 'dry 4K and two lenses': [big, lens, second].map(l => ({ ...l, water: false })), ...Object.fromEntries([2500, 18000].map(Y => [`from above 4K, ${Y}`, { ...big, more: { Right: 1e5, Cut: 30000 }, camera: { X: 0, Y, Z: 0, 'Target Y': 0, 'Target Z': -1, 'Shift Y': 0, Angle: 32 } }])) })) {
    if (!new RegExp(only).test(name)) continue;
    const xs = [o].flat().map(harbour), all: number[] = [], moves = xs.map(x => { const sea = tree(x).find(d => d.use === 'artlux/sea-3d@1'); return { sea, of: sea ?? tree(x).find(d => d.use === 'artlux/box@1')! }; }); for (const x of xs) await ix.draw(x);
    for (let q = 0; q < rounds; q++) { const a = performance.now(); for (let i = q * 10; i < q * 10 + 10; i++) { ix.drawer.tell(moves.map(({ sea, of }) => ({ ...of, in: sea ? { ...of.in, Time: 7 + i / 60 } : { ...of.in, 'Size Y': 420 + i % 2 } })), []); ix.drawer.pictures(xs.map(key), { t: 5000 + i * 16, dt: 16, seed: 1 }); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); all.push((performance.now() - a) / 10); await ix.wait(0); }
    const { gpu } = ix.drawer.stats(); ix.drawer.said(); xs.forEach(forget); all.sort((p, q) => p - q); out[name] = { gpu, best: +all[0]!.toFixed(2), mid: +all[rounds >> 1]!.toFixed(2) };
  }
  return out;
};
(window as unknown as { sea: unknown }).sea = { see, look, place, cost, files };
