// What test/land-real.cjs asks: the nodes Land, Erode, Biomes and World in the scene of our own renderer, as a patch has them.
import { groundAt, landAt, landOf, LAND_NODE, BIOMES_NODE, ERODE, type LandNow, type Value } from '@artlux/ix-contracts';
import { createDrawer, type View } from '../../src/index.ts';
import { Land } from '../../src/sdf/land.ts';
import { scene } from './cases-three-d.ts';
import { files, key, n, rgb, tree, wire, type Node } from './kit.ts';

await import('./main.ts');
type More = Record<string, Value>;
const { renderer, wait } = window.ix, gl = renderer.getContext() as WebGL2RenderingContext;
/** The land of the scene that was drawn last; and to let its pictures go on under a camera that stands still. */
let land: Land | null = null, under: { x: number; y: number; z: number } | null = null, pages: number | undefined; const seen = new Set<Land>(), follow = Land.prototype.follow;
Land.prototype.follow = function (r, eye, most) { if (this !== alone) { land = this; seen.add(this); } return follow.call(this, r, under ?? eye, pages ?? most); };
/** What the patch has. Absent: the five nodes with their start values, and nothing else. */
interface Look { land?: More; erode?: More; biomes?: More; world?: More; /** False: none. */ sun?: More | false; sky?: More | false; fog?: More; sea?: More; camera?: More; /** The camera, and what it looks at, count from the ground there. */ over?: boolean; effects?: More; things?: { x: number; z: number; size: number }[]; width?: number; height?: number; edges?: string; more?: More; t?: number; view?: View; all?: boolean }
const drawer = createDrawer({ renderer, ownCanvas: true, read: async p => { const f = files[p]; if (!f) throw new Error('There is no such file.'); return f; }, /* This card is the processor: slow is no fault here. */ cost: () => 0 });
const T = (x: number, y: number, z: number): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] });
/** A node that gives a land, with the land in its name as the graph has it. */
const gives = (x: Node, use: string): { of: Node; ref: Value; now: LandNow } => { const now = landOf(use, { ...x.set, ...x.in }); return { of: x, now, ref: { ...wire(x), land: now } as unknown as Value }; };
function lands(o: Look): { of: Node; ref: Value; now: LandNow } { let l = gives(n('land', { Seed: 1, ...o.land }, 'land'), LAND_NODE); for (const [use, name, v] of [[ERODE, 'erode', o.erode], [BIOMES_NODE, 'biomes', o.biomes]] as const) if (v) { const x = n(name, v, name); x.in.Land = l.ref; x.with.push(l.of); l = gives(x, use); } return l; }
const Y = (o: Look, now: LandNow, x: number, z: number): number => o.over ? Math.max(o.sea ? Number(o.sea.Level ?? 0) : -Infinity, landHeight(now, x, z)) : 0;
const landHeight = (now: LandNow, x: number, z: number): number => { const a = groundAt(now, x, z); return a.y; };
function build(o: Look, id = 'renderer'): Node {
  const l = lands(o), world = n('world', o.world ?? {}, 'world'); world.in.Land = l.ref; world.with.push(l.of);
  const all: Node[] = [world]; if (o.sun !== false) all.push(n('directional-light', o.sun ?? {}, 'sun')); if (o.sky !== false) all.push(n('skybox-light', o.sky ?? {}, 'sky')); if (o.fog) all.push(n('fog', o.fog, 'fog'));
  for (const [k, x] of (o.things ?? []).entries()) { const y = landHeight(l.now, x.x, x.z); all.push(k % 2 ? n('box', { 'Size X': x.size, 'Size Y': x.size * 1.6, 'Size Z': x.size, Transform: T(x.x, y + x.size * 0.75, x.z), Material: n('pbr-material', { Colour: rgb('#c9c2b4'), Roughness: 0.8 }, `m${k}`) }, `t${k}`) : n('sphere', { Radius: x.size / 2, Transform: T(x.x, y + x.size * 0.45, x.z), Material: n('pbr-material', { Colour: rgb('#b8452f'), Roughness: 0.4 }, `m${k}`) }, `t${k}`)); }
  if (o.sea) all.push(n('sea-3d', { Level: 0, 'Wave Height': 3, Scale: 90, Time: 3, Look: 'Real', Clear: 30, Rays: 0, Specks: 0, ...o.sea }, 'sea'));
  const c = o.camera && { ...o.camera }; if (c && o.over) { const g = Y(o, l.now, Number(c.X ?? 0), Number(c.Z ?? 0)); c.Y = Number(c.Y ?? 0) + g; c['Target Y'] = Number(c['Target Y'] ?? 0) + g; }
  const x = scene(all, { ...(c && { Camera: n('camera', { Angle: 40, ...c }, 'camera') }), Width: o.width ?? 960, Height: o.height ?? 540, Edges: o.edges ?? 'Automatic', ...(o.effects && { Effects: n('effects', o.effects, 'effects') }), ...o.more }); x.node = id; return x;
}
let last: string[] = [];
type Image = { data: Uint8ClampedArray; width: number; height: number };
function tell(tops: Node[]): string[] { const out = new Map<string, ReturnType<typeof tree>[number]>(); for (const x of tops) for (const d of tree(x)) out.set(key(d), d); const now = [...out.keys()]; drawer.tell([...out.values()], last.filter(l => !now.includes(l))); last = now; return tops.map(key); }
function image(p: NonNullable<ReturnType<ReturnType<typeof drawer.pictures>['get']>>): Image { const w = p.width, h = p.height, c = renderer.domElement; if (c.width < w || c.height < h) renderer.setSize(Math.max(c.width, w), Math.max(c.height, h), false); drawer.show(p, 0, 0, w, h); const data = new Uint8ClampedArray(w * h * 4), up = new Uint8ClampedArray(data.length); gl.readPixels(0, c.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data); for (let y = 0; y < h; y++) up.set(data.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return { data: up, width: w, height: h }; }
/** One image, as it is when nothing has to come any more; `once`: as it is at once. */
async function draw(o: Look, once = false): Promise<Image> {
  const [k] = tell([build(o)]), tick = { n: 0 }, ask = () => drawer.pictures([k!], { t: (o.t ?? 1000) + tick.n++ * 1e-6 /* Another image, at the same moment. */, dt: 16, seed: 1 }).get(k!) ?? null; let p = ask(); if (!once) for (let i = 0; i < 4000 && (!p || drawer.waiting().length || !land || land.pictures.due || land.pictures.growing); i++) { await wait(i % 8 ? 0 : 10); /* It would spread over many images: here only the end is looked at. */ if (land && !land.pictures.due) land.pictures.grown(); p = ask(); } return image(p!);
}
const at = (i: Image, x: number, y: number) => [...i.data.subarray((y * i.width + x) * 4, (y * i.width + x) * 4 + 3)];
const url = (i: Image) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); return c.toDataURL('image/jpeg', 0.93); };
const said = () => drawer.said().problems.map(p => `${p.key}: ${p.text}`);
const see = async (o: Look) => { const t = performance.now(), i = await draw(o); return { url: url(i), said: said(), ms: Math.round(performance.now() - t), squares: land?.squares, made: land?.pictures.made, sky: at(i, i.width >> 1, 20), light: i.data.reduce((a, b) => a + b, -255 * i.data.length / 4) / i.data.length * 4 / 3 }; };

// ── What is proven ──
let alone: Land | null = null;
const target = () => alone!.pictures.target, handle = (k: number) => (renderer.properties.get(target().textures[k]!) as { __webglTexture: WebGLTexture }).__webglTexture;
/** A piece of the picture of the heights, as the card has it. */
function heights(l: number, x: number, y: number, w: number, h: number, dry = false): Float32Array {
  const f = gl.createFramebuffer(), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, out = new Float32Array(w * h * 2); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, handle(0), 0, l); gl.readPixels(x, y, w, h, gl.RG, gl.FLOAT, out); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f); return out.filter((_, k) => k % 2 === (dry ? 0 : 1));
}
const sum = (set: Value): LandNow => landOf(LAND_NODE, { Seed: 3, ...set as object }), use = (set: Value): Land => { const now = sum(set); if (alone) alone.set(now); else alone = new Land(now); return alone; }, wheel = (a: number, n: number) => (a % n + n) % n;
/** The card against the processor: the worst and the middle difference, as shares of the height, over places of chance near `x`, `z`. */
function same(set: Value, x = 0, z = 0) {
  const a = use(set), p = a.pictures, H = a.plan.tall, rows: { level: number; worst: number; middle: number; most: number }[] = []; a.follow(renderer, { x, y: 0, z });
  for (let l = 0; l < p.levels; l++) { const s = p.step * 2 ** l, all: number[] = []; let most = 0; for (let k = 0; k < 24; k++) { const i = Math.round(x / s) + ((k * 7919) % 1900) - 950, j = Math.round(z / s) + ((k * 104729) % 1900) - 950, X = wheel(i, p.size), Y = wheel(j, p.size), w = Math.min(16, p.size - X), got = heights(l, X, Y, w, 1), dry = heights(l, X, Y, w, 1, true); for (let n = 0; n < w; n++) { const t = landAt(a.plan, (i + n) * s, j * s, s); all.push(Math.max(Math.abs(got[n]! - t.h1), Math.abs(dry[n]! - t.h0)) / H); most = Math.max(most, Math.abs(t.h1)); } } all.sort((b, c) => b - c); rows.push({ level: l, worst: all.at(-1)!, middle: all[all.length >> 1]!, most: most / H }); }
  return rows;
}
const bits = (l: number): number => { const d = new Uint32Array(heights(l, 0, 0, alone!.pictures.size, alone!.pictures.size).buffer); let h = 0; for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i]!, 0x01000193) + 1 | 0; return h; };
/** Ten minutes in the air, `each` units further every second; then back to the start. What was counted against what had to be; and the same bits again. */
function flight(set: Value, seconds = 600, each = 60, most = 256) {
  const a = use(set), p = a.pictures, at = (k: number) => ({ x: Math.sin(k * 0.004) * k * each * 0.6, y: 300, z: k * each }); a.follow(renderer, at(0)); const first = Array.from({ length: p.levels }, (_, l) => bits(l)), start = p.made;
  const has = Array.from({ length: p.levels }, () => new Map<string, string>()), n = p.size / 128 / 2; let must = 0, waited = 0, late = 0, busiest = 0;
  const need = (x: number, z: number, count: boolean) => { for (let l = 0; l < p.levels; l++) { const s = 128 * p.step * 2 ** l, cx = Math.round(x / s), cz = Math.round(z / s); for (let j = cz - n; j < cz + n; j++) for (let i = cx - n; i < cx + n; i++) { const k = `${wheel(i, 2 * n)} ${wheel(j, 2 * n)}`, v = `${i} ${j}`; if (has[l]!.get(k) !== v) { has[l]!.set(k, v); if (count) must++; } } } };
  need(at(0).x, at(0).z, false); const t = performance.now();
  for (let k = 1; k <= seconds; k++) { const b = p.made, q = at(k); a.follow(renderer, q, most); need(q.x, q.z, true); busiest = Math.max(busiest, p.made - b); if (p.due) { waited++; late = Math.max(late, p.due); } }
  while (p.due) a.follow(renderer, at(seconds), most); const flown = p.made - start; a.follow(renderer, at(0)); const again = Array.from({ length: p.levels }, (_, l) => bits(l)), still = p.made; for (let k = 0; k < 20; k++) a.follow(renderer, at(0), most);
  return { flown, must, waited, late, busiest, all: (2 * n) ** 2 * p.levels, back: first.every((x, l) => x === again[l]), standing: p.made - still, ms: performance.now() - t };
}
const off = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let most = 0, sum = 0, many = 0; for (let i = 0; i < a.length; i++) if ((i & 3) < 3) { const d = Math.abs(a[i]! - b[i]!); sum += d; if (d > most) most = d; if (d > 24) many++; } return { most, mean: sum / a.length * 4 / 3, many: many / (a.length / 4 * 3) }; };
/** The camera stands still and only the pictures go on under it, `n` small steps: whatever changes in the image is the fault of the pictures. */
async function still(o: Look, n: number, each: number) { const x = await draw(o), c = land!; void x; const out: { most: number; mean: number; many: number; made: number }[] = [], e = o.camera!, from = { x: Number(e.X), y: Number(e.Y) + Y(o, c.now, Number(e.X), Number(e.Z)), z: Number(e.Z) }; under = from; try { let was = (await draw({ ...o, t: 1001 })).data; for (let k = 1; k <= n; k++) { const m = c.pictures.made; under = { x: from.x + k * each, y: from.y, z: from.z + k * each * 0.3 }; const now = (await draw({ ...o, t: 1001 + k })).data; out.push({ ...off(was, now), made: c.pictures.made - m }); was = now; } } finally { under = null; } return out; }
/** Two images, how far apart. */
const two = async (a: Look, b: Look) => off((await draw(a)).data, (await draw(b)).data);
/** Straight down on land over a pink nothing: a gap in the net would let it through. */
async function holes(o: Look) { const x = await draw({ ...o, sky: false, world: { Sky: false, Haze: 0 }, more: { ...o.more, Background: rgb('#ff00ff') } }); let n = 0, green = 0; for (let i = 0; i < x.data.length; i += 4) { if (x.data[i]! > 180 && x.data[i + 1]! < 90 && x.data[i + 2]! > 180) n++; green += x.data[i + 1]!; } return { pink: n, mean: green / x.data.length * 4, url: url(x) }; }
/** A pin is turned slowly, an image each time: how far each image is from the one before it, and whether anything was counted or an old picture stood. */
async function turn(o: Look, where: keyof Look, pin: string, from: number, to: number, n: number) { const with_ = (v: number): Look => ({ ...o, [where]: { ...o[where] as More, [pin]: v } }), out: number[] = []; let was = (await draw(with_(from))).data; const a = land!.pictures.made; let waited = 0; for (let k = 1; k <= n; k++) { /* The card answers how long it took: until then nothing is drawn. */ await wait(60); const now = (await draw({ ...with_(from + (to - from) * k / n), t: 1000 + k * 16 }, true)).data; if (drawer.waiting().length) waited++; out.push(off(was, now).mean); was = now; } const end = off(was, (await draw(with_(to))).data).mean; return { counted: land!.pictures.made - a, waited, mean: out, end }; }
/** Where fingers and rays meet the ground, against what the wire says. */
function meets(o: Look, rays: { from: [number, number, number]; to: [number, number, number] }[]) { void o; return rays.map(({ from, to }) => { const l = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), r = new window.ix.THREE.Ray(new window.ix.THREE.Vector3(...from), new window.ix.THREE.Vector3((to[0] - from[0]) / l, (to[1] - from[1]) / l, (to[2] - from[2]) / l)), m = land!.meet(r); return m && { distance: m.distance, off: m.point.y - groundAt(land!.now, m.point.x, m.point.z).y }; }); }
/** Several renderers in one image. */
async function many(all: Look[]) { seen.clear(); const keys = tell(all.map((o, k) => build(o, `r${k}`))); let r = drawer.pictures(keys, { t: 1000, dt: 16, seed: 1 }); for (let i = 0; i < 4000 && (r.size < keys.length || drawer.waiting().length || [...seen].some(l => l.pictures.due || l.pictures.growing)); i++) { await wait(0); r = drawer.pictures(keys, { t: 1000 + i * 1e-6, dt: 16, seed: 1 }); } const got = keys.map(k => image(r.get(k)!)); const one: string[] = []; return { urls: got.map(url), one, lands: seen.size, alone: await (async () => { const out: number[] = []; for (const [k, o] of all.entries()) { const i = await draw(o); one.push(url(i)); out.push(off(got[k]!.data, i.data).mean); }; return out; })(), said: said() }; }
/** A node whose first drawing waits, seen by the room and by its author in one image, in a scene where nothing changes any more. What the room gets in the end. */
function beside(): number { const x = { ...build({}, 'late'), use: 'test/late', in: {}, set: { Width: 64, Height: 36 }, with: [] } as unknown as Node; let first = true; const d = createDrawer({ renderer, ownCanvas: true, read: async () => { throw new Error('no file'); }, makers: [{ use: 'test/late', make: () => ({}), gives: () => null, update: () => {}, draw: (c, _s, _i, into) => { if (first) { first = false; c.wait(); return; } renderer.setRenderTarget(into); renderer.setClearColor(0xffffff, 1); renderer.clear(); } }] });
  try { d.tell(tree(x), []); const k = key(x); d.view(k, { helpers: false }); let p; for (let i = 0; i < 5; i++) p = d.pictures([k, `${k}#view`], { t: 1000 + i * 16, dt: 16, seed: 1 }).get(k); return at(image(p!), 32, 18)[0]!; } finally { d.dispose(); } }
// ── What must not pile up, and what must stay ──
const alive = new Set<Land>(), made = Land.prototype.set, gone = Land.prototype.dispose;
Land.prototype.set = function (now) { alive.add(this); return made.call(this, now); }; Land.prototype.dispose = function () { alive.delete(this); return gone.call(this); };
/** Those of a Renderer, or those for the pointer on a wire: one look holds nothing of the other. */
const stand = (large: boolean) => { const own = [...alive].filter(l => large === l.pictures.size > 1024); return { lands: own.length, bytes: own.reduce((s, l) => s + l.bytes, 0), textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs!.length, pages: own.reduce((s, l) => s + l.pictures.made, 0) }; };
/** The pointer lies on a wire while Height moves: `what` is a land, its world, or a group with it. */
async function pointing(what: 'land' | 'world' | 'group', ms: number, each: number) {
  let begun = performance.now(), until = 0; const all: ReturnType<typeof stand>[] = []; let images = 0, most = 0, first = 0, /** Of our own processor alone. */ js = 0;
  while (performance.now() - begun < ms) {
    const x = build({ land: { Height: 0.6 + 0.4 * Math.sin(images / 9) } }), world = x.with.find(y => y.use === 'artlux/world@1')!, top = what === 'land' ? world.with[0]! : what === 'world' ? world : n('group-3d', { Entities: [world] }, 'group');
    tell([top]); const t = performance.now(); if (!drawer.look(wire(top), 480, { t: 2000 + images * each, dt: each, seed: 1 })) throw new Error('nothing is shown'); js = Math.max(js, performance.now() - t); if (!drawer.waiting().length) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const now = performance.now() - t; if (drawer.waiting().length) { first = Math.max(first, now); images++; await wait(each); if (performance.now() - begun > 60_000) throw new Error('it never comes'); continue; } if (!until) { until = performance.now() - begun; begun = performance.now(); images = 0; first = Math.max(first, now); } most = Math.max(most, images ? now : 0);
    images++; if (images === 3 || images % 30 === 0) all.push(stand(false)); await wait(each);
  }
  all.push(stand(false)); return { images, until, first, most, js, light: (() => { const i = image(drawer.look(wire(build({}).with[0]!.with[0]!), 480, { t: 1e6, dt: 1, seed: 1 }) as never); return i.data.reduce((a, b) => a + b, 0) / i.data.length; })(), begin: all[0], end: all.at(-1), lands: Math.max(...all.map(s => s.lands)), bytes: Math.max(...all.map(s => s.bytes)), textures: Math.max(...all.map(s => s.textures)), said: said() };
}
/** The pointer on the wire of a box, before a land was looked at and after it: the same picture. */
async function framed() {
  const see1 = async (x: Node): Promise<Image> => { tell([x]); let p; for (let i = 0; i < 2000 && (!p || drawer.waiting().length); i++) { p = drawer.look(wire(x), 480, { t: 7000 + i, dt: 1, seed: 1 }); await wait(i % 8 ? 0 : 10); } return image(p as never); };
  const a = await see1(n('box', {}, 'one')); await see1(build({}).with[0]!); const b = await see1(n('box', {}, 'two')); return { ...off(a.data, b.data), url: url(b) };
}
/** Nothing changes for so long, while it is asked for in each image as on a screen; `view`: its author looks from elsewhere too. Then one pin turns a little. */
async function rest(ms: number, view = false, o: Look = { width: 640, height: 360, biomes: {} }) {
  const eye: View = { helpers: false, camera: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3000, 900, 3000, 1] } }; await draw(o); const k = last.find(x => x.endsWith('renderer'))!, ask = view ? [k, `${k}#view`] : [k]; if (view) drawer.view(k, eye);
  let t = 3000; const go = () => drawer.pictures(ask, { t: t += 16, dt: 16, seed: 1 }); do { go(); await wait(20); } while (drawer.waiting().length || [...alive].some(l => l.pictures.due || l.pictures.growing));
  const before = stand(true), begun = performance.now(); while (performance.now() - begun < ms) { go(); await wait(50); } const after = stand(true);
  tell([build({ ...o, biomes: { 'Snow Line': 0.45 } })]); const at = performance.now(); go(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const took = performance.now() - at, late = drawer.waiting().length, turned = stand(true); if (view) drawer.view(k, null); return { before, after, turned, took, late };
}
/** Only a lamp with a shadow over the mountains. `more`: with tiny things on each side of it, so other materials come between the sides of its shadow picture. */
async function lamp(more: boolean) {
  const o: Look = { sun: false, sky: false, world: { Sky: false } }, x = build({ ...o, width: 640, height: 360, camera: { X: 0, Y: 2600, Z: 2600, Angle: 60 } }), at = { x: 0, y: 700, z: 0 }, p = n('point-light', { X: at.x, Y: at.y, Z: at.z, Radius: 6000, Shadow: true, Intensity: 3 }, 'lamp'), all = [p, ...(more ? [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([a, b, c], k) => n('box', { 'Size X': 0.1, 'Size Y': 0.1, 'Size Z': 0.1, Transform: T(at.x + a! * 60, at.y + b! * 60, at.z + c! * 60) }, `s${k}`)) : [])];
    x.with.push(...all); x.in.Scene = [...x.in.Scene as Value[], ...all.map(wire)] as Value; x.node = `lamp${more}`; const [k] = tell([x]); let r = drawer.pictures([k!], { t: 1000, dt: 16, seed: 1 }).get(k!); for (let i = 0; i < 4000 && (!r || drawer.waiting().length || land!.pictures.due || land!.pictures.growing); i++) { await wait(i % 8 ? 0 : 10); r = drawer.pictures([k!], { t: 1000 + i * 1e-6, dt: 16, seed: 1 }).get(k!); } return image(r!);
}
async function lamps() { const plain = await lamp(false), more = await lamp(true); return { urls: [url(plain), url(more)], off: off(plain.data, more.data) }; }
// ── On the card ──
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1]!;
/** A camera that flies and pins that go round, image after image, by the clock on the wall with the card waited for: `n` images, without the first ones. */
async function fly(o: Look, n: number, each: number, round: { where: keyof Look; pin: string; from: number; to: number }[] = []) {
  const c = o.camera!, x = Number(c.X), z = Number(c.Z), up = Number(c.Y), all: number[] = [], js: number[] = [], one = new Uint8Array(4), begun = land; let made = 0, late = 0, id = '', stopped = false;
  const shot = (k: number): Look => { const s = 0.5 - 0.5 * Math.cos(k / 90 * Math.PI), q: Look = { ...o, camera: { ...c, X: x + Math.sin(k * 0.004) * 40 * each, Z: z - k * each, Y: up, 'Target X': x + Math.sin(k * 0.004 + 0.3) * 40 * each, 'Target Z': z - k * each - 1000 } }; for (const r of round) (q as Record<string, More>)[r.where] = { ...(q[r.where] as More), [r.pin]: r.from + (r.to - r.from) * s }; return q; };
  await draw(shot(0)); if (land !== begun || !begun) await draw(shot(0)); const first = land!.pictures.made;
  for (let k = 1; k <= n; k++) { const x = build(shot(k)); [id] = tell([x]) as [string]; const t = performance.now(); drawer.pictures([id], { t: 5000 + k * 16, dt: 16, seed: 1 }); js.push(performance.now() - t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); all.push(performance.now() - t); if (drawer.waiting().length) late++; if (all.at(-1)! > 100 && k > 3) { stopped = true; break; } if (k % 4 === 0) await wait(0); }
  made = land!.pictures.made - first; const l = all.slice(3), s = [...l].sort((a, b) => a - b), p = drawer.pictures([id], { t: 9000, dt: 16, seed: 1 }).get(id); let picture = ''; if (p) { const i = image(p), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = i.width; a.height = i.height; a.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); b.width = 960; b.height = 540; b.getContext('2d')!.drawImage(a, 0, 0, 960, 540); picture = b.toDataURL('image/jpeg', 0.9); }
  return { stopped, middle: middle(l), p99: s[Math.floor(s.length * 0.99)], most: s.at(-1), js: middle(js.slice(3)), images: l.length, made, late, picture, squares: land!.squares };
}
(window as unknown as { land: unknown }).land = { framed, pointing, rest, lamps, beside, said, see, same, flight, still, two, holes, turn, meets, many, fly, bytes: () => land!.bytes };
