// Groups are only for the eye: what is drawn as one is still each wire, and a project with groups does what it did without.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, openProject, pinsOfNode, saveProject } from '@artlux/ix-project';
import { evaluateFrame, registry, startFrame } from '@artlux/ix-graph';
import { cabled } from '../demo/cables.ts';
import { cablesOf, waysOf, wiresIn, wiresOf } from '../src/cable.ts';
import { feedGroup, giveGroup, inGroup, joinGroup } from '../src/groups.ts';
import type { GroupFeed } from '../src/groups.ts';
import { groupKey, HEAD, layout, nameSize, ROW, wireId } from '../src/geometry.ts';

const piece = (plain = false) => cabled(autumn(), '', plain), lay = (p: Project, folds?: Record<string, boolean>, path = 'root') => layout(p, path, path === 'root' ? p.root : p.blocks[path.slice(6)]!.graph, undefined, undefined, undefined, folds);
const good = (f: GroupFeed | { reason: string }): GroupFeed => { assert.ok(!('reason' in f), 'reason' in f ? f.reason : ''); return f; };
const done = (p: Project, edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };

test('a closed group is one line, an open one that and its pins', () => {
  const p = piece(), b = lay(p).get('hands')!, o = lay(p, { [groupKey('root', 'hands', 'out', 'Camera')]: true }).get('hands')!;
  assert.deepEqual(b.groups!.map(g => [g.name, g.many, g.y, g.open, g.wired]), [['Camera', 8, HEAD + ROW / 2, false, true], ['Hand', 3, HEAD + 1.5 * ROW, false, true]]);
  assert.equal(b.h, HEAD + 4 * ROW); assert.equal(o.h, b.h + 8 * ROW); assert.notEqual(b.sig, o.sig);
  assert.equal(b.rows.length, 12, 'no pin is lost: a wire still finds its end'); assert.equal(b.rows.filter(r => r.closed).length, 11);
});
test('a project without groups has none, and no cable', () => {
  const p = autumn(); for (const b of lay(p).values()) assert.equal(b.groups, undefined);
  assert.equal(cablesOf(p.root, lay(p)).size, 0); assert.equal(waysOf(p.root.wires, new Map(), id => lay(p).get(id)).length, p.root.wires.length);
});
test('each wire is in one cable at most, and a cable names its wires', () => {
  const p = piece(), l = lay(p), c = cablesOf(p.root, l), all = [...new Set(c.values())];
  assert.deepEqual(all.map(x => [x.from, x.to, x.wires.length]), [['Camera', 'Camera', 6], ['Said', null, 3], ['Hand', null, 2]]);
  for (const x of all) assert.deepEqual(wiresOf(x.id).map(wireId), x.wires.map(wireId));
  assert.equal(wiresOf(wireId(p.root.wires[0]!)).length, 1); assert.equal(wiresIn(p.root, all[0]!.id).length, 6); assert.equal(wiresIn({ ...p.root, wires: [] }, all[0]!.id).length, 0);
  const ways = waysOf(p.root.wires, c, id => l.get(id)); assert.deepEqual(['wire', 'cable', 'end'].map(k => ways.filter(w => w.is === k).length), [1, 3, 5]);
  assert.ok(ways.every(w => !/NaN|undefined/.test(w.d)));
});
test('an Automata and an open frame show their pins one by one', () => { const p = piece(); assert.equal(lay(p).get('logic')!.groups, undefined); });
test('a group goes by name; what does not fit is said; a second time there is nothing to do', () => {
  const p = piece(), held = { side: 'out', node: 'hands', name: 'Camera' } as const, f = good(joinGroup(p, 'root', held, 'world', null, libraryPins)), q = done(p, f.edits);
  assert.equal(f.edits.length, 1, 'six were there already'); assert.match(f.after, /^Camera: 7 joined\. Not: Speed$/);
  assert.match((joinGroup(q, 'root', held, 'world', null, libraryPins) as { reason: string }).reason, /joined already/); assert.match((feedGroup(q, 'root', held, 'world', null, libraryPins) as { reason: string }).reason, /joined already/);
  assert.match((joinGroup(p, 'root', held, 'hands', null, libraryPins) as { reason: string }).reason, /cannot feed itself/);
});
test('onto the edge: the patch begins with what the node had', () => {
  const p0 = piece(), p = done(p0, [{ do: 'setInput', graph: 'block:world', id: 'eye', name: 'Zoom', input: { value: 3 } }]), f = good(giveGroup(p, 'block:world', { side: 'in', node: 'eye', name: 'Camera' }, 'in', libraryPins)), q = done(p, f.edits), l = q.blocks.world!.inputs.filter(x => x.group === 'Camera 2');
  assert.equal(l.length, 8); assert.equal(l.find(x => /^Zoom/.test(x.name))!.value, 3); assert.equal(new Set(q.blocks.world!.inputs.map(x => x.name)).size, q.blocks.world!.inputs.length, 'no name is there twice');
  assert.ok('reason' in giveGroup(p, 'block:world', { side: 'in', node: 'eye', name: 'Camera' }, 'out', libraryPins));
});
test('making and taking apart changes neither the order nor the wires', () => {
  const p = piece(true), at = p.blocks.hands!.outputs, q = done(p, [{ do: 'setPins', as: 'block', id: 'hands', outputs: inGroup(at, x => ['Y', 'Calm'].includes(x.name), 'Two') }]);
  assert.deepEqual(q.blocks.hands!.outputs.map(x => x.name), at.map(x => x.name)); assert.equal(JSON.stringify(q.root.wires), JSON.stringify(p.root.wires));
  const back = done(q, [{ do: 'setPins', as: 'block', id: 'hands', outputs: inGroup(q.blocks.hands!.outputs, () => true, null) }]); assert.equal(JSON.stringify(saveProject(back)), JSON.stringify(saveProject(p)), 'byte for byte the project without groups');
});
test('a name is as large as its room allows, and never breaks a word', () => {
  assert.equal(nameSize('Sea', 200, 100), 40); assert.ok(nameSize('Boat and way down', 148, 126) > nameSize('Boat and way down', 148, 30));
  const s = nameSize('Substation', 60, 200); assert.ok(s === 9 || 10 * s * 0.6 <= 60); assert.ok(nameSize('', 100, 20) > 9);
});
test('with groups and without: the same wires, the same order, the same values in each image', () => {
  const run = (p: Project) => { const a = (id: number, part: string, node: string | null, parent: number | null) => ({ id, part, node, parent, since: 0 }), visit = { format: 1, now: 0, visit: 1, nextRun: 100, runs: { 0: a(0, 'root', null, null), 1: a(1, 'block:hands', 'hands', 0), 2: a(2, 'block:world', 'world', 0), 3: a(3, 'block:eye', 'eye', 2) }, machines: {}, channels: {}, pucks: {} }; let s = startFrame(); const out: unknown[] = []; for (let t = 0; t <= 2000; t += 100) { const r = evaluateFrame(p, registry, { ...visit, now: t } as never, s, { t, orders: [], pucks: [], touches: [] }); s = r.state; out.push([r.values, r.inputs, r.state.memory]); } return JSON.stringify(out); };
  const a = piece(), b = piece(true), opened = (p: Project) => { const r = openProject(saveProject(p)); assert.ok(r.ok); return r.project; };
  assert.equal(JSON.stringify(a.root), JSON.stringify(b.root)); assert.notEqual(JSON.stringify(a.blocks), JSON.stringify(b.blocks));
  const x = run(opened(a)); assert.match(x, /"2\/place":\{"Result":-?0\.\d/, x.slice(0, 400)); assert.equal(x, run(opened(b)));
  const order = (p: Project) => ['A', 'B'].map(pin => wiresInto(p.root, ['mul', pin], id => pinsOfNode(p, 'root', id, libraryPins)!.out.map(o => o.name))); assert.deepEqual(order(a), order(b));
});
