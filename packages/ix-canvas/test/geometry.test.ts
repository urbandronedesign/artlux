// Places are computed: a wire must end exactly on its socket, and an edit must touch only the boxes it changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Machine } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { arrowShapes, bounds, drawingBox, fit, flowOf, freePlace, HEAD, labelWidth, layout, machineOrigin, NAMES, NODE_W, opening, READ, readable, ROW, settle, socket, stateBoxes, wireId, wirePath, zoomAt } from '../src/geometry.ts';
import type { Box } from '../src/geometry.ts';
import { pinText, unplayed } from '../src/model.ts';

const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
test('every wire of the project has its two sockets', () => {
  const p = autumn();
  for (const [path, g] of [['root', p.root], ['block:quiz', p.blocks.quiz!.graph], ['block:stones', p.blocks.stones!.graph], ['puck:menu', p.pucks.menu!.graph]] as const) {
    const lay = layout(p, path, g);
    for (const w of g.wires) { assert.ok(socket(lay.get(w.from[0]), 'out', w.from[1]), `${path} ${w.from}`); assert.ok(socket(lay.get(w.to[0]), 'in', w.to[1]), `${path} ${w.to}`); }
  }
});
test('nodes of the shared project do not lie on each other', () => {
  const p = autumn(), l = [...layout(p, 'root', p.root).values()];
  for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(!hit(a, b), `${a.title} and ${b.title}`);
});
test('a socket is in the middle of its row', () => {
  const p = autumn(), b = layout(p, 'root', p.root).get('switch')!;
  assert.deepEqual(socket(b, 'in', 'In'), [b.x, b.y + HEAD + ROW / 2]);
  assert.deepEqual(socket(b, 'out', 'Left'), [b.x + NODE_W, b.y + HEAD + 2.5 * ROW]);
  assert.equal(socket(b, 'in', 'nothing'), null);
});
test('an edit makes again only the boxes it touched', () => {
  const p = autumn(), before = layout(p, 'root', p.root), r = applyEdits(p, [{ do: 'moveNode', graph: 'root', id: 'switch', at: [1100, 300] }], libraryPins);
  assert.ok(r.ok);
  const after = layout(r.project, 'root', r.project.root, before);
  assert.deepEqual([...after].filter(([id, b]) => before.get(id) !== b).map(([id]) => id), ['switch']);
});
test('a state stands where its Automata says', () => {
  const p = autumn(), b = layout(p, 'root', p.root).get('logic')!, [x, y] = machineOrigin(b);
  for (const s of stateBoxes(p, p.root, b.node.machine!)) assert.ok(x + s.x > b.x && x + s.x + s.w < b.x + b.w && y + s.y > b.y + HEAD && y + s.y + s.h < b.y + b.h, s.id);
});
test('an Automata that grows pushes its neighbours, and only then', () => {
  const p = autumn(), at = { graph: 'root', node: 'logic', inside: [] }, state = (x: number, y: number) => [{ do: 'addState' as const, machine: at, id: 'far', state: { name: 'Far', at: [x, y] as [number, number] } }];
  const room = (edits: Edit[]) => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok); return { more: settle(p, r.project, libraryPins), next: r.project }; };
  assert.deepEqual(room([{ do: 'renameNode', graph: 'root', id: 'logic', name: 'Show' }]).more, []);
  const { more, next } = room(state(900, 400)), done = applyEdits(next, more, libraryPins);
  assert.ok(done.ok);
  assert.deepEqual(more.map(e => (e.do === 'moveNode' ? e.id : '')).filter(id => id !== 'logic').sort(), ['side', 'strip', 'switch', 'table', 'wall']);
  const l = [...layout(done.project, 'root', done.project.root).values()];
  for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(!hit(a, b), `${a.title} and ${b.title}`);
});
test('a block that no state plays any more grows, and what stands below goes down', () => {
  const p = autumn(), r = applyEdits(p, [{ do: 'changeState', machine: { graph: 'root', node: 'logic', inside: [] }, id: 'day', change: { play: 'quiz' } }], libraryPins);
  assert.ok(r.ok);
  const done = applyEdits(r.project, settle(p, r.project, libraryPins), libraryPins);
  assert.ok(done.ok);
  const l = [...layout(done.project, 'root', done.project.root).values()];
  for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(!hit(a, b), `${a.title} and ${b.title}`);
  assert.deepEqual(unplayed(p, done.project), ['Stones']); assert.deepEqual(unplayed(p, p), []);
  assert.equal(pinText(p, 'block:stones', 'input', 'Film', { path: 'root', node: 'day' }), 'Stones has a new input: Film, also on StonesEvening');
  assert.equal(pinText(p, 'block:quiz', 'output', 'X'), 'Quiz has a new output: X');
});
test('a state that goes left or up leaves the others where they are on the canvas', () => {
  const p = autumn(), at = { graph: 'root', node: 'logic', inside: [] }, m = p.root.nodes.logic!.machine!, on = (q: typeof p) => { const b = layout(q, 'root', q.root).get('logic')!, o = machineOrigin(b); return Object.fromEntries(stateBoxes(q, q.root, b.node.machine!).map(s => [s.id, [o[0] + s.x, o[1] + s.y]])); };
  const before = on(p);
  for (const [dx, dy] of [[-400, 0], [0, -400], [-200, -160], [600, 300]] as const) {
    const s = m.states.rest!, r = applyEdits(p, [{ do: 'changeState', machine: at, id: 'rest', change: { at: [s.at[0] + dx, s.at[1] + dy] } }], libraryPins);
    assert.ok(r.ok);
    const more = applyEdits(r.project, settle(p, r.project, libraryPins), libraryPins);
    assert.ok(more.ok);
    const after = on(more.project);
    for (const id of Object.keys(before)) assert.deepEqual(after[id], id === 'rest' ? [before[id]![0]! + dx, before[id]![1]! + dy] : before[id], `${id} ${dx},${dy}`);
    const l = [...layout(more.project, 'root', more.project.root).values()], logic = l.find(b => b.id === 'logic')!;
    for (const b of l) if (b.id !== 'logic') assert.ok(!hit(logic, b), `${b.title} ${dx},${dy}`);
  }
});
test('the pins of an Automata lie on none of its states', () => {
  const p = autumn();
  for (const [path, g] of [['root', p.root], ['block:quiz', p.blocks.quiz!.graph], ['puck:menu', p.pucks.menu!.graph]] as const) for (const b of layout(p, path, g).values()) {
    if (!b.machine) continue;
    const o = machineOrigin(b), states = stateBoxes(p, g, b.node.machine!), ins = b.rows.filter(r => r.side === 'in').length, outs = b.rows.length - ins, left = { x: b.x, y: b.y + HEAD, w: 60, h: ins * ROW }, right = { x: b.x + b.w - 100, y: b.y + HEAD, w: 100, h: outs * ROW };
    for (const s of states) for (const pins of [left, right]) assert.ok(!hit({ ...s, x: s.x + o[0], y: s.y + o[1] }, pins), `${path} ${s.id}`);
    // Beside the pins where there is room, not under them.
    if (path === 'root') assert.ok(b.h < HEAD + Math.max(ins, outs) * ROW + drawingBox(p, b.node.machine!, states).h - 8, path);
  }
});
test('a new state finds a free place', () => {
  const boxes = [{ x: 0, y: 0, w: 100, h: 40 }, { x: 120, y: 0, w: 100, h: 40 }];
  for (const [x, y] of [[0, 0], [60, 10], [130, -20], [400, 0]] as const) { const at = freePlace(boxes, x, y, 90); assert.ok(boxes.every(b => !hit({ x: at[0], y: at[1], w: 90, h: 40 }, b))); }
  assert.deepEqual(freePlace(boxes, 400, 0, 90), [400, 0]);
});
test('the first view shows everything, down to where names can be read; then the start of the flow', () => {
  const p = autumn(), l = [...layout(p, 'root', p.root).values()], all = bounds(l), logic = l.find(b => b.machine)!;
  for (const [w, h] of [[1060, 800], [860, 670], [500, 700]] as const) { assert.ok(readable(all, logic, w, h).z >= READ, `${w}`); const c = opening(all, l[0]!, w, h), f = fit(all, w, h); if (f.z >= NAMES) assert.deepEqual(c, f); else { assert.equal(c.z, READ); assert.equal(all!.x * c.z + c.x, 24); } }
  assert.deepEqual(opening({ x: 0, y: 0, w: 300, h: 200 }, null, 1000, 800), fit({ x: 0, y: 0, w: 300, h: 200 }, 1000, 800));
});
test('labels of arrows do not hide states nor each other', () => {
  const m: Machine = { first: 'a', states: { a: { name: 'A', at: [0, 0] }, b: { name: 'B', at: [300, 0] }, c: { name: 'C', at: [150, 160] } },
    arrows: [['1', 'a', 'b'], ['2', 'a', 'b'], ['3', 'b', 'a'], ['4', 'a', 'c'], ['5', 'c', 'b'], ['6', 'c', 'c']].map(([id, from, to]) => ({ id: id!, from: from!, to: to!, when: { word: 'go' } })) };
  const p = autumn(), boxes = stateBoxes(p, p.root, m), l = arrowShapes(p, m, boxes, Object.keys(m.states).sort()).map((s): Box => ({ x: s.label[0] - labelWidth(s.text) / 2, y: s.label[1] - 9, w: labelWidth(s.text), h: 18 }));
  assert.equal(l.length, 6);
  for (const [i, a] of l.entries()) { for (const b of l.slice(i + 1)) assert.ok(!hit(a, b), `labels ${i}`); for (const s of boxes) assert.ok(!hit(a, s), `label ${i} on ${s.id}`); }
});
test('the order is told only where two arrows can leave at the same moment', () => {
  const p = autumn(), m = p.root.nodes.logic!.machine!, s = arrowShapes(p, m, stateBoxes(p, p.root, m), Object.keys(m.states).sort());
  assert.deepEqual(s.map(x => x.order), [1, 2, undefined, undefined, undefined]);
  const apart = { ...m, arrows: m.arrows.map(a => (a.id === 'a2' ? { ...a, when: { word: 'other' } } : a)) };
  assert.ok(arrowShapes(p, apart, stateBoxes(p, p.root, apart), Object.keys(m.states).sort()).every(x => x.order === undefined));
});
test('see everything, and zoom around the pointer', () => {
  const b = bounds([{ x: -100, y: 0, w: 50, h: 50 }, { x: 900, y: 700, w: 100, h: 100 }])!, c = fit(b, 800, 600);
  assert.ok(b.x * c.z + c.x >= 0 && (b.x + b.w) * c.z + c.x <= 800 && b.y * c.z + c.y >= 0 && (b.y + b.h) * c.z + c.y <= 600);
  const z = zoomAt(c, 300, 200, 1.5);
  assert.ok(Math.abs((300 - z.x) / z.z - (300 - c.x) / c.z) < 1e-9);
  assert.equal(bounds([]), null); assert.equal(fit(null, 10, 10).z, 1);
});
test('a wire is a curve, also when it goes back, and its flow stops at events', () => {
  for (const d of [wirePath([0, 0], [300, 50]), wirePath([300, 0], [0, 50])]) assert.doesNotMatch(d, /NaN|undefined/);
  const p = autumn(), g = p.root, id = (a: string, b: string) => wireId(g.wires.find(w => w.from.join('.') === a && w.to.join('.') === b)!);
  const lit = flowOf(g, id('logic.Wall', 'switch.In'), f => f[1] === 'Start');
  assert.ok(lit.has(id('switch.Left', 'wall.Picture'))); assert.ok(!lit.has(id('puck.Start', 'logic.start')));
});
test('an optional pin takes a place only when a wire arrives, and then what is below makes room', () => {
  const p = autumn(), path = 'puck:menu', box = (q: typeof p) => layout(q, path, q.pucks.menu!.graph).get('start')!, b = box(p);
  const add = applyEdits(p, [{ do: 'addNode', graph: path, id: 'th', node: { use: 'artlux/threshold@1', at: [-300, 0] } }], libraryPins);
  assert.ok(add.ok);
  assert.equal(b.h, HEAD + 2 * ROW, 'On Page and Pressed'); const hidden = b.rows.filter(r => r.hidden); assert.deepEqual(hidden.map(r => r.y), hidden.map((_, i) => b.h + (i + 0.5) * ROW)); assert.ok(['Lit', 'Show'].every(n => hidden.some(r => r.pin.name === n)));
  const one = applyEdits(add.project, [{ do: 'connect', graph: path, from: ['th', add.project.pucks.menu!.graph.nodes.th ? libraryPins('artlux/threshold@1', {})!.out[0]!.name : ''], to: ['start', 'Show'] }], libraryPins);
  assert.ok(one.ok);
  const c = box(one.project);
  assert.equal(c.h, b.h + ROW); assert.deepEqual(socket(c, 'in', 'Show'), [c.x, c.y + HEAD + ROW / 2]); assert.deepEqual(c.rows.filter(r => r.hidden).map(r => r.pin.name), hidden.map(r => r.pin.name).filter(n => n !== 'Show'));
  assert.deepEqual(settle(add.project, one.project).map(e => e.do === 'moveNode' && [e.id, e.at[1]]), [['back', 216], ['hour', 312], ['light', 120]]);
});
