// A beginning and an end that the tools make: what they add, what they leave alone, and that a visit really comes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { rehearseDrawn } from '../src/drawn.ts';
import { createTools } from '../src/index.ts';
import { onePuck, rehearse } from '../src/rehearse.ts';
import { invites, languageOf, makeRest, missing } from '../src/rest.ts';
import { Desk, empty, freeze } from './help.ts';

const made = async (edits: unknown[]) => { const d = new Desk(empty()); await d.edit(edits); return d; };
const wall = (text: unknown = 'The sea') => [{ do: 'addNode', id: 't', use: 'artlux/text-2d@1', in: { Text: text } }, { do: 'addNode', id: 's', use: 'artlux/renderer-2d@1' }, { do: 'addNode', id: 'w', use: 'artlux/screen@1' }, { do: 'connect', from: 't.Layer', to: 's.Layers' }, { do: 'connect', from: 's.Picture', to: 'w.Picture' }];
const story = [...wall(), { do: 'makePuck', name: 'Menu', things: [{ use: 'button', name: 'Go' }, { use: 'dial', name: 'Light', channel: 'light', min: 0, max: 10, start: 5 }] }, { do: 'setInput', id: 't', name: 'Size', input: { channel: 'light' } },
  { do: 'addNode', graph: 'root', id: 'plot', node: { use: 'automata', name: 'Plot', machine: { first: 'start', states: { start: { name: 'Start' }, one: { name: 'One' }, two: { name: 'Two' } }, arrows: [{ id: 'a', from: 'start', to: 'one', when: { word: 'go' } }, { id: 'b', from: 'one', to: 'two', when: { after: 3000 } }] } } }, { do: 'connect', from: 'menu.Go', to: 'plot.go' }];
const wish = 'The puck opens a menu and the light changes when one turns it, for two people';

test('one edit: the words, the way home from every state that a visitor can leave it in, and the dial at its start', async () => {
  const d = await made(story), before = await rehearse(d.now, { wish, maxMs: 20_000, now: () => performance.now() }); assert.ok(before.hints.concat(before.faults).some(t => /next visitor still meets/.test(t)));
  await d.edit([{ do: 'makeRest', text: 'Put a puck on the table' }]); const p = d.now, a = p.root.nodes.plot!.machine!.arrows; assert.deepEqual(a.filter(x => x.to === 'start').map(x => x.from).sort(), ['one', 'two']);
  assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error'), []); const words = Object.values(p.root.nodes).find(n => n.name === 'Invitation')!; assert.deepEqual(words.in!.Enabled, { channel: 'resting' }); assert.equal(words.use, 'artlux/text-3d@1');
  const f = await rehearse(p, { wish, maxMs: 20_000, now: () => performance.now() }); assert.ok(!f.hints.concat(f.faults).some(t => /next visitor still meets|always "Put/.test(t)), f.hints.concat(f.faults).join('\n')); assert.ok(f.tried.some(t => /as at the start/.test(t)));
  // The words go when somebody comes, also in the first minute, and come back.
  const t = await d.ok('simulate', { script: [{ wait: 1 }, { place: 1 }, { wait: 1 }, { lift: 1 }, { wait: 62 }] }); assert.match(t, /In use[^]*At rest/);
  assert.match(await d.ok('edit', { rev: await d.rev(), why: 'again', edits: [{ do: 'makeRest', text: 'Put a puck on the table' }] }), /has a beginning and an end already|change nothing/);
});
test('what the author made stays: their invitation, their idle, their way home; and a piece that nobody touches gets nothing', async () => {
  const d = await made(story.map((e, i) => (i ? e : { ...e, in: { Text: 'Touch the button\nto begin' } }))), r = makeRest(d.now, { text: 'Put a puck on the table' })!; assert.equal(r.text, null); assert.ok(!r.edits.some(e => /invitation/.test(e.id ?? '')));
  for (const name of ['Several people do one thing together', 'Everybody answers a question']) { const p = (await made([{ do: 'addRecipe', name }])).now, m = missing(p, wish, onePuck); assert.equal(invites(p), true, name); const next = applyEdits(p, [], libraryPins); assert.ok(next.ok); assert.ok(!m.edits.some(e => e.text), name); }
  assert.equal(makeRest((await made(wall())).now, { text: 'Look' }), null); assert.deepEqual(missing((await made(wall())).now, wish, onePuck).edits, []);
});
test('a state of rest that Idle leads to is a rest, though it is not the first one', async () => {
  const d = await made([...story, { do: 'addRecipe', name: 'Back to rest when nobody is there' }]), r = makeRest(d.now, {})!; assert.ok(!r.edits.some(e => e.do === 'addArrow' && e.arrow.from === 'rest'), JSON.stringify(r.edits.filter(e => e.do === 'addArrow')));
});
test('the wish decides: its language, no words, nothing goes back, one puck', async () => {
  const p = (await made(story)).now, e = (w: string) => missing(p, w, onePuck);
  assert.equal(e('Der Puck öffnet ein Menü und das Licht ändert sich').edits[0]!.text, 'Stell einen Puck auf den Tisch'); assert.equal(e('Le palet ouvre un menu et la lumière change').edits[0]!.text, 'Pose un palet sur la table');
  assert.equal(languageOf('Кнопка меняет свет'), null); const other = e('Кнопка меняет свет'); assert.equal(other.asks, true); assert.equal(other.edits[0]!.text, undefined);
  assert.equal(e(`${wish}, without any words`).edits[0]!.text, undefined); assert.equal(e(`${wish}. It stays as it is for the whole day`).edits[0]!.back, false);
  assert.deepEqual(e(`${wish}, without words. It never goes back`).edits, []);
  // Its buttons lead a story: a second pair of hands would answer for the first. A dial alone is for both.
  const alone = (s: typeof story) => s.map(x => ('things' in x ? { ...x, puck: 1 } : x)); assert.ok(!missing((await made(alone(story))).now, wish, onePuck).edits.some(x => x.do === 'setPuck'));
  const one = (await made(alone(story.slice(0, 7)))).now; assert.ok(missing(one, wish, onePuck).edits.some(x => x.do === 'setPuck' && x.puck === null)); assert.ok(!missing(one, 'The puck opens a menu and the light changes', onePuck).edits.some(x => x.do === 'setPuck'));
});
test('own code with an input Rest is told; the words are found in code as well', async () => {
  const code = (more: string) => `/* pins\n{ "space": "2D", "inputs": [ { "name": "Rest", "kind": "switch", "value": false } ], "outputs": [], "events": [] }\n*/\nexport default function make({ stage }) { return { layer() { const paper = stage.paper(); return { group: paper.mesh, tap() {}, update({ inputs }) { ${more} } }; } }; }`;
  const p = empty(); p.room.outputs.wall = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }; p.root.nodes = { draw: { use: 'artlux/three@1', at: [0, 0], set: { Space: '2D', Pins: '{"inputs":[{"name":"Rest","kind":"switch"}],"outputs":[],"events":[]}', Code: code('') } }, w: { use: 'artlux/screen@1', at: [300, 0], set: { Output: 'wall' } } }; p.root.wires = [{ from: ['draw', 'Picture'], to: ['w', 'Picture'] }];
  const d = new Desk(p); assert.equal(LIBRARY['artlux/three@1']!.name, 'ThreeJS'); await d.edit([{ do: 'makeRest', text: 'Touch the picture' }]); assert.deepEqual(d.now.root.nodes.draw!.in!.Rest, { channel: 'resting' }); assert.ok(Object.values(d.now.root.nodes).some(n => n.use === 'artlux/blend-fx@1')); assert.equal(d.now.root.wires.filter(w => w.to[0] === 'w').length, 1);
  const q = structuredClone(p); q.root.nodes.draw!.set!.Code = code("paper.ctx.fillText('Tap a star', 9, 9);"); assert.equal(invites(q), true);
});
test('the chat finishes a new piece once, as part of its proposal, and never one that was there', async () => {
  const chat = (p: Project) => { let made: Project | null = null, n = 0; const tools = createTools({ project: () => p, adds: () => 'talk', decided: () => 'waiting', propose: (e, _w, on) => { const r = applyEdits(on, e, libraryPins); if (!r.ok) return r; made = r.project; return { ok: true, id: `p${++n}` }; } }); return { tools, made: () => made }; };
  const a = chat(freeze(empty())); assert.equal(await a.tools.finish!(wish), null); assert.equal((await a.tools.call('edit', { edits: story })).isError, false);
  assert.match((await a.tools.finish!(wish))!, /"Put a puck on the table" is seen while nobody is there/); assert.ok(a.made()!.channels.resting); assert.ok(a.made()!.root.nodes.plot, 'and the piece is still in it'); assert.equal(await a.tools.finish!(wish), null);
  const old = chat((await made(wall())).now); await old.tools.call('edit', { edits: story.slice(5) }); assert.equal(await old.tools.finish!(wish), null); assert.equal(old.made()!.channels.resting, undefined);
});
test('the words hide nothing and answer nothing: a stone under them is no fault, a deaf one stays deaf', async () => {
  const p = (await made([{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 800 } }, { do: 'addNode', id: 'stone', use: 'artlux/box@1' }, { do: 'addNode', id: 'table', use: 'artlux/table@1' }, { do: 'connect', from: 'stone.Entity', to: 'table.3D Scene' }])).now;
  const stone = { key: 's', node: 'root/stone', name: 'stone', touch: true, x: 800, y: 700, w: 100, h: 100, high: 50, seen: 0.2, by: 'i', tap: { x: 800, y: 660 }, pose: '0' }, words = { ...stone, key: 'i', node: 'root/invitation-plate', name: 'plane', touch: false, seen: 1, by: undefined, tap: null };
  const f = await rehearseDrawn(p, (async (v: { script: { look?: true; tap?: unknown }[] }) => { let there = true, n = 0; const listed: unknown[] = []; for (const m of v.script) { if (m.tap) { there = false; n++; } if (m.look) listed.push({ t: listed.length, things: there ? [stone, words] : [{ ...stone, seen: 1, by: undefined }], cut: false, taken: n, said: [] }); } return { says: [], listed, problems: [] }; }) as never, { wish: 'when I tap the stone it jumps' });
  assert.equal(f.faults.length, 1, f.faults.join('\n')); assert.match(f.faults[0]!, /none of them answers/); assert.ok(!f.hints.some(t => /out of sight/.test(t)));
});
test('the words are whole at the edge of the table, and beside the words that a wall has already', async () => {
  for (const [widthMm, heightMm] of [[1660, 930], [900, 500]] as const) {
    const p = (await made([{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm, heightMm } }, { do: 'addNode', id: 'stone', use: 'artlux/box@1' }, { do: 'addNode', id: 'table', use: 'artlux/table@1' }, { do: 'connect', from: 'stone.Entity', to: 'table.3D Scene' }, { do: 'makePuck', name: 'Menu', things: [{ use: 'button', name: 'Go' }] }])).now;
    const e = makeRest(p, { text: 'Put a puck on the table' })!.edits, of = (id: string) => e.find(x => x.id === id)!.node.in, y = of('invitation-plate-place').At.value.y as number, eye = heightMm / 2 / Math.tan(Math.PI / 24), near = 1 / (1 - 300 / eye), foot = heightMm / 2 + (y - heightMm / 2 + of('invitation-plate').Height.value / 2) * near;
    assert.ok(foot < heightMm && foot > heightMm * 0.9, `${foot} of ${heightMm}`);
  }
  const at = async (y: number) => { const p = structuredClone((await made(story.map((e, i) => (i ? e : { ...e, in: { Text: 'A gentle wind', At: { x: 0, y } } })))).now); p.root.wires = p.root.wires.filter(w => p.root.nodes[w.to[0]]!.use !== 'artlux/table@1'); return makeRest(p, { text: 'Put a puck on the table' })!.edits.find(x => x.id === 'invitation')!.node.in.At.value.y; };
  assert.equal(await at(400), -440); assert.equal(await at(0), 440);
});
