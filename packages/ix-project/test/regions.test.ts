// Frames that run many times, as a document: what may stand in one, how one is made, filled, emptied and taken away, and that older projects know nothing of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexOfEvent, libraryPins, regionPins } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Part, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, copyNodes, dissolve, extractBlock, moveAcross, nodeSize, openProject, pasteNodes, pinsOfNode, printOf, regionOf, roomInside, saveProject, toOutside, wrapNodes } from '../src/index.ts';
import { freeze, ok, problems, project, refused, sortWires, wire } from './help.ts';

const n = (use: string, x = 0, y = 0, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, y], ...more });
/** A list of places and one soft value move circles, and those are drawn. */
const fish = (): Project => freeze({ format: 1, name: 'Fish', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, root: {
  nodes: { places: n('artlux/linear-spread@1', 0, 0), speed: n('artlux/lfo@1', 0, 200), soft: n('artlux/damper@1', 400, 0), move: n('artlux/transform-2d@1', 640, 0), circle: n('artlux/circle@1', 880, 0), view: n('artlux/renderer-2d@1', 1300, 0) },
  wires: [{ from: ['places', 'Values'], to: ['move', 'Translate X'] }, { from: ['speed', 'Phase'], to: ['soft', 'Input'] }, { from: ['soft', 'Output'], to: ['move', 'Translate Y'] }, { from: ['move', 'Transform'], to: ['circle', 'Transform'] }, { from: ['circle', 'Layer'], to: ['view', 'Layers'] }],
} } as Project);
const wrapped = (p = fish(), ids = ['soft', 'move', 'circle'], kind: 'each' | 'repeat' = 'each') => { const r = wrapNodes(p, 'root', ids, 'many', kind === 'each' ? 'ForEach' : 'Repeat', kind); assert.ok(!('reason' in r), JSON.stringify(r)); return { p: ok(p, ...r.edits), lost: r.lost }; };
const errors = (p: Project) => problems(p).filter(x => x.level === 'error').map(x => x.text);
const part = (p: Project, id = 'many'): Part => p.blocks[id]!;
const change = (p: Project, f: (b: any) => void): Project => { const q = JSON.parse(JSON.stringify(p)); f(q.blocks); return freeze(q); };

test('around nodes: they stay where they are seen, a list is cut up, the rest is the same for all', () => {
  const was = fish(), { p, lost } = wrapped(was), b = part(p);
  assert.deepEqual(errors(p), []); assert.deepEqual(lost, []);
  assert.deepEqual(b.inputs, [{ name: 'Translate X', kind: 'number', edge: 'split' }, { name: 'Input', kind: 'number' }]); assert.deepEqual(b.outputs, [{ name: 'Layer', kind: 'layer' }]);
  for (const id of ['soft', 'move', 'circle']) assert.deepEqual(toOutside(p.root.nodes.many!.at, b.graph.nodes[id]!.at), was.root.nodes[id]!.at, id);
  assert.ok(wire(p, 'root', 'places.Values', 'many.Translate X')); assert.ok(wire(p, 'root', 'many.Layer', 'view.Layers'));
  const pins = pinsOfNode(p, 'root', 'many', libraryPins)!;
  assert.deepEqual(pins.in.map(x => x.name), ['Key', 'Translate X', 'Input']); assert.equal(pins.out[0]!.kind, 'list');
  assert.deepEqual(pinsOfNode(p, 'block:many', 'in', libraryPins)!.out.map(x => `${x.name} ${x.kind}`), ['Translate X number', 'Input number', 'Index number', 'Count number', 'start event']);
  const room = roomInside(p, b); assert.ok(room.w <= b.region!.size[0] && room.h <= b.region!.size[1]);
});
test('and taken away again: the same graph', () => {
  const was = fish(), { p } = wrapped(was), d = dissolve(p, 'root', 'many'); assert.ok(!('reason' in d));
  const q = ok(p, ...d.edits); assert.deepEqual(sortWires(q), sortWires(was)); assert.deepEqual(d.lost, []);
});
test('one value after the frame no longer fits: the wire is left off, and it is said', () => {
  const p = ok(fish(), { do: 'addNode', graph: 'root', id: 'after', node: n('artlux/glide@1', 1300, 300) }, { do: 'connect', graph: 'root', from: ['soft', 'Output'], to: ['after', 'Target'] });
  const { lost, p: q } = wrapped(p); assert.deepEqual(errors(q), []); assert.deepEqual(lost, ['"Output" to "Glide"']); assert.ok(!q.root.wires.some(w => w.to[0] === 'after'));
});
test('over the edge, one at a time, in and out again', () => {
  const was = fish(), { p } = wrapped(was, ['move', 'circle']);
  assert.deepEqual(part(p).inputs.map(x => [x.name, x.edge]), [['Translate X', 'split'], ['Translate Y', undefined]]);
  const a = moveAcross(p, 'root', 'many', ['soft'], 'in'); assert.ok(!('reason' in a), JSON.stringify(a));
  const q = ok(p, ...a.edits); assert.deepEqual(errors(q), []);
  assert.deepEqual(part(q).inputs.map(x => [x.name, x.edge]), [['Translate X', 'split'], ['Input', undefined]]); assert.ok(wire(q, 'block:many', 'soft.Output', 'move.Translate Y')); assert.ok(wire(q, 'root', 'speed.Phase', 'many.Input')); assert.ok(!q.root.nodes.soft);
  const b = moveAcross(q, 'root', 'many', ['soft'], 'out'); assert.ok(!('reason' in b), JSON.stringify(b));
  const r = ok(q, ...b.edits); assert.deepEqual(sortWires(r), sortWires(p), 'the same again');
  // A list goes in: it is cut up. What makes it goes in too: each run then has all of it.
  const l = moveAcross(p, 'root', 'many', ['places'], 'in'); assert.ok(!('reason' in l)); const m = ok(p, ...l.edits); assert.deepEqual(part(m).inputs.map(x => x.name), ['Translate Y']); assert.ok(wire(m, 'block:many', 'places.Values', 'move.Translate X')); assert.deepEqual(errors(m), []);
  // The last one that draws goes out: its pin goes, and what it had inside comes to it as a list.
  const c = moveAcross(q, 'root', 'many', ['circle'], 'out'); assert.ok(!('reason' in c)); const s = ok(q, ...c.edits);
  assert.deepEqual(part(s).outputs, [{ name: 'Transform', kind: 'transform' }]); assert.ok(wire(s, 'root', 'many.Transform', 'circle.Transform')); assert.ok(wire(s, 'root', 'circle.Layer', 'view.Layers')); assert.deepEqual(errors(s), []);
});
test('a frame that no node shows is refused, and not gone without a word', () => {
  const part = { format: 2, id: 'many', name: 'Many', inputs: [], outputs: [], graph: { nodes: {}, wires: [] }, region: { kind: 'each', size: [360, 240] } }, add = { do: 'addPart', as: 'block', part } as never;
  refused(fish(), add, /Nothing shows the frame "Many": add a node with "block:many"/);
  assert.ok(ok(fish(), add, { do: 'addNode', graph: 'root', id: 'many', node: n('block:many') }).blocks.many);
  // Made and taken away again in one step: that is what was asked for.
  assert.equal(ok(fish(), add, { do: 'removePart', as: 'block', id: 'many' }).blocks.many, undefined);
});
test('moved out, a node keeps the value that the edge gave it', () => {
  const { p } = wrapped(), q = ok(p, { do: 'disconnect', graph: 'root', from: ['speed', 'Phase'], to: ['many', 'Input'] }, { do: 'setInput', graph: 'root', id: 'many', name: 'Input', input: { value: 7 } }), r = moveAcross(q, 'root', 'many', ['soft'], 'out'); assert.ok(!('reason' in r));
  assert.deepEqual(ok(q, ...r.edits).root.nodes.soft!.in, { Input: { value: 7 } });
});
test('what follows a frame goes in: its pin goes', () => {
  const { p } = wrapped(fish(), ['soft', 'move']), a = moveAcross(p, 'root', 'many', ['circle'], 'in'); assert.ok(!('reason' in a)); const q = ok(p, ...a.edits);
  assert.deepEqual(part(q).outputs, [{ name: 'Layer', kind: 'layer' }]); assert.ok(wire(q, 'block:many', 'move.Transform', 'circle.Transform')); assert.deepEqual(errors(q), []);
});
test('a loop through the frame is refused with the names', () => {
  const r = wrapNodes(fish(), 'root', ['soft', 'circle'], 'm', 'ForEach', 'each'); assert.match((r as { reason: string }).reason, /loop.*"Transform \(SRT\)"/);
  const { p } = wrapped(fish(), ['soft', 'move', 'circle']), out = moveAcross(p, 'root', 'many', ['move'], 'out'); assert.match((out as { reason: string }).reason, /loop.*ForEach|loop.*"Transform/);
});
test('names of its own, marks that make no sense, and marks without a frame are refused', () => {
  const { p } = wrapped(), set = (inputs: Part['inputs'], outputs?: Part['outputs']): Edit => ({ do: 'setPins', as: 'block', id: 'many', inputs, ...(outputs && { outputs }) });
  for (const name of ['Index', 'Count', 'Key']) refused(p, set([{ name, kind: 'number' }]), /has already/);
  refused(p, set([{ name: 'Translate X', kind: 'number', edge: 'split' }, { name: 'P', kind: 'points', edge: 'split' }]), /only the picture knows these places/);
  refused(p, set([{ name: 'E', kind: 'event', edge: 'split' }]), /cannot be cut up/);
  refused(p, set([{ name: 'Sum', kind: 'number', edge: 'carry' }]), /both edges/);
  refused(p, set([{ name: 'Sum', kind: 'number', edge: 'carry' }], [{ name: 'Sum', kind: 'text', edge: 'carry' }]), /number on one edge and text on the other|text on one edge/);
  refused(p, set([], [{ name: 'Tap', kind: 'event' }, { name: indexOfEvent('Tap'), kind: 'number' }]), /belongs to the event/);
  refused(p, set([], [{ name: 'F', kind: 'content' }]), /is a file/);
  refused(project(), { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Depth', kind: 'number', edge: 'split' }] }, /only ForEach and Repeat/);
  refused(p, { do: 'setRegion', id: 'many', change: { size: [1e9, 0] } }, /size/); refused(p, { do: 'setRegion', id: 'many', change: { kind: 'while' } as never }, /each, repeat/);
  const q = ok(p, set([{ name: 'Sum', kind: 'number', edge: 'carry' }], [{ name: 'Layer', kind: 'layer' }, { name: 'Sum', kind: 'number', edge: 'carry' }]), { do: 'renamePin', as: 'block', id: 'many', side: 'in', from: 'Sum', to: 'All' });
  assert.deepEqual([part(q).inputs[0]!.name, part(q).outputs[1]!.name], ['All', 'All'], 'a carry has one name');
});
test('ForEach into Repeat and back: Count comes, Key goes, the wires stay', () => {
  const { p } = wrapped(), q = ok(p, { do: 'connect', graph: 'root', from: ['places', 'Values'], to: ['many', 'Key'] }, { do: 'setRegion', id: 'many', change: { kind: 'repeat' } });
  assert.equal(pinsOfNode(q, 'root', 'many', libraryPins)!.in[0]!.name, 'Count'); assert.ok(!wire(q, 'root', 'places.Values', 'many.Key')); assert.ok(wire(q, 'root', 'places.Values', 'many.Translate X'));
});
test('a folder of pictures may: each run takes another one, and the folder comes in from outside', () => {
  const { p } = wrapped(), q = ok(p, { do: 'addNode', graph: 'block:many', id: 'x', node: n('artlux/picture-folder@1') }); assert.deepEqual(errors(q), errors(p));
  const pin = (name: string) => ({ do: 'setPins', as: 'block', id: 'many', inputs: [...p.blocks.many!.inputs, { name, kind: 'content' as const }] }) satisfies Edit; ok(q, pin('Folder')); refused(q, pin('Film'), /is a file/);
});
test('what cannot run many times: refused at the node, in one sentence, and found in a file', () => {
  const { p } = wrapped(), add = (use: string, set?: Record<string, never>): Edit => ({ do: 'addNode', graph: 'block:many', id: 'x', node: n(use, 0, 0, set ? { set } : {}) });
  for (const [use, why] of [['artlux/video-file@1', /cannot stand in ForEach\. Put it outside and wire its picture in/], ['artlux/timeline@1', /cannot stand in ForEach/], ['artlux/ndi-receiver@1', /wire its picture/], ['artlux/audio-player@1', /Sounds stand outside/], ['artlux/screen@1', /one output/], ['artlux/dial@1', /one place on the table/], ['artlux/button@1', /one place/], ['artlux/show@1', /whole piece/], ['artlux/model-file@1', /wire its thing in/]] as const) refused(p, add(use), why);
  refused(p, { do: 'addNode', graph: 'block:many', id: 'x', node: n('automata', 0, 0, { machine: { first: '', states: {}, arrows: [] } }) }, /Automata outside/);
  // Hidden in a block, however deep; and put into a block that stands in a frame.
  const film = (id: string, use: string): Edit => ({ do: 'addPart', as: 'block', part: { format: 1, id, name: id, inputs: [], outputs: [], graph: { nodes: { in: n('in'), out: n('out'), f: n(use) }, wires: [] } } });
  const q = ok(p, film('inner', 'artlux/video-file@1'), film('mid', 'block:inner'), film('plain', 'artlux/lfo@1'), { do: 'addNode', graph: 'block:many', id: 'plain', node: n('block:plain') });
  refused(q, { do: 'addNode', graph: 'block:many', id: 'x', node: n('block:mid') }, /because of "VideoFile" in it/); refused(q, { do: 'addNode', graph: 'block:plain', id: 'x', node: n('artlux/video-file@1') }, /cannot stand in ForEach/);
  const r = wrapNodes(ok(fish(), { do: 'addNode', graph: 'root', id: 'film', node: n('artlux/video-file@1') }), 'root', ['film', 'move'], 'm', 'ForEach', 'each'); assert.match((r as { reason: string }).reason, /cannot stand in ForEach/);
  const bad = change(p, b => { b.many.graph.nodes.film = n('artlux/video-file@1'); }); assert.ok(errors(bad).some(t => /cannot stand in ForEach/.test(t)));
});
test('one node for each frame: a second one is refused, a copy has its own inside, and frames in it too', () => {
  const { p } = wrapped(); refused(p, { do: 'addNode', graph: 'root', id: 'again', node: n('block:many') }, /an inside of its own/);
  const paste = (q: Project, clip: unknown, here = {}) => { const e = pasteNodes(q, 'root', clip as never, [0, 400], libraryPins, here); assert.ok(Array.isArray(e), JSON.stringify(e)); return ok(q, ...e); };
  const one = paste(p, copyNodes(p, 'root', ['many'])); assert.deepEqual(Object.keys(one.blocks).sort(), ['many', 'many_2']); assert.equal(one.root.nodes.many_2!.use, 'block:many_2'); assert.deepEqual(errors(one), []);
  const same = paste(p, copyNodes(p, 'root', ['many'], 'me'), { from: 'me' }); assert.deepEqual(Object.keys(same.blocks).sort(), ['many', 'many_2']);
  const deep = wrapNodes(p, 'root', ['many'], 'outer', 'Outer', 'repeat'); assert.ok(!('reason' in deep)); const q = ok(p, ...deep.edits); assert.deepEqual(errors(q), []);
  const two = paste(q, copyNodes(q, 'root', ['outer'])); assert.equal(Object.keys(two.blocks).length, 4); assert.deepEqual(errors(two), []);
  // In a block that is shared, the frame is shared with it.
  const b = ok(p, { do: 'addPart', as: 'block', part: { format: 1, id: 'box', name: 'Box', inputs: [], outputs: [], graph: { nodes: { in: n('in'), out: n('out') }, wires: [] } } }, { do: 'addNode', graph: 'root', id: 'box', node: n('block:box') });
  const inBox = pasteNodes(b, 'block:box', copyNodes(b, 'root', ['many']), [0, 0]) as Edit[], c = paste(ok(b, ...inBox), copyNodes(b, 'root', ['box'])); assert.equal(c.root.nodes.box_2!.use, 'block:box'); assert.deepEqual(Object.keys(c.blocks).sort(), ['box', 'many', 'many_2']);
});
test('to another project it comes with its inside', () => {
  const { p } = wrapped(), clip = JSON.parse(JSON.stringify(copyNodes(p, 'root', ['places', 'many', 'view'], 'a'))), empty: Project = { ...fish(), root: { nodes: {}, wires: [] } }, e = pasteNodes(empty, 'root', clip, [0, 0], libraryPins, { from: 'b' }); assert.ok(Array.isArray(e));
  const q = ok(empty, ...e); assert.deepEqual(errors(q), []); assert.deepEqual(part(q).region, part(p).region); assert.equal(q.root.wires.length, 2);
});
test('its node goes, and with it its inside and the frames in it, but no shared block', () => {
  const { p } = wrapped(), deep = wrapNodes(p, 'root', ['many'], 'outer', 'Outer', 'each'); assert.ok(!('reason' in deep));
  const q = ok(p, ...deep.edits, { do: 'addPart', as: 'block', part: { format: 1, id: 'plain', name: 'Plain', inputs: [], outputs: [], graph: { nodes: { in: n('in'), out: n('out') }, wires: [] } } }, { do: 'addNode', graph: 'block:many', id: 'plain', node: n('block:plain') });
  assert.deepEqual(Object.keys(ok(q, { do: 'removeNode', graph: 'root', id: 'outer' }).blocks), ['plain']);
});
test('no state plays a frame', () => {
  const { p } = wrapped(); refused(p, { do: 'addNode', graph: 'root', id: 'logic', node: n('automata', 0, 0, { machine: { first: 'a', states: { a: { name: 'A', at: [0, 0], play: 'many' } }, arrows: [] } }) }, /cannot play ForEach/);
});
test('files: a frame says format 2 and comes back the same; nothing else changes', () => {
  const { p } = wrapped(), files = saveProject(p), text = JSON.parse(files['blocks/many.json']!); assert.equal(text.format, 2); assert.equal(JSON.parse(files['project.json']!).format, 1);
  const r = openProject(files); assert.ok(r.ok); assert.deepEqual(saveProject(r.project), files); assert.deepEqual(sortWires(r.project), sortWires(p));
  // Made by hand or by an assistant with format 1: it is written with 2 all the same.
  assert.equal(JSON.parse(saveProject(change(p, b => { b.many.format = 1; }))['blocks/many.json']!).format, 2);
  const old = saveProject(project()); assert.ok(Object.entries(old).every(([, t]) => JSON.parse(t).format === 1 && !/region|"edge"/.test(t)));
  for (const [f, why] of [[(t: any) => { t.region.size = [1, null]; }, /region\.size/], [(t: any) => { t.region.kind = 'x'; }, /region\.kind/], [(t: any) => { t.inputs[0].edge = 'cut'; }, /edge/]] as const) { const t = JSON.parse(files['blocks/many.json']!); f(t); const b = openProject({ ...files, 'blocks/many.json': JSON.stringify(t) }); assert.ok(!b.ok); assert.match(b.reason, why); }
});
test('broken by hand: told, never thrown', () => {
  const { p } = wrapped();
  assert.ok(errors(freeze({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, b: n('block:many') } } })).some(t => /two places/.test(t)));
  assert.ok(problems(freeze({ ...p, root: { nodes: {}, wires: [] } })).some(x => /stands nowhere/.test(x.text)));
  assert.ok(errors(change(p, b => { b.many.inputs[0].name = 'Index'; b.many.outputs[0].edge = 'carry'; })).some(t => /has already/.test(t)));
  // A second place that a file brought does not stop other work.
  const twice = freeze({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, b: n('block:many') } } }); assert.ok(applyEdits(twice, [{ do: 'moveNode', graph: 'root', id: 'speed', at: [5, 5] }], libraryPins).ok);
  assert.ok(!('reason' in checkProject(p, libraryPins)));
});
test('the print of a library tells a frame from a block', () => { const { p } = wrapped(), b = part(p), { region: _, ...plain } = b; assert.notEqual(printOf(b, p), printOf(plain as Part, { ...p, blocks: { many: plain as Part } })); });
test('events that go out bring the list of who fired', () => { const b = { ...part(wrapped().p), outputs: [{ name: 'Tapped', kind: 'event' as const }] }; assert.deepEqual(regionPins(b as never, 'outside', 'out').map(x => `${x.name} ${x.kind}`), ['Tapped event', 'Tapped Index list']); });
test('a frame that goes into a block: Out stands behind all of it', () => {
  const { p } = wrapped(), id = Object.keys(p.root.nodes).find(k => regionOf(p, p.root.nodes[k]!.use))!, e = extractBlock(p, 'root', [id], 'box', 'Box'); assert.ok(Array.isArray(e)); const q = ok(p, ...e), g = q.blocks.box!.graph, out = Object.values(g.nodes).find(x => x.use === 'out')!;
  assert.ok(out.at[0] >= g.nodes[id]!.at[0] + nodeSize(q, 'block:box', g, id).w, JSON.stringify(out.at));
});
