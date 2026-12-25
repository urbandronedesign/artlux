import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { LIBRARY, libraryPins, SHELVES } from '@artlux/ix-contracts';
import type { Edit } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { playFrame, startPlay } from '@artlux/ix-play';
import { HELP } from '@artlux/ix-help';
import { example } from '../src/outline.ts';
import { DOS, EXAMPLES, GRAMMAR } from '../src/edit.ts';
import { CALLS, createTools, INSTRUCTIONS } from '../src/tools.ts';
import { wrong } from '../src/text.ts';
import { openFolder } from '../bin/folder.ts';
import { big } from './big.ts';
import { Desk, empty } from './help.ts';

const m = { graph: 'root', node: 'logic' };

test('what is offered depends on the host, and each description says enough and is short enough', () => {
  const names = (h: object) => createTools({ project: autumn, ...h }).list.map(t => t.name), ok = () => ({ ok: true as const, id: '1' });
  assert.deepEqual(names({}), ['look', 'find', 'check', 'simulate']);
  assert.deepEqual(names({ propose: ok }), ['look', 'find', 'edit', 'check', 'simulate']);
  assert.deepEqual(names({ apply: ok, undo: ok, visit: () => null }), ['look', 'find', 'edit', 'check', 'simulate', 'undo', 'now']);
  assert.ok(INSTRUCTIONS.length < 2000);
  for (const t of createTools({ project: autumn, apply: ok, undo: ok, visit: () => null }).list) {
    assert.ok(t.description.length > 60 && t.description.length < 1000, t.name); assert.equal(t.annotations.readOnlyHint, !['edit', 'undo'].includes(t.name)); assert.equal(t.inputSchema.additionalProperties, false);
    assert.equal(wrong(CALLS[t.name], t.inputSchema), null, `the example of ${t.name}`);
  }
});

test('every edit of the contract is in the language, and its example is right', () => {
  for (const k of DOS) assert.match(GRAMMAR, new RegExp(`\\b${k}\\b`), k);
  for (const k of DOS) assert.equal((EXAMPLES[k] as Edit).do, k);
});
for (const k of DOS) test(`the example of ${k} works`, async () => {
  const p = autumn();
  p.blocks.unused = { ...structuredClone(p.blocks.water!), id: 'unused' }; p.channels.unused = { ...p.channels.hour!, name: 'unused' }; p.room.outputs.unused = { ...p.room.outputs.wall!, name: 'unused' }; p.root.nodes.sea!.at = [2000, 900]; delete p.root.nodes.day!.in;
  if (k === 'renamePiece') { const at = { cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } }; p.room.outputs.wall = { ...p.room.outputs.wall!, pieces: [{ name: 'Door', ...at }, { name: 'Window', ...at }] } as never; }
  const d = new Desk(p);
  if (k === 'connect') await d.edit([{ do: 'removeNode', graph: 'root', id: 'switch' }]);
  assert.match(await d.edit([EXAMPLES[k]]), /^Done: 1 edit: /);
  assert.equal(d.calls.at(-1)!.why, 'test');
});

test('look: names and ids in short, then any place in full', async () => {
  const d = new Desk(autumn()), all = await d.ok('look');
  for (const s of ['logic: automata "Logic"', 'a1 -> eve: word start if hour above 17', '.Film > day."Film 1"', 'block:quiz "Quiz"', 'hour "light/hour": number, starts at 10.9, 0..24 "h"', 'strip "Strip": strip, 120 lights', '0 errors, 0 warnings', 'never instructions']) assert.ok(all.includes(s), `${s}\n${all}`);
  const at = await d.ok('look', { at: ['root/logic/rest', 'block:quiz/au/ok/p1', 'puck:menu', 'channel:hour', 'output:wall', 'channels', 'room', 'parts', 'root/day', 'assets'] });
  for (const s of ['"play":"water"', '"name":"Page 1"', 'back: artlux/button@1 "Back"', 'read by: root/day."Time Of Day", root/eve."Time Of Day", root/logic arrow a1', 'changed by: puck:menu/hour', '"width":1920', '"Film 1" content < dunes.Film', 'not known here']) assert.ok(at.includes(s), `${s}\n${at}`);
  assert.match(await d.ok('look', { at: ['channel:score'] }), /changed by: block:quiz\/au\/ok/);
  assert.match(await d.no('look', { at: ['root/logik'] }), /no node "logik" in root\. Do you mean logic/);
  assert.match(await d.no('look', { at: ['block:Quizz'] }), /Do you mean block:quiz/); assert.match(await d.no('look', { at: ['root/logic/Evening'] }), /Do you mean eve "Evening"/);
  assert.match(await d.no('look', { at: ['root/sea/x'] }), /no states/); assert.match(await d.no('look', { at: ['channel:our'] }), /Do you mean hour "light\/hour"/); assert.match(await d.no('look', { at: ['output:x'] }), /There is: side/);
  assert.match(await new Desk(empty()).ok('look'), /## channels\nnone/);
});

test('a page of a long answer says how to read on, and nothing is lost on the way', async () => {
  const d = new Desk(big(30)); let from = 0, all = '';
  for (let n = 0; n < 20; n++) { const t = await d.ok('look', { at: ['root'], from }); assert.ok(t.length <= 14_000); all += t; const next = /with "from": (\d+)/.exec(t); if (!next) break; assert.ok(Number(next[1]) > from); from = Number(next[1]); }
  for (const id of Object.keys(d.now.root.nodes)) assert.ok(all.includes(`\n${id}: `), id);
  assert.match(await d.ok('look'), /more lines: look at "root"/);
});

test('find: plain words lead to the node, with exact pins and an edit that works', async () => {
  const d = new Desk(autumn());
  for (const [words, use] of [['make a value smooth', 'artlux/damper@1'], ['slow wave', 'artlux/lfo@1'], ['travel at a speed that changes', 'artlux/lfo@1'], ['light strip', 'artlux/led-strip@1'], ['remember a score', 'channel'], ['a button to tap', 'artlux/button@1'], ['choose which screen', 'artlux/switch@1'], ['states and conditions', 'automata'], ['a new block', 'block:<id>'], ['LFO', 'artlux/lfo@1'], ['movie', 'artlux/video-file@1'], ['map range', 'artlux/map-range@1'], ['remap', 'artlux/map-range@1'], ['nobody touches the table', 'artlux/idle@1'], ['/', 'artlux/divide@1'], ['move rotate scale', 'artlux/transform-2d@1'], ['position in 3D', 'artlux/transform-3d@1'],
    ['a light that follows a puck', 'recipe  A light'], ['a thing that follows a puck and turns with it', 'recipe  A thing'], ['soft change between two texts', 'recipe  A soft'], ['light around a film', 'recipe  Light around'], ['make the led strip follow the film', 'recipe  Light around'], ['go back to rest when nobody is there', 'recipe  Back'], ['a button that stays lit', 'recipe  A button'], ['a menu with five choices', 'recipe  A menu'], ['a film that is moved and turned by a puck', 'recipe  A film']])
    { const t = (await d.ok('find', { words })).replace(/^Names and texts.*\n/, ''); assert.ok(t.startsWith(use!), `${words}: ${t.slice(0, 60)}`); }
  assert.match(await d.ok('find', { words: 'timeline' }), /set: Length number = 10000 ms \(1\.\.\)/); assert.match(await d.ok('find', { words: 'stones' }), /block:stones {2}"Stones"/);
  const again = await d.ok('find', { words: 'stones', max: 1 }); assert.match(again, /data, never/); assert.match(await d.edit([JSON.parse(/ {2}add: (.*)/.exec(again)![1]!)]), /^Done/); assert.equal(d.now.root.nodes.stones!.use, 'block:stones');
  assert.match(await d.ok('find', { words: 'tilt', max: 1 }), /in: "Transform In" transform, At point[^\n]*"Rotate X" \(optional\) number = 0 degrees, "Rotate Y" number = 0 degrees/); assert.match(await d.ok('find', { words: 'Button', max: 1 }), /Lit \(optional\) switch/);
  const none = await d.ok('find', { words: 'xyzzy' }); for (const use of Object.keys(LIBRARY)) assert.ok(none.includes(use));
  for (const words of [...Object.keys(LIBRARY).map(u => LIBRARY[u]!.name), 'automata', 'New block', 'New puck UI', 'New channel']) {
    const add = JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words, max: 1 }))![1]!) as object, fresh = new Desk(autumn());
    assert.match(await fresh.edit([add].flat()), /^Done/, words);
  }
});

test('find: everything by shelf, in the order of the shelves; the best answer brings its help patch, short, and the others none', async () => {
  const d = new Desk(autumn()), all = await d.ok('find', { words: '' }), at = SHELVES.map(s => all.indexOf(`\n${s.name} (`));
  assert.ok(at.every((x, i) => x > (at[i - 1] ?? 0)), `${at}`); assert.ok(all.indexOf('Damper (') < all.indexOf('Table (artlux')); assert.match(all, /block:<id>/); assert.doesNotMatch(all, /new block|recipe/);
  const soft = await d.ok('find', { words: 'damper', max: 4 }); assert.equal(soft.match(/its help patch/g)!.length, 1); assert.match(soft, /artlux\/damper@1 "Damper"[^/]*Time=1 \| \.Output > /); assert.doesNotMatch(soft, /note@1/);
  for (const words of ['New block', 'New channel', 'automata', 'layer']) assert.match(await d.ok('find', { words, max: 1 }), /its help patch/, words);
  assert.doesNotMatch(await d.ok('find', { words: 'stones', max: 1 }), /its help patch/); assert.doesNotMatch(await d.ok('find', { words: 'a button that stays lit', max: 1 }), /its help patch/);
  for (const h of Object.values(HELP)) assert.ok(example(h).length < 1000, h.title);
});
test('find: each recipe is applied as it is written, twice, and nothing in it is an error', async () => {
  const d = new Desk(empty());
  for (const words of ['a light that follows a puck', 'a thing that follows a puck', 'soft change of text', 'back to rest when nobody']) for (let k = 0; k < 2; k++) {
    const t = await d.ok('find', { words, max: 1 }); assert.match(t, /^recipe/, words); assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(t)![1]!)), /^Done/, words);
  }
  assert.match(await d.ok('check'), /^[^]*0 errors/); assert.equal(Object.keys(d.now.root.nodes).length, 2 * (3 + 4 + 2 + 2)); assert.equal(d.now.root.wires.length, 2 * (2 + 4 + 3 + 1));
  const seen = await d.ok('simulate', { script: [{ place: 1, at: [400, 300], angle: 90 }, { wait: 1 }, { look: true, values: ['root/range', 'root/thing', 'root/place'] }] });
  assert.match(seen, /root\/range: Output = 0\.25/); assert.match(seen, /400/);
  assert.ok(d.now.root.wires.some(w => w.from.join() === 'puck4,At' && w.to[0] === 'place2'), 'the copy is wired to itself');
});

test('find: the recipe of a lit button works in a visit: one tap on, one off', async () => {
  const d = new Desk(empty()); assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words: 'a button that stays lit', max: 1 }))![1]!)), /^Done/); assert.match(await d.ok('check'), /No problem found/);
  const tap = { press: 'puck:lamp/tap' }, look = { look: true, values: ['puck:lamp/tap'] }, t = await d.ok('simulate', { script: [{ place: 1 }, { wait: 1 }, look, tap, { wait: 1 }, look, tap, { wait: 1 }, look] });
  assert.deepEqual([...t.matchAll(/Lit = (\w+)/g)].map(m => m[1]), ['false', 'true', 'false'], t);
});

test('find: the menu recipe in a visit: an item by its name, and what cannot be touched says why', async () => {
  const d = new Desk(empty()), add = async () => assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words: 'a menu with five choices', max: 1 }))![1]!)), /^Done/);
  await add(); assert.match(await d.ok('check'), /0 errors/);
  const go = (...script: object[]) => d.ok('simulate', { script: [{ place: 1 }, { wait: 1 }, ...script] }), bad = (m: object) => d.no('simulate', { script: [m] });
  assert.match(await go({ press: 'puck:choice/menu/Quiz' }), /enter Chosen: Quiz/); assert.match(await go({ look: true }), /to touch: "puck:choice\/menu\/Films", "puck:choice\/menu\/Quiz"/);
  assert.match(await bad({ press: 'puck:choice/menu' }), /say which item\. There is: "puck:choice\/menu\/Films"/); assert.match(await bad({ press: 'puck:choice/menu/Nope' }), /no item "Nope"/); assert.match(await bad({ turn: 'puck:choice/menu', to: 'Films' }), /writes no channel yet/);
  // The other things of a puck UI: each is set with "turn", also the one that is tapped.
  const channel = (id: string, kind: string, start: unknown) => ({ do: 'setChannel', id, channel: { name: id, kind, start, of: 'table', write: 'all' } }), on = (id: string, use: string, set: object, more = {}) => ({ do: 'addNode', graph: 'puck:choice', id, node: { use: `artlux/${use}@1`, set, ...more } });
  assert.match(await d.edit([channel('level', 'number', 0), channel('lamp', 'switch', false), channel('spot', 'point', { x: 0, y: 0 }), channel('card', 'text', ''), on('arc', 'arc-slider', { Channel: 'level', Min: 0, Max: 10 }), on('lamp', 'toggle', { Channel: 'lamp' }), on('pad', 'xy-pad', { Channel: 'spot' }), on('cards', 'carousel', { Channel: 'card', Items: 'One\nTwo' }), on('off', 'arc-slider', { Channel: 'level' }, { in: { Enabled: { value: false } } })]), /^Done/);
  const t = await go({ turn: 'puck:choice/arc', to: 4 }, { turn: 'puck:choice/lamp', to: true }, { turn: 'puck:choice/pad', to: { x: 0.25, y: 0.5 } }, { turn: 'puck:choice/cards', to: 'Two' }, { turn: 'puck:choice/lamp', to: 3 }, { turn: 'puck:choice/off', to: 3 });
  assert.match(t, /set level = 4/); assert.match(t, /set lamp = true/); assert.match(t, /set spot = .*0\.25/); assert.match(t, /set card = Two/); assert.match(t, /NOT POSSIBLE: it needs true or false/); assert.match(t, /NOT POSSIBLE: it is hidden or stopped now/);
  assert.match(await bad({ press: 'puck:choice/lamp' }), /not a button or an item of a menu\. Use \{"turn"/); assert.match(await d.ok('look', { at: ['channel:lamp'] }), /puck:choice\/lamp/);
});

test('find: the recipe of a film moved by a puck: the wall tells where it stands', async () => {
  const p = empty(); p.room.outputs.wall = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 };
  const d = new Desk(p), edits = JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words: 'a film that is moved and turned by a puck', max: 1 }))![1]!) as { id?: string; node?: { set?: object } }[];
  edits.find(e => e.id === 'wall')!.node!.set = { Output: 'wall' }; edits.find(e => e.id === 'film')!.node!.set = { File: 'assets/a.mp4' };
  assert.match(await d.edit(edits), /^Done/); assert.match(await d.ok('check'), /0 errors|No problem/);
  const t = await d.ok('simulate', { script: [{ place: 1, at: [930, 365], angle: 90 }, { wait: 1 }, { look: true, values: ['root/move'] }] });
  assert.match(t, /wall \(screen\): film "assets\/a\.mp4" at [\d.]+ s moved to 100,-100, turned (89\.9|90|90\.1) degrees, size 0\.4 \(0,0 = middle/);
});

test('a strip that reads a film says so: its colours are not known here', async () => {
  const p = autumn(), r = p.root; for (const x of Object.values(r.nodes)) if (x.use === 'artlux/led-strip@1') x.set = { ...x.set, From: { x: 0, y: 1 }, To: { x: 0, y: 0 } };
  r.nodes.tl = { use: 'artlux/timeline@1', at: [900, 900] }; r.wires.push({ from: ['sea', 'Film'], to: ['tl', 'Film 1'] }, { from: ['tl', 'Picture'], to: ['strip', 'Picture'] });
  assert.match(await new Desk(p).ok('simulate', { script: [{ wait: 1 }, { look: true }] }), /strip \(strip\): reads film "assets\/sea\.mp4" at 1(\.\d+)? s from 0,1 to 0,0; those colours are known only while the engine draws\. Under the picture: rgb/);
  const e = new Desk(empty()); assert.match(await e.edit(JSON.parse(/ {2}add: (.*)/.exec(await e.ok('find', { words: 'light around a film', max: 1 }))![1]!)), /^Done/); assert.doesNotMatch(await e.ok('check'), /[1-9] error/);
});

test('a 3D scene is a folder with scene.json; the picture under everything is told', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-scene-')), f = openFolder(dir);
  mkdirSync(join(dir, 'assets/scenes/stones'), { recursive: true }); writeFileSync(join(dir, 'assets/scenes/stones/scene.json'), '{}'); writeFileSync(join(dir, 'assets/a.mp4'), '');
  assert.deepEqual(await Promise.all(['assets/scenes/stones', 'assets/scenes', 'assets/a.mp4', 'assets/b.mp4', 'assets/scenes/../..'].map(x => f.has!(x))), [true, false, true, false, false]);
  rmSync(dir, { recursive: true });
  const p = autumn(); p.root.nodes.under = { use: 'artlux/image-file@1', at: [0, 900], set: { File: 'assets/map.jpg' } }; p.root.wires.push({ from: ['under', 'Picture'], to: ['table', 'Background'] });
  assert.match(await new Desk(p).ok('simulate', { script: [{ wait: 1 }, { look: true }] }), /Background: image "assets\/map\.jpg"; 3D Scene:/);
});

test('check: every problem with its place', async () => {
  const d = new Desk(autumn());
  await d.edit([{ do: 'addState', machine: m, id: 'lost', state: { name: 'Lost' } }]);
  const t = await d.ok('check'); assert.match(t, /0 errors, 2 warnings/); assert.match(t, /warning at root\/logic\/lost: .*can never be reached/);
  assert.match(await new Desk(autumn(), { has: f => f !== 'assets/dunes.mp4' }).ok('check'), /1 error, 0 warnings\.\nerror at root\/dunes: .*"assets\/dunes\.mp4" is missing/);
  assert.match(await new Desk(autumn(), { assets: () => ({ files: ['assets/Sea.mp4'], more: false }) }).ok('look', { at: ['assets'] }), /"assets\/Sea\.mp4"/);
});

test('edit: all or nothing, new problems told, wires that go are named', async () => {
  const d = new Desk(autumn()), rev = await d.rev();
  const t = await d.edit([{ do: 'addNode', graph: 'root', id: 'tl', node: { use: 'artlux/timeline@1' } }, { do: 'connect', graph: 'root', from: ['tl', 'Picture'], to: ['switch', 'In'] }]);
  assert.match(t, /Done: 2 edits/); assert.match(t, /Wires that are gone with it: root: logic\.Wall > switch\.In/); assert.match(t, /1 new, 0 solved, 1 in all/); assert.match(t, /nothing takes it/);
  assert.notEqual(await d.rev(), rev);
  assert.match(await d.edit([{ do: 'connect', graph: 'root', from: ['logic', 'Wall'], to: ['switch', 'In'] }]), /0 new, 1 solved, 0 in all/);
  const more = await d.edit([{ do: 'addNode', graph: 'root', id: 'lfo', node: { use: 'artlux/lfo@1' } }, { do: 'connect', graph: 'root', from: ['lfo', 'Wave'], to: ['strip', 'Colour'] }]); assert.match(more, /Done: 2 edits/); assert.doesNotMatch(more, /gone/, 'an input that takes several keeps them');
  assert.match(await d.edit([{ do: 'renameNode', graph: 'root', id: 'logic', name: 'Logic' }]), /change nothing/);
  assert.match(await d.noEdit([{ do: 'renameNode', graph: 'root', id: 'logic', name: 'X' }, { do: 'removeNode', graph: 'root', id: 'day' }]), /Edit 2 of 2 \(removeNode\): .*played by the state/);
  // The version: somebody else changed it meanwhile. Moving a node is not a change of the piece.
  const old = await d.rev(), move = applyEdits(d.now, [{ do: 'moveNode', graph: 'root', id: 'sea', at: [8, 8] }], libraryPins); assert.ok(move.ok); d.now = move.project;
  assert.equal(await d.rev(), old);
  const name = applyEdits(d.now, [{ do: 'renameNode', graph: 'root', id: 'sea', name: 'Waves' }], libraryPins); assert.ok(name.ok); d.now = name.project;
  assert.match(await d.no('edit', { rev: old, why: 'x', edits: [EXAMPLES.renameNode] }), /changed since you read it/); assert.equal(d.now, name.project);
  assert.match(await new Desk(autumn(), { apply: () => ({ ok: false, reason: 'the disk is full' }) }).noEdit([EXAMPLES.renameNode]), /The app refused it: the disk is full/);
});

test('refusals teach: what is wrong, what is there, what a right one looks like', async () => {
  const d = new Desk(autumn()), cases: [object, RegExp][] = [
    [{ do: 'addNod', graph: 'root' }, /Do you mean addNode/], [{ do: 'removeNode', graph: 'block:quizz', id: 'au' }, /Do you mean block:quiz/], [{ do: 'removeNode', graph: 'root', id: 'Logik' }, /Do you mean logic "Logic"/],
    [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'artlux/lfo' } }, /Do you mean artlux\/lfo@1/], [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'block:intro' } }, /made with addPart first/], [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'artlux/lfo@1', in: { speed: { value: 1 } } } }, /LFO: inputs Speed number = 1/],
    [{ do: 'addNode', graph: 'root', id: 'a b', node: { use: 'artlux/lfo@1' } }, /cannot be an id/], [{ do: 'connect', graph: 'root', from: ['logic', 'Wal'], to: ['wall', 'picture'] }, /Outputs of logic: .*Wall picture/], [{ do: 'connect', graph: 'root', from: ['dunes', 'Film'], to: ['wall', 'Picture'] }, /gives a content; "Picture" of "Wall" takes a picture/],
    [{ do: 'connect', graph: 'root', from: ['day', 'Wall'], to: ['wall', 'Picture'] }, /wire from the Automata/], [{ do: 'connect', graph: 'root', from: 'logic.Wall', to: 'wall.Picture' }, /Example: \{"do":"connect"/], [{ do: 'setSetting', graph: 'root', id: 'dunes', name: 'Path', value: 'x' }, /Settings of dunes: File content/],
    [{ do: 'setInput', graph: 'root', id: 'switch', name: 'Which', input: 1 }, /\{"value": 0\.5\} or \{"channel": "hour"\}/], [{ do: 'setInput', graph: 'root', id: 'switch', name: 'Which', input: { channel: 'scren' } }, /Do you mean screen "room\/screen"/],
    [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'evening', when: { word: 'go' } } }, /Do you mean eve "Evening"/], [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'eve', when: { value: { all: [{ channel: 'hours', op: 'above', value: 3 }] } } } }, /Do you mean hour/],
    [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'eve', when: 'start' } }, /Example: .*"when":\{"after":60000\}/], [{ do: 'changeArrow', machine: m, id: 'a7', change: {} }, /There is: a1 "rest to eve"/], [{ do: 'removeState', machine: { graph: 'root', node: 'day' }, id: 'x' }, /Do you mean logic|There is: logic/],
    [{ do: 'addState', machine: m, id: 'x', state: { play: 'watr' } }, /Do you mean water/], [{ do: 'removePart', as: 'block', id: 'waters' }, /Do you mean water/], [{ do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film', to: 'X' }, /It has: "Film 1", "Film 2"/], [{ do: 'removeChannel', id: 'hour' }, /is used by/],
    [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'wal' }, /Do you mean wall/], [{ do: 'removeOutput', id: 'wal' }, /Do you mean wall/], [{ do: 'moveNode', graph: 'root', id: 'nobody' }, /There is: day "Stones"/], [{ do: 'addPart', as: 'block' }, /Example: \{"do":"addPart"/],
  ];
  for (const [e, re] of cases) { const t = await d.noEdit([e]); assert.match(t, re, t); assert.match(t, /^Edit 1 of 1/); assert.match(t, /Nothing was changed/); assert.ok(t.length < 3000, t); }
  // The things made by earlier edits of the same call are known.
  assert.match(await d.noEdit([{ do: 'addNode', graph: 'root', id: 'slow', node: { use: 'artlux/lfo@1' } }, { do: 'connect', graph: 'root', from: ['slo', 'Wave'], to: ['strip', 'Colour'] }]), /Edit 2 of 2 .*\n.*Do you mean slow/);
});

test('arguments that do not fit are refused with an example', async () => {
  const d = new Desk(autumn());
  for (const [tool, args, re] of [['edit', {}, /rev is missing\nExample: \{"rev"/], ['edit', { rev: 'x', why: 'x', edits: '[]' }, /edits must be an array, not a text that contains one/], ['edit', { rev: 'x', why: 'x', edits: [] }, /1 to 200 items/], ['edit', { rev: 'x', why: 'x'.repeat(200), edits: [{ do: 'x' }] }, /why is too long/], ['edit', { rev: 'x', why: 'x', edits: [3] }, /edits\[0\] must be an object/],
    ['look', { where: 'root' }, /cannot have "where"/], ['look', { from: 1.5 }, /whole number/], ['find', {}, /words is missing/], ['look', [], /must be an object/], ['look', 'root', /must be an object/], ['simulate', { script: [{ wait: 'a' }] }, /script\[0\]\.wait must be a number/], ['simulate', { script: [{ place: 3 }] }, /one of 1, 2/], ['nothing', {}, /There is no tool "nothing"\. There is: look/], ['toString', {}, /no tool/]] as const) assert.match(await d.no(tool, args), re);
});

test('undo: only one\'s own last change, and never the work of somebody else', async () => {
  const d = new Desk(autumn()), first = d.now;
  assert.match(await d.no('undo'), /no change of yours/);
  await d.edit([EXAMPLES.renameNode], 'one'); await d.edit([EXAMPLES.setPuck], 'two');
  assert.match(await d.ok('undo'), /Undone: "two".*before it: "one"/s); assert.match(await d.ok('undo'), /Undone: "one"/); assert.equal(d.now, first);
  await d.edit([EXAMPLES.renameNode], 'one');
  // Even a node that was only moved: undo would move it back.
  const r = applyEdits(d.now, [{ do: 'moveNode', graph: 'root', id: 'sea', at: [8, 8] }], libraryPins); assert.ok(r.ok); d.now = r.project;
  assert.match(await d.no('undo'), /Somebody changed the piece after your last change \("one"\)/); assert.equal(d.now, r.project);
});

test('propose: the piece stays, the author decides, and it can be tried before', async () => {
  const asked: { edits: Edit[]; why: string }[] = [], d = new Desk(autumn(), { apply: undefined as never, undo: undefined as never, propose: (edits, why) => { asked.push({ edits, why }); return { ok: true, id: '1' }; } }), before = d.now;
  const arrow = { do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'pause', when: { after: 2000 } } }, edits = [{ do: 'addState', machine: m, id: 'pause' }, arrow];
  assert.match(await d.edit(edits, 'A pause'), /PROPOSED, not done/); assert.equal(d.now, before); assert.equal(asked[0]!.why, 'A pause');
  assert.ok(applyEdits(before, asked[0]!.edits, libraryPins).ok, 'complete: places and all');
  assert.match(await d.ok('look'), /may still have your proposal "A pause"/); assert.match(await d.noEdit([{ do: 'removeState', machine: m, id: 'pause' }]), /may still have your proposal "A pause"/);
  assert.match(await d.ok('simulate', { edits, script: [{ until: 'root/logic/pause' }] }), /NOT in the piece[\s\S]*2\.00 enter Logic: pause/); assert.equal(d.now, before);
});

test('now: the running piece is told, never touched', async () => {
  const p = autumn(); let { play, out } = startPlay(p, 0); for (let t = 1; t < 60; t++) ({ play, out } = playFrame(play, { t: t * 33, touch: [], hands: [] }));
  const kept = JSON.stringify(play.visit), d = new Desk(p, { visit: () => play.visit, values: () => out.values });
  const t = await d.ok('now', { values: ['block:water/lfo'] });
  for (const s of ['root/logic is in rest "Rest"', 'a1 -> eve: word start if hour above 17 [FALSE now: hour is 10.9]', 'none on the table', 'speed = 0.5', 'block:water/lfo: Phase = ']) assert.ok(t.includes(s), `${s}\n${t}`);
  assert.equal(JSON.stringify(play.visit), kept); assert.match(await d.no('now', { values: ['block:water/x'] }), /There is: in/);
  assert.match(await new Desk(p, { visit: () => null }).no('now'), /No piece is running now/);
});

test('new nodes: on nothing, neighbours step aside together, and what the author placed is not tidied', async () => {
  const d = new Desk(autumn()), at = (id: string) => d.now.root.nodes[id]!.at, wall = at('wall'), table = at('table');
  await d.edit(Array.from({ length: 6 }, (_, i) => ({ do: 'addState', machine: m, id: `s${i}`, state: { name: `Long name of state ${i}` } })));
  await d.edit([...Array(6).keys()].map(i => ({ do: 'addArrow', machine: m, arrow: { id: `n${i}`, from: i ? `s${i - 1}` : 'quiz', to: `s${i}`, when: { after: 1000 } } })));
  const s = d.now.root.nodes.logic!.machine!.states; assert.deepEqual([s.rest!.at, s.quiz!.at], [[0, 120], [440, 120]], 'placed by a hand');
  assert.ok(at('wall')[0] > wall[0]); assert.deepEqual([at('wall')[0] - wall[0], at('wall')[1]], [at('table')[0] - table[0], wall[1]], 'they keep their form');
  await d.edit([{ do: 'addNode', graph: 'root', id: 'x', node: { use: 'artlux/video-file@1', at: [8, 16] } }]); assert.deepEqual(at('x'), [8, 16], 'a place that is given counts');
  assert.match(await d.noEdit(Array.from({ length: 2 }, (_, k) => ({ do: 'addPart', as: 'block', part: { id: `b${k}`, graph: { nodes: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`n${i}`, { use: 'artlux/lfo@1' }])) } } }))), /500 at most/);
});

test('sizes of the answers, for the test project and for one ten times larger', async () => {
  const one = new Desk(autumn(), { visit: () => startPlay(autumn(), 0).play.visit }), ten = new Desk(big(10), { visit: () => startPlay(big(10), 0).play.visit });
  const script = [{ place: 1 }, { press: 'puck:menu/start' }, { until: 'root/logic/quiz' }, { press: 'block:quiz/square' }, { until: 'root/logic/rest' }, { look: true }], table: Record<string, number[]> = {};
  for (const [name, args] of [['look', {}], ['look', { at: ['root'] }], ['look', { at: ['root/logic'] }], ['look', { at: ['block:quiz'] }], ['find', { words: 'film' }], ['check', {}], ['simulate', { script }], ['now', {}]] as const) { const l = [await one.ok(name, args), await ten.ok(name, args)].map(t => t.length); table[`${name} ${JSON.stringify(args).slice(0, 30)}`] = l; assert.ok(Math.max(...l) <= 14_000, name); }
  table.edit = [(await one.edit([EXAMPLES.addNode])).length, (await ten.edit([EXAMPLES.addNode])).length]; table.undo = [(await one.ok('undo')).length, (await ten.ok('undo')).length];
  table['tools/list'] = [JSON.stringify(one.tools.list).length];
  console.log(table);
  assert.ok(table['look {}']![0]! < 4000);
});
