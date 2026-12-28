// Nothing that somebody made inside a block may go without a word: update, *Put it back*, *Keep*. From the probes of the review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Channel, GraphNode, LibraryBlock, Part, Project, Value } from '@artlux/ix-contracts';
import { ANOTHER, checkProject, isTaken, keepBlock, makeOwn, openBlock, openProject, putBack, saveBlock, saveProject, statusOf, takeBlock, updateBlock } from '../src/index.ts';
import { ok } from './help.ts';

const empty = (): Project => ({ format: 1, name: 'E', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const fine = <T extends object>(r: T | { reason: string }): T => { assert.ok(!('reason' in r), JSON.stringify(r).slice(0, 300)); return r as T; };
const part = (id: string, nodes: Record<string, GraphNode> = {}, more: Partial<Part> = {}): Part => ({ format: 1, id, name: id, inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [400, 0] }, ...nodes }, wires: [] }, ...more });
const n = (use: string, set?: Record<string, Value>): GraphNode => ({ use, at: [0, 0], ...(set && { set }) });
const block = (parts: Part[], channels?: Record<string, Channel>): LibraryBlock => ({ card: { format: 1, id: 'b', name: 'B', version: 1, sheet: {}, main: { as: 'block', id: parts[0]!.id }, ...(channels && { channels }) }, patches: { blocks: Object.fromEntries(parts.map(p => [p.id, p])), pucks: {} }, code: false });
const next = (b: LibraryBlock, change: (b: any) => void = () => {}): LibraryBlock => { const c = structuredClone(b); c.card.version++; change(c); return c; };
const through = (b: LibraryBlock) => { const r = openBlock(saveBlock(b)); assert.ok(r.ok, r.ok ? '' : r.reason); return r.block; };
const take = (p: Project, b: LibraryBlock) => { const t = fine(takeBlock(p, b, 'mine', { graph: 'root', at: [0, 0] })), q = ok(p, ...t.edits); return { p: q, id: t.use.slice(6), node: t.node }; };
const lib = (b: LibraryBlock) => ({ id: 'mine', blocks: [b] }), film = (p: Project, id: string, node = 'f') => p.blocks[id]!.graph.nodes[node]!.set?.File;
const logic = (s: object): GraphNode => ({ use: 'automata', at: [0, 0], machine: { first: 's', states: { s: { name: 'S', at: [0, 0], ...s } }, arrows: [] } });

test('a font of the project stays here when a block is kept, and with an update; the name of a font goes along', () => {
  const font = (p: Project, at = 'f') => p.blocks.w!.graph.nodes[at]!.set?.Font; let p = ok(empty(), { do: 'addPart', as: 'block', part: part('w', { f: n('artlux/text-2d@1', { Font: 'assets/fonts/Play.ttf' }), g: n('artlux/text-2d@1', { Font: 'Georgia' }) }) }, { do: 'addNode', graph: 'root', id: 'w', node: n('block:w') });
  const k = fine(keepBlock(p, 'w', { library: 'mine', about: 'x' })), b1 = through(k.block); assert.doesNotMatch(JSON.stringify(b1), /Play/); assert.match(JSON.stringify(b1), /Georgia/); p = ok(p, { do: 'setOrigin', as: 'block', id: 'w', from: k.origin! }); assert.equal(statusOf(p, 'w', lib(b1)), 'same');
  const u = fine(updateBlock(p, 'w', next(b1, b => { b.patches.blocks.w.graph.nodes.n = n('artlux/box@1'); }), 'mine')), q = ok(p, ...u.edits); assert.equal(font(q), 'assets/fonts/Play.ttf'); assert.equal(font(q, 'g'), 'Georgia'); assert.deepEqual(u.lost, []);
});
test('a film chosen inside stays with an update and with Put it back; without its node it is named', () => {
  const inner = part('deep', { g: n('artlux/video-file@1', { File: 'assets/deep.mp4' }) });
  let p = ok(empty(), { do: 'addPart', as: 'block', part: inner }, { do: 'setChannel', id: 'c', channel: { name: 'film', kind: 'content', start: null, of: 'table', write: 'all' } },
    { do: 'addPart', as: 'block', part: part('w', { f: n('artlux/video-file@1', { File: 'assets/sea.mp4' }), d: n('block:deep'), r: n('artlux/ndi-receiver@1', { Source: 'STUDIO (Cam)' }), v: n('artlux/video-in@1', { Camera: 'STUDIO eye' }), m: n('artlux/audio-in@1', { Microphone: 'STUDIO ear' }), s: n('artlux/audio-player@1', { File: 'assets/bell.wav' }), au: logic({ sets: [{ channel: 'c', to: 'assets/moon.mp4' }] }) }) }, { do: 'addNode', graph: 'root', id: 'w', node: n('block:w') });
  const k = fine(keepBlock(p, 'w', { library: 'mine', about: 'x' })), b1 = through(k.block); assert.doesNotMatch(JSON.stringify(b1), /assets|STUDIO/); assert.ok(k.lines.some(l => l.endsWith('uses the camera "STUDIO eye": that name stays here')) && k.lines.some(l => l.includes('the microphone')) && k.lines.some(l => l.includes('bell.wav')), k.lines.join('\n'));
  p = ok(p, { do: 'setOrigin', as: 'block', id: 'w', from: k.origin! }); assert.equal(statusOf(p, 'w', lib(b1)), 'same');
  const all = (q: Project) => { const nodes = q.blocks.w!.graph.nodes; return [film(q, 'w'), film(q, nodes.d!.use.slice(6), 'g'), nodes.r!.set!.Source, nodes.v!.set!.Camera, nodes.m!.set!.Microphone, nodes.s!.set!.File, (nodes.au!.machine!.states.s!.sets![0] as { to: Value }).to]; }, mine = ['assets/sea.mp4', 'assets/deep.mp4', 'STUDIO (Cam)', 'STUDIO eye', 'STUDIO ear', 'assets/bell.wav', 'assets/moon.mp4'];
  const b2 = next(b1, b => { b.patches.blocks.w.graph.nodes.n = n('artlux/box@1'); }), u = fine(updateBlock(p, 'w', b2, 'mine')), q = ok(p, ...u.edits);
  assert.deepEqual(all(q), mine); assert.deepEqual(u.lost, []); assert.ok(q.blocks.w!.graph.nodes.n); assert.equal(statusOf(q, 'w', lib(b2)), 'same'); assert.ok(isTaken(q.blocks.w!.from!, b2));
  // Once more, also after the files of the project.
  const o = openProject(saveProject(q)); assert.ok(o.ok); const b3 = next(b2); assert.deepEqual(all(ok(o.project, ...fine(updateBlock(o.project, 'w', b3, 'mine')).edits)), mine);
  const m = ok(q, { do: 'addNode', graph: 'block:w', id: 'zz', node: n('artlux/sphere@1') }), back = fine(putBack(m, 'w', b2, 'mine')), z = ok(m, ...back.edits); assert.deepEqual(all(z), mine); assert.deepEqual(back.lost, []); assert.ok(!z.blocks.w!.graph.nodes.zz);
  const less = fine(updateBlock(q, 'w', next(b2, b => { delete b.patches.blocks.w.graph.nodes.f; b.patches.blocks.w.graph.nodes.d.use = 'artlux/box@1'; delete b.patches.blocks.deep; }), 'mine')); assert.deepEqual(less.lost.map(l => l.text.slice(0, 19)).sort(), ['The file "deep.mp4"', 'The file "sea.mp4" ']);
});
test('a block of the author inside the copy stays in the project, and is named', () => {
  const b1 = through(block([part('m', { v: n('block:veil') }), part('veil')])), t = take(empty(), b1), p = ok(t.p, { do: 'addPart', as: 'block', part: part('my_work', { a: n('artlux/box@1') }, { name: 'My work' }) }, { do: 'addNode', graph: `block:${t.id}`, id: 'w', node: n('block:my_work') });
  const u = fine(updateBlock(p, t.id, next(b1), 'mine')), q = ok(p, ...u.edits); assert.ok(q.blocks.my_work!.graph.nodes.a); assert.deepEqual(u.notes, ['"My work" is yours: it stays in the project, but nothing uses it']); assert.equal(Object.keys(q.blocks).length, 3);
  // The patch that came with it goes, unless one of the author uses it. And its id is free again for one of the author.
  const veil = Object.values(p.blocks[t.id]!.from!.parts!)[0]!, uses = ok(p, { do: 'addNode', graph: 'block:my_work', id: 'x', node: n(`block:${veil}`) }); assert.ok(ok(uses, ...fine(updateBlock(uses, t.id, next(b1), 'mine')).edits).blocks[veil]);
  let r = ok(t.p, { do: 'removeNode', graph: `block:${t.id}`, id: 'v' }, { do: 'removePart', as: 'block', id: veil }); assert.deepEqual(r.blocks[t.id]!.from!.parts, {});
  r = ok(r, { do: 'addPart', as: 'block', part: part(veil, { a: n('artlux/box@1') }) }, { do: 'addNode', graph: `block:${t.id}`, id: 'v', node: n(`block:${veil}`) }); assert.ok(ok(r, ...fine(updateBlock(r, t.id, next(b1), 'mine')).edits).blocks[veil]!.graph.nodes.a);
});
test('another block with the same id and version is not put back', () => {
  const made = (use: string) => { const p = ok(empty(), { do: 'addPart', as: 'block', part: part('quiz', { a: n(use) }) }); return through(fine(keepBlock(p, 'quiz', { about: 'x' })).block); }, old = made('artlux/box@1'), other = made('artlux/sphere@1'), t = take(empty(), old), p = ok(t.p, { do: 'addNode', graph: `block:${t.id}`, id: 'mine', node: n('artlux/box@1') });
  const r = putBack(p, t.id, other, 'mine'); assert.ok('reason' in r); assert.ok(r.reason.startsWith(ANOTHER)); assert.ok(!isTaken(p.blocks[t.id]!.from!, other)); fine(putBack(p, t.id, old, 'mine'));
});
const score = (more: Partial<Channel> = {}): Record<string, Channel> => ({ a: { name: 'game/score', kind: 'number', start: 0, of: 'table', write: 'all', ...more } });
test('a channel with another name is still the channel of the block; one of another kind is said', () => {
  const b1 = through(block([part('m', { au: logic({ sets: [{ channel: 'a', add: 1 }] }) })], score())), t = take(empty(), b1), c = Object.keys(t.p.channels)[0]!, to = (q: Project) => q.blocks[t.id]!.graph.nodes.au!.machine!.states.s!.sets![0]!.channel;
  const p = ok(t.p, { do: 'setChannel', id: c, channel: { ...t.p.channels[c]!, name: 'points' } }), u = fine(updateBlock(p, t.id, next(b1), 'mine')), q = ok(p, ...u.edits); assert.equal(to(q), c); assert.deepEqual(Object.keys(q.channels), [c]); assert.deepEqual(u.lost, []);
  const z = ok(t.p, { do: 'setChannel', id: c, channel: { ...t.p.channels[c]!, of: 'puck' } }), v = fine(updateBlock(z, t.id, next(b1), 'mine')); assert.match(v.lost[0]!.text, /The link to the channel "game\/score"/); assert.equal(ok(z, ...v.edits).channels[c]!.of, 'puck');
  const five = next(b1, b => { b.card.channels.a.start = 5; }); assert.equal(ok(p, ...fine(updateBlock(p, t.id, five, 'mine')).edits).channels[c]!.start, 5); const mine = ok(p, { do: 'setChannel', id: c, channel: { ...p.channels[c]!, start: 3 } }); assert.equal(ok(mine, ...fine(updateBlock(mine, t.id, five, 'mine')).edits).channels[c]!.start, 3);
  // A copy of the copy knows its own channels and patches.
  const two = take(t.p, b1); assert.notEqual(two.p.blocks[two.id]!.from!.channels!.a!.as, c); assert.equal(two.p.blocks[t.id]!.from!.channels!.a!.as, c);
});
test('new choices of a channel come in beside those of the author', () => {
  const b1 = through(block([part('m', { au: logic({ sets: [{ channel: 'a', to: 'Easy' }] }) })], score({ name: 'level', kind: 'choice', choices: ['Easy'], start: 'Easy' }))), b2 = next(b1, b => { b.card.channels.a.choices = ['Easy', 'Hard']; b.card.channels.a.start = 'Hard'; b.patches.blocks.m.graph.nodes.au.machine.states.s.sets[0].to = 'Hard'; });
  const t = take(empty(), b1), c = Object.keys(t.p.channels)[0]!, p = ok(t.p, { do: 'setChannel', id: c, channel: { ...t.p.channels[c]!, choices: ['Easy', 'Mine'] } }), q = ok(p, ...fine(updateBlock(p, t.id, b2, 'mine')).edits);
  assert.deepEqual(q.channels[c]!.choices, ['Easy', 'Mine', 'Hard']); assert.equal(q.channels[c]!.start, 'Hard'); assert.deepEqual(checkProject(q, libraryPins).filter(x => x.level === 'error'), []);
});
test('a value outside the new limits stays, and is said', () => {
  const pins = (max: number, choices: string[]) => [{ name: 'N', kind: 'number' as const, max }, { name: 'C', kind: 'text' as const, choices }], b1 = through(block([part('m', {}, { inputs: pins(100, ['A', 'B']) })])), t = take(empty(), b1);
  const p = ok(t.p, { do: 'setInput', graph: 'root', id: t.node, name: 'N', input: { value: 50 } }, { do: 'setInput', graph: 'root', id: t.node, name: 'C', input: { value: 'B' } }), u = fine(updateBlock(p, t.id, next(b1, b => { b.patches.blocks.m.inputs = pins(10, ['X']); }), 'mine')), name = t.p.blocks[t.id]!.name;
  assert.deepEqual(u.notes, [`"N" of "${name}" is 50, now at most 10`, `"C" of "${name}" is "B", which is no choice any more`]); assert.deepEqual(u.lost, []); assert.deepEqual(ok(p, ...u.edits).root.nodes[t.node]!.in, p.root.nodes[t.node]!.in);
});
test('Keep says keys, network paths, addresses, and the words of the inner patches', () => {
  const say = (code: string) => { const p = ok(empty(), { do: 'addPart', as: 'block', part: part('w', { t: n('artlux/three@1', { Code: code }) }) }); return fine(keepBlock(p, 'w', { about: 'x' })).missing.join(' '); };
  for (const [code, why] of [["const k = 'sk-abc-api03-abcdefghijklmnop'", /key/], ["pw = 'hunter22'", /key/], ['token: "a8f3k2l9d0s8f7g6h5"', /key/], ["load('//server/share/x.glb')", /path/], ["u = '~/me/x'", /path/], ["'2001:db8::1'", /machine/], ["'fe80:0:0:0:1:2:3:4'", /machine/]] as const) assert.match(say(code), why, code);
  for (const code of ['// 12:30:45 and more', 'std::vector', 'a ? b : c // ok/yes', 'const key = event.key; const token = next(tokens)', 'monkey', 'keyframes = 1234567890']) assert.equal(say(code), '', code);
  const p = ok(empty(), { do: 'addPart', as: 'block', part: part('inner', {}, { sheet: { about: 'ask someone@example.org' } }) }, { do: 'addPart', as: 'block', part: part('w', { i: n('block:inner') }) }); assert.match(fine(keepBlock(p, 'w', { about: 'x' })).missing.join(' '), /mail/);
});
test('what the Logic gives of a block may lead back into that block', () => {
  const b1 = through(block([part('m', {}, { inputs: [{ name: 'Again', kind: 'event' }], outputs: [{ name: 'Tapped', kind: 'event' }] })])), at = ok(empty(), { do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', at: [0, 0], machine: { first: '', states: {}, arrows: [] } } }), t = fine(takeBlock(at, b1, 'mine', { state: { graph: 'root', node: 'logic' }, at: [0, 0] })), id = t.use.slice(6);
  const p = ok(at, ...t.edits, { do: 'connect', graph: 'root', from: ['logic', 'Tapped'], to: [t.node, 'Again'] }), two = ok(p, { do: 'addNode', graph: 'root', id: 'second', node: { use: t.use, at: [500, 500] } });
  for (const [was, r] of [[p, updateBlock(p, id, next(b1), 'mine')], [p, putBack(p, id, b1, 'mine')], [two, makeOwn(two, 'root', t.node)]] as const) assert.deepEqual(ok(was, ...fine(r).edits).root.wires, p.root.wires);
});
test('a puck UI that comes and goes with a scene still does so after an update, Put it back and a copy of its own', () => {
  const b1 = through(block([part('m')])), t = take(empty(), b1), menu = part('menu'), p = ok(t.p, { do: 'addPart', as: 'puck', part: menu }, { do: 'addNode', graph: 'root', id: 'ui', node: { ...n('puck:menu'), puck: 1, during: t.node } });
  assert.equal(p.root.nodes.ui!.during, t.node);
  const changed = ok(p, { do: 'addNode', graph: `block:${t.id}`, id: 'x', node: n('artlux/box@1') }), two = ok(p, { do: 'addNode', graph: 'root', id: 'second', node: n(`block:${t.id}`) });
  for (const [what, from, r] of [['update', p, updateBlock(p, t.id, next(b1), 'mine')], ['put back', changed, putBack(changed, t.id, b1, 'mine')], ['own copy', two, makeOwn(two, 'root', t.node)]] as const) { const q = ok(from, ...fine(r as { edits: any[] }).edits); assert.deepEqual([q.root.nodes.ui!.during, q.root.nodes.ui!.puck], [t.node, 1], what); }
});
