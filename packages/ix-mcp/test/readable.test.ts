// Patches that a person can read, cables, and no wire that leads nowhere. Why: a first page of 247 nodes made by assistants, and a wire from "Below", which Threshold has not, saved and never noticed.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Pin, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, graphAt, graphs, pinsOfNode } from '@artlux/ix-project';
import { newPiece, openFolder } from '../bin/folder.ts';
import { reordered } from '../src/border.ts';
import { deadWires } from '../src/dead.ts';
import { cuts, FIRST_PAGE, IN_PART, intoPart, pageSize } from '../src/parts.ts';
import { Desk, empty } from './help.ts';

const n = (id: string, use: string, name?: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...(name && { name }), ...more }), w = (from: string, to: string, graph?: string) => ({ do: 'connect', from, to, ...(graph && { graph }) });
/** Three things of a landscape, each with small maths of its own, over each other in one picture. */
const things = ['Sky', 'Boat', 'Gull'], scene = [n('time', 'stopwatch', 'Clock'), ...things.flatMap(t => { const k = t.toLowerCase(); return [n(`${k}_a`, 'multiply'), n(`${k}_b`, 'sine'), n(`${k}_c`, 'map-range'), n(`${k}_d`, 'damper'), n(`${k}_at`, 'transform-2d'), n(k, 'circle', t), w('time.Time', `${k}_a.A`), w(`${k}_a.Result`, `${k}_b.Input`), w(`${k}_b.Output`, `${k}_c.Input`), w(`${k}_c.Output`, `${k}_d.Input`), w(`${k}_d.Output`, `${k}_at.Translate X`), w(`${k}_at.Transform`, `${k}.Transform`)]; }), n('view', 'renderer-2d', 'Picture'), ...things.map(t => w(`${t.toLowerCase()}.Layer`, 'view.Layers')), { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, n('screen', 'screen', 'Wall', { set: { Output: 'wall' } }), w('view.Picture', 'screen.Picture')];
const errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
/** Every node with its values, and for each input what feeds it and in which order, whatever parts lie between: the same before and after means that the piece does the same. */
function meaning(p: Project): string[] {
  type Up = { path: string; node: string }[];
  const into = (path: string, node: string, pin: string, up: Up): string => wiresInto(graphAt(p, path)!, [node, pin], k => pinsOfNode(p, path, k, libraryPins)?.out.map(x => x.name) ?? []).map(f => from(path, up, f)).join();
  const from = (path: string, up: Up, [node, pin]: readonly [string, string]): string => {
    const x = graphAt(p, path)!.nodes[node]!, o = up.at(-1);
    if (x.use === 'in' && o) return into(o.path, o.node, pin, up.slice(0, -1));
    if (!x.use.startsWith('block:')) return `${node}.${pin}`;
    const inside = graphAt(p, x.use)!; return into(x.use, Object.keys(inside.nodes).find(k => inside.nodes[k]!.use === 'out')!, pin, [...up, { path, node }]);
  };
  const walk = (path: string, up: Up): string[] => { const g = graphAt(p, path)!; return Object.entries(g.nodes).flatMap(([k, x]) => (x.use === 'in' || x.use === 'out' ? [] : x.use.startsWith('block:') ? walk(x.use, [...up, { path, node: k }]) : [`${k} ${x.use} ${JSON.stringify([x.set, x.in])} < ${[...new Set(g.wires.filter(y => y.to[0] === k).map(y => y.to[1]))].sort().map(pin => `${pin}=${into(path, k, pin, up)}`).join(' ')}`])); };
  return walk('root', []).sort();
}

test('a page that became too full says so in one sentence, with the parts it would make, and is not refused', async () => {
  const d = new Desk(empty()), t = await d.edit(scene); assert.match(t, /^Done/); const said = t.split('\n').filter(l => l.startsWith('HARD TO READ')); assert.equal(said.length, 1);
  assert.match(said[0]!, /the first page has 21 nodes; a person reads 15/); for (const x of things) assert.match(said[0]!, new RegExp(`"${x}" \\(6 nodes\\)`)); assert.ok(said[0]!.length < 700, String(said[0]!.length));
  // An edit that makes it no fuller does not say it again; look does, first of all.
  assert.doesNotMatch(await d.edit([{ do: 'setInput', id: 'sky_a', name: 'B', input: 0.2 }]), /HARD TO READ/); assert.match(await d.ok('look'), /HARD TO READ/); assert.match(await d.ok('check'), /HARD TO READ/);
  const small = new Desk(empty()); assert.doesNotMatch(await small.edit(scene.slice(0, 13)), /HARD TO READ/);
});
test('makeParts: the app finds the parts, every value keeps its way, and the order of the layers stays', async () => {
  const d = new Desk(empty()); await d.edit(scene); const was = d.now, t = await d.edit([{ do: 'makeParts' }]); assert.match(t, /3 parts made: .*sky_2 "Sky"/); assert.ok(pageSize(d.now.root) <= FIRST_PAGE); assert.deepEqual(errors(d.now), []);
  assert.deepEqual(meaning(d.now), meaning(was)); assert.deepEqual(reordered(was, d.now), []); assert.doesNotMatch(t, /come in another order|HARD TO READ/);
  await d.ok('undo'); assert.equal(d.now, was, 'one step');
  await d.edit([{ do: 'makeParts', parts: [{ name: 'Weather', nodes: ['sky', 'sky_a', 'sky_b', 'sky_c', 'sky_d', 'sky_at', 'screen'] }, { name: 'Moving things', nodes: [...['boat', 'gull'].flatMap(k => ['', '_a', '_b', '_c', '_d', '_at'].map(x => k + x))] }] }]);
  assert.deepEqual(Object.values(d.now.blocks).map(b => b.name).sort(), ['Moving things', 'Weather']); assert.ok(d.now.root.nodes.screen, 'an output stays where one sees it'); assert.deepEqual(meaning(d.now), meaning(was));
  assert.match(await d.noEdit([{ do: 'makeParts', parts: [{ name: 'x', nodes: ['nothing'] }] }]), /makeParts/);
  // In one call with what it is made of, wherever it stands in the list.
  const one = new Desk(empty()); await one.edit([{ do: 'makeParts' }, ...scene]); assert.equal(Object.keys(one.now.blocks).length, 3); assert.deepEqual(meaning(one.now), meaning(was));
});
test('no loop between parts, and what would change the order is not made', () => {
  const make = (l: unknown[]) => { const d = new Desk(empty()); return d.edit(l).then(() => d.now); };
  return make([...scene, n('c', 'circle', 'Between'), w('c.Layer', 'view.Layers')]).then(async p => {
    // Between two layers of one part stands a third one: one part cannot be in two places.
    const at = (y: number, id: string): Edit => ({ do: 'moveNode', graph: 'root', id, at: [900, y] }), r = applyEdits(p, [at(0, 'sky'), at(400, 'c'), at(800, 'gull')], libraryPins); assert.ok(r.ok);
    const m = intoPart(r.project, 'root', ['sky', 'gull'], 'Two'); assert.ok('reason' in m && /another order/.test(m.reason)); assert.ok(!('reason' in intoPart(r.project, 'root', ['c', 'gull'], 'Two')));
    for (const c of cuts(p, 'root')) assert.ok(!('reason' in intoPart(p, 'root', c.nodes, c.name)), c.name);
  });
});
test('one layer between two others stays on the page, the rest becomes a part', async () => {
  const d = new Desk(empty()); await d.edit([...scene, n('c', 'circle', 'Between'), w('c.Layer', 'view.Layers')]); await d.edit(['sky', 'c', 'gull'].map((id, i) => ({ do: 'moveNode', id, at: [900, 10 + i] }))); const was = d.now;
  const t = await d.edit([{ do: 'makeParts', parts: [{ name: 'Sky and gull', nodes: things.filter(x => x !== 'Boat').flatMap(x => ['', '_a', '_b', '_c', '_d', '_at'].map(y => x.toLowerCase() + y)) }] }]);
  assert.match(t, /1 part made.*Left on the page, or what lies over what would change: sky, gull/); assert.deepEqual(meaning(d.now), meaning(was)); assert.equal(pageSize(d.now.blocks['sky-and-gull']!.graph), 10);
});
test('makeBlock works in a block too, names its pins after where they come from, and never puts itself to sleep', async () => {
  const d = new Desk(empty()); await d.edit([n('hour', 'lfo', 'Hour'), n('wind', 'lfo', 'Wind'), n('on', 'threshold', 'Somebody is here'), n('a', 'add'), n('b', 'multiply'), w('hour.Wave', 'a.A'), w('wind.Wave', 'b.A'), w('a.Result', 'b.B'), n('box', 'box'), w('b.Result', 'box.Size X'), w('on.Above', 'box.Enabled'), n('view', 'renderer-3d'), w('box.Entity', 'view.Scene')]);
  await d.edit([{ do: 'makeBlock', name: 'House', nodes: ['a', 'b', 'box'] }]); const pins = d.now.blocks.house!.inputs.map(x => x.name); assert.ok(pins.includes('Hour') && pins.includes('Wind'), pins.join()); assert.doesNotMatch(pins.join(), /^A|B 2/);
  const t = await d.edit([{ do: 'makeBlock', graph: 'block:house', name: 'Width', nodes: ['a', 'b'] }]); assert.match(t, /in block:house/); assert.ok(d.now.blocks.house!.graph.nodes.width); assert.deepEqual(errors(d.now), []);
  // A block inside, whose input is called Awake: outside of it the pin gets another name, or all of the new part would sleep with it.
  await d.edit([{ do: 'addPart', as: 'block', part: { id: 'nap', name: 'Nap', inputs: [{ name: 'Awake', kind: 'switch' }], outputs: [{ name: 'N', kind: 'number' }] } }, { do: 'addNode', id: 'nap', use: 'block:nap' }, w('on.Above', 'nap.Awake'), n('s', 'sine'), w('nap.N', 's.Input'), { do: 'makeBlock', name: 'Rest', nodes: ['nap', 's'] }]);
  assert.ok(d.now.blocks.rest!.inputs.length === 1 && d.now.blocks.rest!.inputs[0]!.name !== 'Awake', JSON.stringify(d.now.blocks.rest!.inputs));
});
test('a cable: groups are made, read as one, and joined with one connect', async () => {
  const pins = (s: string): Pin[] => ['X', 'Y', 'Z', 'Angle'].map(k => ({ name: `${s} ${k}`, kind: 'number', group: s })), d = new Desk(empty());
  await d.edit([{ do: 'addPart', as: 'block', part: { id: 'eye', name: 'Eye', outputs: pins('Camera') } }, { do: 'addPart', as: 'block', part: { id: 'sea', name: 'Sea', inputs: [...pins('Camera'), { name: 'Camera Far', kind: 'number', group: 'Camera' }, { name: 'Hour', kind: 'number' }] } }, { do: 'addNode', id: 'eye', use: 'block:eye' }, { do: 'addNode', id: 'sea', use: 'block:sea' }]);
  const t = await d.edit([w('eye.Camera', 'sea.Camera')]); assert.match(t, /4 wires from eye to sea.*LEFT OVER.*Camera Far/); assert.equal(d.now.root.wires.length, 4);
  const l = await d.ok('look'); assert.match(l, /4 wires \(Camera \[4\]\) > sea \(Camera \[4\]\)/); assert.match(l, /block:sea "Sea": in Camera \[5\], Hour;/); assert.match(await d.ok('look', { at: ['block:sea'] }), /Groups: Camera \[5\]/);
  await d.edit([{ do: 'disconnect', from: 'eye.Camera', to: 'sea' }]); assert.equal(d.now.root.wires.length, 0); await d.edit([w('eye.Camera', 'sea')]); assert.equal(d.now.root.wires.length, 4);
  assert.match(await d.noEdit([w('eye.Camera', 'sea.Hour')]), /group of 4 pins/);
  await d.edit([{ do: 'addPin', as: 'block', id: 'eye', side: 'out', name: 'Camera Far', kind: 'number', group: 'Camera' }, w('eye.Camera', 'sea.Camera')]); assert.equal(d.now.root.wires.length, 5, 'with a pin of the same call');
});
test('a wire to a pin that is not there: refused with the way, never left behind in a new part, and said at every look', async () => {
  const d = new Desk(empty()), two = [n('t', 'threshold', 'Near'), n('s', 'box', 'Boat')], t = await d.noEdit([...two, w('t.Below', 's.Enabled')]);
  assert.match(t, /has no output "Below"/); assert.match(t, /Above is there, and its opposite is a NOT behind it: \{"do":"addNode","id":"t_not","use":"artlux\/not@1"\}/);
  // The edits that are given go in as they are.
  const given = [...t.matchAll(/\{"do":"(?:addNode|connect)","(?:id":"t_not|from":"t)[^}]*\}/g)].map(m => JSON.parse(m[0])); assert.equal(given.length, 3); await d.edit([...two, ...given]); assert.deepEqual(deadWires(d.now), []); assert.equal(d.now.root.wires.length, 2);
  // Inside of a new part nobody looked.
  const part = (from: string) => ({ do: 'addPart', as: 'block', part: { id: 'b', name: 'B', graph: { nodes: { t: { use: 'artlux/threshold@1' }, s: { use: 'artlux/box@1' } }, wires: [{ from, to: 's.Enabled' }, { from: 't.above', to: 's.shadow' }] } } });
  const e = new Desk(empty()), said = await e.edit([part('t.Below')]); assert.match(said, /NOT WIRED: this wire of yours leads to a pin that is not there[^]*block:b: t\.Below > s\.Enabled[^]*NOT behind it/); assert.deepEqual(deadWires(e.now), []);
  assert.deepEqual(e.now.blocks.b!.graph.wires, [{ from: ['t', 'Above'], to: ['s', 'Shadow'] }], 'only capitals were wrong: that is put right');
  // One that is there already, as in the piece where it happened.
  const bad = structuredClone(d.now); bad.root.wires.push({ from: ['t', 'Below'], to: ['s', 'Shadow'] }); const old = new Desk(bad); for (const a of [await old.ok('look'), await old.ok('check'), await old.edit([{ do: 'renameNode', id: 's', name: 'Ship' }])]) assert.match(a, /DEAD WIRES: 1 [^]*t\.Below > s\.Shadow/);
});
test('a script that writes a folder: the door refuses a dead wire, and --check finds one that was written by hand', async (c: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-readable-')); c.after(() => rmSync(dir, { recursive: true, force: true })); const at = join(dir, 'piece'); await newPiece(at, 'Piece');
  const h = openFolder(at), p = await h.project(), add = (id: string, use: string): Edit => ({ do: 'addNode', graph: 'root', id, node: { use, at: [0, 0] } }), part = { format: 1, id: 'b', name: 'B', inputs: [], outputs: [], graph: { nodes: { t: { use: 'artlux/threshold@1', at: [0, 0] as [number, number] }, s: { use: 'artlux/box@1', at: [300, 0] as [number, number] } }, wires: [{ from: ['t', 'Below'] as [string, string], to: ['s', 'Enabled'] as [string, string] }] } };
  const no = await h.apply!([{ do: 'addPart', as: 'block', part }, add('b1', 'block:b')], 'x', p); assert.ok(!no.ok && /pin that is not there[^]*Below[^]*NOT behind it/.test(no.reason)); assert.equal(Object.keys((await h.project()).blocks).length, 0);
  assert.ok((await h.apply!([add('t', 'artlux/threshold@1'), add('s', 'artlux/box@1'), { do: 'connect', graph: 'root', from: ['t', 'Above'], to: ['s', 'Enabled'] }], 'x', p)).ok);
  const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('../bin/ix-mcp.ts', import.meta.url)), at, '--check'], { encoding: 'utf8' }); assert.equal(run().status, 0);
  const f = join(at, 'project.json'), text = readFileSync(f, 'utf8'); assert.match(text, /"Above"/); writeFileSync(f, text.replace('"Above"', '"Below"')); const r = run(); assert.equal(r.status, 1); assert.match(r.stdout, /DEAD WIRES: 1/);
});
test('a large piece is read as its parts first', async () => {
  const many = Array.from({ length: 9 }, (_, i) => scene.filter(e => !['setOutput'].includes((e as { do: string }).do) && !JSON.stringify(e).includes('screen')).map(e => JSON.parse(JSON.stringify(e).replace(/"(id|from|to)":"(\w+)/g, (_m, k: string, v: string) => `"${k}":"${v}${i}`)) as unknown)).flat();
  const d = new Desk(empty()); for (let i = 0; i < many.length; i += 190) await d.edit(many.slice(i, i + 190)); await d.edit([n('film', 'video-file', 'Film')]);
  const t = await d.ok('look'); assert.match(t, /small ones are only counted/); assert.match(t, /small nodes \(look at "root" for each\): .*27 Damper/); assert.match(t, /^film: /m); assert.doesNotMatch(t, /^sky_a0: /m); assert.ok(t.length < 6000, String(t.length));
  assert.match(await d.ok('look', { at: ['root'] }), /^boat_a0: /m); const was = d.now; await d.edit([{ do: 'makeParts' }]); assert.deepEqual(meaning(d.now), meaning(was)); assert.deepEqual(errors(d.now), []);
  for (const g of graphs(d.now)) if (g.path !== 'root') assert.ok(pageSize(g.graph) <= IN_PART, `${g.path} ${pageSize(g.graph)}`); assert.ok(pageSize(d.now.root) <= 2 * FIRST_PAGE, String(pageSize(d.now.root))); assert.ok(pinsOfNode(d.now, 'root', Object.keys(d.now.root.nodes)[0]!, libraryPins));
});
test('find gives the way to a readable patch, and its examples are edits that go', async () => {
  const d = new Desk(empty()), t = await d.ok('find', { words: 'readable patches' }); assert.match(t, /Plan before the first node/); assert.match(t, /one picture later/); assert.doesNotMatch(t, /openFolder/); assert.ok(t.length < 6000, String(t.length));
  for (const q of ['too many nodes', 'how to make a readable page', 'dead wires']) assert.match(await d.ok('find', { words: q }), /Plan before the first node/, q);
  for (const q of ['makeParts', 'cables', 'subpatch']) assert.match(await d.ok('find', { words: q }), /"do":"makeParts"/, q); assert.doesNotMatch(await d.ok('find', { words: 'canvas' }), /Plan before the first node/);
  const [parts, join] = [...t.matchAll(/```json\n([^]*?)```/g)].map(m => JSON.parse(m[1]!) as { do: string; parts?: { nodes: string[] }[] }[]), all = parts![0]!.parts!.flatMap(p => p.nodes);
  await d.edit([...all.map(k => n(k, 'box')), ...parts!]); assert.deepEqual(Object.keys(d.now.blocks).sort(), ['lamps-on-the-quay', 'night-sky', 'the-boat']); assert.equal(join![0]!.do, 'connect');
});
test('a wire that was there before stays when its pin goes, and works again when the pin comes back', async () => {
  const p = empty(), v: [string, string] = ['v', 'Picture'], old = [{ from: v, to: ['s', 'Door'] as [string, string] }];
  p.room.outputs = { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, pieces: [{ name: 'Door', part: [0, 0, 0.5, 1], cornerPin: { tl: [0.1, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } }] }, side: { kind: 'screen', name: 'Side', width: 1920, height: 1080 } } as unknown as typeof p.room.outputs;
  p.root = { nodes: { v: { use: 'artlux/image-file@1', at: [0, 0] }, s: { use: 'artlux/screen@1', at: [300, 0], set: { Output: 'wall' } } }, wires: old };
  const d = new Desk(p), t = await d.edit([{ do: 'setSetting', id: 's', name: 'Output', value: 'side' }]); assert.deepEqual(d.now.root.wires, old); assert.match(t, /NOW WITHOUT A PIN: a wire that was there before leads nowhere[^]*it works again when the pin comes back[^]*v\.Picture > s\.Door/); assert.doesNotMatch(t, /left out|NOT WIRED|DEAD WIRES/);
  assert.match(await d.ok('look'), /DEAD WIRES: 1/); const back = await d.edit([{ do: 'setSetting', id: 's', name: 'Output', value: 'wall' }]); assert.deepEqual(d.now.root.wires, old); assert.deepEqual(deadWires(d.now), []); assert.doesNotMatch(back, /WITHOUT A PIN|DEAD/);
  // One that the call brings itself is left out, and the old one beside it stays.
  const both = await d.edit([{ do: 'setSetting', id: 's', name: 'Output', value: 'side' }, { do: 'addPart', as: 'block', part: { id: 'b', name: 'B', graph: { nodes: { t: { use: 'artlux/threshold@1' }, x: { use: 'artlux/box@1' } }, wires: [{ from: 't.Below', to: 'x.Enabled' }] } } }]); assert.match(both, /NOT WIRED: this wire of yours/); assert.match(both, /NOW WITHOUT A PIN/); assert.deepEqual(d.now.root.wires, old); assert.equal(d.now.blocks.b!.graph.wires.length, 0);
});
test('own code with other inputs: only capitals are put right, and what the app takes off is said with the way back', async () => {
  const d = new Desk(empty()); await d.edit([n('a', 'lfo'), n('b', 'lfo')]);
  const write = (more: object, ...names: string[]) => d.ok('write_code', { ...more, space: '3D', why: 'x', inputs: names.map(name => ({ name, kind: 'number', value: 1 })), code: 'export default function make({ THREE, stage }) { return { layer() { const group = new THREE.Group(); return { group, update({ t, since, inputs, out }) {} }; } }; }' }); await write({ name: 'Art' }, 'Speed', 'Size'); const id = Object.keys(d.now.root.nodes).find(k => d.now.root.nodes[k]!.use === 'artlux/three@1')!, ins = () => pinsOfNode(d.now, 'root', id, libraryPins)!.in.map(x => x.name); assert.ok(ins().includes('Speed'), ins().join());
  await d.edit([w('a.Wave', `${id}.Speed`), w('b.Wave', `${id}.Size`)]); const t = await write({ node: id }, 'Tempo', 'size'); assert.ok(ins().includes('Tempo') && !ins().includes('Speed'));
  assert.match(t, /GONE WITH THEIR PIN[^]*this wire was taken off[^]*a\.Wave > art\.Speed\. [^]*Inputs there[^]*Tempo/); assert.deepEqual(d.now.root.wires.map(x => x.to[1]), ['size']); assert.deepEqual(deadWires(d.now), []); await d.edit([w('a.Wave', 'art.Tempo')]); assert.doesNotMatch(await write({ node: id }, 'tempo', 'Size'), /GONE WITH/); assert.deepEqual(d.now.root.wires.map(x => x.to[1]).sort(), ['Size', 'tempo']);
});
test('the door of a script lets a pin go whose wire was there before', async (c: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-readable-')); c.after(() => rmSync(dir, { recursive: true, force: true })); const at = join(dir, 'piece'); await newPiece(at, 'Piece'); const h = openFolder(at), screen = (name: string, cut: boolean) => ({ kind: 'screen', name, width: 1920, height: 1080, ...(cut && { pieces: [{ name: 'Door', part: [0, 0, 0.5, 1], cornerPin: { tl: [0.1, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } }] }) });
  const go = async (l: unknown[]) => { const r = await h.apply!(l as Edit[], 'x', await h.project()); assert.ok(r.ok, r.ok ? '' : r.reason); };
  await go([{ do: 'setOutput', id: 'wall', output: screen('Wall', true) }, { do: 'setOutput', id: 'side', output: screen('Side', false) }, { do: 'addNode', graph: 'root', id: 'v', node: { use: 'artlux/checkerboard-fx@1', at: [0, 0] } }, { do: 'addNode', graph: 'root', id: 's', node: { use: 'artlux/screen@1', at: [300, 0], set: { Output: 'wall' } } }, { do: 'connect', graph: 'root', from: ['v', 'Picture'], to: ['s', 'Door'] }]);
  await go([{ do: 'setSetting', graph: 'root', id: 's', name: 'Output', value: 'side' }]); assert.equal((await h.project()).root.wires.length, 1);
});
test('a page of 2000 nodes is cut in a moment, whatever its shape', () => {
  for (const [shape, from] of [['a tree', (i: number) => (i - 1) >> 3], ['a line', (i: number) => i - 1], ['one clock for all', () => 0]] as const) {
    const p = empty(); for (let i = 0; i < 2000; i++) p.root.nodes[`n${i}`] = { use: 'artlux/multiply@1', at: [(i % 20) * 300, Math.floor(i / 20) * 200] }; for (let i = 1; i < 2000; i++) p.root.wires.push({ from: [`n${from(i)}`, 'Result'], to: [`n${i}`, 'A'] });
    const times = [1, 2, 3].map(() => { const t = performance.now(); cuts(p, 'root'); return performance.now() - t; }), best = Math.min(...times); console.log(`2000 nodes, ${shape}: ${Math.round(best)} ms`); assert.ok(best < 400, `${shape}: ${best}`); // 80 ms on the PC of the author; a busy one gets room.
  }
});
