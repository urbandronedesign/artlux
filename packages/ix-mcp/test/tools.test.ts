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
import { CLOSED, DOS, EXAMPLES, GRAMMAR, manual, prepare } from '../src/edit.ts';
import { REST_TEXT } from '../src/rest.ts';
import { SKILLS } from '../src/skills.ts';
import { CALLS, createTools, INSTRUCTIONS } from '../src/tools.ts';
import { wrong } from '../src/text.ts';
import { openFolder } from '../bin/folder.ts';
import { big } from './big.ts';
import { brief, full } from '../src/brief.ts';
import { Desk, empty } from './help.ts';

const m = { graph: 'root', node: 'logic' };

test('what is offered depends on the host, and each description says enough and is short enough', () => {
  const names = (h: object) => createTools({ project: autumn, ...h }).list.map(t => t.name), ok = () => ({ ok: true as const, id: '1' });
  assert.deepEqual(names({}), ['look', 'find', 'check', 'simulate']);
  assert.deepEqual(names({ propose: ok }), ['look', 'find', 'edit', 'write_code', 'check', 'simulate']);
  assert.deepEqual(names({ propose: ok, visit: () => null, tryCode: ok }), ['look', 'find', 'edit', 'try_code', 'write_code', 'check', 'simulate', 'now'], 'eight: what a small model can still choose among');
  assert.deepEqual(names({ apply: ok, undo: ok, visit: () => null }), ['look', 'find', 'edit', 'write_code', 'check', 'simulate', 'undo', 'now']);
  assert.ok(INSTRUCTIONS.length < 2400);
  for (const t of createTools({ project: autumn, apply: ok, undo: ok, visit: () => null, tryCode: ok as never }).list) {
    assert.ok(t.description.length > 60 && t.description.length < 1000, t.name); assert.equal(t.annotations.readOnlyHint, !['edit', 'write_code', 'undo'].includes(t.name)); assert.equal(t.inputSchema.additionalProperties, false);
    assert.equal(wrong(CALLS[t.name], t.inputSchema), null, `the example of ${t.name}`);
  }
});

test('a program outside is told of no tool that the host has not', async () => {
  const ok = () => ({ ok: true as const, id: '1' });
  const words = (h: object) => { const t = createTools({ project: autumn, ...h }); return `${t.instructions}\n${JSON.stringify(t.list)}`; };
  // As the command-line server of a folder: it changes the piece itself, and has neither a test page nor pictures.
  assert.doesNotMatch(words({ apply: ok, undo: ok }), /try_code|with see|tool see|PROPOSED|propose_show/);
  // With everything, as the app's own chat reads it.
  const all = createTools({ project: autumn, propose: ok, tryCode: ok as never, see: ok as never, show: { read: ok, propose: ok } as never });
  assert.equal(all.instructions, INSTRUCTIONS); assert.match(JSON.stringify(all.list), /hear it only with the tool see/);
});

test('what is said of a button holds: its event is wired in the edit that makes it', async () => {
  const d = new Desk(autumn());
  await d.edit([{ do: 'makePuck', puck: 1, name: 'Menu', things: [{ use: 'button', name: 'Back' }] }, { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'a9', from: 'day', to: 'rest', when: { word: 'back' } } }, { do: 'connect', from: 'menu.Back', to: 'logic.back' }]);
});

test('find: a wish of node names gives the nodes first, and only a first recipe is written out', async () => {
  const d = new Desk(empty()), first = async (words: string) => (await d.ok('find', { words })).split('\n')[0]!;
  assert.match(await first('puck on the table'), /^artlux\/puck@1 /); assert.match(await first('show text on a screen'), /^recipe /);
  assert.equal((await d.ok('find', { words: 'two people wait for both pucks', max: 4 })).match(/Written out, it is:/g)?.length, 1);
});

test('look: a node shows what it has itself, and the start value only beside it', async () => {
  const d = new Desk(empty());
  await d.edit([{ do: 'addNode', id: 'area', use: 'artlux/formula@1', set: { Formula: 'A * B' }, in: { B: 6 } }, { do: 'addNode', id: 'two', use: 'artlux/multiply@1' }, { do: 'connect', from: 'area.Result', to: 'two.A' }]);
  const t = await d.ok('look', { at: ['root/area', 'root/two'] });
  assert.match(t, / {2}Formula text = "A \* B" \(a new node: "A \+ B"\)/); assert.match(t, / {2}B number = 6 \(a new node: 0\)/); assert.match(t, / {2}A number = 1 < area\.Result|A number[^=\n]*< area\.Result/);
});

test('recipes: what they say of their times and of a lifted puck can be done as it is written', async () => {
  const lamp = new Desk(empty());
  await lamp.edit([{ do: 'addRecipe', name: 'A light that follows a puck' }]);
  await lamp.edit([{ do: 'addNode', id: 'on', use: 'artlux/multiply@1' }, { do: 'connect', from: 'range.Output', to: 'on.A' }, { do: 'connect', from: 'puck.Here', to: 'on.B' }, { do: 'connect', from: 'on.Result', to: 'lamps.Colour' }]);
  const pages = new Desk(empty());
  await pages.edit([{ do: 'addRecipe', name: 'Screens one after the other' }]);
  await pages.edit([{ do: 'changeArrow', machine: { graph: 'root', node: 'steps' }, id: 'a1', change: { when: { after: 5000 } } }, { do: 'setSetting', id: 'idle', name: 'Seconds', value: 30 }]);
});

test('every edit of the contract is in the language, and its example is right', () => {
  for (const k of DOS) assert.match(GRAMMAR, new RegExp(`\\b${k}\\b`), k);
  for (const k of DOS) assert.equal((EXAMPLES[k] as Edit).do, k);
});
for (const k of DOS) test(`the example of ${k} works`, async () => {
  const p = autumn();
  p.blocks.unused = { ...structuredClone(p.blocks.water!), id: 'unused' }; if (k === 'setRegion') { p.blocks.copies = { format: 2, id: 'copies', name: 'Copies', inputs: [], outputs: [], region: { kind: 'each', size: [200, 100] }, graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [200, 0] } }, wires: [] } }; p.root.nodes.copies = { use: 'block:copies', at: [3000, 900] }; } p.channels.unused = { ...p.channels.hour!, name: 'unused' }; p.room.outputs.unused = { ...p.room.outputs.wall!, name: 'unused' }; p.root.nodes.sea!.at = [2000, 900]; delete p.root.nodes.day!.in;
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
  assert.match(await d.no('look', { at: ['block:Quizz'] }), /Do you mean block:quiz/); assert.match(await d.ok('look', { at: ['root/logic/Evening'] }), /## state root\/logic\/eve/);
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
  assert.match(await d.ok('find', { words: 'tilt 3D', max: 1 }), /in: "Transform In" transform, At point[^\n]*"Rotate Y" number = 0 degrees[^\n]*; also Rotate X, /); assert.match(await d.ok('find', { words: 'Button', max: 1 }), /in: also [^\n]*Lit/);
  const none = await d.ok('find', { words: 'xyzzy' }); for (const use of Object.keys(LIBRARY)) assert.match(none, new RegExp(`[ (]${use.slice(7, -2)}[,;.)]`), use); assert.ok(none.length < 5000, String(none.length));
  await d.ok('find', { words: 'ThreeJS' }); // The first answer about code is how to do without it.
  for (const words of [...Object.keys(LIBRARY).map(u => LIBRARY[u]!.name), 'automata', 'New block', 'New puck UI', 'New channel']) {
    const add = JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words, max: 1 }))![1]!) as object, fresh = new Desk(autumn());
    assert.match(await fresh.edit([add].flat()), /^Done/, words);
  }
});

test('find: everything by shelf, in the order of the shelves; the best answer brings its help patch, short, and the others none', async () => {
  const d = new Desk(autumn()), all = await d.ok('find', { words: '' }), at = SHELVES.map(s => all.indexOf(`\n${s.name} (`));
  assert.ok(at.every((x, i) => x > (at[i - 1] ?? 0)), `${at}`); assert.ok(all.indexOf(' damper,') < all.indexOf(' table,')); assert.match(all, /block:<id>/); assert.doesNotMatch(all, /new block|recipe/);
  const soft = await d.ok('find', { words: 'damper', max: 4 }); assert.equal(soft.match(/its help patch/g)!.length, 1); assert.match(soft, /artlux\/damper@1 "Damper"[^/]*Time=1 \| \.Output > /); assert.doesNotMatch(soft, /note@1/);
  for (const words of ['New block', 'New channel', 'automata', 'layer']) assert.match(await d.ok('find', { words, max: 1 }), /its help patch/, words);
  assert.doesNotMatch(await d.ok('find', { words: 'stones', max: 1 }), /its help patch/); assert.doesNotMatch(await d.ok('find', { words: 'a button that stays lit', max: 1 }), /its help patch/);
  for (const h of Object.values(HELP)) assert.ok(example(h).length < 1200, h.title);
});
test('find: each recipe is applied as it is written, twice, and nothing in it is an error', async () => {
  const d = new Desk(empty());
  for (const words of ['a value that changes in steps', 'a light that follows a puck', 'a thing that follows a puck', 'soft change of text', 'back to rest when nobody']) for (let k = 0; k < 2; k++) {
    const t = await d.ok('find', { words, max: 1 }); assert.match(t, /^(Names and texts.*\n)?recipe/, words); assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(t)![1]!)), /^Done/, words);
  }
  assert.match(await d.ok('check'), /^[^]*0 errors/); assert.equal(Object.keys(d.now.root.nodes).length, 2 * (2 + 3 + 4 + 2 + 2)); assert.equal(d.now.root.wires.length, 2 * (2 + 4 + 3 + 2));
  const seen = await d.ok('simulate', { script: [{ place: 1, at: [400, 300] }, { turn: 'puck', puck: 1, to: 90 }, { wait: 1 }, { look: true, values: ['root/range', 'root/thing', 'root/place'] }] });
  assert.match(seen, /root\/range: Output = 0\.25/); assert.match(seen, /400/);
  assert.ok(d.now.root.wires.some(w => w.from.join() === 'puck4,At' && w.to[0] === 'place2'), 'the copy is wired to itself');
});

test('find: what the pins mean is said of the one node that is asked for, and not in a list', async () => {
  const d = new Desk(autumn());
  for (const [words, max] of [['damper', 4], ['soft value', 1]] as const) assert.equal((await d.ok('find', { words, max })).match(/what they mean: /g)?.length, 1, words);
  assert.match(await d.ok('find', { words: 'Damper' }), /what they mean: Input: What it follows\. [^.]*\. Time: /); assert.doesNotMatch(await d.ok('find', { words: 'make a value soft' }), /what they mean/);
});
test('find stays short, whatever is asked: a small model reads all of it', async () => {
  const d = new Desk(autumn());
  for (const words of [...Object.values(LIBRARY).map(l => l.name), ...Object.values(LIBRARY).flatMap(l => l.tags), 'make a 3D scene with many cubes and lights', 'draw text and circles on the wall', 'blur a film and mix it']) { const n = (await d.ok('find', { words })).length; assert.ok(n < 9000, `${words}: ${n}`); }
});
test('drawing with nodes: the recipes for 3D, 2D and shaders, and what one is told of them', async () => {
  for (const [words, title, renderer, at] of [['3D scene', 'A 3D scene', 'a Renderer', 'view'], ['2D drawing', 'A 2D drawing', 'a Renderer', 'sheet'], ['chain of shaders', 'A chain of shaders', 'a Glow', 'glow'], ['make a 3D scene with cubes', 'A 3D scene', 'a Renderer', 'view'], ['a pattern with effects', 'A chain', 'a Glow', 'glow'], ['draw circles', 'A 2D drawing', 'a Renderer', 'sheet']] as const) {
    const p = empty(); p.room.outputs.big = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }; const d = new Desk(p), t = await d.ok('find', { words }); assert.ok(t.startsWith(`recipe  ${title}`), `${words}: ${t.slice(0, 80)}`);
    assert.match(await d.edit([...JSON.parse(/ {2}add: (.*)/.exec(t)![1]!), { do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'big' }]), /^Done/); assert.match(await d.ok('check'), /No problem found/);
    const s = await d.ok('simulate', { script: [{ wait: 1 }, { look: true, values: [`root/${at}`, ...(at === 'view' ? ['root/box', 'root/row', 'root/place'] : at === 'sheet' ? ['root/dot', 'root/ring'] : [])] }] }); assert.ok(s.includes(`big (screen): drawn by ${renderer} (root/${at})`), s); assert.doesNotMatch(s, /"ref"|"scene"/);
    if (at === 'view') { assert.match(s, /root\/box: Entity = a Box \(root\/box\)/); assert.match(s, /Values = /); } if (at === 'sheet') assert.match(s, /Layer = a Circle \(root\/dot\)/);
    assert.ok(s.length < 6000, `${words}: ${s.length}`);
  }
});

test('an edit in few brackets is the same edit', async () => {
  for (const k of DOS) assert.deepEqual(full(brief(EXAMPLES[k])), EXAMPLES[k], k);
  for (const l of Object.values(LIBRARY).flatMap(x => [...(x.in ?? []), ...(x.set ?? [])])) if (l.name.startsWith('.')) assert.fail(l.name);
  const d = new Desk(empty());
  await d.edit([{ do: 'addNode', id: 'w', use: 'artlux/lfo@1', in: { Speed: 0.2 } }, { do: 'addNode', id: 'c', use: 'artlux/pbr-material@1', in: { Colour: { r: 1, g: 0, b: 0 } } }, { do: 'addNode', id: 'wave', use: 'artlux/stripes-fx@1' }, { do: 'connect', from: 'w.Phase', to: 'wave."Phase"' }]);
  assert.deepEqual([d.now.root.nodes.w!.in, d.now.root.nodes.c!.in, d.now.root.wires], [{ Speed: { value: 0.2 } }, { Colour: { value: { r: 1, g: 0, b: 0 } } }, [{ from: ['w', 'Phase'], to: ['wave', 'Phase'] }]]);
  assert.match(await d.noEdit([JSON.parse('{"do":"addNode","id":"x","use":"artlux/lfo@1","in":{"__proto__":1}}')]), /__proto__/);
  // As it is copied from a list; and without a reason the author reads what is done.
  const a = new Desk(autumn()); await a.edit([{ do: 'changeArrow', machine: { graph: 'root', node: 'logic: automata "Logic"' }, id: 'a1', change: { if: 'hour above 18' } }]); assert.deepEqual(a.now.root.nodes.logic!.machine!.arrows[0]!.if, { all: [{ channel: 'hour', op: 'above', value: 18 }] });
  let why = ''; const q = new Desk(autumn(), { apply: undefined as never, undo: undefined as never, propose: (_e, w) => { why = w; return { ok: true, id: 'p' }; } }); assert.match(await q.ok('edit', { edits: [{ do: 'renameNode', id: 'sea', name: 'Waves' }] }), /PROPOSED/); assert.equal(why, 'renamed root/sea to "Waves"');
});
test('addRecipe: a recipe by its name, with free ids, the free screen, and what comes after it in the list', async () => {
  const p = empty(); p.room.outputs.big = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }; const d = new Desk(p), all = { do: 'addRecipe', name: '3D scene' };
  const t = await d.edit([all, { do: 'setInput', graph: 'root', id: 'row', name: 'Count', input: { value: 5 } }]); assert.match(t, /^Done/); assert.match(t, /Of "A 3D scene on a screen, with nodes": row \(LinearSpread\), /);
  assert.equal(d.now.root.nodes.wall!.set!.Output, 'big'); assert.deepEqual(d.now.root.nodes.row!.in!.Count, { value: 5 }); assert.match(await d.ok('check'), /No problem found/);
  // Twice in one call, over the first: other ids, and a screen that is taken is not taken again.
  assert.match(await d.edit([all, all]), /^Done/); assert.ok(d.now.root.nodes.row2 && d.now.root.nodes.row3); assert.equal(d.now.root.nodes.wall2!.set?.Output, undefined);
  assert.match(await d.noEdit([all, { do: 'renameNode', graph: 'root', id: 'nobody', name: 'N' }]), /^Edit 2 of 2 \(renameNode\)/);
  assert.match(await d.noEdit([{ do: 'addRecipe', name: 'soup' }]), /which recipe\? "name" is one of: "A 3D scene/); assert.match(await d.noEdit([{ ...all, graph: 'block:x' }]), /root only/);
  for (const name of [...(await d.ok('find', { words: 'addRecipe' })).matchAll(/^A .*|^[A-Z][^{\n]* .*$/gm)].map(m => m[0]).filter(x => !x.startsWith('Now'))) assert.match(await new Desk(empty()).edit([{ do: 'addRecipe', name }]), /^Done/, name);
});

test('a second thought about what was proposed joins the proposal that waits', async () => {
  const p = empty(); p.room.outputs.big = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }; p.root.nodes.wall = { use: 'artlux/screen@1', at: [0, 0], set: { Output: 'big' } };
  let is: 'waiting' | 'accepted' | { refused: string } = 'waiting'; const sent: { edits: Edit[]; why: string }[] = [];
  const d = new Desk(p, { apply: undefined as never, undo: undefined as never, propose: (edits, why) => { sent.push({ edits, why }); return { ok: true, id: `p${sent.length}` }; }, decided: () => is });
  const slow = { do: 'setInput', graph: 'root', id: 'turn', name: 'Speed', input: 0.02 };
  // The Screen that shows nothing is used, not a second one beside it.
  assert.match(await d.edit([{ do: 'addRecipe', name: '3D scene' }], 'Cubes'), /its picture goes to your wall\./); assert.ok(!sent[0]!.edits.some(e => e.do === 'addNode' && e.id === 'wall2'));
  assert.match(await d.ok('simulate'), /not decided yet on your proposal "Cubes"/); assert.match(await d.ok('simulate', { edits: [slow] }), /on top of your proposal "Cubes"/);
  assert.match(await d.edit([slow], 'Slower'), /PROPOSED, not done.*[^]*takes the place of your proposal "Cubes", and has all of it/); assert.equal(sent[1]!.why, 'Cubes; Slower');
  const r = applyEdits(d.now, sent[1]!.edits, libraryPins); assert.ok(r.ok); assert.deepEqual(r.project.root.nodes.turn!.in!.Speed, { value: 0.02 }); assert.ok(r.project.root.wires.some(w => w.to[0] === 'wall'));
  // Its own number is told, and the proposal stays.
  assert.match(await d.noEdit([slow, { ...slow, id: 'nobody' }]), /^Edit 2 of 2 \(setInput\).*[^]*"Cubes; Slower" waits for the author and stays/); assert.equal(sent.length, 2);
  assert.match(await d.noEdit([{ do: 'setSetting', graph: 'root', id: 'turn', name: 'Code', value: 'x' }]), /Call write_code/);
  is = { refused: 'no' }; assert.match(await d.noEdit([slow]), /no node "turn"[^]*REFUSED/);
});
test('an arrow that is taken for an input is given back as the edit that changes it', async () => {
  const d = new Desk(autumn()), t = await d.noEdit([{ do: 'setInput', graph: 'root', id: 'logic', name: 'a1', input: { when: 'hour above 18' } }]), e = JSON.parse(/"a1" is an arrow\. Change it with (\{.*\}), with your/.exec(t)![1]!);
  assert.match(await d.ok('edit', { rev: await d.rev(), why: 'x', edits: [e] }), /change nothing/, 'as it is now');
  assert.match(await d.ok('find', { words: 'modify arrow condition' }), /Example: \{"do":"changeArrow"/);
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
  const crowd = [channel('level', 'number', 0), channel('lamp', 'switch', false), channel('spot', 'point', { x: 0, y: 0 }), channel('card', 'text', ''), on('arc', 'arc-slider', { Channel: 'level', Min: 0, Max: 10 }), on('lamp', 'toggle', { Channel: 'lamp' }), on('pad', 'xy-pad', { Channel: 'spot' }), on('cards', 'carousel', { Channel: 'card', Items: 'One\nTwo' }), on('off', 'arc-slider', { Channel: 'level' }, { in: { Enabled: { value: false } } })];
  await assert.rejects(d.edit(crowd), /LOOKS WRONG[^]*Nothing was changed/, 'too much around one puck is said before it is there'); assert.match(await d.edit(crowd), /^Done/, 'the same once more: it is meant so');
  // A model that cannot repair two labels does not lose the whole piece: the third time it is taken, and told.
  const e = new Desk(d.past.at(-1)!.before), other = (k: string) => [...crowd, { do: 'renameNode', graph: 'root', id: Object.keys(e.now.root.nodes)[0]!, name: k }]; await assert.rejects(e.edit(other('a')), /LOOKS WRONG/); await assert.rejects(e.edit(other('b')), /LOOKS WRONG/); assert.match(await e.edit(other('c')), /^Done[^]*Taken as it is, though it still looks wrong[^]*LOOKS WRONG/);
  const t = await go({ turn: 'puck:choice/arc', to: 4 }, { turn: 'puck:choice/lamp', to: true }, { turn: 'puck:choice/pad', to: { x: 0.25, y: 0.5 } }, { turn: 'puck:choice/cards', to: 'Two' }, { turn: 'puck:choice/lamp', to: 3 }, { turn: 'puck:choice/off', to: 3 });
  assert.match(t, /set level = 4/); assert.match(t, /set lamp = true/); assert.match(t, /set spot = .*0\.25/); assert.match(t, /set card = Two/); assert.match(t, /NOT POSSIBLE: it needs true or false/); assert.match(t, /NOT POSSIBLE: it is hidden or stopped now/);
  assert.match(await bad({ press: 'puck:choice/lamp' }), /not a button or an item of a menu\. Use \{"turn"/); assert.match(await d.ok('look', { at: ['channel:lamp'] }), /puck:choice\/lamp/);
});

test('find: the recipe of a film moved by a puck: the wall tells where it stands', async () => {
  const p = empty(); p.room.outputs.wall = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 };
  const d = new Desk(p), edits = JSON.parse(/ {2}add: (.*)/.exec(await d.ok('find', { words: 'a film that is moved and turned by a puck', max: 1 }))![1]!) as { id?: string; set?: object }[];
  edits.find(e => e.id === 'wall')!.set = { Output: 'wall' }; edits.find(e => e.id === 'film')!.set = { File: 'assets/a.mp4' };
  assert.match(await d.edit(edits), /^Done/); assert.match(await d.ok('check'), /0 errors|No problem/);
  const t = await d.ok('simulate', { script: [{ place: 1, at: [930, 365], angle: 90 }, { wait: 1 }, { look: true, values: ['root/move'] }] });
  assert.match(t, /wall \(screen\): film "assets\/a\.mp4" at [\d.]+ s moved to 107,-109, turned (89\.9|90|90\.1) degrees, size 0\.4 \(0,0 = middle/);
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
  // A sound that nobody made was tried again and again: the way out is said.
  assert.match(await new Desk(autumn(), { apply: () => ({ ok: false, reason: 'the app has tried it: it makes 1 new error: "a.wav": the file "assets/a.wav" is missing' }) }).noEdit([EXAMPLES.renameNode]), /no edit makes a sound[^]*without that file/);
});

test('refusals teach: what is wrong, what is there, what a right one looks like', async () => {
  const d = new Desk(autumn()), cases: [object, RegExp][] = [
    [{ do: 'addNod', graph: 'root' }, /Do you mean addNode/], [{ do: 'removeNode', graph: 'block:quizz', id: 'au' }, /Do you mean block:quiz/], [{ do: 'removeNode', graph: 'root', id: 'Logik' }, /Do you mean logic "Logic"/],
    [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'artlux/lfoo' } }, /Do you mean artlux\/lfo@1/], [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'block:intro' } }, /made with addPart first/], [{ do: 'addNode', graph: 'root', id: 'a', node: { use: 'artlux/lfo@1', in: { speeed: { value: 1 } } } }, /LFO: inputs Speed number = 1/],
    [{ do: 'addNode', graph: 'root', id: 'a.b', node: { use: 'artlux/lfo@1' } }, /cannot be an id/], [{ do: 'connect', graph: 'root', from: ['logic', 'Wal'], to: ['wall', 'picture'] }, /Outputs of logic: .*Wall picture/], [{ do: 'connect', graph: 'root', from: ['dunes', 'Film'], to: ['wall', 'Picture'] }, /gives a content; "Picture" of "Wall" takes a picture/],
    [{ do: 'connect', graph: 'root', from: ['day', 'Wall'], to: ['wall', 'Picture'] }, /wire from the Automata/], [{ do: 'connect', graph: 'root', from: 'logic.Wal', to: 'wall.Picture' }, /Example: \{"do":"connect"/], [{ do: 'setSetting', graph: 'root', id: 'dunes', name: 'Path', value: 'x' }, /Settings of dunes: File content/],
    [{ do: 'setInput', graph: 'root', id: 'switch', name: 'Which', input: { val: 1 } }, /\{"value": 0\.5\} or \{"channel": "hour"\}/], [{ do: 'setInput', graph: 'root', id: 'switch', name: 'Which', input: { channel: 'scren' } }, /Do you mean screen "room\/screen"/],
    [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'evenin', when: { word: 'go' } } }, /Do you mean eve "Evening"/], [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'eve', when: { value: { all: [{ channel: 'hours', op: 'above', value: 3 }] } } } }, /Do you mean hour/],
    [{ do: 'addArrow', machine: m, arrow: { id: 'z', from: 'rest', to: 'eve', when: 7 } }, /Example: .*"when":\{"after":60000\}/], [{ do: 'changeArrow', machine: m, id: 'a7', change: {} }, /There is: a1 "rest to eve"/], [{ do: 'removeState', machine: { graph: 'root', node: 'day' }, id: 'x' }, /Do you mean logic|There is: logic/],
    [{ do: 'addState', machine: m, id: 'x', state: { play: 'watr' } }, /Do you mean water/], [{ do: 'removePart', as: 'block', id: 'waters' }, /Do you mean water/], [{ do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film', to: 'X' }, /It has: "Film 1", "Film 2"/], [{ do: 'removeChannel', id: 'hour' }, /is used by/],
    [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'wal' }, /Do you mean wall/], [{ do: 'removeOutput', id: 'wal' }, /Do you mean wall/], [{ do: 'moveNode', graph: 'root', id: 'nobody' }, /There is: day "Stones"/], [{ do: 'addPart', as: 'block' }, /Example: \{"do":"addPart"/],
  ];
  for (const [e, re] of cases) { const t = await d.noEdit([e]); assert.match(t, re, t); assert.match(t, /^Edit 1 of 1/); assert.match(t, /Nothing was changed/); assert.ok(t.length < 3000, t); }
  // The things made by earlier edits of the same call are known.
  assert.match(await d.noEdit([{ do: 'addNode', graph: 'root', id: 'slow', node: { use: 'artlux/lfo@1' } }, { do: 'connect', graph: 'root', from: ['slo', 'Wave'], to: ['strip', 'Colour'] }]), /Edit 2 of 2 .*\n.*Do you mean slow/);
});

test('Formula: one that cannot be read is refused with its sentence, and the piece stays; one of a person does not stand in the way', async () => {
  const d = new Desk(autumn()), add = (Formula: string, id = 'sum') => ({ do: 'addNode', graph: 'root', id, node: { use: 'artlux/formula@1', set: { Formula } } });
  for (const [t, say] of [['A x B', 'For times write *.'], ['2A', 'Something is missing between 2 and A. For times write 2 * A.'], ['A * 0,5', 'Write 0.5 with a point.'], ['(A + B * 2', 'A bracket is not closed.'], ['clamp(A)', 'clamp needs 3 values: clamp(x, low, high).'], ['A > 5 ? 1 : 0', 'Write if(A > 5, 1, 0).'], ['A && B', 'Write and.'], ['A ** 2', 'Write ^.'], ['Result = A + B', 'Write only what comes after the =.'], ['sin(time)', 'Wire a Stopwatch or an LFO into A.'], ['Math.max(A, B)', 'Write max without "Math."'], ['', 'Write a formula, such as A * 2 + B.']] as const) {
    const r = await d.noEdit([add(t)]); assert.ok(r.includes(say), r); assert.match(r, /Nothing was changed/);
  }
  await d.edit([add('A / B')]); assert.match(await d.noEdit([{ do: 'setSetting', graph: 'root', id: 'sum', name: 'Formula', value: 'A / ' }]), /Something is missing at the end/);
  const own = applyEdits(d.now, [{ do: 'setSetting', graph: 'root', id: 'sum', name: 'Formula', value: 'A x B' }], libraryPins); assert.ok(own.ok, 'a person may'); d.now = own.project;
  await d.edit([{ do: 'renameNode', graph: 'root', id: 'sum', name: 'Price' }]); await d.edit([{ do: 'setSetting', graph: 'root', id: 'sum', name: 'Formula', value: 'A * B' }]);
  for (const q of ['formula', 'maths', 'how to write a formula', 'formula maths', 'maths formula', 'formula syntax', 'formula functions if floor', 'artlux/formula@1']) { const t = await d.ok('find', { words: q }); assert.match(t, /One step: the single node/, q); assert.ok(t.length < 3500, String(t.length)); }
  assert.match(await d.ok('find', { words: 'formula' }), /Formula/); for (const q of ['average', 'mean of three numbers', 'moyenne']) assert.match(await d.ok('find', { words: q }), /Sum[^]*Formula: \(A \+ B \+ C\) \/ 3/, q); for (const q of ['price formula for adults', 'expression of a face']) assert.doesNotMatch(await d.ok('find', { words: q }), /One step: the single node/, q); assert.doesNotMatch(await d.ok('find', { words: 'multiply' }), /One step: the single node/);
});

test('arguments that do not fit are refused with an example', async () => {
  const d = new Desk(autumn());
  for (const [tool, args, re] of [['edit', {}, /rev is missing\. Nothing was done\.\nCall edit again like this: \{"rev"/], ['edit', { rev: 'x', why: 'x', edits: '[' }, /edits\[0\] must be an object/], ['edit', { rev: 'x', why: 'x', edits: [] }, /1 to 200 items/], ['edit', { rev: 'x', why: 'x', edits: [3] }, /edits\[0\] must be an object/],
    ['look', { where: 'root' }, /cannot have "where"/], ['look', { from: 1.5 }, /whole number/], ['look', [], /must be an object/], ['look', 'root', /must be an object/], ['simulate', { script: [{ wait: 'a' }] }, /script\[0\]\.wait must be a number/], ['simulate', { script: [{ place: 4 }] }, /one of 1, 2, 3/], ['nothing', {}, /There is no tool "nothing"\. There is: look/], ['toString', {}, /no tool/]] as const) assert.match(await d.no(tool, args), re);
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
// The pieces a person finds in Building blocks: for those who ask for one. A wish by itself is built from nodes.
test('addBlock puts a building block of the app into the piece, whole and working', async () => {
  const d = new Desk(autumn());
  assert.match(await d.ok('find', { words: 'the building block quiz' }), /^(Names and .*\n)?building block  Quiz [^]*\{"do":"addBlock","name":"Quiz","play":true,"in":\{"Question 1":"…"\}\}/);
  assert.match(await d.ok('find', { words: 'addBlock' }), /Names: Attract/);
  const said = await d.edit([{ do: 'addBlock', name: 'Quiz', play: true }, { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'toquiz', from: 'rest', to: 'quiz_2', when: { word: 'again' } } }], 'A second quiz');
  assert.match(said, /Building block "Quiz": node quiz_2, played by the new state /);
  const p = d.now, id = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'block:quiz_2')!;
  assert.ok(id && Object.values(p.root.nodes.logic!.machine!.states).some(s => s.play === id)); assert.equal(p.blocks.quiz_2!.from!.library, 'artlux');
  assert.doesNotMatch(await d.ok('check'), /quiz_2[^]*(error|fault)/i);
  for (const name of ['Attract', 'Film', 'Slides', 'Object', 'Menu']) await d.edit([{ do: 'addBlock', name }], name);
  assert.match(await d.noEdit([{ do: 'addBlock', name: 'Rocket' }]), /which building block\?/);
  assert.match(await d.noEdit([{ do: 'addBlock', name: 'Quiz', play: 'nobody' }]), /no Automata/);
});
// Servers that hold a model to the schema let it write only what is named there. With "do" alone, two real models could not write a single edit.
test('each field of each edit is named in the schema, and null in a field that says nothing is left out', async () => {
  const items = createTools({ project: autumn, propose: () => ({ ok: true as const, id: '1' }) }).list.find(t => t.name === 'edit')!.inputSchema.properties!.edits!.items!, known = Object.keys(items.properties!);
  for (const [k, e] of Object.entries(EXAMPLES)) { assert.ok(items.properties!.do!.enum!.includes(k), k); for (const f of [...Object.keys(e), ...Object.keys(brief(e) as object)]) assert.ok(known.includes(f), `${k}: ${f}`); }
  for (const s of [items, items.properties!.node!, items.properties!.in!]) assert.notEqual(s.additionalProperties, false);
});
test('what the skills, the help and the app show as an edit has only fields that the schema names', () => {
  const known = Object.keys(createTools({ project: autumn, propose: () => ({ ok: true as const, id: '1' }) }).list.find(t => t.name === 'edit')!.inputSchema.properties!.edits!.items!.properties!), wrongs = new Set<string>(); let n = 0;
  for (const t of [...Object.values(SKILLS), GRAMMAR, INSTRUCTIONS, REST_TEXT, manual('makeRest') ?? '', '{"do":"makeRest","text":"…","seconds":60,"back":true}']) for (const m of t.matchAll(/\{\s*"do"\s*:/g)) {
    // Only what stands in the edit itself, not what is inside one of its fields.
    let deep = 0, own = ''; for (const q of t.slice(m.index).matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}[\]]/g)) { if (/^[{[]/.test(q[0])) deep++; else if (/^[}\]]/.test(q[0])) { if (!--deep) break; } else if (deep === 1 && q[1]) { own = JSON.parse(q[0].slice(0, -q[1].length)); n++; if (!known.includes(own)) wrongs.add(`${own} in ${t.slice(m.index, m.index + 60)}`); } }
  }
  assert.ok(n > 12, String(n)); assert.deepEqual([...wrongs], []);
});
test('what is the author\'s alone is refused, also when the contract knows it', () => {
  for (const x of CLOSED) { assert.ok(!(DOS as string[]).includes(x)); assert.throws(() => prepare(autumn(), [{ do: x, id: 'wall' }]), /(made by the app only|for the author only).*Nothing was changed/); }
});
