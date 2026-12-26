// The core with nodes of ours and a card that does nothing: who is told of a change, and who is left alone. A thing that is changed in its place is the same thing for those that hold it;
// who keeps a copy of it has to look again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, type Drawn, type Value } from '@artlux/ix-contracts';
import type { Maker } from '../src/api.ts';
import { makeDrawer } from '../src/core/drawer.ts';
import { threeD } from '../src/three-d/index.ts';
import type { Shape } from '../src/three-d/entity.ts';
import type { Leaf } from '../src/two-d/layer.ts';
import { paints } from '../src/two-d/paint.ts';
import { holders, shapes } from '../src/two-d/shapes.ts';

/** What the core asks of a renderer when nobody draws. */
function card(): THREE.WebGLRenderer {
  let target: unknown = null; const gl = { getExtension: () => null, isContextLost: () => false };
  return { getContext: () => gl, domElement: { addEventListener() {}, removeEventListener() {} }, getRenderTarget: () => target, setRenderTarget: (t: unknown) => { target = t; }, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render() {},
    getScissorTest: () => false, setScissorTest() {}, getViewport: (v: THREE.Vector4) => v, setViewport() {}, getScissor: (v: THREE.Vector4) => v, setScissor() {}, shadowMap: {}, info: { autoReset: true, reset() {}, render: { calls: 0, triangles: 0 }, memory: { textures: 0, geometries: 0 } }, properties: { get: () => ({}) } } as unknown as THREE.WebGLRenderer;
}
type In = Record<string, Value>;
const ref = (node: string) => ({ kind: 'ref', of: 'paint', run: 0, node }) as unknown as Value, scene = (node: string) => ({ kind: 'scene', run: 0, node }) as unknown as Value, hue = (r: number) => ({ r, g: 0, b: 0 });
/** Nodes by name; `set` changes inputs of one, `go` draws the next image of `sheet` and says which nodes were updated or drawn. */
function patch(nodes: Record<string, [use: string, input: In]>, root = 'sheet') {
  const done: string[] = [], seen: Record<string, unknown> = {}, all = new Map<string, Drawn>();
  const heard = <S,>(m: Maker<S>): Maker<S> => ({ ...m, update(ctx, s, i) { done.push(ctx.node); m.update(ctx, s, i); }, ...(m.draw && { draw: (ctx, s) => { done.push(`${ctx.node} drawn`); seen[ctx.node] = s; } }) });
  const sheet: Maker<{ l: Leaf | null }> = { use: 'artlux/renderer-2d@1', make: () => ({ l: null }), gives: s => s, update(ctx, s, i) { s.l = ctx.get<Leaf>(i.Layers); }, draw() {} };
  const d = makeDrawer({ renderer: card() }, [{ makers: [sheet, ...paints, ...shapes, ...holders, ...threeD().makers].map(heard) }]);
  const tell = (id: string) => d.tell([all.get(id)!], []); let t = 0;
  for (const [id, [use, input]] of Object.entries(nodes)) { const full = `artlux/${use}@1`, pins = [...DRAW[full]!.in, ...DRAW[full]!.set ?? []]; all.set(id, { run: 0, node: id, use: full, since: 0, in: { ...Object.fromEntries(pins.map(p => [p.name, p.value as Value])), ...input }, set: {} }); tell(id); }
  return { seen, set(id: string, input: In) { const x = all.get(id)!; all.set(id, { ...x, in: { ...x.in, ...input } }); tell(id); }, go(): string { done.length = 0; d.pictures([`0/${root}`], { t: t += 16, dt: 16, seed: 1 }); return done.join(' '); }, get leaf() { return (seen.sheet as { l: Leaf }).l; } };
}

test('Soft follows the paint before it, also through another Soft; and nobody else is made again', () => {
  const p = patch({ fill: ['fill-paint', { Colour: hue(1), Opacity: 0 }], soft: ['soft', { Paint: ref('fill'), Glow: 9 }], more: ['soft', { Paint: ref('soft'), Blur: 3 }], dot: ['circle', { Paint: [ref('more')] }], sheet: ['renderer-2d', { Layers: ref('dot') }] });
  assert.equal(p.go(), 'sheet dot fill soft more sheet drawn'); assert.equal(p.leaf.paints[0]!.opacity, 0); assert.equal(p.go(), '', 'nothing changed');
  // The shape keeps its outline: only the paints and the picture are new.
  p.set('fill', { Opacity: 0.5, Colour: hue(0.2) }); assert.equal(p.go(), 'fill soft more sheet drawn'); const ink = p.leaf.paints[0]!; assert.deepEqual([ink.opacity, ink.colour, ink.soft!.glow, ink.soft!.blur], [0.5, hue(0.2), 9, 3]); assert.equal(p.leaf.latest(), ink.stamp, 'the canvas sees that it is new');
  assert.equal(p.go(), ''); p.set('soft', { Glow: 20 }); assert.equal(p.go(), 'soft more sheet drawn'); assert.equal(p.leaf.paints[0]!.soft!.glow, 20); assert.equal(p.go(), '');
});
test('a paint that changes makes no shape again; a shape that changes no paint', () => {
  const p = patch({ fill: ['fill-paint', { Colour: hue(1) }], line: ['stroke', {}], soft: ['soft', { Paint: ref('line') }], dot: ['circle', { Paint: [ref('fill'), ref('soft')] }], sheet: ['renderer-2d', { Layers: ref('dot') }] }); p.go();
  p.set('fill', { Colour: hue(0.5) }); assert.equal(p.go(), 'fill sheet drawn', 'the Soft of another paint is left alone'); p.set('dot', { Radius: 20 }); assert.equal(p.go(), 'dot sheet drawn'); assert.equal(p.go(), '');
});
test('a Quad learns that the 3D picture on it is not whole any more', () => {
  const p = patch({ from: ['renderer-3d', { Opacity: 1 }], quad: ['quad', { Picture: scene('from') }], sheet: ['renderer-2d', { Layers: ref('quad') }] }), clear = () => { p.go(); return (p.leaf as unknown as Shape).parts[0]!.surface.material.transparent; };
  assert.equal(clear(), false); p.set('from', { Opacity: 0.5 }); assert.equal(clear(), true); p.set('from', { Opacity: 0.4 }); assert.equal(p.go(), 'from from drawn sheet drawn', 'still not whole: the Quad has nothing to do'); p.set('from', { Opacity: 1 }); assert.equal(clear(), false);
});
