// Whoever looks never sees an empty picture: what was seen stays until what comes in its place is whole. The core with nodes of ours and a card that does nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { Drawn, Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Texture } from '../src/api.ts';
import { makeDrawer } from '../src/core/drawer.ts';

function card(): THREE.WebGLRenderer {
  let target: unknown = null; const gl = { getExtension: () => null, isContextLost: () => false }, props = new WeakMap<object, object>();
  return { getContext: () => gl, domElement: { addEventListener() {}, removeEventListener() {} }, getRenderTarget: () => target, setRenderTarget: (t: unknown) => { target = t; }, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render() {},
    getScissorTest: () => false, setScissorTest() {}, getViewport: (v: THREE.Vector4) => v, setViewport() {}, getScissor: (v: THREE.Vector4) => v, setScissor() {}, shadowMap: {}, info: { autoReset: true, reset() {}, render: { calls: 0, triangles: 0 }, memory: { textures: 0, geometries: 0 } }, properties: { get: (o: object) => { let p = props.get(o); if (!p) props.set(o, p = {}); return p; } } } as unknown as THREE.WebGLRenderer;
}
type In = Record<string, Value>;
const ref = (node: string) => ({ kind: 'ref', of: 'thing', run: 0, node }) as unknown as Value, scene = (node: string) => ({ kind: 'scene', run: 0, node }) as unknown as Value;
/** Two renderers with things in them, and a table that shows what is in them just now: `far:3` is the picture of `far`, drawn the third time; '' is empty. */
function table(sheet: In, nodes: Record<string, In>) {
  const slow = new Set<string>(), late = new Set<string>(), inside = new Map<THREE.Texture, string>(), counts = new Map<string, number>(), all = new Map<string, Drawn>(); let seen: string[] = [], t = 0;
  const text = (x: Texture | null) => (x && inside.get(x.texture)) ?? '';
  const drawn: Maker<{ has: string[] }> = { use: 'artlux/renderer-3d@1', make: () => ({ has: [] }), gives: () => null, update(ctx, s, i) { s.has = ctx.all<{ name: string }>(i.Scene).map(x => x.name); },
    draw(ctx, s, _, into) { if (slow.has(ctx.node)) { ctx.wait(); return; } const n = (counts.get(ctx.node) ?? 0) + 1; counts.set(ctx.node, n); inside.set(into.texture, `${ctx.node}:${s.has.join('+')}`); } };
  const thing: Maker<{ name: string }> = { use: 'artlux/box@1', make: (ctx: Ctx) => ({ name: ctx.node }), gives: s => s, update(ctx) { if (late.has(ctx.node)) ctx.wait(); } };
  const layer: Maker<{ look: () => string }> = { use: 'artlux/draw-picture@1', make: () => ({ look: () => '' }), gives: s => ({ look: s.look }), update(ctx, s, i) { const p = ctx.picture(i.Picture); s.look = () => text(p); } };
  const flat: Maker<{ l: { look: () => string }[] }> = { use: 'artlux/renderer-2d@1', make: () => ({ l: [] }), gives: () => null, update(ctx, s, i) { s.l = ctx.all(i.Layers); }, draw(_, s) { seen = s.l.map(x => x.look()); } };
  const d = makeDrawer({ renderer: card() }, [{ makers: [drawn, thing, layer, flat] }]);
  const USE: Record<string, string> = { far: 'renderer-3d', near: 'renderer-3d', small: 'renderer-3d' }, wired = new Map<string, string>(), put = (id: string, input: In, own = false) => { const at = (input.Picture as { node?: string } | null | undefined)?.node; if (at && !own) { wired.set(id, at); if (all.get(at)?.in.Enabled === false) input = { ...input, Picture: null }; } const was = all.get(id), use = `artlux/${USE[id] ?? (id === 'sheet' ? 'renderer-2d' : id.startsWith('layer') ? 'draw-picture' : 'box')}@1`; all.set(id, { run: 0, node: id, use, since: 0, in: { ...was?.in, ...input }, set: {} }); d.tell([all.get(id)!], []);
    // As the patch does it: a picture that is switched off is nothing on the wire.
    if ('Enabled' in input) for (const x of [...all.values()]) if ((x.in.Picture as { node?: string } | null)?.node === id && input.Enabled === false || input.Enabled === true && wired.get(x.node) === id) put(x.node, { Picture: input.Enabled ? scene(id) : null }, true); };
  // Never what lay in a target before.
  const clear = d as unknown as { pass: { clear(t: THREE.WebGLRenderTarget): void } }, was = clear.pass.clear.bind(clear.pass); clear.pass.clear = x => { inside.delete(x.texture); was(x); };
  for (const [id, input] of Object.entries({ ...nodes, sheet })) put(id, input);
  /** What a mix lays over each other: how much, and of what. */ let laid = '';
  return { slow, late, counts, put, see: (): string[] => { d.pictures(['0/sheet'], { t: t += 16, dt: 16, seed: 1 }); return seen; }, laid: () => laid,
    lay: (f: (amount: number) => void) => { (d as unknown as { pass: { lay(t: THREE.Texture, a: number): void } }).pass.lay = (t, a) => { laid = inside.get(t) ?? ''; f(a); }; } };
}
const SIZE = { Width: 1920, Height: 1080 } as In, two = () => table({ Layers: [ref('layer-far'), ref('layer-near')] as unknown as Value }, { rock: {}, fish: {}, far: { ...SIZE, Scene: [ref('rock'), ref('fish')] as unknown as Value }, near: { ...SIZE, Enabled: false, Scene: ref('rock') }, 'layer-far': { Picture: scene('far') }, 'layer-near': { Picture: scene('near') } });

test('a picture that is switched off stays, and goes on living, until the one that comes in its place is whole', () => {
  const x = two(); assert.deepEqual(x.see(), ['far:rock+fish', '']);
  x.slow.add('near'); x.put('near', { Enabled: true }); assert.deepEqual(x.see(), ['far:rock+fish', '']); x.put('far', { Enabled: false }); const n = x.counts.get('far')!;
  for (let i = 0; i < 5; i++) { x.put('far', { Opacity: 1 - i / 100 }); assert.deepEqual(x.see(), ['far:rock+fish', ''], `image ${i}`); } assert.equal(x.counts.get('far'), n + 5, 'it follows what moves');
  x.slow.clear(); assert.deepEqual(x.see(), ['', 'near:rock'], 'whole: at once, and never both');
});
test('both in one image; and when the next one is ready nothing stays', () => {
  const x = two(); x.see(); x.slow.add('near'); x.put('near', { Enabled: true }); x.put('far', { Enabled: false }); assert.deepEqual(x.see(), ['far:rock+fish', '']); x.slow.clear(); assert.deepEqual(x.see(), ['', 'near:rock']);
  const y = two(); y.see(); y.put('near', { Enabled: true }); y.put('far', { Enabled: false }); assert.deepEqual(y.see(), ['', 'near:rock']); y.put('near', { Enabled: false }); assert.deepEqual(y.see(), ['', ''], 'nothing comes: it is off, as it was told');
});
test('files of its things that are still on their way: not whole yet', () => {
  const x = two(); x.see(); x.late.add('rock'); x.put('near', { Enabled: true }); x.put('far', { Enabled: false }); x.put('rock', { Width: 1 }); assert.equal(x.see()[0], 'far:rock+fish'); x.late.clear(); x.see(); assert.deepEqual(x.see(), ['', 'near:rock']);
});
test('things in it are switched off with it: its last picture stays as it was', () => {
  const x = two(); x.see(); x.slow.add('near'); x.put('near', { Enabled: true }); x.see(); x.put('far', { Enabled: false }); x.put('fish', { Enabled: false }); const n = x.counts.get('far');
  for (let i = 0; i < 3; i++) assert.deepEqual(x.see(), ['far:rock+fish', '']); assert.equal(x.counts.get('far'), n); x.slow.clear(); assert.deepEqual(x.see(), ['', 'near:rock']);
});
test('not for a much smaller picture, and not for ever', t => {
  const x = two(); x.see(); x.slow.add('near'); x.put('near', { Enabled: true, Width: 640, Height: 360 }); x.see(); x.put('far', { Enabled: false }); assert.deepEqual(x.see(), ['', '']);
  const y = two(); let now = 1000; t.mock.method(performance, 'now', () => now); y.see(); y.slow.add('near'); y.put('near', { Enabled: true }); y.put('far', { Enabled: false });
  for (; now < 20_900; now += 100) assert.equal(y.see()[0], 'far:rock+fish', String(now)); now += 300; assert.deepEqual(y.see(), ['', '']);
});
test('the PC hangs for two seconds just then: it stays all the same', t => {
  const x = two(); let now = 1000; t.mock.method(performance, 'now', () => now); x.see(); x.slow.add('near'); x.put('near', { Enabled: true }); x.see(); now += 2000; x.put('far', { Enabled: false }); assert.equal(x.see()[0], 'far:rock+fish');
});
test('another picture on the same pin: the one before, also when it is off by now', () => {
  for (const off of [false, true]) {
    const x = table({ Layers: ref('layer') }, { rock: {}, fish: {}, far: { ...SIZE, Scene: ref('fish') }, near: { ...SIZE, Scene: ref('rock') }, layer: { Picture: scene('far') } }); assert.deepEqual(x.see(), ['far:fish']);
    x.slow.add('near'); x.put('layer', { Picture: scene('near') }); if (off) x.put('far', { Enabled: false }); for (let i = 0; i < 3; i++) assert.deepEqual(x.see(), ['far:fish']);
    x.slow.clear(); assert.deepEqual(x.see(), ['near:rock']); assert.deepEqual(x.see(), ['near:rock']);
  }
});
test('a mix that goes over to a picture that is not there yet stays with the first one', () => {
  const mix = (amount: number) => ({ kind: 'mix', a: scene('far'), b: scene('near'), amount }) as unknown as Value;
  const x = table({ Layers: ref('layer') }, { rock: {}, fish: {}, far: { ...SIZE, Scene: ref('fish') }, near: { ...SIZE, Scene: ref('rock') }, layer: { Picture: mix(0) } }), drawn: number[] = []; x.lay(a => drawn.push(a)); x.slow.add('near'); x.see();
  assert.deepEqual(drawn, [1], 'the first alone, the other is not laid at all'); drawn.length = 0; x.put('far', { Opacity: 0.9 }); x.put('layer', { Picture: mix(1) }); x.see(); assert.deepEqual(drawn, [1]); assert.equal(x.laid(), 'far:fish');
});
test('another file on the same pin: the one before stays until the new one is read, and not when it never comes', () => {
  const image = (file: string) => ({ kind: 'image', file }) as unknown as Value, ready = new Set(['a']), files = new Map<string, Texture>(); let seen = '', t = 0;
  const leaf = (p: { file?: string }, _: unknown, say?: (s: string) => void): Texture | null => { if (p.file === 'broken') { say?.('no image'); return null; } if (!ready.has(p.file!)) return null; let x = files.get(p.file!); if (!x) files.set(p.file!, x = { texture: Object.assign(new THREE.Texture(), { name: p.file! }), width: 4, height: 3 } as Texture); return x; };
  const copies = new Map<THREE.Texture, string>(), sheet: Maker<{ p: Texture | null }> = { use: 'artlux/renderer-2d@1', make: () => ({ p: null }), gives: () => null, update(ctx, s, i) { s.p = ctx.picture(i.Picture); }, draw(_, s) { seen = s.p ? copies.get(s.p.texture) ?? '?' : ''; } };
  const d = makeDrawer({ renderer: card(), leaf: leaf as never }, [{ makers: [sheet] }]); (d as unknown as { pass: { take(from: THREE.Texture, to: THREE.WebGLRenderTarget): void } }).pass.take = (from, to) => { copies.set(to.texture, from.name); };
  const see = (file: string) => { d.tell([{ run: 0, node: 'sheet', use: 'artlux/renderer-2d@1', since: 0, in: { Width: 100, Height: 100, Picture: image(file) }, set: {} } as unknown as Drawn], []); d.pictures(['0/sheet'], { t: t += 16, dt: 16, seed: 1 }); return seen; };
  assert.equal(see('a'), 'a'); for (let i = 0; i < 4; i++) assert.equal(see('b'), 'a', `image ${i}`); assert.equal(see('c'), 'a', 'a third one before the second was there'); ready.add('c'); assert.equal(see('c'), 'c'); assert.equal(see('b'), 'c');
  ready.add('b'); assert.equal(see('b'), 'b'); assert.equal(see('broken'), '', 'it cannot be read: nothing, and no old picture that hides it');
});
