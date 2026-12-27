// What test/crowd-real.cjs and test/crowd-speed.cjs ask of many copies: the same scene two times, placed by the card and by the processor.
import * as THREE from 'three';
import type { Drawn, Value } from '@artlux/ix-contracts';
import { CARD, Card, matricesOf, type Job } from '../../src/three-d/card.ts';
import { byDepth } from '../../src/three-d/crowd-touch.ts';
import { moveOf, seatsOf, type Crowd } from '../../src/three-d/crowd.ts';
import { begin, next } from '../../src/three-d/scatter.ts';
import { CULL } from '../../src/three-d/seen.ts';
import { copy, eye, lit, pbr, scatter, tree3 } from './cases-scatter.ts';
import { at, material, model, scene, sheet } from './cases-three-d.ts';
import { places, pushes } from './crowd-push.ts';
import { row } from './crowd-speed.ts';
import { key, n, range, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix, gl = ix.renderer.getContext() as WebGL2RenderingContext, forget = (x: Node) => ix.drawer.tell([], tree(x).map(key)), said = () => ix.drawer.said().problems.map(p => p.text), change = (x: Node, more: Record<string, Value>) => { Object.assign(x.in, more); const { with: _, ...d } = x; ix.drawer.tell([{ ...d, in: { ...d.in } } as Drawn], []); };
/** How often the card has placed something. */
let asked = 0; const own = gl.beginTransformFeedback; gl.beginTransformFeedback = function (...a) { asked++; own.apply(this, a); };
const moving = (points: Node, more = {}) => n('move-points', { Points: points, Time: 2.7, ...more }), srt = (more = {}) => n('sphere', { Radius: 300, ...more }), LIST = ['#ff5a36', '#ffc83d', '#46a758', '#3e8ed0', '#a45ad0'].map(rgb) as never as Value;

/** The numbers of the card beside those of the processor, for every setting. */
const numbers = async () => {
  let k = 0; const dice = () => { begin(5, k++); return next(); }, card = new Card(), count = 3000, m = new Float32Array(count * 16), q = new THREE.Matrix4(); card.on(ix.renderer); if (!card.can) return { cannot: true };
  for (let i = 0; i < count; i++) q.compose(new THREE.Vector3(dice() * 1200 - 600, dice() * 400 - 200, dice() * 1200 - 600), new THREE.Quaternion().setFromEuler(new THREE.Euler(dice() * 7, dice() * 7, dice() * 7)), i % 5 ? new THREE.Vector3(1, 1, 1) : new THREE.Vector3(0.2 + dice(), 0.2 + dice(), i % 10 ? 1 : -1)).toArray(m, i * 16);
  const seats = seatsOf(m, Uint32Array.from({ length: count }, (_, i) => i * 2), null, 9, null, count), mats = (c: number) => ({ count: c, m: Float32Array.from(range(c, 0, c).flatMap(i => new THREE.Matrix4().makeRotationY(i).scale(new THREE.Vector3(1 + i, 2, 0.5)).setPosition(i * 40, 3, 4).elements)) }), over = new Float32Array(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.4, 2, 1)).setPosition(70, 20, -9).elements), list = Float32Array.from({ length: count * 3 }, (_, i) => i % 3 ? dice() * 20 - 10 : dice() * 2), look = new Float32Array(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationX(0.7)).elements), order = byDepth(seats.a, count, 0.1, 0.5, 0.8, null);
  const out: Record<string, [number, number]> = {}, plain: Crowd = { seats, over: null, own: null, size: 1, turn: 0, offset: 0, most: 1, far: 0, vary: 0, spin: 0, upright: false, lift: 0, moves: [] }, all = (c: Partial<Crowd>, j: Partial<Job> = {}): Job => ({ crowd: { ...plain, ...c }, outer: null, inner: mats(1), look: null, order: null, ...j });
  const jobs: Record<string, Job> = { plain: all({}), 'all settings': all({ over, size: 1.7, turn: 2, offset: 12, vary: 0.7, spin: 1, lift: 5 }), upright: all({ upright: true, over, spin: 1, lift: 9 }), lists: all({ own: list, vary: 0.3 }), 'around and inside': all({ over, spin: 1 }, { outer: mats(3), inner: mats(4) }), 'to who looks': all({ size: 3 }, { look }), 'in order': all({ own: list, over }, { order }), ...Object.fromEntries([1, 2, 3, 4].map(w => [`movement ${w}`, all({ over, upright: w === 1, spin: 1, lift: 20, moves: [moveOf(w, 35, 130, 40, 12_345.678)] })])), 'lean away from 14 places': all({ over, upright: true, spin: 1, lift: 20, moves: [pushes(5, 70)] }), 'pushed by 14 places': all({ over, spin: 1, moves: [pushes(6, 90)] }), 'wind, pushed and leaned by 16 and 16': all({ over, moves: [moveOf(1, 30, 200, 20, 3.3), pushes(6, -60, 17), moveOf(3, 20, 200, 0, 1.1), pushes(5, 50, 17)] }), 'four movements': all({ over, spin: 1, moves: [1, 2, 3, 4].map(w => moveOf(w, 25, 300, 10 * w, w * 7.31)) }) };
  for (const [name, j] of Object.entries(jobs)) { const want = matricesOf(j), to = card.room(want.length / 16); card.write(j, to); const got = card.read(to, want.length / 16); card.drop(to); const e: [number, number] = [0, 0]; for (let i = 0; i < want.length; i++) { const w = +(i % 16 > 11); e[w] = Math.max(e[w]!, Math.abs(got[i]! - want[i]!)); } out[name] = [+e[0].toFixed(5), +e[1].toFixed(5)]; }
  const error = gl.getError(); card.dispose(); return { out, error };
};

type Scene = () => Node;
const lamps = () => [n('directional-light', { X: 500, Y: 900, Z: 300 }), n('spot-light', { X: -500, Y: 700, Z: 400, Intensity: 2 }), n('point-light', { X: 0, Y: 500, Z: 500 }), n('ambient-light', { Intensity: 0.5 })];
const SCENES: Record<string, Scene> = {
  'plain colour': () => { const s = srt(); return lit([s, copy(n('box', { 'Size X': 10, 'Size Y': 10, 'Size Z': 10, Material: n('colour-material', { Colour: rgb('#ffcc33') }) }), scatter(s, { Count: 1500 }))]); },
  'PBR, sizes and turns by chance': () => { const s = srt({ Material: pbr('#8a93a6') }); return lit([s, copy(n('box', { 'Size X': 8, 'Size Y': 50, 'Size Z': 16, Material: pbr('#d9b48a') }), scatter(s, { Count: 1500 }), { 'Random Size': 0.6, 'Random Turn': 1, Offset: 6 })]); },
  'lists on the material, on the points and on Size': () => { const s = srt(); return lit([s, copy(n('sphere', { Radius: 12, Detail: 12, Material: n('pbr-material', { Colour: LIST, Metalness: [0, 1], Roughness: [0.1, 0.9], Glow: [rgb('#000000'), rgb('#330000')] as never }) }), scatter(s, { Count: 1500, Colour: [rgb('#ffffff'), rgb('#888888')] as never }), { Size: [1, 0.5, 1.5] })]); },
  'glass': () => { const s = srt({ Radius: 200, Material: pbr('#e5484d') }); return lit([s, copy(n('sphere', { Radius: 14, Detail: 16, Material: n('glass-material') }), scatter(s, { Count: 1200 }), { Offset: 30 })]); },
  'own surface with copy': () => { const s = srt(); return lit([s, copy(n('box', { 'Size X': 12, 'Size Y': 30, 'Size Z': 12, Material: n('shader-material', { Code: 'void main() { colour = vec3(float(copy % 3) * 0.5, fract(at.y * 0.05), 0.4); }' }) }), scatter(s, { Count: 1500 }), { 'Random Turn': 1 })]); },
  'own surface that is pushed': () => { const s = srt(); return lit([s, copy(n('sphere', { Radius: 20, Detail: 16, Material: material() }), scatter(s, { Count: 1000 }))]); },
  'clear, from back to front': () => { const s = srt(); return lit([copy(n('sphere', { Radius: 26, Detail: 12, Material: n('pbr-material', { Colour: LIST, Opacity: 0.45 }) }), scatter(s, { Count: 1500 }))]); },
  'wireframe': () => { const s = srt(); return lit([copy(n('box', { 'Size X': 20, 'Size Y': 20, 'Size Z': 20, Material: n('colour-material', { Wireframe: true }) }), scatter(s, { Count: 1200 }))]); },
  'trees of three meshes, upright': () => { const g = n('sphere', { Radius: 420, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 0.45, 0, 0, 0, 0, 1, 0, 0, -120, 0, 1] }, Material: pbr('#6f8f4e') }); return lit([g, copy(n('model-file', { File: 'tree.glb', Size: 60 }), scatter(g, { Count: 1500, Slope: 80 }), { Upright: true, 'Random Size': 0.4, 'Random Turn': 1 })]); },
  'models with bones': () => { const g = n('plane', { Width: 900, Height: 900, Material: pbr('#5a6070') }); return lit([g, copy(n('model-file', { File: 'robot.glb', Size: 60, Time: 0.95 }), scatter(g, { Count: 1000 }), { 'Random Turn': 1 })], { Camera: eye(0.05, 0.12) } as never); },
  'shadows of three lamps': () => { const g = n('plane', { Width: 1200, Height: 1200, Material: pbr('#8a8f99') }); return scene([g, copy(n('box', { 'Size X': 10, 'Size Y': 60, 'Size Z': 10, Material: pbr('#d9b48a') }), scatter(g, { Count: 1000 }), { 'Random Size': 0.5 }), ...lamps()], { Camera: eye(0.05, 0.1) }); },
  'glow, blur and grain': () => { const g = n('plane', { Width: 1200, Height: 1200, Material: pbr('#30343c') }); return lit([g, copy(n('sphere', { Radius: 10, Detail: 12, Material: n('pbr-material', { Glow: rgb('#ff8830'), 'Glow Amount': 3 }) }), scatter(g, { Count: 1000 }))], { Camera: eye(0.05, 0.06), Effects: n('effects', { Bloom: 0.6, Blur: 0.6, 'From': 0.8 }) } as never); },
  'pictures that look at the eye': () => { const s = srt(); return lit([copy(n('quad', { Picture: sheet(), Size: 40, Facing: 'Camera' }), scatter(s, { Count: 1000 }))]); },
  'two things, three times, moved': () => { const s = srt({ Radius: 120 }); return lit([copy([n('box', { 'Size X': 10, 'Size Y': 40, 'Size Z': 10, Material: pbr('#e5484d') }), n('group-3d', { Entities: [n('sphere', { Radius: 8, Detail: 8, Transform: [at(0, 0, 0), at(0, 24, 0)] as never })] })], scatter(s, { Count: 4000 }), { Transform: [at(-350, 0, 0), at(0, 60, 0, 1, 40), at(350, 0, 0, 1.3)] as never })]); },
  'grass in the wind': () => { const g = n('plane', { Width: 1200, Height: 1200, Material: pbr('#3c4a30') }); return lit([g, copy(n('cylinder', { Radius: 3, Top: 0, Height: 70, Detail: 6, Material: pbr('#8fc05a') }), moving(scatter(g, { Count: 5000 }), { Amount: 45, Scale: 500 }), { 'Random Size': 0.4 })], { Camera: eye(0.05, 0.06) } as never); },
  'a wave': () => { const g = n('plane', { Width: 1100, Height: 1100 }); return lit([copy(n('sphere', { Radius: 9, Detail: 10, Material: pbr('#3e8ed0') }), moving(scatter(g, { Count: 3000, Distance: 14 }), { Move: 'Wave', Amount: 60 }))], { Camera: eye(0.05, 0.09) } as never); },
  'grass that leans away': () => { const g = n('plane', { Width: 1200, Height: 1200, Material: pbr('#3c4a30') }); return lit([g, copy(n('cylinder', { Radius: 3, Top: 0, Height: 70, Detail: 6, Material: pbr('#8fc05a') }), moving(moving(scatter(g, { Count: 6000 }), { Amount: 25 }), { Move: 'Lean Away', Amount: 75, Reach: 220, Places: [{ x: -200, y: 60 }, { x: 260, y: -40 }] as never }), { 'Random Size': 0.4 })], { Camera: eye(0.05, 0.09) } as never); },
  'balls that are pushed away and drawn': () => { const g = n('plane', { Width: 1100, Height: 1100, Material: pbr('#30343c') }); return lit([g, copy(n('sphere', { Radius: 9, Detail: 10, Material: pbr('#3e8ed0') }), moving(scatter(g, { Count: 3000, Distance: 14 }), { Move: 'Push Away', Amount: 90, Reach: 230, Strength: [1, -1], Places: [{ x: -230, y: 60 }, { x: 260, y: 0 }] as never }))], { Camera: eye(0.05, 0.14) } as never); },
  'a swarm': () => { const s = srt(); return lit([copy(n('cylinder', { Radius: 7, Top: 0, Height: 26, Detail: 8, Material: pbr('#ffc83d') }), moving(moving(scatter(s, { Count: 2500 }), { Move: 'Noise', Amount: 90 }), { Move: 'Swirl', Amount: 40 }))]); },
};
/** Each scene two times; what a finger pushes needs a second until it rests. `far`: how many of 1000 pixels are clearly others; `seen`: how many show something. */
const both = async (only = '') => {
  await tree3(); await model(); const out: Record<string, unknown> = {}, c = document.createElement('canvas'), g = c.getContext('2d')!, all = Object.entries(SCENES).filter(([k]) => k.includes(only)), W = 480, H = 270, bar = 20, across = 3, small = document.createElement('canvas'); c.width = W * 2 * across; c.height = (H + bar) * Math.ceil(all.length / across); g.fillStyle = '#16181c'; g.fillRect(0, 0, c.width, c.height); small.width = 960; small.height = 540;
  for (const [i, [name, make]] of all.entries()) {
    const seen: Uint8ClampedArray[] = [], times: number[] = [], words: string[] = []; for (const use of [true, false]) { CARD.use = use; asked = 0; const x = make(), p = ix.pixels((await ix.draw(x, 3000, /away/.test(name) ? 60 : 0))!); seen.push(p.data); times.push(asked); words.push(...said()); const s = small.getContext('2d')!; s.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0); g.drawImage(small, i % across * W * 2 + (use ? 0 : W), Math.floor(i / across) * (H + bar), W, H); forget(x); }
    CARD.use = true; const [a, b] = seen as [Uint8ClampedArray, Uint8ClampedArray]; let far = 0, some = 0, sum = 0; for (let k = 0; k < a.length; k += 4) { const d = Math.max(Math.abs(a[k]! - b[k]!), Math.abs(a[k + 1]! - b[k + 1]!), Math.abs(a[k + 2]! - b[k + 2]!)); sum += d; if (d > 24) far++; if (a[k]! + a[k + 1]! + a[k + 2]! > 120) some++; }
    g.fillStyle = '#c8ccd4'; g.font = '13px sans-serif'; g.fillText(`${name}: the card | the processor`, i % across * W * 2 + 6, Math.floor(i / across) * (H + bar) + H + 14);
    out[name] = { far: +(far / a.length * 4000).toFixed(2), mean: +(sum / a.length * 4).toFixed(3), seen: Math.round(some / a.length * 4000), asked: times, said: words };
  }
  return { out, url: c.toDataURL('image/png') };
};
/** The same finger on both, with a movement; and how long it takes with many. */
const touch = async (many = 100_000) => {
  await tree3(); const g = n('plane', { Width: 1000, Height: 1000 }), out: { same: boolean[]; which: number[][]; ms: Record<string, number[]>; still: number[] } = { same: [], which: [], ms: {}, still: [] };
  const make = (count: number, thing: Node) => { const w = moving(scatter(g, { Count: count }), { Amount: 40 }), t = n('touch-3d', { Entities: [copy(thing, moving(w, { Move: 'Noise', Amount: 25 }), { 'Random Size': 0.3 })] }), x = lit([t], { Camera: eye(0.05, 0.12) } as never); return { x, w }; };
  const tap = (x: Node, a: number, b: number) => { ix.drawer.said(); const t = performance.now(); ix.drawer.tap(key(x), { x: a, y: b }, 'down', 1); const ms = performance.now() - t; ix.drawer.tap(key(x), { x: a, y: b }, 'up', 1); return { ms, which: Number(ix.drawer.said().outs.filter(o => o.pin === 'Which').at(-1)?.value ?? -1) }; };
  const spots = range(40, 0, 39).map(k => { begin(3, k); return [next() * 700 - 350, next() * 400 - 150] as const; });
  const got: number[][] = []; for (const use of [true, false]) { CARD.use = use; const { x } = make(3000, n('box', { 'Size X': 14, 'Size Y': 60, 'Size Z': 14 })); await ix.draw(x); got.push(spots.map(([a, b]) => tap(x, a, b).which)); forget(x); } CARD.use = true; out.which = got; out.same = got[0]!.map((v, k) => v === got[1]![k]);
  for (const [what, thing] of [['boxes', () => n('box', { 'Size X': 4, 'Size Y': 24, 'Size Z': 4 })], ['trees', () => n('model-file', { File: 'tree.glb', Size: 24 })]] as const) { const { x } = make(what === 'trees' ? Math.min(many, 100_000) : many, thing()); await ix.draw(x); out.ms[what] = spots.map(([a, b]) => tap(x, a, b).ms).sort((a, b) => a - b); forget(x); }
  return out;
};
/** It starts and ends 200 times, and nothing stays. */
const leak = async (times = 200) => {
  await tree3(); let alive = 0; const make = gl.createBuffer, end = gl.deleteBuffer, open = new Set<WebGLBuffer>(); gl.createBuffer = function () { const b = make.call(this); open.add(b); alive++; return b; }; gl.deleteBuffer = function (b) { if (b) open.delete(b); end.call(this, b); };
  const rest = async () => { for (let i = 0; i < 400; i++) ix.drawer.pictures([], { t: i * 100, dt: 0, seed: 1 }); await ix.wait(6000); for (let i = 0; i < 70; i++) ix.drawer.pictures([], { t: 1e6 + i, dt: 0, seed: 1 }); for (let i = 0; i < 4; i++) { (window as unknown as { gc?(): void }).gc?.(); await ix.wait(200); } /* One pass does not free what a WeakMap held. */ const m = ix.renderer.info.memory; return { buffers: open.size, textures: m.textures, geometries: m.geometries, programs: ix.renderer.info.programs!.length, heap: Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6) }; };
  const go = async (a: number, b: number) => { for (let k = a; k < b; k++) { const s = srt({ Radius: 200 + k % 7 }), p = moving(scatter(s, { Count: 1500 + k % 5 * 100, Seed: k }), { Time: k }), x = lit([s, copy([n('model-file', { File: 'tree.glb', Size: 60 }), n('box', { 'Size X': 9, 'Size Y': 9, 'Size Z': 9, Material: n('pbr-material', { Colour: LIST, Opacity: k % 2 ? 0.5 : 1 }) })], p, { 'Random Size': 0.5 })], { Width: 320, Height: 180 }); await ix.draw(x, k * 16); change(p, { Time: k + 0.1 }); ix.drawer.pictures([key(x)], { t: k * 16 + 8, dt: 8, seed: 1 }); forget(x); said(); } };
  await go(0, 10); const before = await rest(); await go(10, 10 + times / 2); const half = await rest(); await go(10 + times / 2, 10 + times); const after = await rest(); gl.createBuffer = make; gl.deleteBuffer = end; return { before, half, after, made: alive };
};
/** The card is lost while it plays, and comes back. */
const lost = async () => {
  const x = SCENES['grass in the wind']!(), sum = (d: Uint8ClampedArray) => d.reduce((a, b) => a + b, 0), before = sum(ix.pixels((await ix.draw(x, 600, 3 /* its order stands from the second image on */))!).data), ext = gl.getExtension('WEBGL_lose_context')!, on = (e: string) => new Promise(q => ix.canvas.addEventListener(e, q, { once: true }));
  const gone = on('webglcontextlost'); ext.loseContext(); await gone; ix.drawer.pictures([key(x)], { t: 600, dt: 16, seed: 1 }); const again = on('webglcontextrestored'); await ix.wait(100); ext.restoreContext(); await again; asked = 0; const after = sum(ix.pixels((await ix.draw(x, 600, 3 /* its order stands from the second image on */))!).data); forget(x); return { before, after, asked, said: said() };
};
/** Who decides: small crowds, copies on copies and a card that cannot do it stay with the processor; it is said when that is slow. Numbers of images while it plays. */
const decides = async () => {
  const out: Record<string, unknown> = {}, s = srt(), thing = () => n('box', { 'Size X': 5, 'Size Y': 5, 'Size Z': 5 }), go = async (name: string, x: Node) => { asked = 0; await ix.draw(x); out[name] = [asked, said()]; forget(x); };
  await go('few', lit([copy(thing(), scatter(s, { Count: 900 }))])); await go('many', lit([copy(thing(), scatter(s, { Count: 1000 }))])); const a = copy(thing(), scatter(s, { Count: 1000 })); await go('on copies', lit([copy(n('group-3d', { Entities: [copy(thing(), scatter(srt({ Radius: 10 }), { Count: 3 }))] }), scatter(s, { Count: 12_000 }))])); void a;
  CARD.use = false; await go('no card', lit([copy(thing(), scatter(s, { Count: 12_000 }))])); CARD.use = true;
  // It stands still: nobody is asked again. Then only the wind blows.
  const w = moving(scatter(s, { Count: 5000 })), x = lit([copy(thing(), w)]); await ix.draw(x); asked = 0; for (let k = 1; k < 10; k++) ix.drawer.pictures([key(x)], { t: k * 16, dt: 16, seed: 1 }); out.still = asked; for (let k = 1; k < 10; k++) { change(w, { Time: k }); ix.drawer.pictures([key(x)], { t: 1000 + k * 16, dt: 16, seed: 1 }); } out.moving = asked; forget(x); return out;
};
/** What is out of the picture is not drawn: each scene from near, from one eye to the next without a stop, beside the same with all of them drawn in the same order. The card places, then the processor. `less`: which part of all triangles was drawn. */
const culled = async (only = '') => {
  await tree3(); await model(); const out: Record<string, unknown> = {}, from = CULL.from, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 960; c.height = 540; let worst = -1, url = ''; CULL.from = 0;
  const more: Record<string, Scene> = { 'forty, by the processor': () => { const s = srt(); return scene([s, copy(n('torus', { Radius: 40, Material: pbr('#d9b48a') }), scatter(s, { Count: 40 }), { 'Random Size': 0.6, 'Random Turn': 1 }), copy(n('sphere', { Radius: 26, Material: n('pbr-material', { Colour: rgb('#3e8ed0'), Opacity: 0.5 }) }), scatter(s, { Count: 60, Seed: 4 }), { Offset: 30 }), ...lamps().slice(0, 1)], { Camera: eye() }); }, 'forty robots, a list of colours': () => { const p = n('plane', { Width: 900, Height: 900 }); return lit([p, copy(n('model-file', { File: 'robot.glb', Size: 120, Time: 0.95 }), scatter(p, { Count: 40, Colour: LIST }), { 'Random Turn': 1 })]); } };
  for (const [name, make] of Object.entries({ ...SCENES, ...more }).filter(([k]) => k.includes(only))) for (const card of name.startsWith('forty') ? [false] : [true, false]) {
    CARD.use = card; const x = make(), cam = x.with.find(w => w.use.includes('orbit'))!, got: { data: Uint8ClampedArray; tri: number }[][] = [];
    for (const use of [true, false]) {
      CULL.all = !use; const l: { data: Uint8ClampedArray; tri: number }[] = []; got.push(l); await ix.draw(x, 3000, /away|pushed/.test(name) ? 90 : 2);
      for (let k = 0; k < 7; k++) { begin(11, k); const eye = { Yaw: 0.06 + next() * 0.2, Pitch: 0.02 + next() * 0.2, Distance: 130 + next() * 450 }, i = ix.renderer.info; let p!: ReturnType<typeof ix.drawer.pictures> extends Map<string, infer T> ? NonNullable<T> : never, tri = 0; i.autoReset = false; for (let q = 0; q < 400 && (!q || ix.drawer.waiting().length); q++) { if (q) await ix.wait(10); change(cam, eye); i.reset(); p = ix.drawer.pictures([key(x)], { t: 3000, dt: 0, seed: 1 }).get(key(x))!; tri = i.render.triangles; } i.autoReset = true; l.push({ data: ix.pixels(p).data.slice(), tri }); }
    }
    CULL.all = false; let far = 0, most = 0; const [a, b] = got as [typeof got[0], typeof got[0]]; a.forEach((p, k) => { let bad = 0; for (let i = 0; i < p.data.length; i++) { const d = Math.abs(p.data[i]! - b[k]!.data[i]!); if (d > most) most = d; if (d > 12) bad++; } if (bad > far || worst < 0) { far = Math.max(far, bad); if (bad > worst) { worst = bad; const both = p.data.slice(); for (let i = 0; i < both.length; i += 4) if (Math.max(...[0, 1, 2].map(c => Math.abs(p.data[i + c]! - b[k]!.data[i + c]!))) > 12) both.set([255, 0, 255, 255], i); g.putImageData(new ImageData(both as Uint8ClampedArray<ArrayBuffer>, 960, 540), 0, 0); url = c.toDataURL('image/png'); } } });
    out[`${name}${card ? '' : ' (processor)'}`] = { far, most, tri: a.map((p, k) => `${p.tri}/${b[k]!.tri}`).join(' '), less: +(a.reduce((s, p) => s + p.tri, 0) / b.reduce((s, p) => s + p.tri, 0)).toFixed(2), said: said() }; forget(x);
  }
  CULL.from = from; CARD.use = true; return { out, url };
};
const api = { row, numbers, both, culled, places, touch, leak, lost, decides };
declare global { interface Window { crowd: typeof api } }
window.crowd = api;
