// What test/shift-real.cjs asks: Shift X and Shift Y of the Camera move the picture and nothing else, and a finger finds what it sees.
import type { Value } from '@artlux/ix-contracts';
import type { View } from '../../src/index.ts';
import { at, scene } from './cases-three-d.ts';
import { key, n, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix, VIEW = '#view', W = 960, H = 540, S = { Width: W, Height: H, Background: rgb('#101820') };
type Img = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
const forget = (x: Node) => ix.drawer.tell([], tree(x).map(key)), flat = (c: string) => n('colour-material', { Colour: rgb(c) }), draw = async (x: Node): Promise<Img> => { const i = ix.pixels((await ix.draw(x))!); forget(x); return i; };
const url = (i: Img) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!, d = g.createImageData(i.width, i.height); d.data.set(i.data); g.putImageData(d, 0, 0); return c.toDataURL(); };
const cam = (o: Record<string, Value> = {}) => n('camera', { X: 120, Y: 260, Z: 1100, 'Target Y': 40, ...o });
/** Lit, with a shadow, something clear, and a picture that turns to who looks. */
const things = () => [n('box', { 'Size X': 220, 'Size Y': 220, 'Size Z': 220, Transform: at(-180, 110, 0) }), n('sphere', { Radius: 110, Transform: at(170, 110, -150), Material: n('pbr-material', { Colour: rgb('#e5484d') }) }), n('box', { 'Size X': 60, 'Size Y': 300, 'Size Z': 60, Transform: [at(420, 150, -400), at(-520, 150, -500)] as never, Material: n('pbr-material', { Colour: rgb('#3e7bfa'), Opacity: 0.6 }) }), n('plane', { Width: 2600, Height: 2600 })];
/** How many pixels are not the same where both pictures show the same place: `b` is `a`, moved by dx, dy pixels. */
const moved = (a: Img, b: Img, dx: number, dy: number, more = 3) => { let bad = 0, all = 0, worst = 0; for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) { const u = x - dx, v = y - dy; if (u < 0 || v < 0 || u >= a.width || v >= a.height) continue; all++; let e = 0; for (let q = 0; q < 3; q++) e = Math.max(e, Math.abs(a.data[(v * a.width + u) * 4 + q]! - b.data[(y * b.width + x) * 4 + q]!)); if (e > more) bad++; if (e > worst) worst = e; } return { all, bad, worst }; };
/** The middle of what has this colour. */
const middle = (i: Img, is: (r: number, g: number, b: number) => boolean) => { let x = 0, y = 0, c = 0; for (let k = 0; k < i.data.length; k += 4) if (is(i.data[k]!, i.data[k + 1]!, i.data[k + 2]!)) { const m = Math.max(i.data[k]!, i.data[k + 1]!) / 255; x += m * (k / 4 % i.width); y += m * Math.floor(k / 4 / i.width); c += m; } return c ? [+(x / c).toFixed(1), +(y / c).toFixed(1), Math.round(c)] : null; };
const hash = (i: Img) => { let h = 2166136261; for (const v of i.data) h = Math.imul(h ^ v, 16777619); return (h >>> 0).toString(16); };

/** Without a shift: the numbers of these pictures were taken before the pins were there. */
const zero = async () => { const out: Record<string, string> = {}; for (const [k, c] of [['camera', cam()], ['flat', cam({ Flat: true })], ['roll', cam({ Roll: 20 })], ['orbit', n('orbit-camera', { Yaw: 0.1, Pitch: 0.08 })]] as const) out[k] = hash(await draw(scene(things(), { Camera: c, ...S }))); return out; };
const moves = async () => {
  const out: Record<string, unknown> = {};
  for (const [k, o] of [['camera', {}], ['flat', { Flat: true }], ['roll', { Roll: 20 }]] as const) { const a = await draw(scene(things(), { Camera: cam(o), ...S })), b = await draw(scene(things(), { Camera: cam({ ...o, 'Shift X': 0.25, 'Shift Y': -0.2 }), ...S })); out[k] = moved(a, b, -240, -108); if (k === 'camera') { out.before = url(a); out.after = url(b); } }
  return out;
};
/** A frame at Z 0 and a ball far behind it. The eye goes, looks level, and the shift brings the frame back. */
const window_ = async () => {
  const high = 2 * 1000 * Math.tan(22.5 * Math.PI / 180), wide = high * W / H, out: Record<string, unknown> = {};
  for (const [k, X, Y] of [['middle', 0, 0], ['side', 300, 0], ['high', -200, 250]] as const) {
    const room = [n('box', { 'Size X': [900, 900, 20, 20], 'Size Y': [20, 20, 500, 500], 'Size Z': 1, Transform: [at(0, 250, 0), at(0, -250, 0), at(-450, 0, 0), at(450, 0, 0)] as never, Material: flat('#ff0000') }), n('sphere', { Radius: 80, Transform: at(0, 0, -800), Material: flat('#00ff00') }), n('box', { 'Size X': 40, 'Size Y': 40, 'Size Z': 700, Transform: [at(-300, -200, -400), at(300, -200, -400), at(-300, 200, -400), at(300, 200, -400)] as never, Material: n('pbr-material', { Colour: rgb('#8090ff') }) })];
    const i = await draw(scene(room, { Camera: n('camera', { X, Y, Z: 1000, 'Target X': X, 'Target Y': Y, 'Shift X': -X / wide, 'Shift Y': -Y / high }), ...S })); out[k] = { frame: middle(i, (r, g) => r > 40 && g < r / 2 + 24), ball: middle(i, (r, g, b) => g > 150 && b < 60) }; out[`${k} picture`] = url(i);
  }
  return out;
};
const touch = async () => {
  const out: Record<string, unknown> = {};
  for (const Flat of [false, true]) {
    // At rest the three boxes lie at x -300, 0, 300. Shifted by a quarter of the width (444 units) and a fifth of the height they are seen 444 farther left and 200 lower.
    const wide = 1000 * W / H, c = (o: Record<string, Value>) => n('camera', { Y: 0, Z: 1000, Angle: 2 * Math.atan(0.5) * 180 / Math.PI, Flat, ...o }, `eye${Flat}`), boxes = n('box', { 'Size X': 100, 'Size Y': 100, 'Size Z': 1, Transform: [at(-300, 0, 0), at(0, 0, 0), at(300, 0, 0)] as never }), wall = n('plane', { Facing: 'Front', Width: 4000, Height: 4000, Transform: at(0, 0, -10) }), t = n('touch-3d', { Entities: [boxes] }), g = n('touch-places', { Entities: [wall] });
    const eye = c({}), x = scene([t, g], { Camera: eye, ...S }), k = key(x); await ix.draw(x); ix.drawer.said();
    const tap = (a: number, b: number) => { const p = { x: a, y: b }; ix.drawer.tap(k, p, 'down', 1); ix.drawer.tap(k, p, 'up', 1); const s = ix.drawer.said(); return `${s.outs.filter(o => o.pin === 'Which' && o.key === key(t)).map(o => o.value).join()}${s.events.length ? ' tapped' : ''}`; };
    const set = (o: Record<string, Value>, t0: number) => { ix.drawer.tell([{ run: eye.run, node: eye.node, use: eye.use, set: eye.set, since: 0, in: { ...eye.in, ...o } }], []); ix.drawer.pictures([k], { t: t0, dt: 16, seed: 1 }); };
    const place = () => { const l = ix.drawer.said().outs.filter(o => o.key === key(g) && o.pin === 'Places').at(-1)?.value as unknown as { m: number[] }[] | undefined; return l?.[0]?.m.slice(12, 15).map(Math.round); };
    const rest = [tap(-300, 0), tap(0, 0), tap(300, 0), tap(-444, 200)];
    // A finger that rests while the picture moves under it.
    ix.drawer.tap(k, { x: 200, y: -100 }, 'down', 2); const lies = place(); set({ 'Shift X': 0.25, 'Shift Y': 0.2 }, 100); const then = place(); ix.drawer.tap(k, { x: 200, y: -100 }, 'up', 2); ix.drawer.said();
    out[Flat ? 'flat' : 'deep'] = { rest, shifted: [tap(-300 - wide / 4, 200), tap(-wide / 4, 200), tap(300 - wide / 4, 200), tap(0, 0)], lies, then }; forget(x);
  }
  return out;
};
/** What an author and `see` look with. */
const views = async () => {
  const x = scene(things(), { Camera: cam({ 'Shift X': 0.25, 'Shift Y': -0.2 }), ...S }), y = scene(things(), { Camera: cam(), ...S }), get = async (x: Node, v: View | null): Promise<Img> => { await ix.draw(x); const k = key(x); if (!v) return ix.pixels(ix.drawer.pictures([k], { t: 50, dt: 1, seed: 1 }).get(k)!); ix.drawer.view(k, v); for (let i = 0; i < 40; i++) { ix.drawer.pictures([k + VIEW], { t: 50 + i, dt: 1, seed: 1 }); await ix.wait(10); } const i = ix.pixels(ix.drawer.pictures([k + VIEW], { t: 99, dt: 1, seed: 1 }).get(k + VIEW)!); ix.drawer.view(k, null); return i; };
  const whole = await get(x, null), own: View = { camera: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 200, 1500, 1] }, angle: 45, helpers: false }, out: Record<string, unknown> = { near: null };
  const part = await get(x, { helpers: false, part: { x: 100, y: 50, scale: 2 } }); // Twice as fine: every fourth pixel is compared with the mean, so by their middle.
  let bad = 0, all = 0; for (let v = 20; v < H - 20; v += 2) for (let u = 20; u < W - 20; u += 2) { const a = W / 2 + 100 * H / 1000 + (u + 1 - W / 2) / 2, b = H / 2 + 50 * H / 1000 + (v + 1 - H / 2) / 2, i = Math.floor(a), j = Math.floor(b); let e = 0; for (let q = 0; q < 3; q++) e = Math.max(e, Math.abs(part.data[(v * W + u) * 4 + q]! - whole.data[(j * W + i) * 4 + q]!)); all++; if (e > 40) bad++; }
  out.near = { all, bad }; for (const [k, v] of [['own', own], ['front', { helpers: false, from: 'front' }], ['corner', { helpers: false, from: 'corner' }]] as [string, View][]) out[k] = moved(await get(x, v), await get(y, v), 0, 0, 8).bad;
  const seen: View = { helpers: true, camera: { kind: 'transform', m: [0.8, 0, -0.6, 0, -0.2, 0.94, -0.27, 0, 0.564, 0.342, 0.752, 0, 1100, 900, 1900, 1] }, angle: 45 }; out.helpers = url(await get(x, seen)); forget(x); forget(y); return out;
};
/** The shadow of a sun reaches as far as the picture is moved: compared with a wider picture of the same place. */
const shadow = async () => {
  const posts = () => [n('directional-light', { X: 0, Y: 700, Z: -500 }), n('box', { 'Size X': 60, 'Size Y': 200, 'Size Z': 60, Transform: Array.from({ length: 40 }, (_, k) => at(-3900 + k * 200, 100, 0)) as never }), n('plane', { Width: 9000, Height: 3000 })], c = (o: Record<string, Value>) => n('camera', { Y: 500, Z: 800, ...o }), i = await draw(scene(posts(), { Camera: c({ 'Shift X': 2 }), ...S }));
  let dark = 0; const l = await draw(scene(posts().map(p => (p.use.includes('light') ? n('directional-light', { X: 0, Y: 700, Z: -500, Shadow: false }) : p)), { Camera: c({ 'Shift X': 2 }), ...S })); for (let k = 0; k < i.data.length; k += 4) if (l.data[k + 1]! - i.data[k + 1]! > 30) dark++;
  return { dark, picture: url(i) };
};
/** Who says it: the node that is wrong, not the Renderer. */
const names = async () => {
  const star = n('path-3d', { 'SVG Path': 'M0 -100L59 81L-95 -31L95 -31L-59 81z', Size: 300 }, 'star'), paint = n('shader-material', { Code: 'void main() {\n  colour = nothing;\n}' }, 'paint'), ball = n('sphere', { Material: paint }, 'ball'), sun = n('directional-light', { X: [1, 2, 3, 4, 5, 6] }, 'sun'), x = scene([star, ball, sun], S); await ix.draw(x); const l = ix.drawer.said().problems; forget(x); return l.map(p => ({ key: p.key.split('/')[1], text: p.text.slice(0, 60), line: p.line }));
};
(window as unknown as { shift: unknown }).shift = { zero, moves, window: window_, touch, views, shadow, names };
