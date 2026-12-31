// Slices as edits of a real project: what is saved, and which wire hangs where.
import '../../packages/ix-map/test/hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, createHistory, did, openProject, pinsOfNode, saveProject, undo } from '@artlux/ix-project';
import type * as M from '../../packages/ix-map/src/mapping.ts';
import type * as P from '../../packages/ix-map/src/pieces.ts';
import type * as C from '../../packages/ix-map/src/cut.ts';
import { foldedArea } from '../../packages/ix-canvas/src/sensor.ts';
const { addPiece, editsFor, removePiece, renamePiece } = await import('../../packages/ix-map/src/pieces.ts') as typeof P;
const { folded, setPicture, split, spread } = await import('../../packages/ix-map/src/cut.ts') as typeof C;

const wall = (p: Project, id = 'wall') => p.room.outputs[id] as M.Screen, size = { width: 1920, height: 1080 }, two = { columns: 2, rows: 1, overlap: 0 };
const does = (p: Project, c: P.Change): Project => { const r = applyEdits(p, editsFor('wall', wall(p), c), libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const into = (p: Project) => p.root.wires.filter(w => w.to[0] === 'wall').map(w => `${w.from.join('.')} > ${w.to[1]}`), pins = (p: Project) => pinsOfNode(p, 'root', 'wall', libraryPins)!.in.map(x => x.name);
const bad = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error');

test('split, saved, opened, and back: one wire all the time, and the file is what it was', () => {
  const p = autumn(), cut = does(does(p, setPicture(wall(p), { width: 3840, height: 1080 }, size)), split({ ...wall(p), picture: { width: 3840, height: 1080 } }, 'Picture', two, { width: 3840, height: 1080 })!);
  assert.deepEqual(pins(cut), ['Picture']); assert.deepEqual(into(cut), into(p)); assert.deepEqual(bad(cut), bad(p)); const file = openProject(saveProject(cut)); assert.ok(file.ok); assert.deepEqual(wall(file.project!), wall(cut)); assert.deepEqual(wall(cut).picture, { width: 3840, height: 1080 });
  const back = does(does(cut, removePiece(wall(cut), 'Slice 1')!), removePiece(removePiece(wall(cut), 'Slice 1')!, 'Slice 2')!); assert.deepEqual(saveProject(back), saveProject(p));
});
test('the slices of a second object: back to one plain picture its wire comes along, that of the first one goes', () => {
  let p = does(autumn(), addPiece(wall(autumn()))!); const from = p.root.wires.find(w => w.to[0] === 'side')!.from, r = applyEdits(p, [{ do: 'connect', graph: 'root', from, to: ['wall', 'Picture 2'] }], libraryPins); assert.ok(r.ok); p = r.project;
  const named = renamePiece(wall(p), 'Picture 2', 'Column') as P.Change; p = does(p, named); p = does(p, split(wall(p), 'Column', two, size)!); assert.deepEqual(pins(p).sort(), ['Column', 'Picture']); assert.deepEqual(wall(p).pieces!.map(x => x.name).sort(), ['Column 1', 'Column 2', 'Picture']); const door = does(p, renamePiece(wall(p), 'Column 1', 'Door') as P.Change); assert.deepEqual(into(door), into(p));
  p = does(p, removePiece(wall(p), 'Picture')!); p = does(p, removePiece(wall(p), 'Column 1')!); p = does(p, removePiece(wall(p), 'Column 2')!); assert.ok(!wall(p).pieces); assert.deepEqual(into(p), [`${from.join('.')} > Picture`]); assert.deepEqual(bad(p), bad(autumn()));
});
test('spread over two screens is one batch the project takes', () => {
  const p = autumn(), s = spread(['wall', 'side'].map(id => ({ id, output: wall(p, id), raster: size })), 0.1)!, r = applyEdits(p, s.edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); assert.deepEqual(bad(r.project), bad(p)); assert.equal(r.project.root.wires.length, p.root.wires.length); for (const id of ['wall', 'side']) assert.deepEqual(wall(r.project, id).picture, { width: 3648, height: 1080 });
});
const beam = (id: string, output: M.Screen, raster = size) => ({ id, output, raster });
test('folded over two screens: the wall the upper half, the floor the lower, nothing fades, and each keeps how its projector was fitted', () => {
  const cornerPin = { tl: [0.1, 0], tr: [0.9, 0], br: [1, 1], bl: [0, 1] }, plain = (name: string, mapping?: object) => ({ kind: 'screen', name, ...size, ...mapping && { mapping } }) as M.Screen;
  const two = folded(beam('up', plain('Up')), beam('down', plain('Down', { cornerPin, gamma: 1.4, blackLift: [0.1, 0, 0], softEdge: { left: 0.1, right: 0, top: 0, bottom: 0, gamma: 2 } })));
  assert.deepEqual(two.picture, { width: 1920, height: 2160 }); assert.ok(two.exact);
  assert.deepEqual(two.parts.map(x => [x.id, x.part]), [['up', [0, 0, 1, 0.5]], ['down', [0, 0.5, 1, 0.5]]]);
  const [up, down] = two.edits.map(e => (e as { output: M.Screen }).output);
  assert.ok(!up!.mapping && !up!.pieces![0]!.softEdge && !down!.pieces![0]!.softEdge && !down!.mapping!.softEdge);
  assert.deepEqual(down!.pieces![0]!.cornerPin, cornerPin); assert.deepEqual([down!.mapping!.gamma, down!.mapping!.blackLift], [1.4, [0.1, 0, 0]]);
  // Another size: one width, and each as high as its own shape asks.
  const other = folded(beam('up', plain('Up'), { width: 1280, height: 800 }), beam('down', plain('Down')));
  assert.deepEqual(other.picture, { width: 1920, height: 2280 }); assert.ok(!other.exact);
  assert.ok(Math.abs(other.parts[0]!.part[3] - 1200 / 2280) < 1e-9 && Math.abs(other.parts[1]!.part[1] - 1200 / 2280) < 1e-9);
});
test('folded and its area are one step that one undo takes back, and the check says nothing when both screens show one picture', () => {
  const p = autumn(), from = p.root.wires.find(w => w.to[0] === 'wall')!.from, area = foldedArea(['side', 'wall'], []);
  const s = folded(beam('wall', wall(p)), beam('side', wall(p, 'side'))), batch = [...s.edits, { do: 'setArea' as const, id: 'fold', area }];
  const apart = applyEdits(p, batch, libraryPins); assert.ok(apart.ok, apart.ok ? '' : apart.reason);
  const warns = (q: Project) => checkProject(q, libraryPins).filter(x => /two screens that show different/.test(JSON.stringify(x))).length;
  assert.equal(warns(apart.project), 1, 'the check looks at the area');
  const one = applyEdits(apart.project, [{ do: 'connect', graph: 'root', from, to: ['side', 'Picture'] }], libraryPins); assert.ok(one.ok, one.ok ? '' : one.reason);
  assert.equal(warns(one.project), 0); assert.deepEqual(bad(one.project), bad(p));
  const h = undo(did(createHistory(p), apart.project)); assert.equal(h.now, p);
});

