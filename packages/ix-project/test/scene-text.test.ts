// A scene as a language model writes it: what is forgiven, what is said, what hostile text cannot do, and the way back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryPins, LIBRARY, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Graph, GraphNode, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, askForScene, copyNodes, graphAt, isClip, nodeSize, pasteNodes, pinsOfNode, readScene, sceneSpot, writeSceneText } from '../src/index.ts';
import type { SceneRead } from '../src/index.ts';
import { over } from '../src/place.ts';
import { broken, ok, project } from './help.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const empty = (): Project => ({ format: 1, name: 'New', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const read = (v: unknown, here = {}): SceneRead => { const r = readScene(typeof v === 'string' ? v : JSON.stringify(v), here); assert.ok('clip' in r, 'reason' in r ? r.reason : ''); return r; };
const clean = (v: unknown, here = {}): SceneRead => { const r = read(v, here); assert.deepEqual(r.notes, []); return r; };
const reason = (v: unknown, here = {}): string => { const r = readScene(typeof v === 'string' ? v : JSON.stringify(v), here); assert.ok('reason' in r); return r.reason; };
const lines = (r: SceneRead) => r.clip.wires.map(w => `${w.from.join('.')} -> ${w.to.join('.')}`);
const put = (p: Project, r: SceneRead, path = 'root', offset: [number, number] = [0, 0]): Project => { const e = pasteNodes(p, path, r.clip, offset, libraryPins); assert.ok(Array.isArray(e)); const a = applyEdits(p, e, libraryPins); assert.ok(a.ok, a.ok ? '' : a.reason); return a.project; };
const BOX = { box: { use: 'box' }, view: { use: 'renderer-3d' } };
const skill = readFileSync(new URL('../../ix-code/skill/node-scenes-in-one-file.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), EXAMPLES = [...skill.matchAll(/```json\n([^]*?)```/g)].map(m => m[1]!);

test('every example of the skill is read whole, stands on free ground, and is one step of edits', () => {
  assert.ok(EXAMPLES.length >= 5);
  for (const text of EXAMPLES) {
    const r = clean(text), p = put(empty(), r); assert.equal(r.clip.wires.length, text.match(/->/g)!.length); assert.equal(p.root.wires.length, r.clip.wires.length);
    assert.ok(Object.values(r.clip.nodes).some(n => n.use === 'artlux/preview@1')); apart(p); assert.deepEqual(clean(`Here it is:\n\n\`\`\`json\n${text}\`\`\`\nYou see it move.`).clip, r.clip);
  }
});
function apart(p: Project, path = 'root'): void {
  const g = graphAt(p, path)!, b = Object.keys(g.nodes).map(id => ({ x: g.nodes[id]!.at[0], y: g.nodes[id]!.at[1], ...nodeSize(p, path, g, id) }));
  b.forEach((x, i) => b.slice(i + 1).forEach(y => assert.ok(!over(x, y))));
}

test('forgiven: what stands around the JSON, and how it is written', () => {
  const want = clean({ nodes: BOX, wires: ['box.Entity -> view.Scene'] }).clip;
  for (const t of [
    'Sure! { this is it }\n```\n{ "nodes": { "box": { "use": "box" }, "view": { "use": "renderer-3d" }, }, "wires": [ "box.Entity -> view.Scene", ] }\n```',
    '{ // a box\n nodes: { box: { use: \'box\' }, /* the picture */ view: { use: "renderer-3d" } }\n # wires\n wires: [ "box.Entity → view.Scene" ] }',
    '{ “nodes”: { “box”: { “use”: “box” } “view”: { “use”: “renderer-3d” } } “wires”: [ “box.Entity -> view.Scene” ] }',
    '{ "scene": { "nodes": { "box": "box", "view": "renderer-3d" }, "wires": "box.Entity -> view.Scene" } }',
  ]) assert.deepEqual(clean(t).clip, want, t);
  for (const w of [['box.Entity', 'view.Scene'], ['box', 'Entity', 'view', 'Scene'], { from: 'box.Entity', to: 'view.Scene' }, { from: ['box', 'Entity'], to: ['view', 'Scene'] }, { from: { node: 'box', pin: 'Entity' }, to: { node: 'view', pin: 'Scene' } }, { source: 'box', output: 'Entity', target: 'view', input: 'Scene' }, 'box.Entity => view.Scene', 'box.entity --> VIEW.scene', 'box -> view', 'view.Scene <- box.Entity', 'box.Output -> view.Scene', 'box/Entity -> view/Scene', 'view.Scene -> box.Entity'])
    assert.deepEqual(clean({ nodes: BOX, wires: [w] }).clip, want, JSON.stringify(w));
  assert.deepEqual(clean({ nodes: [{ id: 'box', type: 'Box' }, { id: 'view', use: 'Renderer 3D', in: { Scene: 'box.Entity' } }] }).clip, want);
  assert.deepEqual(lines(clean({ nodes: { ...BOX, look: { use: 'preview' } }, wires: ['box.Entity -> view.Scene -> look.Picture'] })), ['box.Entity -> view.Scene', 'view.Picture -> look.Picture']);
});
test('forgiven: names of nodes, when only one can be meant', () => {
  const use = (word: string, more = {}, wires: string[] = []) => clean({ nodes: { a: { use: word, ...more }, r3: { use: 'renderer-3d' }, r2: { use: 'renderer-2d' } }, wires }).clip.nodes.a!.use;
  for (const [word, id] of [['Box', 'box'], ['artlux/box@1', 'box'], ['LinearSpread', 'linear-spread'], ['linear_spread', 'linear-spread'], ['Renderer [3D]', 'renderer-3d'], ['Text (2D)', 'text-2d'], ['noise', 'noise-fx'], ['PBRMaterial', 'pbr-material'], ['*', 'multiply'], ['Map (Range)', 'map-range'], ['ColorMaterial', 'colour-material']] as const) assert.equal(use(word), `artlux/${id}@1`, word);
  // The pins say which of two is meant, also when the word is the id of another node.
  assert.equal(use('text', {}, ['a.Layer -> r2.Layers']), 'artlux/text-2d@1'); assert.equal(use('Text', {}, ['a.Entity -> r3.Scene']), 'artlux/text-3d@1'); assert.equal(use('group', {}, ['a.Entity -> r3.Scene']), 'artlux/group-3d@1');
  assert.equal(clean({ nodes: { f: { use: 'fill', in: { Colour: 'red' } }, c: { use: 'circle' } }, wires: ['f.Paint -> c.Paint'] }).clip.nodes.f!.use, 'artlux/fill-paint@1');
  assert.match(read({ nodes: { a: { use: 'text' }, ...BOX } }).notes.join(), /"text" can mean text-[23]d or text-[23]d\. Say which one/);
});
test('forgiven: values', () => {
  const n = (use: string, more: object) => clean({ nodes: { a: { use, ...more } } }).clip.nodes.a!, v = (use: string, key: string, x: unknown) => (n(use, { in: { [key]: x } }).in![Object.keys(n(use, { in: { [key]: x } }).in!)[0]!] as { value: unknown }).value;
  const orange = { r: 1, g: 136 / 255, b: 0 };
  for (const c of ['#ff8800', '#F80', 'rgb(255, 136, 0)', { r: 255, g: 136, b: 0 }, [255, 136, 0], orange, { value: '#ff8800' }]) assert.deepEqual(v('fill-paint', 'Colour', c), orange, JSON.stringify(c));
  assert.deepEqual(v('fill-paint', 'Color', ['#ff0000', 'blue']), [{ r: 1, g: 0, b: 0 }, { r: 0, g: 0, b: 1 }]); assert.deepEqual(v('fill-paint', 'colour', 'white'), { r: 1, g: 1, b: 1 });
  assert.deepEqual(v('circle', 'At', [10, -20]), { x: 10, y: -20 }); assert.deepEqual(v('circle', 'At', [[0, 1], { x: 2, y: 3 }]), [{ x: 0, y: 1 }, { x: 2, y: 3 }]); assert.deepEqual(v('polygon', 'Points', [[0, 0], [5, 5]]), [{ x: 0, y: 0 }, { x: 5, y: 5 }]);
  assert.equal(v('box', 'SizeX', '150'), 150); assert.deepEqual(v('box', 'size x', { value: [1, 2] }), [1, 2]); assert.equal(v('plane', 'Facing', 'front'), 'Front'); assert.equal(v('polygon', 'Closed', 'no'), false); assert.equal(v('text-3d', 'Text', 2027), '2027'); assert.equal(v('text-2d', 'Text', 'one\ntwo'), 'one\ntwo');
  // Settings and inputs may stand in one place, or beside `use`.
  assert.deepEqual(n('text-2d', { in: { Text: 'Hi', bold: true } }), { use: 'artlux/text-2d@1', at: [0, 0], set: { Bold: true }, in: { Text: { value: 'Hi' } } }); assert.deepEqual(n('timeline', { Length: 5000, set: { Loop: true } }).set, { Sound: true, Loop: true, Length: 5000 }); assert.deepEqual(n('box', { set: { 'Size X': 5 } }).in, { 'Size X': { value: 5 } });
  // Pins as JSON, not as a text with JSON in it, and those that stand in the code.
  const pins = { inputs: [{ name: 'Size', kind: 'number', value: 2 }], outputs: [], events: [] }, code = `/* pins\n${JSON.stringify(pins)}\n*/\nexport default 1`;
  for (const set of [{ Pins: pins }, { Pins: JSON.stringify(pins) }, { Code: code }]) assert.deepEqual(lines(clean({ nodes: { l: { use: 'lfo' }, t: { use: 'three', in: { ...set } } }, wires: ['l.Wave -> t.Size'] })), ['l.Wave -> t.Size'], JSON.stringify(set));
});
test('said: a node, a pin, a value or a wire that cannot be there; the rest is made', () => {
  const says = (v: object, re: RegExp, nodes = 2) => { const r = read(v); assert.match(r.notes.join('\n'), re); assert.equal(r.notes.length, 1, r.notes.join('\n')); assert.equal(Object.keys(r.clip.nodes).length, nodes); put(empty(), r); };
  says({ nodes: { ...BOX, a: { use: 'cube' } }, wires: ['a.Entity -> view.Scene'] }, /^"a" is left out, with its wires: there is no node "cube"\. Near to it: box/);
  says({ nodes: { ...BOX, a: { use: 'sfere' } } }, /Near to it: sphere/); says({ nodes: { ...BOX, a: {} } }, /does not say which node/); says({ nodes: { ...BOX, a: { use: 'dial' } } }, /page of a puck only/); says({ nodes: { ...BOX, a: { use: 'automata' } } }, /needs its states/); says({ nodes: { ...BOX, a: { use: 'block:x' } } }, /there is no block "x"/);
  says({ nodes: { box: { use: 'box', in: { Position: 5 } }, view: BOX.view } }, /^"box" \(box\) has no input "Position"\. It has: Transform, Size X/);
  says({ nodes: { box: { use: 'box', in: { 'Size X': 'large' } }, view: BOX.view } }, /"Size X" of "box" needs a number, or a list of them: .*large/); says({ nodes: { box: { use: 'plane', in: { Facing: 'Left' } }, view: BOX.view } }, /needs one of Up, Front/); says({ nodes: { box: { use: 'box', in: { Material: 'gold' } }, view: BOX.view } }, /is a material: it takes a wire/);
  says({ nodes: BOX, wires: ['box.Entity -> sky.Scene'] }, /there is no node "sky"/); says({ nodes: BOX, wires: ['box.Colour -> view.Scene'] }, /"box" \(box\) has no output "Colour"\. It has: Entity\./); says({ nodes: BOX, wires: ['box.Entity -> view.Light'] }, /has no input "Light"\. It has: Scene, Camera/); says({ nodes: BOX, wires: ['box Entity'] }, /cannot be read: write it as/);
  says({ nodes: { box: { use: 'box' }, look: { use: 'preview' } }, wires: ['box.Entity -> look.Picture'] }, /"Entity" gives an entity, and "Picture" takes a picture\. A Renderer between them/);
  says({ nodes: { a: { use: 'camera' }, b: { use: 'camera' }, view: BOX.view }, wires: ['a.Camera -> view.Camera', 'b.Camera -> view.Camera'] }, /takes one wire, and "a\.Camera -> view\.Camera" is there already/, 3);
  says({ nodes: { s: { use: 'screen', in: { Output: 'Big wall' } }, view: BOX.view }, wires: ['view.Picture -> s.Picture'] }, /there is no output "Big wall" here\. Choose one/);
  assert.match(read('{ "nodes": { "a": { "use": "box" }, "a": { "use": "sphere" } } }').notes.join(), /"a" is written twice/); assert.match(read('{"nodes":{"a":{"use":"box"}}} and {"nodes":{"b":{"use":"box"}}}').notes.join(), /2 scenes/);
});
test('said: why nothing can be made', () => {
  assert.match(reason('Hello'), /no scene/); assert.match(reason('{"nodes": {}}'), /no nodes/); assert.match(reason('{"nodes": {"a": {"use": "wizard"}}}'), /Nothing of this scene.*"wizard"/);
  assert.match(reason(EXAMPLES[0]!.slice(0, 400)), /stops in the middle/); assert.match(reason('{\n"nodes": { "a": ] } }'), /line 2/); assert.match(reason(skill), /what the assistant must read/);
});
test('hostile text ends quickly, and no key of it becomes more than a name', () => {
  const start = cpu();
  for (const t of ['{'.repeat(200_000), '{"nodes":'.repeat(50_000), `{"nodes":${'['.repeat(100_000)}`, '{"nodes":{"a":"'.repeat(20_000), '"'.repeat(100_000), 'x'.repeat(3_000_000), `{"nodes":{${Array.from({ length: 5000 }, (_, i) => `"a${i}":"box"`).join()}}}`]) assert.ok(reason(t));
  const wild = read({ nodes: { ...BOX, 'constructor': { use: 'box' }, 'toString': 'box', 'a b.c': 'box', '7': { use: 'box', in: { 'Size X': 1 } } }, wires: ['a b.c.Entity -> view.Scene', '7.Entity -> view.Scene', ...Array.from({ length: 3000 }, (_, i) => `x${i}.A -> y.B`)] }); assert.deepEqual(Object.keys(wild.clip.nodes).sort(), ['a_b_c', 'box', 'n_7', 'view']); assert.match(wild.notes.join(), /"constructor" cannot be used as a name/); assert.equal(wild.clip.wires.length, 2); assert.ok(wild.notes.length <= 21); put(empty(), wild);
  const proto = read('{ "nodes": { "__proto__": { "use": "box", "polluted": 1 }, "a": { "use": "box", "in": { "__proto__": 5, "Size X": 1e999 } } }, "__proto__": { "polluted": 1 } }'); assert.deepEqual(Object.keys(proto.clip.nodes), ['a']); assert.equal(({} as { polluted?: number }).polluted, undefined); assert.match(proto.notes.join(), /cannot be used as a name.*"Size X" of "a" needs a number/); assert.equal((clean('{nodes: {a: {use: plane, Facing: Front}}}').clip.nodes.a!.in!.Facing as { value: unknown }).value, 'Front');
  // A note is one line, and short: nothing in a name can look like the app speaking.
  for (const s of read({ nodes: { ...BOX, [`x\n\u202e${'y'.repeat(500)}`]: { use: `wizard\n${'z'.repeat(9000)}` } } }).notes) { assert.doesNotMatch(s, /[\n\u202e]/); assert.ok(s.length < 400, String(s.length)); }
  const many = clean({ nodes: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`n${i}`, { use: 'add' }])), wires: Array.from({ length: 999 }, (_, i) => `n${i}.Result -> n${i + 1}.A`) }); assert.equal(many.clip.wires.length, 999);
  const ms = cpu() - start; console.log(`hostile and large texts: ${ms.toFixed(0)} ms`); assert.ok(ms < 20_000, `${ms} ms`);
  for (const v of [undefined, null, 5, {}]) assert.ok('reason' in readScene(v as never));
});

test('the order of the wires stays the order behind and in front', () => {
  const names = ['sky', 'sun', 'hill', 'tree', 'word'], r = clean({ nodes: { ...Object.fromEntries(names.map((n, i) => [n, { use: 'circle', in: { Radius: i } }]).reverse()), grow: { use: 'lfo' }, all: { use: 'group-2d' }, sheet: { use: 'renderer-2d' } }, wires: ['grow.Wave -> sky.Radius', ...names.map(n => `${n}.Layer -> all.Layers`), 'all.Layer -> sheet.Layers', 'word.Layer -> sheet.Layers'] });
  const order = (g: Graph, to: [string, string]) => wiresInto(g, to, () => []).map(x => x[0]); assert.deepEqual(order(r.clip, ['all', 'Layers']), names); assert.deepEqual(order(r.clip, ['sheet', 'Layers']), ['all', 'word']); apart(put(empty(), r));
  // Two sheets that want the opposite: one of them cannot have it, and it is said.
  assert.match(read({ nodes: { a: 'circle', b: 'circle', s: 'renderer-2d', t: 'renderer-2d' }, wires: ['a.Layer -> s.Layers', 'b.Layer -> s.Layers', 'b.Layer -> t.Layers', 'a.Layer -> t.Layers'] }).notes.join(), /not quite as written/);
});
test('it is laid on free ground', () => {
  const p = project(), r = clean(EXAMPLES[1]!, { project: p });
  for (const near of [undefined, [0, 0], [300, 77]] as const) { const o = sceneSpot(p, 'root', r.clip, near && [...near]), q = put(p, r, 'root', o); for (const [id, n] of Object.entries(p.root.nodes)) assert.deepEqual(q.root.nodes[id], n); const news = Object.keys(q.root.nodes).filter(id => !Object.hasOwn(p.root.nodes, id)), box = (id: string) => ({ x: q.root.nodes[id]!.at[0], y: q.root.nodes[id]!.at[1], ...nodeSize(q, 'root', q.root, id) }); for (const a of news) for (const b of Object.keys(p.root.nodes)) assert.ok(!over(box(a), box(b)), `${a} on ${b}`); }
});
test('a clip of the canvas is told apart, and is pasted as before', () => {
  const p = project(), clip = JSON.parse(JSON.stringify(copyNodes(p, 'root', Object.keys(p.root.nodes)))); assert.ok(isClip(clip));
  for (const t of EXAMPLES) assert.ok(!isClip(JSON.parse(t))); for (const v of [null, 5, [], {}, { nodes: {}, wires: [] }, { nodes: { a: { use: 'x' } }, wires: [] }]) assert.ok(!isClip(v));
});

/** The same graph: nodes, values, wires, and the order in which wires arrive. Places and what is broken are not in a scene. */
function graph(p: Project, path: string, ids?: string[]): unknown {
  const g = graphAt(p, path)!, take = (id: string) => (!ids || ids.includes(id)) && !['in', 'out'].includes(g.nodes[id]!.use) && pinsOfNode(p, path, id, libraryPins) !== null, own = (id: string) => pinsOfNode(p, path, id, libraryPins)!;
  const nodes = Object.fromEntries(Object.keys(g.nodes).filter(take).sort().map(id => { const { at: _, ...n } = g.nodes[id]!, keep = (o: object | undefined, l: { name: string }[] | undefined, none: (v: any) => boolean) => { const e = Object.entries(o ?? {}).filter(([k, v]) => l?.some(x => x.name === k) && !none(v)).sort(([a], [b]) => (a < b ? -1 : 1)); return e.length ? Object.fromEntries(e) : undefined; }; const r: Record<string, unknown> = { ...n, set: keep(n.set, own(id).set, v => v === null), in: keep(n.in, own(id).in, v => 'value' in v && v.value === null) }; for (const k of Object.keys(r)) if (r[k] === undefined || r[k] === '') delete r[k]; return [id, r]; }));
  const wires = Object.keys(nodes).flatMap(id => own(id).in.map(x => [`${id}.${x.name}`, wiresInto(g, [id, x.name], n => own(n)?.out.map(o => o.name) ?? []).filter(f => take(f[0]) && own(f[0]).out.some(o => o.name === f[1]))] as const)).filter(x => x[1].length);
  return { nodes, wires };
}
function round(p: Project, path: string): void {
  const text = writeSceneText(p, path), g = graphAt(p, path)!, was = graph(p, path);
  // A silent Timeline of an old project says so in the text, for a new one has sound.
  for (const n of Object.values((was as { nodes: Record<string, GraphNode> }).nodes)) if (n.use === 'artlux/timeline@1' && n.set?.Sound === undefined) n.set = { ...n.set, Sound: false };
  if (!Object.keys((was as { nodes: object }).nodes).length) return;
  // Into the same project with this page empty: blocks, channels and outputs are those it had.
  const rest = Object.fromEntries(Object.entries(g.nodes).filter(([, n]) => n.use === 'in' || n.use === 'out')), bare: Project = JSON.parse(JSON.stringify(p)); graphAt(bare, path)!.nodes = rest as Record<string, GraphNode>; graphAt(bare, path)!.wires = [];
  const r = read(text, { project: bare, path }); assert.deepEqual(graph(put(bare, r, path), path), was, text); const rows = (t: string) => t.split('\n').map(l => l.replace(/,$/, '')).sort(); assert.deepEqual(rows(writeSceneText(put(bare, r, path), path)), rows(text));
}
test('written and read again it is the same graph: the fixture, each part of it, and the examples', () => {
  const p = autumn(); for (const path of ['root', ...Object.keys(p.blocks).map(b => `block:${b}`), ...Object.keys(p.pucks).map(b => `puck:${b}`)]) round(p, path);
  for (const t of EXAMPLES) { const q = put(empty(), clean(t)); round(q, 'root'); assert.deepEqual(clean(writeSceneText(q, 'root')).notes, []); }
});
test('and with values that look like something else', () => {
  const add = (id: string, use: string, more: object): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...more } } as Edit), is = (v: unknown) => ({ value: v });
  let p = ok(empty(), add('lfo', 'lfo', { name: 'My "wave" -> {x}' }), add('t', 'text-2d', { in: { Text: is('lfo.Wave'), Size: is([1, 2.5]) }, set: { Font: 'assets/a.ttf', Bold: true } }), add('t2', 'text-2d', { in: { Text: is(['lfo', 'Wave']) } }), add('t3', 'text-3d', { in: { Text: is('// "no" comment\n{ ```') } }), add('c', 'cons', { in: { Input: is(['#ff0000', 'x', 3]) } }), add('f', 'fill-paint', { in: { Colour: is([{ r: 0.123, g: 0.5, b: 2 }, { r: 1, g: 0, b: 0 }]) } }), add('n', 'note', { set: { Text: 'Hello. World\n\nTwo', Width: 300 } }), add('p', 'polygon', { in: { Points: is([{ x: 1, y: 2 }, { x: 3, y: 4 }, [5, 6]]) } }), add('g', 'get-slice', { set: { Kind: 'Text' }, in: { List: is(['a']) } }),
    add('sh', 'shader', { set: { Width: 640, Code: 'uniform float Width; // 1, 0 to 5\nuniform float Glow_Size; // 2\nvoid main() {}' }, in: { Width: is(3), 'Glow Size': is(4) } }), add('js', 'three', { set: { Code: 'x', Pins: '{"inputs":[{"name":"A -> B","kind":"number"},{"name":"out","kind":"text","value":"x"}],"outputs":[{"name":" odd ","kind":"number"}]}' }, in: { out: is('42') } }));
  p = ok(p, { do: 'connect', graph: 'root', from: ['lfo', 'Wave'], to: ['js', 'A -> B'] } as Edit, { do: 'connect', graph: 'root', from: ['js', ' odd '], to: ['c', 'Input'] } as Edit); round(p, 'root');
  // Chosen nodes only, and a broken file does not stop it.
  assert.deepEqual(Object.keys(clean(writeSceneText(p, 'root', ['lfo', 'js'])).clip.nodes).sort(), ['js', 'lfo']); assert.equal(clean(writeSceneText(p, 'root', ['lfo', 'js'])).clip.wires.length, 1);
  const b = broken(q => { q.root.nodes.x = { use: 'artlux/box@9', at: [0, 0] }; q.root.nodes.y = { use: 'artlux/box@1', at: [0, 0], set: { Old: 1 }, in: { Gone: { value: 1 }, 'Size X': { value: 'a' } } }; q.root.wires.push({ from: ['x', 'Entity'], to: ['y', 'Transform'] }); }); assert.match(writeSceneText(b, 'root', ['x', 'y']), /"y": \{ "use": "box" \}/);
});
test('what is copied for an assistant: the rules, the nodes, what is wrong, the wish; and it is not taken for an answer', () => {
  const p = put(empty(), clean(EXAMPLES[0]!)), t = askForScene(skill, p, 'root', undefined, ['"box" has\nno colour']); assert.ok(t.startsWith('---\nname: node-scenes')); assert.match(t, /# My nodes\n\n```json\n\{ "scene": "New"[^]*# What is wrong now\n\n- "box" has no colour\n\n# What I want:\n\n$/); assert.match(reason(t), /what the assistant must read/);
  assert.doesNotMatch(askForScene(skill, empty(), 'root', undefined, []), /# My nodes|# What is wrong/); assert.match(askForScene(skill, p, 'root', ['box'], []), /# The nodes I have chosen\n\n```json\n[^]*"box": \{ "use": "box"[^\n]*\n  \},\n  "wires": \[\]/);
});
test('each node of the library can be written by its short word, with every value it starts with', () => {
  for (const [use, l] of Object.entries(LIBRARY)) {
    if (l.place) continue;
    const all = pins(use), ins = all.in.filter(p => p.value !== undefined && p.value !== null && p.kind !== 'picture' && !(Array.isArray(p.value) && !p.value.length)), p = ok(empty(), { do: 'addNode', graph: 'root', id: 'a', node: { use, at: [0, 0], in: Object.fromEntries(ins.map(x => [x.name, { value: x.value! }])), set: Object.fromEntries((all.set ?? []).filter(s => s.value !== null && s.value !== undefined).map(s => [s.name, s.value!])) } });
    const r = clean(writeSceneText(p, 'root')); assert.equal(r.clip.nodes.a!.use, use); assert.deepEqual(r.clip.nodes.a!.in ?? {}, p.root.nodes.a!.in, use); assert.deepEqual(r.clip.nodes.a!.set ?? {}, p.root.nodes.a!.set, use);
  }
});
test('a whole name goes before one that is only nearly the same: Colour and Colours of one node', () => {
  const r = clean(JSON.stringify({ nodes: { a: { use: 'tracking-picture', in: { Colour: '#ff0000' }, set: { Colours: 'One for all' } }, b: { use: 'tracking-picture', Colours: 'One for all', Colour: '#ff0000' } } }));
  for (const n of Object.values(r.clip.nodes)) { assert.equal(n.set?.Colours, 'One for all'); assert.ok(n.in?.Colour); }
});
const pins = (use: string) => libraryPins(use, {})!;
test('a new Renderer takes the size of its screen; one that is there keeps its own, also as a text', () => {
  const set = (view: object) => { const r = readScene(JSON.stringify({ nodes: { view: { use: 'renderer-2d', ...view } } })); assert.ok(!('reason' in r)); return Object.values(r.clip.nodes)[0]!.set; };
  assert.deepEqual(set({}), { Size: 'As the screen' }); assert.deepEqual(set({ in: { Width: 600 } }), { Width: 600 }); assert.deepEqual(set({ set: { Size: 'Own' } }), { Size: 'Own' });
  const old = { format: 1, name: 'p', root: { nodes: { view: { use: 'artlux/renderer-2d@1', at: [0, 0] as [number, number] } }, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }, r = readScene(writeSceneText(old, 'root'));
  assert.ok(!('reason' in r)); assert.deepEqual(Object.values(r.clip.nodes)[0]!.set, { Size: 'Own' });
});
