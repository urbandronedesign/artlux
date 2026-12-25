// The hand-written signatures (*.d.ts) against what really stands in ArtLux Show.
import './hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const show = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
/** The body of an interface of Show without its comments. */
const body = (src: string, name: string) => { const m = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(src); assert.ok(m, name); return m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); };

test('door 1: everything is there, with the shapes we count on', async () => {
  const s = await import('../src/show.js');
  assert.deepEqual(s.defaultCornerPin(), { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }); assert.deepEqual(s.defaultSoftEdge(), { left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 });
  assert.deepEqual(s.BEZIER_CORNERS, [0, 3, 15, 12]); assert.equal(s.squareToQuad(s.defaultCornerPin()).length, 9); assert.deepEqual(s.applyH(s.squareToQuad(s.defaultCornerPin()), 0.25, 0.5), [0.25, 0.5]);
  const w = s.makeBezierWarp(s.defaultCornerPin()), t = s.tessellateBezier(w, 4); assert.equal(w.points.length, 16); assert.deepEqual([t.cols, t.rows, t.points.length], [4, 4, 25]); assert.equal(s.evalBezier(w, 1, 1)[0], 1);
});

test('the fields of our mapping are those of ProjectorOutput, by name and by type', () => {
  const src = show('shared/protocol.ts'), out = body(src, 'ProjectorOutput');
  for (const f of ['cornerPin: CornerPin;', 'warp?: BezierWarp | null;', 'softEdge?: SoftEdge;', 'gamma?: number;', 'colorGain?: [number, number, number];', 'blackLift?: [number, number, number];', 'projMask?: ProjMask;']) assert.ok(out.includes(f), f);
  assert.deepEqual(body(src, 'CornerPin').match(/\w+(?=:)/g), ['tl', 'tr', 'br', 'bl']); assert.deepEqual(body(src, 'SoftEdge').match(/\w+(?=:)/g), ['left', 'right', 'top', 'bottom', 'gamma']); assert.match(body(src, 'BezierWarp'), /points: \[number, number\]\[\]/); assert.match(src, /interface ProjMask \{ polys: \[number, number\]\[\]\[\] \}/);
});

test('doors 2 and 3: the names and options that the editor uses still stand in Show', async () => {
  const gl = show('src/renderer/projector/ProjectorGL.ts'), aids = show('src/renderer/projector/AlignAids.tsx');
  for (const f of ['cornerPin', 'warp', 'softEdge', 'gamma', 'brightness', 'colorGain', 'blackLift', 'aa', 'overlay']) assert.match(body(gl, 'DrawOpts'), new RegExp(`\\b${f}\\??:`));
  for (const m of ['constructor(private canvas: HTMLCanvasElement)', 'setSize(cssW: number, cssH: number, dpr: number)', 'draw(src: TexImageSource | null, o: DrawOpts, srcGen?: number)', 'setOverlay(src: TexImageSource | null)', 'dispose()']) assert.ok(gl.includes(m), m);
  assert.match(aids, /type AidPattern = 'grid' \| 'blend' \| 'focus' \| 'grey' \| 'bars' \| 'checker' \| 'white' \| 'black'/); for (const f of ['pattern', 'hue', 'label', 'soft', 'dim', 'warp']) assert.match(body(aids, 'AlignAidSpec'), new RegExp(`\\b${f}\\??:`));
  assert.equal(typeof (await import('../src/show-file.js')).parseMpcdi, 'function');
});
