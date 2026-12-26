// What test/three-d-real.cjs asks of the core and of 3D, on the real graphics card.
import * as THREE from 'three';
import type { Drawn, Picture, Value } from '@artlux/ix-contracts';
import { createDrawer, VIEW, type Maker, type Texture } from '../../src/index.ts';
import { at, cases, material, model, scene, sheet } from './cases-three-d.ts';
import { faults } from './faults.ts';
import { parts } from './parts.ts';
import { key, n, range, rgb, tree, wire, type Node } from './kit.ts';

await import('./main.ts'); // Not a plain import: the package says that no file does something by itself, so it would be left out.
const ix = window.ix, gl = ix.renderer.getContext(), forget = (x: Node) => ix.drawer.tell([], tree(x).map(key)), said = () => ix.drawer.said();
/** One unit of the scene is one unit of the picture. */
const front = () => n('camera', { Y: 0, Z: 1000, Flat: true, Angle: 2 * Math.atan(0.5) * 180 / Math.PI });
const pixel = (i: { width: number; height: number; data: Uint8ClampedArray }, x: number, y: number) => { const k = i.height / 1000, o = (Math.round(i.height / 2 + y * k) * i.width + Math.round(i.width / 2 + x * k)) * 4; return [...i.data.subarray(o, o + 4)]; };
async function see(x: Node, ...where: [number, number][]): Promise<number[][]> { const i = ix.pixels((await ix.draw(x))!); forget(x); return where.map(([a, b]) => pixel(i, a, b)); }
const sum = (d: Uint8ClampedArray) => { let h = 2166136261; for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i]!, 16777619); return h >>> 0; };
const place = (count: number, wide: number, t = 0): Value => range(count, 0, count - 1).map(k => at((k % wide - wide / 2) * 30, Math.sin(k + t / 300) * 100, (Math.floor(k / wide) - wide / 2) * 30, 0.1, k + t / 20) as never) as never;

const TONE = rgb('#ff8040'), flat = (o = 1) => n('renderer-2d', { Layers: [n('rectangle', { Width: 3000, Height: 3000, Paint: [n('fill-paint', { Colour: TONE, Opacity: o })] })], Width: 640, Height: 360, Transparent: true });
const colours = async () => {
  const quad = (p: Node, more = {}, r = {}) => scene([n('quad', { Picture: p, Size: 600 })], { Camera: front(), ...r, ...more }), c = document.createElement('canvas'); c.width = 64; c.height = 64; c.getContext('2d')!.fillStyle = '#ff8040'; c.getContext('2d')!.fillRect(0, 0, 64, 64);
  const film = new THREE.CanvasTexture(c); film.colorSpace = THREE.SRGBColorSpace; ix.more.leaf = p => p.kind === 'image' ? { texture: film, width: 64, height: 64 } : null;
  const leaf = n('quad', { Size: 600 }), filter = n('transform-fx', {}), live = { kind: 'image', content: 'x' } as unknown as Picture; leaf.in.Picture = live; filter.in.Picture = live;
  const out = {
    two: await see(flat(), [0, 0]), filter: await see(n('transform-fx', { Picture: flat() }), [0, 0]), quad: await see(quad(flat()), [0, 0], [0, 450]), half: await see(quad(flat(0.5), {}, { Opacity: 0 }), [0, 0], [0, 450]), halfOnBlue: await see(quad(flat(0.5), { Background: rgb('#0000ff') }), [0, 0]),
    background: await see(scene([], { Background: TONE }), [0, 0]), colour: await see(scene([n('box', { Material: n('colour-material', { Colour: TONE }) })], { Camera: front() }), [0, 0]), effects: await see(scene([n('box', { Material: n('colour-material', { Colour: TONE }) })], { Camera: front(), Effects: n('effects', { Vignette: 0.001 }) }), [0, 0]),
    film: await see(scene([leaf], { Camera: front() }), [0, 0]), filmFilter: await see(filter, [0, 0]), back: await see(n('renderer-2d', { Layers: [n('draw-picture', { Picture: quad(flat()), Height: 1000 })] }), [0, 0]), list: await see(scene([n('box', { Transform: [at(-200, 0, 0), at(200, 0, 0)], Material: n('colour-material', { Colour: [TONE, rgb('#204060')] }) })], { Camera: front() }), [-200, 0], [200, 0]),
  };
  delete ix.more.leaf; film.dispose(); return out;
};
/** A bit of everything. */
const much = (k: number, trail = true): Node => scene([
  n('box', { Transform: range(5, -400, 400).map(x => at(x, 0, 0)), Round: 10 + k % 7, Material: n('pbr-material', { Picture: sheet(), Opacity: [1, 0.5], Colour: [rgb('#ff0000'), rgb('#00ff00')] }) }), n('text-3d', { Text: `Time ${k}`, Depth: 10 }), n('sphere', { Radius: 50, Material: n('glass-material') }), n('quad', { Picture: trail ? n('feedback-fx', { Picture: sheet() }) : sheet() }),
  n('curve-3d', { X: range(5, 0, k % 9 * 10), Y: range(5, 0, 300) }), n('model-file', { File: 'robot.glb', Time: k / 10 }), n('spot-light', { Picture: sheet() }), n('point-light', { Shadow: true }), n('skybox-light', { Picture: n('gradient-fx', { Width: 256, Height: 128 }), Background: true }), n('plane', { Width: 1000 }),
], { Width: 320, Height: 180, Effects: n('effects', { Bloom: 0.5, Blur: k % 2 ? 0.4 : 0 }) });
const leak = async (times = 200) => {
  await model(); const now = () => ({ ...ix.drawer.stats(), programs: ix.renderer.info.programs!.length }), rest = async () => { for (let i = 0; i < 14; i++) { await ix.wait(1000); ix.drawer.pictures([], { t: i, dt: 0, seed: 1 }); } (window as unknown as { gc?(): void }).gc?.(); await ix.wait(300); return { ...now(), heap: Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6) }; };
  const go = async (a: number, b: number) => { for (let k = a; k < b; k++) { const x = much(k); await ix.draw(x, k * 16); forget(x); said(); } };
  await go(0, 10); const before = await rest(); await go(10, 10 + times / 2); const half = await rest(); await go(10 + times / 2, 10 + times); const right = now(), after = await rest();
  return { before, half, right, after };
};
const speed = async () => {
  const px = new Uint8Array(4), out: Record<string, unknown> = {}, mid = (l: number[]) => +l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)]!.toFixed(2), slow = (l: number[]) => +l.slice().sort((a, b) => a - b)[Math.floor(l.length * 0.95)]!.toFixed(2);
  const run = async (name: string, make: () => Node, change: (d: Drawn, t: number) => Drawn | null) => {
    const a = make(), b = { ...a, node: `${a.node}b`, in: { ...a.in, Camera: null } } as Node, nodes = [...tree(a), ...tree({ ...b, with: [] })], tell: number[] = [], js: number[] = [], all: number[] = [], gpu: number[] = [];
    ix.drawer.tell(nodes, []); const keys = [key(a), key(b)]; ix.drawer.pictures(keys, { t: 0, dt: 0, seed: 1 }); for (let i = 0; i < 200 && ix.drawer.waiting().length; i++) { await ix.wait(10); ix.drawer.pictures(keys, { t: 0, dt: 0, seed: 1 }); }
    for (let i = 1; i <= 90; i++) {
      const t = i * 16, news = nodes.map(d => change(d, t)).filter(x => x !== null), t0 = performance.now(); ix.drawer.tell(news, []); const t1 = performance.now(); ix.drawer.pictures(keys, { t, dt: 16, seed: 1 }); const t2 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t3 = performance.now();
      if (i > 20) { tell.push(t1 - t0); js.push(t2 - t1); all.push(t3 - t0); const g = ix.drawer.stats().gpu; if (g !== null) gpu.push(g); } await ix.wait(0);
    }
    const s = ix.drawer.stats(); out[name] = { js: mid(js), all: mid(all), quick: +all.slice().sort((a, b) => a - b)[Math.floor(all.length * 0.1)]!.toFixed(2), slow: slow(all), gpu: gpu.length ? mid(gpu) : null, nodes: s.nodes, copies: s.copies, calls: s.calls }; ix.drawer.tell([], nodes.map(key)); said();
  };
  const big = { Width: 1920, Height: 1080, Camera: n('orbit-camera', { Pitch: 0.1, Distance: 2500 }) };
  const many = (nodes: number, copies: number) => () => { const m = Array.from({ length: 20 }, (_, i) => n('pbr-material', { Colour: { r: i / 20, g: 0.5, b: 1 - i / 20 } })); return scene(Array.from({ length: nodes }, (_, i) => n(['box', 'sphere', 'cylinder', 'box'][i % 4]!, { Transform: range(copies, 0, copies - 1).map(k => at((i % 40 - 20) * 60, Math.floor(k / 10) * 30 - 60, (Math.floor(i / 40) - 12) * 60 + k % 10 * 6, 0.06)) as never, Material: m[i % 20]!, ...(i % 4 === 1 ? { Detail: 12 } : i % 4 === 2 ? { Detail: 12 } : {}) })), big); };
  const camera = (d: Drawn, t: number) => d.use === 'artlux/orbit-camera@1' ? { ...d, in: { ...d.in, Yaw: t / 20000 } } : null;
  await run('1,000 nodes, 50,000 copies, nothing changes', many(977, 51), () => null);
  await run('1,000 nodes, 50,000 copies, the camera turns', many(977, 51), camera);
  await run('1,000 nodes, 50 of them change', many(977, 51), (d, t) => /box/.test(d.use) && (parseInt(d.node.slice(1)) >> 2) % 5 === 0 ? { ...d, in: { ...d.in, Transform: (d.in.Transform as { m: number[] }[]).map(x => ({ kind: 'transform', m: x.m.map((v, i) => i === 13 ? v + Math.sin(t / 100) * 20 : v) })) as never } } : null);
  const five = place(10_000, 100), moved = range(8, 0, 7).map(k => place(10_000, 100, k * 100));
  await run('5 nodes of 10,000 copies, all move', () => scene(range(5, 0, 4).map(() => n('box', { Transform: five })), big), (d, t) => d.use === 'artlux/box@1' ? { ...d, in: { ...d.in, Transform: moved[t / 16 % 8 | 0]! } } : null);
  return out;
};
const lost = async () => {
  await model(); const x = much(3, false), before = sum(ix.pixels((await ix.draw(x, 500))!).data), ext = gl.getExtension('WEBGL_lose_context')!, wait = (e: string) => new Promise(q => ix.canvas.addEventListener(e, q, { once: true }));
  const gone = wait('webglcontextlost'); ext.loseContext(); await gone; const empty = ix.drawer.pictures([key(x)], { t: 600, dt: 16, seed: 1 }).size; const again = wait('webglcontextrestored'); await ix.wait(100); ext.restoreContext(); await again; await ix.wait(50);
  const p = await ix.draw(x, 500), after = sum(ix.pixels(p!).data); const problems = said().problems; for (let i = 0; i < 5; i++) { ix.drawer.pictures([key(x)], { t: 700 + i, dt: 1, seed: 1 }); await ix.wait(20); } forget(x);
  return { before, after, empty, problems };
};
/** Two drawers, one after the other, the same inputs. */
const same = async () => { const go = async () => { const out: Record<string, number> = {}; for (const c of (await cases()).filter(c => !c.look && !c.view)) { const p = await ix.draw(c.of, c.t ?? 100, c.before); out[c.name] = p ? sum(ix.pixels(p).data) : 0; forget(c.of); } said(); return out; }; const a = await go(); ix.again(); const b = await go(); return Object.keys(a).filter(k => a[k] !== b[k]).concat(Object.values(a).some(v => v) ? [] : ['nothing drawn']); };
const touch = async () => {
  const boxes = n('box', { 'Size X': 100, 'Size Y': 100, Transform: [at(-300, 0, 0), at(0, 0, 0), at(300, 0, 0)], Material: n('pbr-material', { Opacity: 0.5 }) }), group = n('group-3d', { Entities: [boxes, n('sphere', { Radius: 40, Transform: at(0, 120, 0) })], Transform: [at(0, -250, 0), at(0, 150, 0)] }), t = n('touch-3d', { Entities: [group] }), x = scene([t], { Camera: front() }), out: unknown[] = [];
  await ix.draw(x); said(); const k = key(x), log = () => { const s = said(); return [...s.outs.filter(o => o.pin !== 'At').map(o => `${o.pin} ${o.value}`), ...s.events.map(e => e.pin)].join(', '); };
  const tap = (to: string, a: [number, number], b = a) => { const hit = ix.drawer.tap(to, { x: a[0], y: a[1] }, 'down', 1); ix.drawer.tap(to, { x: b[0], y: b[1] }, 'move', 1); ix.drawer.tap(to, { x: b[0], y: b[1] }, 'up', 1); return `${hit}: ${log()}`; };
  out.push(tap(k, [-300, 250]), tap(k, [300, 250]), tap(k, [0, 130]), tap(k, [0, -150]), tap(k, [450, 0]), tap(k, [-300, 250], [0, 250]));
  // Through a filter, in another picture; and where the author looks from the back.
  const f = n('blur-fx', { Picture: x }); await ix.draw(f); out.push(tap(key(f), [-300, -150]));
  ix.drawer.view(k, { helpers: true, camera: { kind: 'transform', m: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, -1000, 1] }, angle: 53.13 }); ix.drawer.pictures([k + VIEW], { t: 5, dt: 1, seed: 1 }); out.push(tap(k + VIEW, [-300, 250])); out.push(tap(k, [-300, 250]));
  ix.drawer.tell([{ ...t, in: { ...t.in, Enabled: false } }], []); ix.drawer.pictures([k], { t: 9, dt: 1, seed: 1 }); out.push(tap(k, [-300, 250])); const still = pixel(ix.pixels(ix.drawer.pictures([k], { t: 9, dt: 1, seed: 1 }).get(k)!), -300, 250)[0]! > 20;
  forget(f); return { out, still };
};
const table = async () => {
  const b = n('box', { Transform: [at(-200, 0, 0), at(200, 0, 0)] }), t = n('touch-3d', { Entities: [b] }), l = n('point-light'), fog = n('fog'), q = n('quad'), all = [t, l, fog, q], refs = all.map(wire) as never as Value; ix.drawer.tell(all.flatMap(x => tree(x)), []);
  const a = ix.drawer.entities(refs, { t: 1, dt: 0, seed: 1 }), c = ix.drawer.entities(refs, { t: 2, dt: 1, seed: 1 }), meshes: THREE.InstancedMesh[] = [], lights: unknown[] = []; a[0]!.traverse(o => { if ((o as THREE.InstancedMesh).isInstancedMesh) meshes.push(o as never); if ((o as THREE.Light).isLight) lights.push(o); });
  const words = said().problems.map(p => p.text), touchy = meshes.find(m => m.userData.touch)!, hit = [ix.drawer.touch(touchy, 1, 'down', 4), ix.drawer.touch(touchy, 1, 'up', 4), ix.drawer.touch(meshes.find(m => !m.userData.touch)!, 0, 'down', 5)], s = said();
  // In the scene of the page, with its own light and renderer settings.
  const world = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 16 / 9, 1, 9000); cam.position.set(0, 300, 1200); cam.lookAt(0, 0, 0); world.add(...a, new THREE.HemisphereLight(0xffffff, 0x444444, 3)); const size = [ix.canvas.width, ix.canvas.height]; ix.renderer.setSize(960, 540, false); ix.renderer.toneMapping = THREE.NeutralToneMapping; ix.renderer.render(world, cam); const url = ix.canvas.toDataURL(); ix.renderer.toneMapping = THREE.NoToneMapping; ix.renderer.setSize(size[0]!, size[1]!, false);
  ix.drawer.tell([], all.flatMap(x => tree(x)).map(key)); const empty = ix.drawer.entities([], { t: 3, dt: 1, seed: 1 }).length;
  return { stable: a.length === 1 && a[0] === c[0], lights: lights.length, words, hit, outs: s.outs.map(o => `${o.pin} ${o.value}`), events: s.events.map(e => e.pin), hidden: meshes.filter(m => !m.visible).length, empty, url };
};
const core = async () => {
  // Makers of the page itself: they count, and fail when told so.
  const drawn: string[] = [], busy: string[] = []; let aside = ''; const count = (use: string, kids: boolean): Maker<null> => ({ use, make: () => null, gives: () => null, update: (ctx, _, i) => { if (i.Bad === 'update') throw new Error('No update.'); if (kids) ctx.picture(i.Picture); }, draw: (ctx, _, i, into) => { drawn.push(ctx.node); if (i.Bad === 'draw') throw new Error('Not today.'); const t = ctx.picture(i.Picture); if (t) ctx.copy(t.texture, into); else { ctx.renderer.setRenderTarget(into); ctx.renderer.setClearColor(0xff0000, 1); ctx.renderer.clear(); ctx.renderer.setRenderTarget(null); } } });
  const d = createDrawer({ renderer: ix.renderer, makers: [count('test/a@1', true)], busy: k => busy.push(k), aside: k => k === aside ? 'It stopped the page. Change it.' : null });
  const a = (node: string, more: Record<string, Value> = {}): Drawn => ({ run: 0, node, use: 'test/a@1', in: more, set: { Width: 64, Height: 64 }, since: 0 }), pic = (node: string): Value => ({ kind: 'scene', run: 0, node, width: 64, height: 64 }) as Value, at0 = (t: Texture | undefined) => t ? pixel(ix.pixels(t), 0, 0) : null, out: Record<string, unknown> = {}; let t = 0; const go = (...k: string[]) => { drawn.length = 0; const p = d.pictures(k.map(x => `0/${x}`), { t: ++t, dt: 1, seed: 1 }); return { p, drawn: [...drawn].join() }; };
  d.tell([a('one'), a('two', { Picture: pic('one') }), a('three', { Picture: pic('one') }), a('four', { Picture: pic('three') }), a('unwanted', { Picture: pic('one') })], []);
  out.order = go('four', 'two').drawn; out.still = go('four', 'two').drawn; d.tell([a('three', { Picture: pic('one') })], []); out.changed = go('four', 'two').drawn;
  d.tell([a('one', { Bad: 'draw' })], []); const bad = go('two'); out.kept = at0(bad.p.get('0/two')); out.words = d.said().problems; d.tell([a('one')], []); go('two'); out.healed = d.said().problems.length;
  aside = '0/one'; d.tell([a('one')], []); go('two'); out.aside = d.said().problems.map(p => p.text); aside = ''; d.tell([a('one')], []); go('two');
  // Rings: of itself, and of two.
  d.tell([a('self', { Picture: pic('self') }), a('p', { Picture: pic('q') }), a('q', { Picture: pic('p') })], []); out.ring = [go('self', 'p').drawn, go('self', 'p').drawn]; out.ringWords = d.said().problems.length; out.unknown = d.pictures(['0/nobody'], { t: ++t, dt: 1, seed: 1 }).size; out.busy = busy.includes('0/four');
  // The settings of the page's renderer stay as they were.
  const r = ix.renderer; r.setClearColor(0x123456, 0.5); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = false; go('four'); out.settings = [r.getClearColor(new THREE.Color()).getHex(), r.getClearAlpha(), r.toneMapping, r.shadowMap.enabled, r.getRenderTarget()]; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); d.dispose();
  // A list that is too long, a missing file, a ring of entities, words the font has not.
  const said1 = async (x: Node) => { const p = await ix.draw(x); const w = said().problems.map(q => q.text); forget(x); return p ? w : ['no picture']; };
  const g = n('group-3d'), h = n('group-3d', { Entities: [g] }); g.in.Entities = [wire(h)] as never;
  out.says = [...await said1(scene(n('box', { 'Size X': range(12_000, 1, 2) }))), ...await said1(scene(n('model-file', { File: 'nobody.glb' }))), ...await said1(scene(h)), ...await said1(scene(n('text-3d', { Text: '日本' }))), ...await said1(scene([n('spot-light', { X: range(6, 0, 100) }), n('box')]))];
  out.nulls = await said1(scene(n('box', { 'Size X': null as never, Transform: 'x' as never, Material: null as never }))); out.empty = await said1(scene(n('box', { Transform: [] })));
  return out;
};
/** Which node leaves something behind: how many textures and shapes more after 20 times. */
const leaks = async (times = 20) => {
  await model(); const parts = much(1).with, out: Record<string, string> = {};
  const rest = async () => { for (let i = 0; i < 12; i++) { await ix.wait(1000); ix.drawer.pictures([], { t: i, dt: 0, seed: 1 }); } const s = ix.drawer.stats(); return [s.textures, s.geometries]; };
  for (const p of parts) { const go = async (many: number) => { for (let k = 0; k < many; k++) { const x = scene(much(k).with.filter(q => q.use === p.use), { Width: 320, Height: 180 }); await ix.draw(x, k); forget(x); } }; await go(3); const a = await rest(); await go(times); const b = await rest(); out[p.use] = `${b[0]! - a[0]!} ${b[1]! - a[1]!}`; }
  return out;
};
/** Too heavy, as if: the card says 1 ms, the test 300. */
const heavy = async () => {
  let cost = 1, t = 0, aside = '', x = 0; const drawn: string[] = [], asked: string[] = [];
  const paint: Maker<null> = { use: 'test/a@1', make: () => null, gives: () => null, update: (ctx, _, i) => { ctx.picture(i.Picture); }, draw: (ctx, _, i, into) => { drawn.push(ctx.node); ctx.picture(i.Picture); ctx.renderer.setRenderTarget(into); ctx.renderer.setClearColor(new THREE.Color().setRGB(1, Number(i.X ?? 0) / 255, 0, THREE.LinearSRGBColorSpace), 1); ctx.renderer.clear(); ctx.renderer.setRenderTarget(null); } };
  const d = createDrawer({ renderer: ix.renderer, makers: [paint], cost: (k, ms) => { asked.push(k); return k === '0/big' ? cost : ms; }, aside: k => k === '0/big' && aside ? aside : null });
  const a = (node: string, more: Record<string, Value> = {}): Drawn => ({ run: 0, node, use: 'test/a@1', in: more, set: { Width: 64, Height: 64 }, since: 0 }), from: Value = { kind: 'scene', run: 0, node: 'from', width: 64, height: 64 } as Value;
  /** Images; `change`: what lies before the heavy one changes in each. Gives how often each was drawn. */
  const go = async (many: number, change: boolean) => { drawn.length = 0; let p: Texture | undefined; for (let i = 0; i < many; i++) { d.tell([a('small', { X: i }), ...change ? [a('from', { X: ++x })] : []], []); p = d.pictures(['0/big', '0/small'], { t: ++t, dt: 1, seed: 1 }).get('0/big'); await ix.wait(16); } return { big: drawn.filter(q => q === 'big').length, small: drawn.filter(q => q === 'small').length, picture: !!p && pixel(ix.pixels(p), 0, 0)[0] === 255, said: d.said().problems.map(q => q.text) }; };
  d.tell([a('from'), a('big', { Picture: from })], []);
  const out: Record<string, unknown> = { light: await go(20, true) }; cost = 300; out.heavy = await go(30, true); out.stays = await go(10, true); cost = 1; await ix.wait(4200);
  d.tell([], []); out.woken = await go(30, true); cost = 1500; out.once = await go(30, true); await ix.wait(8200); cost = 1; out.nothingNew = await go(10, false); out.again = await go(20, true);
  aside = 'Not now.'; out.aside = await go(10, true); aside = ''; out.back = await go(10, false); out.asked = [...new Set(asked)].sort(); d.dispose(); return out;
};
const api = { ...faults, parts, heavy, leaks, colours, leak, speed, lost, same, touch, table, core, material };
declare global { interface Window { three: typeof api } }
window.three = api;
