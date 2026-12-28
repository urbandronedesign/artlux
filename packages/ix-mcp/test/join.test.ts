// makeScene and bringProject, as a model writes them, on real folders.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { FORMAT } from '@artlux/ix-contracts';
import type { GraphNode, Project } from '@artlux/ix-contracts';
import { openProject, saveProject } from '@artlux/ix-project';
import { openFolder } from '../bin/folder.ts';
import { createTools } from '../src/index.ts';
import { Desk } from './help.ts';

const n = (use: string, x = 0, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, 0], ...more });
const CODE = "export function setup({ scene }) { scene.add(new THREE.Object3D()); }\nexport function frame() {}\n";
const piece = (name: string, code?: string): Project => ({ format: FORMAT, name, blocks: {}, pucks: { menu: { format: 1, id: 'menu', name: 'Menu', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { ring: n('artlux/button-ring@1', 0, { set: { Items: 'A\nB', Channel: 'topic' } }), page: n('artlux/puck-page@1', 200), out: n('out', 400) }, wires: [{ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } },
  channels: { topic: { name: 'topic', kind: 'text', start: '', of: 'puck', write: 'all' } }, room: { format: FORMAT, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } },
  root: { nodes: { film: n('artlux/image-file@1', 0, { set: { File: 'assets/film.png' } }), both: n('artlux/image-file@1', 0, { set: { File: 'assets/both.png' } }), ...(code && { model: n('artlux/three@1', 0, { set: { Code: code } }) }), menu: n('puck:menu', 0, { puck: 1 }), wall: n('artlux/screen@1', 900, { set: { Output: 'wall' } }), table: n('artlux/table@1', 900, { set: { Output: 'table' } }) },
    wires: [{ from: ['film', 'Picture'], to: ['wall', 'Picture'] }, { from: ['both', 'Picture'], to: ['table', 'Background'] }, { from: ['menu', 'Puck UI'], to: ['table', 'Puck UI'] }] } });
function folders(t: TestContext) {
  const up = mkdtempSync(join(tmpdir(), 'ix-join-')); t.after(() => rmSync(up, { recursive: true, force: true }));
  const put = (name: string, p: Project, files: Record<string, string>) => { for (const d of ['blocks', 'pucks', 'assets']) mkdirSync(join(up, name, d), { recursive: true }); for (const [f, s] of Object.entries(saveProject(p))) writeFileSync(join(up, name, f), s); for (const [f, s] of Object.entries(files)) writeFileSync(join(up, name, 'assets', f), s); };
  put('house', piece('House'), { 'film.png': 'house', 'both.png': 'same' }); put('room', piece('Room', CODE), { 'film.png': 'room', 'both.png': 'same' });
  const tools = createTools(openFolder(join(up, 'house'))), rev = async () => /, rev (\w+)\./.exec((await tools.call('look', { at: ['room'] })).text)![1]!, edit = async (edits: unknown[]) => tools.call('edit', { rev: await rev(), why: 'scenes', edits });
  return { up, tools, rev, edit, all: (d: string) => (readdirSync(join(up, d), { recursive: true }) as string[]).filter(f => /\.\w+$/.test(f)).sort().map(f => `${f}=${readFileSync(join(up, d, f), 'utf8')}`) };
}
test('another project comes in from its folder: files, names, code, and all of it back in one step', async t => {
  const { up, tools, edit, all } = folders(t), house = all('house'), room = all('room');
  const early = await edit([{ do: 'bringProject', project: 'room' }]); assert.ok(early.isError); assert.match(early.text, /shows .* already.*Make a scene of that first.*makeScene/s); assert.deepEqual(all('house'), house);
  const r = await edit([{ do: 'makeScene', name: 'House' }, { do: 'bringProject', project: 'Room' }]); assert.ok(!r.isError, r.text);
  assert.match(r.text, /Its puck UIs, there only while it plays/); assert.match(r.text, /OTHER NAMES.*channel topic.*"assets\/film\.png" is "assets\/film-2\.png" here/s); assert.doesNotMatch(r.text, /both-2/); assert.match(r.text, /No arrow leads to it yet/);
  assert.deepEqual(readdirSync(join(up, 'house/assets')).sort(), ['both.png', 'film-2.png', 'film.png']); assert.equal(readFileSync(join(up, 'house/assets/film-2.png'), 'utf8'), 'room'); assert.deepEqual(all('room'), room, 'the other one is only read');
  const arrow = await edit([{ do: 'addArrow', machine: { node: 'scenes' }, arrow: { id: 'on', from: 'house', to: 'room', when: { word: 'next' }, fade: 800 } }]); assert.ok(!arrow.isError, arrow.text);
  const look = (await tools.call('look', { at: ['root'] })).text; assert.match(look, /only while house plays/); assert.match(look, /only while room plays/); assert.equal((await tools.call('check')).text.match(/error/g)?.length ?? 0, /0 errors/.test((await tools.call('check')).text) ? 1 : 0);
  assert.ok(!(await tools.call('undo')).isError); assert.ok(!(await tools.call('undo')).isError); const files = Object.fromEntries(['project.json', 'channels.json', 'room.json', 'pucks/menu.json'].map(f => [f, readFileSync(join(up, 'house', f), 'utf8')])), back = openProject(files); assert.ok(back.ok); assert.deepEqual(Object.keys(back.project.root.nodes).sort(), Object.keys(piece('x').root.nodes).sort());
});
test('what cannot be brought in is said, and nothing is changed', async t => {
  const { up, edit, all } = folders(t), was = all('house');
  for (const [e, say] of [[{ project: '../secret' }, /no project .* lies beside/], [{ project: up }, /room/], [{}, /room/], [{ project: 'room', block: 'nope' }, /no block of that project/], [{ project: { name: 'x', project: {} } }, /room/]] as const) { const r = await edit([{ do: 'makeScene', name: 'House' }, { do: 'bringProject', ...e }]); assert.ok(r.isError, r.text); assert.match(r.text, say); assert.match(r.text, /Nothing was changed/); assert.deepEqual(all('house'), was); }
  writeFileSync(join(up, 'room/project.json'), '{'); assert.match((await edit([{ do: 'bringProject', project: 'room' }])).text, /cannot be opened/); assert.ok(existsSync(join(up, 'house')));
  const desk = new Desk(piece('House')); assert.match(await desk.noEdit([{ do: 'bringProject', project: 'room' }]), /works only where the folders/);
  // The code of another node is still refused: only what lies in the other project is taken as it is.
  assert.match(await desk.noEdit([{ do: 'addNode', id: 'x', node: { use: 'artlux/three@1', set: { Code: CODE } } }]), /write_code/);
});
test('a proposal: nothing is copied and nothing changes before the person accepts', async t => {
  const { up, all } = folders(t), was = all('house'), h = openFolder(join(up, 'house')), sent: { edits: unknown[] }[] = []; const { apply, undo: _, ...rest } = h, tools = createTools({ ...rest, propose: edits => { sent.push({ edits }); return { ok: true, id: 'p1' }; }, decided: () => 'waiting' });
  const rev = /, rev (\w+)\./.exec((await tools.call('look', {})).text)![1], r = await tools.call('edit', { rev, why: 'scenes', edits: [{ do: 'makeScene', name: 'House' }, { do: 'bringProject', project: 'room' }] }); assert.ok(!r.isError, r.text); assert.match(r.text, /^PROPOSED, not done/); assert.deepEqual(all('house'), was);
  const more = await tools.call('edit', { rev, why: 'arrow', edits: [{ do: 'addArrow', machine: { node: 'scenes' }, arrow: { id: 'on', from: 'house', to: 'room', when: { word: 'next' } } }] }); assert.ok(!more.isError, more.text);
  assert.ok((await apply!(sent.at(-1)!.edits as never, 'x', await h.project())).ok); assert.ok(existsSync(join(up, 'house/assets/film-2.png')));
});
test('each scene has its own page around the same puck', async () => {
  const desk = new Desk(piece('House')); await desk.edit([{ do: 'makeScene', name: 'House' }]); assert.match(await desk.ok('find', { words: 'bringProject' }), /comes and goes|only while/); assert.match(await desk.ok('find', { words: 'makeScene' }), /"do":"makeScene"/);
  await desk.edit([{ do: 'addNode', id: 'lamp', node: { use: 'artlux/fill@1' } }, { do: 'makeBlock', name: 'Room', nodes: ['lamp'], play: true }]); const said = await desk.edit([{ do: 'makePuck', puck: 1, during: 'room', name: 'Lamp', things: [{ use: 'button', name: 'On' }] }]); assert.doesNotMatch(said, /same puck/); assert.equal(desk.now.root.nodes.lamp?.during, 'room');
  assert.match(await desk.noEdit([{ do: 'makePuck', puck: 1, during: 'room', name: 'Again', things: [{ use: 'button', name: 'On' }] }]), /puck 1 has the interface/); assert.match(await desk.noEdit([{ do: 'makePuck', puck: 2, during: 'wall', name: 'Again', things: [{ use: 'button', name: 'On' }] }]), /the scene that this puck UI is there for/);
});
test('a page and a button that wait for a state, as a small model writes them', async () => {
  const desk = new Desk(piece('House')); await desk.edit([{ do: 'addNode', id: 'logic', node: { use: 'automata', machine: { first: 'rest', states: { rest: { name: 'Rest' }, quiz: { name: 'Quiz' } }, arrows: [] } } }]);
  const said = await desk.edit([{ do: 'makePuck', puck: 2, id: 'ask', states: ['logic/quiz'], name: 'Ask', things: [{ use: 'button', name: 'Yes', while: 'Quiz' }, { use: 'button', name: 'No', in: { Enabled: { states: ['logic/rest', 'root/logic/quiz'] } } }] }]); assert.doesNotMatch(said, /LOOKS WRONG.*same puck/);
  assert.deepEqual(desk.now.root.nodes.ask!.states, [{ node: 'logic', state: 'quiz' }]); const nodes = Object.values(desk.now.pucks.ask!.graph.nodes), yes = nodes.find(n => n.name === 'Yes')!, not = nodes.find(n => n.name === 'No')!; assert.deepEqual(yes.in!.Show, { states: [{ graph: 'root', node: 'logic', state: 'quiz' }] }); assert.equal((not.in!.Enabled as { states: unknown[] }).states.length, 2);
  assert.match(await desk.ok('look'), /only while logic\/quiz/); assert.match(await desk.ok('look', { at: 'puck:ask' }), /Show=while root\/logic\/quiz/);
  await desk.edit([{ do: 'setPuck', id: 'ask', puck: 2, states: 'Rest' }]); assert.deepEqual(desk.now.root.nodes.ask!.states, [{ node: 'logic', state: 'rest' }]); assert.match(await desk.noEdit([{ do: 'setPuck', id: 'ask', puck: 2, states: ['logic/party'] }]), /no state "logic\/party".*logic\/quiz/);
  await desk.edit([{ do: 'addState', machine: { node: 'logic' }, id: 'end', state: { name: 'End' } }, { do: 'setPuck', id: 'ask', puck: 2, states: ['logic/end'] }]); assert.equal(desk.now.root.nodes.ask!.states![0]!.state, 'end', 'a state of the same list');
});
