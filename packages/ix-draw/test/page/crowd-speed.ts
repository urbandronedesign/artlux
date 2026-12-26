// How long an image with many copies takes: the page, what it sends, the card, all of it. Asked by test/crowd-speed.cjs, one row after the other.
import type { Drawn, Value } from '@artlux/ix-contracts';
import { copy, eye, lit, scatter, tree3 } from './cases-scatter.ts';
import { at } from './cases-three-d.ts';
import { key, n, rgb, tree, type Node } from './kit.ts';
import { CARD } from '../../src/three-d/card.ts';
import { copyToPoints, scatter as scatterMaker } from '../../src/three-d/points.ts';
import { Stage } from '../../src/three-d/stage.ts';

/** Where the time of the page goes: laying the points, placing the copies, hanging them in the scene. The rest is three.js and the drawer. */
const spent = { points: 0, copies: 0, hang: 0 }, timed = (o: object, name: string, to: keyof typeof spent) => { const x = o as Record<string, (...a: unknown[]) => unknown>, f = x[name]!; x[name] = function (this: unknown, ...a: unknown[]) { const t = performance.now(); try { return f.apply(this, a); } finally { spent[to] += performance.now() - t; } }; };
timed(scatterMaker, 'update', 'points'); timed(copyToPoints, 'update', 'copies'); timed(Stage.prototype, 'hang', 'hang');

export interface Row { count: number; thing: 'boxes' | 'trees'; way: 'the camera moves' | 'the source moves' | 'all copies change' | 'a list changes' | 'they move' | '1 place pushes' | '12 places push'; height: number; shadow: boolean; /** The card places them, or the processor. */ card: boolean; frames?: number }
export interface Took { js: number[]; all: number[]; gpu: number[]; sent: number; sending: number[]; points: number[]; placing: number[]; hang: number[]; calls: number; triangles: number; copies: number; said: string[] }
const change = (x: Node, more: Record<string, Value>) => { Object.assign(x.in, more); const { with: _, ...d } = x; window.ix.drawer.tell([{ ...d, in: { ...d.in } } as Drawn], []); };

export async function row(r: Row): Promise<Took> {
  await tree3(); const ix = window.ix, gl = ix.renderer.getContext() as WebGL2RenderingContext, x = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null, px = new Uint8Array(4);
  const thing = r.thing === 'boxes' ? n('box', { 'Size X': 5, 'Size Y': 5, 'Size Z': 5, Shadow: r.shadow, Material: n('pbr-material', { Colour: rgb('#d9b48a') }) }) : n('model-file', { File: 'tree.glb', Size: 24, Shadow: r.shadow });
  const s = n('sphere', { Radius: 300, Shadow: r.shadow }), p = scatter(s, { Count: r.count }), w = n('move-points', { Points: p, Move: 'Noise', Amount: 20 }), many = parseInt(r.way) || 0, push = n('move-points', { Points: p, Move: 'Lean Away', Amount: 70, Reach: 120 }), c = copy(thing, many ? push : r.way === 'they move' ? w : p, { 'Random Size': 0.5 }), cam = eye(), v = lit([s, c], { Camera: cam, Width: r.height * 16 / 9, Height: r.height });
  CARD.use = r.card; await ix.draw(v);
  const step: Record<Row['way'], (k: number) => void> = { 'the camera moves': k => change(cam, { Yaw: 0.06 + k * 0.002 }), 'the source moves': k => change(s, { Transform: at(k * 0.5, 0, 0) }), 'all copies change': k => change(c, { Turn: k }), 'a list changes': k => change(c, { Size: Array.from({ length: 1000 }, (_, i) => 1 + 0.3 * Math.sin(i + k * 0.1)) }), 'they move': k => change(w, { Time: k / 60 }), '1 place pushes': k => pushed(k), '12 places push': k => pushed(k) };
  function pushed(k: number): void { change(push, { Places: Array.from({ length: many }, (_, i) => { const a = i * 2.4 + k * 0.03, y = Math.cos(i * 1.3) * 250; return at(Math.cos(a) * Math.sqrt(90_000 - y * y), y, Math.sin(a) * Math.sqrt(90_000 - y * y)); }) as never }); }
  // What goes to the card, and how long the page waits for it.
  const took: Took = { js: [], all: [], gpu: [], sent: 0, sending: [], points: [], placing: [], hang: [], calls: 0, triangles: 0, copies: 0, said: [] }, own = { sub: gl.bufferSubData, all: gl.bufferData }; let sending = 0, bytes = 0;
  const size = (a: unknown[]) => { const d = a.find(q => ArrayBuffer.isView(q)) as ArrayBufferView & { BYTES_PER_ELEMENT?: number } | undefined, n = a[4] as number | undefined; return !d ? 0 : n ? n * (d.BYTES_PER_ELEMENT ?? 1) : d.byteLength; };
  const spy = (f: (...a: never[]) => void) => function (this: WebGL2RenderingContext, ...a: unknown[]) { const t = performance.now(); f.apply(this, a as never[]); sending += performance.now() - t; bytes += size(a); };
  Object.assign(gl, { bufferSubData: spy(own.sub as never), bufferData: spy(own.all as never) });
  const frames = r.frames ?? 40, warm = 15, asked: WebGLQuery[] = [];
  try {
    for (let k = 1; k <= frames + warm; k++) {
      const q = x && k > warm ? gl.createQuery() : null; sending = bytes = 0; Object.assign(spent, { points: 0, copies: 0, hang: 0 });
      const t0 = performance.now(); step[r.way](k); if (q) gl.beginQuery(x!.TIME_ELAPSED_EXT, q); ix.drawer.pictures([key(v)], { t: k * 16, dt: 16, seed: 1 }); const t1 = performance.now(); if (q) { gl.endQuery(x!.TIME_ELAPSED_EXT); asked.push(q); }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t2 = performance.now();
      if (k > warm) { took.js.push(t1 - t0); took.all.push(t2 - t0); took.sending.push(sending); took.points.push(spent.points); took.placing.push(spent.copies); took.hang.push(spent.hang); took.sent = bytes; }
      await ix.wait(0);
    }
  } finally { delete (gl as unknown as Record<string, unknown>).bufferSubData; delete (gl as unknown as Record<string, unknown>).bufferData; }
  await ix.wait(30); const good = !x || !gl.getParameter(x.GPU_DISJOINT_EXT);
  for (const q of asked) { if (good && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) took.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
  const st = ix.drawer.stats(); Object.assign(took, { calls: st.calls, triangles: st.triangles, copies: st.copies, said: ix.drawer.said().problems.map(q => q.text) });
  ix.drawer.tell([], tree(v).map(key)); CARD.use = true; return took;
}
