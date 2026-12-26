import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { LIBRARY, libraryPins, REGION_EDGE, REGION_HEAD } from '@artlux/ix-contracts';
import type { FrameIn, FrameResult, Part, Project, Visit } from '@artlux/ix-contracts';
import { applyEdits, wrapNodes } from '@artlux/ix-project';
import { evaluateFrame, registry, startFrame } from '@artlux/ix-graph';
import { framed } from '../demo/frames.ts';
import { layout, settle, socket } from '../src/geometry.ts';
import { crossWire, drawnIn, framesAtEnd, inputFrom, itemKind, lookAtRun, markOf, nextMark, placeOfWay, runIn, runsAt, seenAt, wayOf } from '../src/region.ts';
import { mayConnect, problemText, signs, wireEdits } from '../src/model.ts';
import { findNodes } from '../src/search.ts';

const visit = { visit: 1, now: 0, nextRun: 1, runs: { 0: { id: 0, part: 'root', parent: null, node: null, since: 0 } }, machines: {}, channels: {}, pucks: {} } as unknown as Visit;
/** After some images. */
const at = (p: Project) => { let state = startFrame(), values: FrameResult['values'] = {}; for (let t = 16; t < 200; t += 16) { const r = evaluateFrame(p, registry, { ...visit, now: t }, state, { t, orders: [], pucks: [], touches: [] } as unknown as FrameIn); state = r.state; values = r.values; } return { visit, values }; };
const p = framed(autumn(), ''), loose = framed(autumn(), 'loose');

test('which run one looks at: by the way, also in a frame in a frame', () => {
  const f = at(p), looked = new Map(); assert.equal(runsAt(f, ['fish'], looked)!.length, 20); assert.equal(runsAt(f, ['fish', 'arms'], looked)!.length, 6); assert.equal(runsAt(f, ['sum'], looked)!.length, 20);
  const first = runIn(f, ['fish', 'arms'], looked); assert.ok(first !== undefined);
  looked.set(wayOf(['fish']), { id: runsAt(f, ['fish'], looked)![4], at: 4 }); const other = runIn(f, ['fish', 'arms'], looked); assert.notEqual(other, first); assert.ok(runsAt(f, ['fish', 'arms'], looked)!.includes(other!)); assert.equal(runIn(f, [], looked), runIn(f, [], new Map()));
  assert.equal(seenAt([5, 6, 7], undefined), 0); assert.equal(seenAt([7, 6, 5], { id: 5, at: 0 }), 2, 'with its item'); assert.equal(seenAt([5, 6], { id: 9, at: 4 }), 1, 'gone: the nearest that is left');
});
test('a frame is drawn where it stands, until it is folded', () => {
  assert.equal(framesAtEnd(p, ['fish', 'arms']), 2); assert.ok(drawnIn(p, [], ['fish', 'arms'])); assert.deepEqual(placeOfWay(p, ['fish', 'arms']), []);
  const folds = { 'block:fish arms': false }; assert.equal(drawnIn(p, [], ['fish', 'arms'], folds), false); assert.ok(drawnIn(p, [], ['fish'], folds)); assert.deepEqual(placeOfWay(p, ['fish', 'arms'], folds), ['fish', 'arms']); assert.deepEqual(placeOfWay(p, ['fish', 'arms'], { 'root fish': false }), ['fish']);
});
test('a wire over the edges makes a pin on each, once', () => {
  const r = crossWire(p, { trail: [], node: 'wave', pin: 'Phase' }, { trail: ['fish', 'arms'], node: 'slow', pin: 'Time' }, libraryPins); assert.ok('edits' in r); const q = applyEdits(p, r.edits, libraryPins); assert.ok(q.ok);
  if (!q.ok) return; assert.ok(q.project.blocks.fish!.inputs.some(x => x.name === 'Phase') && q.project.blocks.arms!.inputs.some(x => x.name === 'Time'));
  const again = crossWire(q.project, { trail: [], node: 'wave', pin: 'Phase' }, { trail: ['fish'], node: 'slow', pin: 'Time' }, libraryPins); assert.ok('edits' in again && !again.edits.some(e => e.do === 'setPins'), 'the pin that is there is used');
  const out = crossWire(p, { trail: ['fish'], node: 'slow', pin: 'Output' }, { trail: [], node: 'slice', pin: 'List' }, libraryPins); assert.ok('edits' in out || /already|one wire|has/i.test(out.reason));
  const between = crossWire(p, { trail: ['fish'], node: 'slow', pin: 'Output' }, { trail: ['sum'], node: 'add', pin: 'B' }, libraryPins); assert.ok('edits' in between && between.says === 'One item for each run', JSON.stringify(between));
  assert.ok('reason' in crossWire(p, { trail: ['fish'], node: 'slow', pin: 'Output' }, { trail: [], node: 'spread', pin: 'Count' }, libraryPins), 'a circle');
});
test('the marks go round, and a carry stands on both edges', () => {
  const two = nextMark(p.blocks.fish!, 'Place')!; assert.equal(two.to, 'whole'); assert.equal(nextMark({ ...p.blocks.fish!, inputs: p.blocks.fish!.inputs.map(({ edge: _, ...x }) => x) }, 'Place')!.to, 'split', 'ForEach has two of them');
  let part: Part = { ...p.blocks.fish!, region: { ...p.blocks.fish!.region!, kind: 'repeat' } }; assert.equal(markOf(part.inputs[0]!), 'split'); const seen: string[] = [];
  for (let i = 0; i < 3; i++) { const n = nextMark(part, 'Place')!; seen.push(n.to); const r = applyEdits({ ...p, blocks: { ...p.blocks, fish: part } }, [n.edit], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); if (r.ok) part = r.project.blocks.fish!; if (n.to === 'carry') assert.ok(part.outputs.some(o => o.name === 'Place' && o.edge === 'carry')); }
  assert.deepEqual(seen, ['whole', 'carry', 'split']); assert.deepEqual(part.outputs.map(o => o.name), p.blocks.fish!.outputs.map(o => o.name));
  assert.deepEqual(inputFrom('A', 'list', itemKind([1, 2])), { name: 'A', kind: 'number', edge: 'split' }); assert.deepEqual(inputFrom('A', 'number'), { name: 'A', kind: 'number' }); assert.equal(itemKind(3), undefined);
});
test('a list on an input that takes one thing: one item for each run', () => {
  const from: [string, string] = p.root.wires.find(x => x.to[0] === 'fish' && x.to[1] === 'Place')!.from as [string, string], to: [string, string] = ['fish', 'Wave'];
  assert.equal(p.blocks.fish!.inputs.find(x => x.name === 'Wave')!.edge, undefined); assert.ok(mayConnect(p, 'root', from, to).ok);
  const r = applyEdits(p, wireEdits(p, 'root', from, to), libraryPins); assert.ok(r.ok && r.project.blocks.fish!.inputs.find(x => x.name === 'Wave')!.edge === 'split'); assert.equal(wireEdits(p, 'root', from, ['fish', 'Place']).length, 1);
});
test('the two sides of an edge are level, and what stands inside is seen where it is', () => {
  const root = layout(p, 'root', p.root), fish = root.get('fish')!, inner = layout(p, 'block:fish', p.blocks.fish!.graph);
  for (const pin of ['Place', 'Wave']) assert.equal(socket(fish, 'in', pin)![1] - fish.y - REGION_HEAD, socket(inner.get('in'), 'out', pin)![1], pin);
  assert.equal(socket(fish, 'out', 'Speed')![1] - fish.y - REGION_HEAD, socket(inner.get('out'), 'in', 'Speed')![1]); assert.equal(inner.get('in')!.x, -REGION_EDGE);
  const small = layout(p, 'root', p.root, undefined, undefined, undefined, { 'root fish': false }).get('fish')!; assert.ok(small.frame!.folded && small.w < 200);
});
test('around chosen nodes the neighbours make room for the edges', () => {
  const r = wrapNodes(loose, 'root', ['mul', 'damper'], 'each', 'ForEach', 'each'); assert.ok('edits' in r); if (!('edits' in r)) return; const q = applyEdits(loose, r.edits, libraryPins); assert.ok(q.ok); if (!q.ok) return;
  const s = applyEdits(q.project, settle(loose, q.project, libraryPins, LIBRARY), libraryPins); assert.ok(s.ok); if (!s.ok) return; const l = [...layout(s.project, 'root', s.project.root).values()];
  for (const a of l) for (const b of l) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.id} on ${b.id}`);
});
test('found by the words people use, and what cannot run many times says why', () => {
  const first = (word: string, path = 'root') => findNodes(p, path, LIBRARY, word)[0]?.name;
  for (const w of ['foreach', 'for each', 'for loop', 'loop', 'iterate', 'region', 'map']) assert.ok(['ForEach', 'Map (Range)', 'Map', 'MapRange'].includes(first(w) ?? ''), `${w}: ${first(w)}`);
  assert.equal(first('repeat'), 'Repeat'); assert.equal(first('for loop', 'block:fish'), 'ForEach');
  const no = (word: string) => findNodes(p, 'block:fish', LIBRARY, word).find(x => x.not)?.not ?? ''; assert.match(no('automata'), /does not run in ForEach.*Automata outside/); assert.match(no('video in'), /wire its picture in/); assert.match(no('button'), /one place on the table|puck UI/);
  assert.ok(findNodes(p, 'root', LIBRARY, 'fish').every(x => x.key !== 'block:fish'), 'a frame is not used twice');
});
test('a problem says in which runs it is, and leads to the first of them', () => {
  const f = at(p), looked = new Map(); looked.set(wayOf(['fish']), { id: runsAt(f, ['fish'], looked)![7]!, at: 7 }); looked.set(wayOf(['fish', 'arms']), { id: runsAt(f, ['fish', 'arms'], looked)![3]!, at: 3 });
  const deep = runIn(f, ['fish', 'arms'], looked)!, fresh = new Map(); assert.ok(lookAtRun(f, deep, fresh)); assert.equal(runIn(f, ['fish', 'arms'], fresh), deep); assert.equal(fresh.get(wayOf(['fish'])).at, 7); assert.equal(lookAtRun(f, 1, fresh), false);
  const x = { level: 'error' as const, text: 'slow: this fails', part: 'block:fish', node: 'slow', runs: { many: 1200, first: 11, run: deep } }; assert.equal(problemText(x), 'slow: this fails (in 1,200 runs, first in run 12)'); assert.equal(problemText({ ...x, runs: { ...x.runs, many: 1 } }), 'slow: this fails (in run 12)');
  const s = signs(p, [x]); assert.deepEqual(s.node('block:fish', 'slow')!.texts, [problemText(x)]); assert.equal(s.node('root', 'fish')!.level, 'error');
});
