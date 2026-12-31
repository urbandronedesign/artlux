// The shelves of the node browser, and the help on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, SHELVES } from '@artlux/ix-contracts';
import type { HelpPatch } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { arrange, helpKey, helpName, helpShelves, helpView, markOf, moreRow } from '../src/helps.ts';
import { bracket, family } from '../src/model.ts';
import { noteBox, noteWidth } from '../src/geometry.ts';
import { findNodes, headed, jump, LAST, shelves } from '../src/search.ts';

const p = autumn(), at = (path = 'root', recent: string[] = [], accepts?: Parameters<typeof shelves>[4]) => shelves(p, path, LIBRARY, recent, accepts), keys = (l: ReturnType<typeof at>, name: string) => l.find(s => s.name === name)?.groups.flatMap(g => g.items.map(i => i.key)) ?? [];
test('the shelves stand in the one order, and every node stands on one', () => {
  const l = at(), order = SHELVES.map(s => s.name).filter(n => l.some(s => s.name === n));
  assert.deepEqual(l.map(s => s.name).filter(n => n !== 'More'), order);
  const all = l.flatMap(s => s.groups.flatMap(g => g.items.map(i => i.key))); assert.equal(new Set(all).size, all.length, 'once each');
  for (const use of Object.keys(LIBRARY)) assert.ok(all.includes(use), use);
  assert.equal(l.some(s => s.name === 'More'), false, 'nothing without a place');
});
test('what the project has stands with its kind', () => {
  assert.ok(keys(at(), 'Patch').includes('block:stones')); assert.equal(keys(at(), 'Patch')[0], 'new block');
  for (const id of Object.keys(p.pucks)) assert.ok(keys(at(), 'Patch').includes(`puck:${id}`));
  assert.ok(!keys(at('block:stones'), 'Patch').includes('block:stones'), 'never into itself');
});
test('what cannot stand here is there, with its reason', () => {
  const f = at('block:stones').flatMap(s => s.groups.flatMap(g => g.items)).find(i => i.key === 'artlux/video-file@1')!;
  assert.match(f.not!, /outside/);
});
test('the last used come first, without what is gone', () => {
  const l = at('root', ['artlux/lfo@1', 'block:gone', 'artlux/damper@1']);
  assert.equal(l[0]!.name, LAST); assert.deepEqual(keys(l, LAST), ['artlux/lfo@1', 'artlux/damper@1']);
  assert.notEqual(at()[0]!.name, LAST);
});
test('a wire that waits leaves only the shelves with something for it', () => {
  const l = at('root', [], w => 'use' in w && w.use === 'artlux/damper@1');
  assert.deepEqual(l.map(s => s.name), ['Time']); assert.deepEqual(keys(l, 'Time'), ['artlux/damper@1']);
});
test('brackets only where two have the same name', () => {
  const names = Object.entries(LIBRARY).map(([use, n]) => [use, n.name] as const);
  for (const [use, name] of names) assert.equal(!!bracket(use, LIBRARY), names.filter(n => n[1] === name).length > 1, use);
});
test('a mark for every node', () => { for (const use of Object.keys(LIBRARY)) assert.ok(family(use, LIBRARY), use); });
test('a note is as high as its words, and keeps its width', () => {
  const one = noteBox('Short', 260), long = noteBox('word '.repeat(60), 260);
  assert.equal(one.w, 260); assert.ok(long.h > one.h * 3); assert.ok(noteBox('a\nb\nc', 260).h > one.h * 1.8);
  assert.equal(noteWidth({ use: 'artlux/note@1', at: [0, 0], set: { Width: 5 } }), 120);
});
test('a part of the project has the help of its kind', () => {
  assert.deepEqual(['block:quiz', 'new puck', 'puck:menu', 'in', 'new channel', 'automata', 'artlux/lfo@1'].map(helpKey), ['block', 'puck', 'puck', 'block', 'channel', 'automata', 'artlux/lfo@1']);
  assert.equal(helpName('puck'), 'Puck UI'); assert.equal(helpName('artlux/damper@1'), 'Damper');
});
const patch = (use: string | undefined, show: HelpPatch['show'], project = p): HelpPatch => ({ ...(use && { use }), title: 't', tryThis: 't', show, project });
test('help by shelf, each once; a foreign key is not lost', () => {
  const l = helpShelves({ 'artlux/damper@1': patch(undefined, 'table'), block: patch(undefined, 'table'), automata: patch(undefined, 'table'), odd: patch(undefined, 'table') });
  assert.deepEqual(l.map(s => [s.name, s.keys]), [['Patch', ['block']], ['Logic', ['automata']], ['Time', ['artlux/damper@1']], ['More', ['odd']]]);
});
test('patches for a node of one\'s own stand together, named by their title, after the Interface', () => {
  const t = patch('artlux/three@1', 'outputs'), all = { 'own:drawing': t, odd: t, 'artlux/three@1': t, 'own:block': patch('block', 'outputs'), 'artlux/button@1': t, 'artlux/screen@1': t, block: t, 'artlux/damper@1': t }, l = helpShelves(all), names = l.map(s => s.name), i = names.indexOf('Your own node');
  assert.deepEqual(l[i]!.keys, ['own:drawing', 'own:block'], 'as they are written, not by the alphabet'); assert.ok(i > 0 && i < names.indexOf('Outputs')); assert.deepEqual(l.at(-1), { name: 'More', keys: ['odd'] });
  assert.equal(helpName('own:drawing', 'A drawing: lines that move'), 'A drawing'); assert.equal(helpName('own:drawing'), 'drawing'); assert.equal(markOf('own:drawing', 'artlux/three@1'), markOf('artlux/three@1')); assert.equal(markOf('own:block', 'block'), 'block');
  for (const k of ['artlux/three@1', 'own:block', 'block']) assert.deepEqual(moreRow(all, k), { says: 'Your own node', keys: ['artlux/three@1', 'own:drawing', 'own:block'] }, k);
  assert.equal(moreRow(all, 'artlux/damper@1'), null); assert.equal(moreRow({ block: t }, 'block'), null);
});
test('one more patch about any node stands behind it, and a row goes there and back', () => {
  const S = 'artlux/screen@1', t = patch(S, 'outputs'), all = { 'screen:slices': t, [S]: t, 'artlux/table@1': patch('artlux/table@1', 'table'), 'artlux/three@1': t }, l = helpShelves(all), shelf = l.find(s => s.keys.includes(S))!;
  assert.equal(shelf.keys[shelf.keys.indexOf(S) + 1], 'screen:slices'); assert.equal(l.some(s => s.name === 'More' || s.name === 'Your own node'), false); assert.equal(l.flatMap(s => s.keys).length, 4, 'once each');
  for (const k of [S, 'screen:slices']) assert.deepEqual(moreRow(all, k), { says: 'More on Screen', keys: [S, 'screen:slices'] }); assert.equal(moreRow(all, 'artlux/table@1'), null);
  assert.equal(helpName('screen:slices', 'Slices: one picture on three walls'), 'Slices'); assert.equal(markOf('screen:slices', S), 'room');
  assert.deepEqual(helpShelves({ 'screen:slices': t }), [{ name: 'More', keys: ['screen:slices'] }], 'without its node it is not lost');
});
test('help opens the graph where its node stands', () => {
  const v = helpView(patch('artlux/button@1', 'puck')); assert.equal(v.beside.at, 'puck'); assert.ok(v.graph.at === 'graph' && v.graph.trail.length); assert.ok(v.part);
  assert.deepEqual(helpView(patch('block', 'outputs')).graph, { at: 'graph', trail: [] });
  assert.equal(helpView(patch(undefined, 'table')).beside.at, 'outputs', 'the room has more than a table');
  assert.equal(helpView(patch(undefined, 'table', { ...p, room: { ...p.room, outputs: { table: p.room.outputs.table! } } })).beside.at, 'table');
});

test('a patch without any output shows its picture beside it', () => {
  const N = (use: string, x: number) => ({ use, at: [x, 0] as [number, number] }), bare = (nodes: Record<string, ReturnType<typeof N>>, wires: typeof p.root.wires = []) => ({ ...p, room: { ...p.room, outputs: {} }, root: { nodes, wires } });
  const two = { view: N('artlux/renderer-2d@1', 400), fx: N('artlux/noise-fx@1', 800), late: N('artlux/preview@1', 1200) };
  assert.deepEqual(helpView(patch(undefined, 'outputs', bare(two, [{ from: ['view', 'Picture'], to: ['late', 'Picture'] }]))).beside, { at: 'look', path: 'root', node: 'late', trail: [] });
  assert.deepEqual(helpView(patch(undefined, 'outputs', bare({ a: two.view }))).beside, { at: 'look', path: 'root', node: 'a', trail: [] });
  assert.equal(helpView(patch(undefined, 'outputs', bare({ n: N('artlux/lfo@1', 0) }))).beside.at, 'outputs', 'nothing to look at');
});
test('the two halves share a small place so that the patch is as large as it can be', () => {
  const flat = arrange({ w: 1100, h: 300 }, 974, 598), small = arrange({ w: 600, h: 300 }, 974, 598); assert.equal(flat.stack, true); assert.equal(small.stack, false);
  for (const box of [{ w: 1600, h: 200 }, { w: 200, h: 1600 }, { w: 1, h: 1 }, { w: 900, h: 900 }]) for (const [w, h] of [[974, 598], [1134, 778], [1614, 960], [300, 200]] as const) for (const least of [undefined, { w: 400, h: 300 }]) { const a = arrange(box, w, h, least); assert.ok(a.split >= 0.2 && a.split <= 0.8, JSON.stringify([box, w, h, a])); }
  const a = arrange({ w: 1100, h: 300 }, 974, 598, { w: 400, h: 300 }); assert.ok(598 * (1 - a.split) >= 299, 'the page of a puck keeps its room');
});
test('what is about channels opens them', () => { assert.equal(helpView(patch('channel', 'table')).channels, true); assert.equal(helpView(patch('block', 'table')).channels, false); assert.equal(helpView({ ...patch(undefined, 'table'), id: 'x', steps: ['Find the card in Channels.'] } as HelpPatch).channels, true); });
test('a category by its name of before still brings its nodes', () => {
  const found = (w: string) => findNodes(autumn(), 'root', LIBRARY, w).map(f => f.key), a = (n: string) => `artlux/${n}@1`;
  const before: [string, string[]][] = [['blocks', ['new block', 'block:stones']], ['values', [a('map-range'), a('multiply'), a('separate')]], ['lists', [a('linear-spread'), a('nearest'), 'new foreach']],
    ['shaders', [a('blur-fx'), a('shader'), a('noise-fx')]], ['controls', ['new puck', a('puck'), a('osc-receiver')]], ['channels', ['new channel', a('channel')]], ['help', [a('note'), a('io-box')]], ['listes', [a('linear-spread')]]];
  for (const [word, keys] of before) for (const k of keys) assert.ok(found(word).includes(k), `${word}: ${k}`);
});
test('the keys go from group to group, over those with nothing to choose, and stay at the ends', () => {
  const sizes = [2, 0, 3, 1];
  assert.deepEqual(jump(sizes, -1, 1), { group: 0, at: 0 }, 'from the categories into the first'); assert.deepEqual(jump(sizes, -1, -1), { group: 0, at: 0 });
  assert.deepEqual(jump(sizes, 1, 1), { group: 2, at: 2 }); assert.deepEqual(jump(sizes, 4, 1), { group: 3, at: 5 }); assert.deepEqual(jump(sizes, 5, 1), { group: 3, at: 5 });
  assert.deepEqual(jump(sizes, 4, -1), { group: 0, at: 0 }); assert.deepEqual(jump(sizes, 0, -1), { group: 0, at: 0 }); assert.equal(jump([0, 0], -1, 1), null);
});
test('as one list, each group is named on its first, and a group alone is not', () => {
  const three = at().find(s => s.name === '3D')!.groups, l = headed(three, () => true);
  assert.deepEqual(l.filter(x => x.head).map(x => x.head), three.map(g => g.name)); assert.equal(l.length, three.flatMap(g => g.items).length); assert.equal(l[0]!.head, 'Renderer');
  const one = headed(three, f => f.key === 'artlux/box@1'); assert.deepEqual(one.map(x => [x.f.key, x.head]), [['artlux/box@1', undefined]]);
  assert.ok(headed(at().find(s => s.name === 'Time')!.groups, () => true).every(x => !x.head));
});
