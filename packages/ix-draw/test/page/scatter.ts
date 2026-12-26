// What test/scatter-real.cjs asks of points and of things on points: with the real drawer, one image after the other.
import type { Drawn, Value } from '@artlux/ix-contracts';
import { copy, lit, mask, pbr, scatter, tree3 } from './cases-scatter.ts';
import { at, model, scene } from './cases-three-d.ts';
import { key, n, range, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix, forget = (x: Node) => ix.drawer.tell([], tree(x).map(key)), said = () => ix.drawer.said(), RED = rgb('#ff0000') as Value, GREEN = rgb('#00ff00') as Value;
/** One unit is one unit of the picture, seen from the front or from above. */
const flat = (above = false) => n('camera', { ...(above ? { Y: 1000, Z: 0.01 } : { Y: 0, Z: 1000 }), Flat: true, Angle: 2 * Math.atan(0.5) * 180 / Math.PI }), plain = (c: Value) => n('colour-material', { Colour: c });
interface Seen { width: number; height: number; data: Uint8ClampedArray }
const pixel = (i: Seen, x: number, y: number) => { const k = i.height / 1000, o = (Math.round(i.height / 2 + y * k) * i.width + Math.round(i.width / 2 + x * k)) * 4; return [...i.data.subarray(o, o + 3)]; };
const many = (i: Seen, is: (r: number, g: number, b: number) => boolean) => { let c = 0; for (let k = 0; k < i.data.length; k += 4) if (is(i.data[k]!, i.data[k + 1]!, i.data[k + 2]!)) c++; return c; }, red = (r: number, g: number) => r > 200 && g < 60, green = (r: number, g: number) => g > 200 && r < 60;
const again = (x: Node, t: number): Seen => ix.pixels(ix.drawer.pictures([key(x)], { t, dt: 16, seed: 1 }).get(key(x))!), change = (x: Node, more: Record<string, Value>) => { Object.assign(x.in, more); const { with: _, ...d } = x; ix.drawer.tell([{ ...d, in: { ...d.in } } as Drawn], []); };
const small = (s: number, c: Value, more: Record<string, Value> = {}) => n('box', { 'Size X': s, 'Size Y': s, 'Size Z': s, Material: plain(c), ...more });

const pixels = async () => {
  const spots = [at(-300, 0, 0), at(0, 0, 0), at(300, 0, 0)] as never as Value, out: Record<string, unknown> = {}, look = async (x: Node, ...w: [number, number][]) => { const i = ix.pixels((await ix.draw(x))!); forget(x); return w.map(([a, b]) => pixel(i, a, b)); };
  out.foot = await look(scene([copy(small(100, RED), spots)], { Camera: flat() }), [-300, -50], [0, -50], [300, -50], [0, 50], [150, -50]);
  out.list = await look(scene([copy(small(100, [RED, GREEN] as never), spots)], { Camera: flat() }), [-300, -50], [0, -50], [300, -50]);
  out.turn = await look(scene([copy(small(100, RED), spots, { Size: [1, 2, 0.5] as never, Offset: 100 })], { Camera: flat() }), [-300, -150], [0, -250], [300, -120], [300, -200]);
  out.inTurn = await look(scene([copy([small(100, RED), small(100, GREEN)], spots, { Choose: 'In turn' })], { Camera: flat() }), [-300, -50], [0, -50], [300, -50]);
  // A white picture of points on a wall that stands: they come towards the eye, and all of them are on it.
  const wall = n('plane', { Width: 600, Height: 600, Facing: 'Front', Material: plain(rgb('#0000ff') as Value) }), i = ix.pixels((await ix.draw(scene([wall, copy(small(20, RED), scatter(wall, { Count: 200, Distance: 29 }))], { Camera: flat() })))!); out.wall = many(i, red) / (200 * (20 * i.height / 1000) ** 2);
  // Dark in the ring between 0.2 and 0.36 of the picture, seen from above.
  const ground = n('plane', { Width: 900, Height: 900 }), j = ix.pixels((await ix.draw(scene([copy(small(8, RED), scatter(ground, { Count: 3000, Density: mask() }))], { Camera: flat(true), Width: 960, Height: 960 })))!); const ring = [0, 0]; for (let y = 0; y < 960; y++) for (let x = 0; x < 960; x++) if (red(j.data[(y * 960 + x) * 4]!, j.data[(y * 960 + x) * 4 + 1]!)) { const r = Math.hypot(x - 480, y - 480) / 960 * 1000 / 900; ring[r > 0.215 && r < 0.345 ? 0 : 1]!++; } out.ring = ring; out.said = said().problems.map(p => p.text); return out;
};
/** Two copies of the same points, with other things and other numbers; and a source that moves while it plays. */
const apart = async () => {
  const wall = n('plane', { Width: 400, Height: 400, Facing: 'Front', Material: plain(rgb('#0000ff') as Value) }), p = scatter(wall, { Count: 60, Distance: 25 }), a = copy(small(6, RED), p, { Transform: at(-300, 0, 0) }), b = copy(small(12, GREEN), p, { Transform: at(300, 0, 0) }), x = scene([a, b], { Camera: flat() }), i = ix.pixels((await ix.draw(x))!), one = [many(i, red), many(i, green)], side = many({ ...i, data: i.data.map((v, k) => k / 4 % i.width < i.width / 2 ? v : 0) as Uint8ClampedArray }, green);
  const still = again(x, 100), same = still.data.every((v, k) => v === i.data[k]); change(a, { Size: 2 }); const j = again(x, 116), two = [many(j, red), many(j, green)];
  // All the picture goes with the source, in the image in which it moves: 100 units up.
  change(a, { Size: 1 }); again(x, 132); change(wall, { Transform: at(0, 100, 0) }); const k = again(x, 148), up = 100 * i.height / 1000; let far = 0; for (let y = 0; y < i.height - up; y++) for (let q = 0; q < i.width; q++) if (Math.abs(k.data[(y * i.width + q) * 4]! - i.data[((y + up) * i.width + q) * 4]!) > 60) far++;
  forget(x); return { one, side, same, two, far, of: one[0] };
};
/** A model comes later than its points; bones and forms take them along; the number of the points is known outside. */
const models = async () => {
  await tree3(); await model(); const man = n('model-file', { File: 'robot.glb', Size: 600 }), p = scatter(man, { Count: 200 }), x = lit([man, copy(small(8, RED), p)]), out = () => said().outs.filter(o => o.key === key(p) && o.pin === 'Found').map(o => o.value);
  ix.drawer.tell(tree(x), []); ix.drawer.pictures([key(x)], { t: 0, dt: 0, seed: 1 }); const early = out(); await ix.draw(x, 16); const late = out(), seen = again(x, 32), problems = said().problems.map(q => q.text);
  change(man, { Time: 0.95 }); const bent = again(x, 48); let moved = 0; for (let k = 0; k < seen.data.length; k += 4) if (Math.abs(seen.data[k]! - bent.data[k]!) > 60) moved++; change(p, { Count: 500 }); again(x, 64); const more = out(); man.set = { ...man.set, File: '' }; change(man, {}); again(x, 80); const gone = out(); forget(x); return { early, late, problems, moved, more, gone };
};
const touch = async () => {
  const c = copy([small(100, RED), n('sphere', { Radius: 50 })], [at(-300, 0, 0), at(0, 0, 0), at(300, 0, 0)] as never, { Choose: 'In turn' }), t = n('touch-3d', { Entities: [c] }), x = scene([t], { Camera: flat() }); await ix.draw(x); said();
  const tap = (a: number) => { ix.drawer.tap(key(x), { x: a, y: -50 }, 'down', 1); ix.drawer.tap(key(x), { x: a, y: -50 }, 'up', 1); const s = said(); return [...s.outs.filter(o => o.pin === 'Which').map(o => o.value), ...s.events.map(e => e.pin)].join(); }, out = [tap(300), tap(0), tap(-300), tap(150)]; forget(x); return out;
};
const leak = async (times = 200) => {
  await tree3(); const rest = async () => { for (let i = 0; i < 14; i++) { await ix.wait(1000); ix.drawer.pictures([], { t: i, dt: 0, seed: 1 }); } for (let i = 0; i < 4; i++) { (window as unknown as { gc?(): void }).gc?.(); await ix.wait(200); } /* One pass does not free what a WeakMap held. */ const m = ix.renderer.info.memory; return { textures: m.textures, geometries: m.geometries, programs: ix.renderer.info.programs!.length, heap: Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6) }; };
  const go = async (a: number, b: number) => { for (let k = a; k < b; k++) { const s = n('sphere', { Radius: 200 + k % 7, Material: pbr('#8a93a6') }), p = scatter(s, { Count: 500 + k % 5 * 100, Seed: k, Density: mask() }), x = lit([s, copy([n('model-file', { File: 'tree.glb', Size: 60 }), small(10, [RED, GREEN] as never)], p, { 'Random Size': 0.5 })], { Width: 320, Height: 180 }); await ix.draw(x, k * 16); if (k % 3 === 0) ix.drawer.look({ kind: 'ref', of: 'points', run: 0, node: p.node }, 160, { t: k * 16 + 8, dt: 8, seed: 1 }); forget(x); said(); } };
  await go(0, 10); const before = await rest(); await go(10, 10 + times / 2); const half = await rest(); await go(10 + times / 2, 10 + times); return { before, half, after: await rest() };
};
const speed = async () => {
  await tree3(); const px = new Uint8Array(4), gl = ix.renderer.getContext(), mid = (l: number[]) => +l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)]!.toFixed(2), out: Record<string, unknown> = {};
  for (const count of [1000, 10_000]) for (const [what, thing] of [['boxes', () => small(8, [RED, GREEN] as never)], ['trees, 3 meshes each', () => n('model-file', { File: 'tree.glb', Size: 40 })]] as const) for (const [way, move] of [['still', null], ['the source turns', (s: Node, _: Node, k: number) => change(s, { Transform: at(0, 0, 0, 1, k * 2) })], ['Count grows', (_: Node, p: Node, k: number) => change(p, { Count: count - 60 + k })]] as const) {
    const s = n('sphere', { Radius: 300 }), p = scatter(s, { Count: count }), x = lit([s, copy(thing(), p, { 'Random Size': 0.5 })], { Width: 1920, Height: 1080 }), js: number[] = [], all: number[] = []; await ix.draw(x);
    for (let k = 1; k <= 60; k++) { const t0 = performance.now(); move?.(s, p, k); ix.drawer.pictures([key(x)], { t: k * 16, dt: 16, seed: 1 }); const t1 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 10) { js.push(t1 - t0); all.push(performance.now() - t0); } await ix.wait(0); }
    const st = ix.drawer.stats(); out[`${count} ${what}, ${way}`] = { js: mid(js), all: mid(all), calls: st.calls, copies: st.copies }; forget(x);
  }
  return out;
};
const api = { pixels, apart, models, touch, leak, speed, range };
declare global { interface Window { points: typeof api } }
window.points = api;
