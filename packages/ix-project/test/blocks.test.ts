// Building blocks: out of one project, through the files of a library, into another one, and back up to date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { libraryPins, LIBRARY, MAX_DEPTH } from '@artlux/ix-contracts';
import type { Edit, GraphNode, LibraryBlock, Machine, Part, Pin, Project, Value } from '@artlux/ix-contracts';
import { applyEdits, checkProject, createHistory, did, keepBlock, lacking, makeOwn, openBlock, openLibrary, openProject, pinsOfNode, printOf, putBack, saveBlock, saveProject, statusOf, takeBlock, undo, updateBlock, usesOf } from '../src/index.ts';
import { broken, freeze, ok, project, refused, sortWires } from './help.ts';

const empty = (): Project => ({ format: 1, name: 'E', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const fine = <T extends object>(r: T | { reason: string }): T => { assert.ok(!('reason' in r), JSON.stringify((r as { reason?: string }).reason)); return r as T; };
const no = (r: object, re: RegExp) => { assert.ok('reason' in r, 'accepted'); assert.match((r as { reason: string }).reason, re); };
const keep = (p: Project, id: string, more = {}) => fine(keepBlock(p, id, { about: 'One sentence.', ...more }));
/** Through the text of the files, as a library has it. */
const through = (b: LibraryBlock): LibraryBlock => { const files = saveBlock(b), r = openBlock(files); assert.ok(r.ok, r.ok ? '' : r.reason); assert.deepEqual(saveBlock(r.block), files); return freeze(r.block); };
const errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
const pinned = (p: Project, inputs: Pin[], id = 'water') => ok(p, { do: 'setPins', as: 'block', id, inputs });
const part = (id: string, nodes: Record<string, GraphNode> = {}, more: Partial<Part> = {}): Part => ({ format: 1, id, name: id, inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [400, 0] }, ...nodes }, wires: [] }, ...more });
const block = (main: string, parts: Part[], more = {}): LibraryBlock => ({ card: { format: 1, id: 'b', name: 'B', version: 1, sheet: {}, main: { as: 'block', id: main }, ...more }, patches: { blocks: Object.fromEntries(parts.map(p => [p.id, p])), pucks: {} }, code: false });
const stand = (id: string): GraphNode => ({ use: `block:${id}`, at: [100, 100] });
const chain = (n: number) => Array.from({ length: n }, (_, i) => part(`p${i}`, i + 1 < n ? { x: stand(`p${i + 1}`) } : {}));

function dice(seed: number) {
  const next = () => { seed = seed + 0x6d2b79f5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }, int = (n: number) => Math.floor(next() * n);
  return { next, int, of: <T>(l: readonly T[]): T => l[int(l.length)]! };
}
const FIRST: Partial<Record<Pin['kind'], (r: ReturnType<typeof dice>) => Value>> = { number: r => r.int(10), switch: r => r.next() < 0.5, text: r => r.of(['', 'a', 'Bonjour']), colour: r => ({ r: r.next(), g: 0, b: 1 }), point: r => ({ x: r.int(9), y: 0 }) };
const INSIDE = Object.keys(LIBRARY).filter(u => !LIBRARY[u]!.place);
/** Some blocks in each other, some channels, an Automata now and then. Only edits that are accepted: so it is a project that somebody could have made. */
function random(r: ReturnType<typeof dice>): Project {
  let p = empty();
  const go = (e: Edit) => { const x = applyEdits(p, [e], libraryPins); if (x.ok) p = x.project; return x.ok; }, count = 1 + r.int(5), channels = ['speed', 'score', 'hour'].slice(0, r.int(4));
  for (const c of channels) go({ do: 'setChannel', id: c, channel: { name: `a/${c}`, kind: 'number', start: r.int(5), of: 'table', write: 'all' } });
  for (let b = 0; b < count; b++) {
    const pins = (side: 'in' | 'out') => Array.from({ length: r.int(4) }, (_, i): Pin => { const kind = r.of(['number', 'switch', 'text', 'colour', 'point', 'content', 'picture', 'event', 'list'] as const), first = FIRST[kind]; return { name: `${kind} ${side} ${i}`, kind, ...(side === 'in' && first && r.next() < 0.5 && { value: first(r) }), ...(side === 'in' && r.next() < 0.2 && { more: true as const }) }; });
    assert.ok(go({ do: 'addPart', as: 'block', part: part(`b${b}`, {}, { name: r.of(['Quiz', 'Card', 'Ring']), inputs: pins('in'), outputs: pins('out') }) }));
    const graph = `block:b${b}`, g = () => p.blocks[`b${b}`]!.graph;
    for (let i = r.int(7); i >= 0; i--) go({ do: 'addNode', graph, id: `n${i}`, node: { use: r.next() < 0.35 && b ? `block:b${r.int(b)}` : r.of(INSIDE), at: [r.int(900), r.int(900)] } });
    const blocks = Object.keys(g().nodes).filter(id => g().nodes[id]!.use.startsWith('block:'));
    if (r.next() < 0.5) go({ do: 'addNode', graph, id: 'au', node: { use: 'automata', at: [0, 500], machine: { first: 's', states: { s: { name: 'S', at: [0, 0], ...(blocks.length && { play: blocks[0]! }), ...(channels.length && { sets: [{ channel: channels[0]!, add: 1 }] }) }, t: { name: 'T', at: [200, 0], end: true } }, arrows: [{ id: 'a', from: 's', to: 't', when: { word: 'go' }, ...(channels.length && { if: { all: [{ channel: r.of(channels), op: 'above', value: 1 }] } }) }] } } });
    const ends = (side: 'in' | 'out') => Object.keys(g().nodes).flatMap(id => (pinsOfNode(p, graph, id, libraryPins)?.[side] ?? []).map(x => ({ id, x })));
    for (let i = 0; i < 12; i++) { const out = ends('out'), ins = ends('in'); if (!out.length || !ins.length) break; const a = r.of(out), to = ins.filter(z => z.x.kind === a.x.kind); if (to.length) { const z = r.of(to); go({ do: 'connect', graph, from: [a.id, a.x.name], to: [z.id, z.x.name] }); } }
    for (let i = 0; i < 4 && ends('in').length; i++) { const z = r.of(ends('in')), first = FIRST[z.x.kind]; if (first) go({ do: 'setInput', graph, id: z.id, name: z.x.name, input: channels.length && r.next() < 0.5 ? { channel: r.of(channels) } : { value: first(r) } }); }
  }
  return p;
}

test('a pin says more: what holds together is taken, everything else is refused with a word', () => {
  const p = project(), set = (pin: object, side = 'inputs') => ({ do: 'setPins', as: 'block', id: 'water', [side]: [pin] }) as Edit;
  const good: Pin = { name: 'Time', kind: 'number', value: 20, min: 1, max: 60, unit: 's', about: 'For one question', more: true };
  assert.deepEqual(pinned(p, [good]).blocks.water!.inputs, [good]);
  ok(p, set({ name: 'Look', kind: 'text', value: 'B', choices: ['A', 'B'] })); ok(p, set({ name: 'C', kind: 'colour', value: { r: 1, g: 0, b: 0 } }));
  ok(p, { do: 'setPins', as: 'block', id: 'water', outputs: [{ name: 'Wall', kind: 'picture', about: 'The picture' }] });
  for (const [pin, why] of [
    [{ name: 'A', kind: 'number', value: 'x' }, /not of the kind number/], [{ name: 'A', kind: 'number', value: NaN }, /finite/], [{ name: 'A', kind: 'number', value: 9, max: 5 }, /outside its limits/], [{ name: 'A', kind: 'number', min: 3, max: 1 }, /lowest/],
    [{ name: 'A', kind: 'text', min: 1 }, /for a number/], [{ name: 'A', kind: 'number', choices: ['a'] }, /for a text/], [{ name: 'A', kind: 'text', value: 'z', choices: ['a'] }, /not one of its choices/], [{ name: 'A', kind: 'text', choices: [] }, /empty list/], [{ name: 'A', kind: 'text', choices: ['a', 'a'] }, /twice/],
    [{ name: 'A', kind: 'content', value: 'assets/sea.mp4' }, /comes from outside/], [{ name: 'A', kind: 'picture', value: null }, /comes from outside/], [{ name: 'A', kind: 'event', value: 1 }, /comes from outside/], [{ name: 'A', kind: 'entity', value: null }, /comes from outside/],
    [{ name: 'A', kind: 'text', about: 'x'.repeat(401) }, /400/], [{ name: 'A', kind: 'text', value: 'x'.repeat(30_000) }, /too long/], [{ name: 'A', kind: 'text', more: false }, /true or absent/], [{ name: 'A', kind: 'number', maxx: 3 }, /do you mean/], [{ name: '__proto__', kind: 'number' }, /name/],
    [JSON.parse('{"name":"A","kind":"point","value":{"x":1,"y":1,"__proto__":{"z":1}}}'), /reserved/],
  ] as [object, RegExp][]) refused(p, set(pin), why);
  for (const extra of [{ value: 1 }, { min: 1 }, { unit: 's' }, { more: true }]) refused(p, set({ name: 'A', kind: 'number', ...extra }, 'outputs'), /an output has no/);
});
test('the first value, the sheet and the origin are saved, opened again and undone; an old project keeps its bytes', () => {
  const p = project(), old = saveProject(p), from = { library: 'artlux', block: 'water', version: 2, print: 'abc' };
  assert.doesNotMatch(JSON.stringify(old), /"(sheet|value": 20|more)"/);
  const r = openProject(old); assert.ok(r.ok); assert.deepEqual(saveProject(r.project), old);
  const edits: Edit[] = [{ do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Time', kind: 'number', value: 20, min: 0 }] }, { do: 'setSheet', as: 'block', id: 'water', sheet: { about: 'Waves', tags: ['sea'], shelf: 'Mood', needs: ['light'] } }, { do: 'setOrigin', as: 'block', id: 'water', from }, { do: 'setSheet', as: 'puck', id: 'menu', sheet: { shelf: 'Controls' } }];
  const q = ok(p, ...edits), again = openProject(saveProject(q)); assert.ok(again.ok); assert.deepEqual(sortWires(again.project), sortWires(q));
  assert.equal(undo(did(createHistory(p), q)).now, p);
  assert.deepEqual(ok(q, { do: 'setSheet', as: 'block', id: 'water', sheet: null }, { do: 'setOrigin', as: 'block', id: 'water', from: null }, { do: 'setSheet', as: 'puck', id: 'menu', sheet: null }, { do: 'setPins', as: 'block', id: 'water', inputs: [] }), p);
  refused(p, { do: 'setSheet', as: 'block', id: 'nobody', sheet: {} }, /no block/); refused(p, { do: 'setOrigin', as: 'block', id: 'water', from: { ...from, library: '..\\share' } }, /library/);
  const bad = saveProject(q); bad['blocks/water.json'] = bad['blocks/water.json']!.replace('"min": 0', '"min": 50'); assert.equal(openProject(bad).ok, false);
});
test('a renamed pin keeps its first value and its wires', () => {
  const p = ok(pinned(project(), [{ name: 'Speed', kind: 'number', value: 3, max: 9, about: 'x' }]), { do: 'setInput', graph: 'root', id: 'water', name: 'Speed', input: { channel: 'hour' } });
  const q = ok(p, { do: 'renamePin', as: 'block', id: 'water', side: 'in', from: 'Speed', to: 'Pace' });
  assert.deepEqual(q.blocks.water!.inputs, [{ name: 'Pace', kind: 'number', value: 3, max: 9, about: 'x' }]); assert.deepEqual(q.root.nodes.water!.in, { Pace: { channel: 'hour' } });
});

test('1,000 random blocks go out and come back equal; twice is two; undo gives back the project', () => {
  const r = dice(11); let nested = 0, channels = 0, most = 0;
  for (let i = 0; i < 1000; i++) {
    const p = random(r), id = Object.keys(p.blocks).at(-1)!, kept = keep(p, id), b = through(kept.block), into = freeze(i % 3 ? random(r) : project()), n = Object.keys(b.patches.blocks).length;
    nested += Number(n > 1); channels += Number(!!b.card.channels); most = Math.max(most, n);
    const print = printOf(b.patches.blocks[b.card.main.id]!, b.patches), one = fine(takeBlock(into, b, 'mine', { graph: 'root', at: [i, 0] })), q = ok(into, ...one.edits), two = fine(takeBlock(q, b, 'mine', { graph: 'root', at: [0, i] })), z = ok(q, ...two.edits);
    for (const [x, t] of [[q, one], [z, one], [z, two]] as const) { const at = x.blocks[t.use.slice(6)]!; assert.equal(printOf(at, x), print); assert.equal(at.from!.print, print); assert.equal(statusOf(x, t.use, { id: 'mine', blocks: [b] }), 'same'); }
    assert.notEqual(one.use, two.use); assert.notEqual(one.node, two.node);
    assert.equal(Object.keys(q.blocks).length, Object.keys(into.blocks).length + n); assert.equal(Object.keys(z.blocks).length, Object.keys(into.blocks).length + 2 * n);
    for (const key of ['blocks', 'channels'] as const) { const names = Object.values(z[key]).map(x => x.name), was = Object.values(into[key]).map(x => x.name); assert.equal(names.length - new Set(names).size, was.length - new Set(was).size, 'only free names'); }
    // What was there is there, untouched.
    for (const k of Object.keys(into.blocks)) assert.equal(z.blocks[k], into.blocks[k]);
    assert.equal(undo(did(createHistory(into), z)).now, into);
    if (i % 5 === 0) { const back = openProject(saveProject(z)); assert.ok(back.ok); assert.ok(isDeepStrictEqual(sortWires(back.project), sortWires(z))); assert.equal(printOf(back.project.blocks[one.use.slice(6)]!, back.project), print); }
    // Out of the other project it is still the same block.
    if (i % 5 === 1) { const again = keep(z, two.use).block; assert.equal(printOf(again.patches.blocks[again.card.main.id]!, again.patches), print); }
  }
  assert.ok(nested > 300 && channels > 300 && most > 3, `${nested} ${channels} ${most}`);
});
test('a print does not see places, order, names and ids; it sees everything else, also deep inside', () => {
  const p = project(), print = (q: Project, id = 'quiz') => printOf(q.blocks[id]!, q), was = print(p);
  assert.equal(print(ok(p, { do: 'moveNode', graph: 'block:quiz', id: 'square', at: [5, 900] }, { do: 'renamePart', as: 'block', id: 'quiz', name: 'Other' }, { do: 'setSheet', as: 'block', id: 'quiz', sheet: { about: 'x' } }, { do: 'changeState', machine: { graph: 'block:quiz', node: 'au', inside: ['ok'] }, id: 'p1', change: { at: [9, 9] } })), was);
  const turn = (v: unknown): unknown => Array.isArray(v) ? v.map(turn) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, k === 'wires' ? (x as unknown[]).map(turn).reverse() : turn(x)])) : v;
  assert.equal(print(turn(p) as Project), was);
  const outer = ok(p, { do: 'addPart', as: 'block', part: part('o', { q: stand('quiz') }) }), deep = print(outer, 'o');
  for (const e of [{ do: 'changeArrow', machine: { graph: 'block:quiz', node: 'au', inside: ['ok'] }, id: 'r1', change: { when: { after: 2001 } } }, { do: 'renameNode', graph: 'block:quiz', id: 'square', name: 'S' }, { do: 'disconnect', graph: 'block:quiz', from: ['square', 'Pressed'], to: ['au', 'right'] }, { do: 'setPins', as: 'block', id: 'quiz', inputs: [{ name: 'N', kind: 'number', value: 1 }] }] as Edit[]) assert.notEqual(print(ok(outer, e), 'o'), deep, e.do);
  // The order of the lights is decided by the places, so there a move is a change.
  const lights = (y: number) => { const b = part('l', { a: { use: 'artlux/box@1', at: [0, 0] }, b: { use: 'artlux/sphere@1', at: [0, y] }, r: { use: 'artlux/group-3d@1', at: [300, 0] } }); const use = Object.keys(LIBRARY).concat('artlux/renderer-3d@1').find(u => libraryPins(u, {})?.in.some(i => i.many && i.kind === 'entity'))!, pin = libraryPins(use, {})!.in.find(i => i.many && i.kind === 'entity')!.name; b.graph.nodes.r!.use = use; b.graph.wires = [{ from: ['a', 'Entity'], to: ['r', pin] }, { from: ['b', 'Entity'], to: ['r', pin] }]; return printOf(b, { blocks: { l: b }, pucks: {} }); };
  assert.equal(lights(100), lights(200)); assert.notEqual(lights(100), lights(-100));
});

test('on the page of a puck the order of the free widgets is a change; a place of its own or a small move is none', () => {
  const p = project(), print = (q: Project) => printOf(q.pucks.menu!, q), id = Object.keys(p.pucks)[0]!; assert.equal(id, 'menu');
  const go = (y: number, q = p) => ok(q, { do: 'moveNode', graph: 'puck:menu', id: 'light', at: [0, y] });
  assert.equal(print(go(100)), print(p)); assert.notEqual(print(go(-40)), print(p));
  const held = ok(p, { do: 'setSetting', graph: 'puck:menu', id: 'light', name: 'Place', value: { x: 90, y: 0 } }); assert.equal(print(go(-40, held)), print(held));
  assert.equal(print(ok(p, { do: 'moveNode', graph: 'puck:menu', id: 'page', at: [0, -400] })), print(p));
});
test('dropped on a state, that state plays it: one with only a number takes the name of the block', () => {
  const b = block('show', [part('show', {}, { outputs: [{ name: 'Wall', kind: 'picture' }] })], { name: 'Show' }), p = project(), at = { graph: 'root', node: 'logic' }, [s] = Object.keys(p.root.nodes.logic!.machine!.states), was = p.root.nodes.logic!.machine!;
  const t = fine(takeBlock(p, b, 'artlux', { state: at, at: [0, 0], into: s! })), m = ok(p, ...t.edits).root.nodes.logic!.machine!;
  assert.equal(t.state, s); assert.equal(m.states[s!]!.play, t.node); assert.equal(m.states[s!]!.name, was.states[s!]!.name); assert.equal(Object.keys(m.states).length, Object.keys(was.states).length); assert.deepEqual(m.arrows, was.arrows);
  const plain = ok(p, { do: 'changeState', machine: at, id: s!, change: { name: 'State 1' } }), q = ok(plain, ...fine(takeBlock(plain, b, 'artlux', { state: at, at: [0, 0], into: s! })).edits); assert.equal(q.root.nodes.logic!.machine!.states[s!]!.name, 'Show');
  no(takeBlock(p, b, 'artlux', { state: at, at: [0, 0], into: 'gone' }), /gone/);
});

test('dropped on the Logic it is a state, and what fits by its name is wired once', () => {
  const lamp: Part = part('show', {}, { outputs: [{ name: 'Wall', kind: 'picture' }, { name: '3D Scene', kind: 'picture' }, { name: 'Light', kind: 'colour' }, { name: 'Own', kind: 'number' }, { name: 'finished', kind: 'event' }] }), b = block('show', [lamp], { name: 'Show' });
  const start: Machine = { first: '', states: {}, arrows: [] }, n = (use: string, y: number, more: Partial<GraphNode> = {}): GraphNode => ({ use: `artlux/${use}@1`, at: [900, y], ...more });
  const p = freeze({ ...empty(), root: { nodes: { logic: { use: 'automata', at: [400, 0], machine: start }, table: n('table', 0), low: n('screen', 500), high: n('screen', 200), strip: n('led-strip', 700) }, wires: [] } } as Project);
  const to = { state: { graph: 'root', node: 'logic' }, at: [40, 60] as [number, number] }, t = fine(takeBlock(p, b, 'artlux', to)), q = ok(p, ...t.edits), m = q.root.nodes.logic!.machine!;
  assert.equal(m.first, t.state); assert.deepEqual(m.states[t.state!], { name: 'Show', at: [40, 60], play: t.node });
  assert.deepEqual(q.root.wires, [{ from: ['logic', 'Wall'], to: ['high', 'Picture'] }, { from: ['logic', '3D Scene'], to: ['table', '3D Scene'] }, { from: ['logic', 'Light'], to: ['strip', 'Colour'] }]);
  const t2 = fine(takeBlock(q, b, 'artlux', to)), z = ok(q, ...t2.edits); assert.deepEqual(z.root.wires, q.root.wires, 'only once'); assert.deepEqual(errors(z).filter(e => !/output/.test(e)), []);
  assert.deepEqual(Object.values(z.root.nodes.logic!.machine!.states).map(s => s.name), ['Show', 'Show 2']); assert.notDeepEqual(z.root.nodes[t2.node]!.at, z.root.nodes[t.node]!.at, 'not over each other');
  // Taken outputs are left alone.
  const busy = ok(p, { do: 'addNode', graph: 'root', id: 'pic', node: n('fill', 0) }, { do: 'connect', graph: 'root', from: ['pic', 'Picture'], to: ['high', 'Picture'] }), w = ok(busy, ...fine(takeBlock(busy, b, 'artlux', to)).edits);
  assert.ok(w.root.wires.some(x => x.from[1] === 'Wall' && x.to[0] === 'low'));
  no(takeBlock(p, b, 'artlux', { ...to, state: { graph: 'root', node: 'table' } }), /no Automata/);
  const inner = ok(project(), ...fine(takeBlock(project(), b, 'artlux', { state: { graph: 'block:quiz', node: 'au', inside: ['ok'] }, at: [0, 0] })).edits); assert.equal(Object.keys(inner.blocks.quiz!.graph.nodes.au!.machine!.states.ok!.inside!.states).length, 4);
});
test('a puck UI is taken on the first page, for a puck that has none', () => {
  const b = through(keep(project(), 'puck:menu').block), t = fine(takeBlock(project(), b, 'mine', { graph: 'root', at: [0, 0] })), q = ok(project(), ...t.edits);
  assert.equal(b.card.main.as, 'puck'); assert.ok(q.root.nodes[t.node]!.puck); assert.equal(statusOf(q, t.use, { id: 'mine', blocks: [b] }), 'same');
  no(takeBlock(project(), b, 'mine', { graph: 'block:quiz', at: [0, 0] }), /puck UI/); no(takeBlock(project(), b, 'mine', { state: { graph: 'root', node: 'logic' }, at: [0, 0] }), /puck UI/);
});
test('20 deep goes, 21 does not, and nothing that contains itself', () => {
  const deep = block('p0', chain(MAX_DEPTH)), t = fine(takeBlock(empty(), through(deep), 'x', { graph: 'root', at: [0, 0] })); assert.equal(Object.keys(ok(empty(), ...t.edits).blocks).length, MAX_DEPTH);
  no(takeBlock(empty(), block('p0', chain(MAX_DEPTH + 1)), 'x', { graph: 'root', at: [0, 0] }), /20/); no(takeBlock(empty(), block('p0', chain(5000)), 'x', { graph: 'root', at: [0, 0] }), /patches/);
  const inside = ok(empty(), { do: 'addPart', as: 'block', part: part('o') }, { do: 'addNode', graph: 'root', id: 'o', node: stand('o') }); no(takeBlock(inside, deep, 'x', { graph: 'block:o', at: [0, 0] }), /more than 20/);
  const ring = block('a', [part('a', { x: stand('b') }), part('b', { x: stand('a') })]); no(takeBlock(empty(), ring, 'x', { graph: 'root', at: [0, 0] }), /contains itself/);
  assert.equal(openBlock(saveBlock(ring)).ok, false); assert.equal(typeof printOf(ring.patches.blocks.a!, ring.patches), 'string', 'and nothing hangs');
  const own = broken(p => { p.blocks.water.graph.nodes.me = { use: 'block:water', at: [0, 0] }; }); no(keepBlock(own, 'water'), /contains itself/);
});

/** The block Quiz with other pins, as its next version. */
const next = (b: LibraryBlock, change: (p: Part) => void, version = 2): LibraryBlock => { const c: LibraryBlock = JSON.parse(JSON.stringify(b)); c.card.version = version; change(c.patches.blocks[c.card.main.id]!); return freeze(c); };
test('an update keeps every wire, value and state that still fits, and names the rest before', () => {
  const src = project(), b = through(keep(src, 'stones').block), t = fine(takeBlock(src, b, 'mine', { state: { graph: 'root', node: 'logic' }, at: [0, 500] }));
  const own = Object.keys(ok(src, ...t.edits).blocks).find(k => !src.blocks[k])!, use = `block:${own}`;
  const p = ok(src, ...t.edits, { do: 'addNode', graph: 'root', id: 'free', node: { use, at: [0, 0] } }, { do: 'connect', graph: 'root', from: ['sea', 'Film'], to: ['free', 'Film 1'] }, { do: 'connect', graph: 'root', from: ['dunes', 'Film'], to: [t.node, 'Film 2'] }, { do: 'connect', graph: 'root', from: ['sea', 'Film'], to: [t.node, 'Film 1'] },
    { do: 'setInput', graph: 'root', id: t.node, name: 'Time Of Day', input: { channel: 'hour' } }, { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'z', from: t.state!, to: 'rest', when: { block: 'finished' } } });
  const lib = (x: LibraryBlock) => ({ id: 'mine', blocks: [x] }), b2 = next(b, x => { x.inputs = x.inputs.filter(i => i.name !== 'Film 2').concat({ name: 'Title', kind: 'text', value: 'New' }); x.graph.wires = x.graph.wires.filter(w => w.from[1] !== 'Film 2'); });
  assert.equal(statusOf(p, own, lib(b)), 'same'); assert.equal(statusOf(p, own, lib(b2)), 'update'); assert.equal(statusOf(p, own, []), 'unknown library'); assert.equal(statusOf(p, own, { id: 'mine', blocks: [] }), 'unknown library'); assert.equal(statusOf(p, 'water', lib(b)), null);
  const u = fine(updateBlock(p, own, b2, 'mine')), q = ok(p, ...u.edits);
  assert.deepEqual(u.lost.map(l => [l.node, l.pin]), [[t.node, 'Film 2']]);
  assert.equal(statusOf(q, own, lib(b2)), 'same'); assert.equal(q.blocks[own]!.name, p.blocks[own]!.name); assert.equal(q.blocks[own]!.from!.version, 2);
  assert.deepEqual(q.root.nodes[t.node], p.root.nodes[t.node]); assert.deepEqual(q.root.nodes.logic, p.root.nodes.logic);
  const lines = (x: Project) => x.root.wires.map(w => JSON.stringify(w)).sort(); assert.deepEqual(lines(q), lines(p).filter(w => !(w.includes(`"${t.node}"`) && w.includes('Film 2'))));
  assert.equal(undo(did(createHistory(p), q)).now, p);
  // Changed inside, and an output of another kind: the wire of the Logic is cut and named.
  const b3 = next(b, x => { x.outputs = x.outputs.map(o => (o.name === 'Wall' ? { name: 'Wall', kind: 'number' as const } : o)).filter(o => o.name !== 'finished'); x.graph.wires = x.graph.wires.filter(w => w.to[1] !== 'Wall' && w.to[1] !== 'finished'); }, 3);
  const only = ok(p, ...(['rest', 'day', 'eve', 'quiz'] as const).map((id): Edit => ({ do: 'changeState', machine: { graph: 'root', node: 'logic' }, id, change: { play: null } })), { do: 'setSetting', graph: use, id: 'tl', name: 'Length', value: 5 });
  assert.equal(statusOf(only, own, lib(b)), 'changed'); assert.equal(statusOf(only, own, lib(b3)), 'changed and update');
  const v = fine(updateBlock(only, own, b3, 'mine')), z = ok(only, ...v.edits); assert.ok(v.lost.some(l => l.node === 'logic' && l.pin === 'Wall')); assert.ok(v.lost.some(l => /finished/.test(l.text))); assert.ok(!z.root.wires.some(w => w.from[0] === 'logic' && w.from[1] === 'Wall')); assert.ok(z.root.wires.some(w => w.from[0] === 'logic' && w.from[1] === 'Strip'));
  // Put back: only the version it was taken from.
  no(putBack(only, own, b3, 'mine'), /version 1/); const back = ok(only, ...fine(putBack(only, own, b, 'mine')).edits); assert.equal(statusOf(back, own, lib(b)), 'same');
  no(updateBlock(p, 'water', b2, 'mine'), /made here/); no(updateBlock(p, own, b2, 'team'), /is no copy of/);
});
test('an update keeps the channels of the copy and takes the old patches away, but not those others use', () => {
  let src = ok(project(), { do: 'addPart', as: 'block', part: part('card', { q: stand('quiz') }) }); src = ok(src, { do: 'addPart', as: 'block', part: part('game', { c: stand('card') }) });
  const b = through(keep(src, 'game').block), t = fine(takeBlock(src, b, 'mine', { graph: 'root', at: [0, 0] })), p = ok(src, ...t.edits), own = t.use.slice(6);
  assert.deepEqual(Object.values(p.channels).map(c => c.name).filter(n => /score/.test(n)), ['game/score', 'game/score 2']);
  const b2 = next(b, x => { x.graph.nodes.c!.at = [7, 7]; x.inputs = [{ name: 'N', kind: 'number', value: 1 }]; }), q = ok(p, ...fine(updateBlock(p, own, b2, 'mine')).edits);
  assert.deepEqual(q.channels, p.channels); assert.deepEqual(Object.keys(q.blocks).sort(), Object.keys(p.blocks).sort());
  const card = p.blocks[own]!.graph.nodes.c!.use, shared = ok(p, { do: 'addNode', graph: 'root', id: 'also', node: { use: card, at: [0, 0] } }), z = ok(shared, ...fine(updateBlock(shared, own, b2, 'mine')).edits);
  assert.equal(z.blocks[card.slice(6)], shared.blocks[card.slice(6)]); assert.equal(Object.keys(z.blocks).length, Object.keys(p.blocks).length + 2);
  const [k] = Object.keys(b.card.channels!); assert.ok(k);
});
test('random blocks are updated: the same version changes nothing, whatever stands around', () => {
  const r = dice(5); let wired = 0;
  for (let i = 0; i < 200; i++) {
    const src = random(r), b = through(keep(src, Object.keys(src.blocks).at(-1)!).block), into = random(r), t = fine(takeBlock(into, b, 'mine', { graph: 'root', at: [0, 0] })), own = t.use.slice(6);
    let p = ok(into, ...t.edits, { do: 'addNode', graph: 'root', id: 'zz', node: { use: t.use, at: [50, 50] } });
    for (const o of p.blocks[own]!.outputs) for (const n of p.blocks[own]!.inputs) { const x = applyEdits(p, [{ do: 'connect', graph: 'root', from: [t.node, o.name], to: ['zz', n.name] }], libraryPins); if (x.ok) p = x.project; }
    wired += Number(p.root.wires.length > 0);
    const u = fine(updateBlock(p, own, b, 'mine')), q = ok(p, ...u.edits); assert.deepEqual(u.lost, []); assert.ok(isDeepStrictEqual(sortWires(q), sortWires(p)));
    const own2 = fine(makeOwn(p, 'root', 'zz')), z = ok(p, ...own2.edits); assert.equal(printOf(z.blocks[own2.use.slice(6)]!, z), printOf(p.blocks[own]!, p)); assert.equal(z.root.wires.length, p.root.wires.length); assert.deepEqual(z.channels, p.channels); assert.equal(z.blocks[own], p.blocks[own]);
  }
  assert.ok(wired > 40, String(wired));
});

test('make it its own: one node, with its state, its films and its patches; the other one stays', () => {
  const p = project(), r = fine(makeOwn(p, 'root', 'eve')), q = ok(p, ...r.edits);
  assert.equal(q.root.nodes.eve!.use, r.use); assert.equal(q.root.nodes.day!.use, 'block:stones'); assert.deepEqual({ ...q.root.nodes.eve, use: '' }, { ...p.root.nodes.eve, use: '' }); assert.deepEqual(q.root.nodes.logic, p.root.nodes.logic);
  assert.deepEqual(sortWires(q).root.wires, sortWires(p).root.wires); assert.equal(q.blocks.stones, p.blocks.stones); assert.equal(q.blocks[r.use.slice(6)]!.name, 'Stones 2');
  no(makeOwn(p, 'root', 'water'), /only here/); no(makeOwn(p, 'root', 'logic'), /Only a block/); no(makeOwn(q, 'root', 'eve'), /only here/);
  assert.deepEqual(usesOf(p, 'stones').map(u => [u.node, u.states.map(s => s.id)]), [['day', ['day']], ['eve', ['eve']]]); assert.deepEqual(usesOf(p, 'zz'), []);
});

test('kept: no film goes with it, and what lacks is said', () => {
  const p = ok(pinned(project(), [{ name: 'Value 2', kind: 'number' }, { name: 'Film', kind: 'content' }, { name: 'Height', kind: 'number' }]),
    { do: 'addNode', graph: 'block:water', id: 'f', node: { use: 'artlux/video-file@1', at: [0, 900], set: { File: 'assets/private/sea.mp4' } } }, { do: 'addNode', graph: 'block:water', id: 'ndi', node: { use: 'artlux/ndi-receiver@1', at: [0, 900], set: { Source: 'STUDIO-PC (CAM)' } } },
    { do: 'addNode', graph: 'block:water', id: 'code', node: { use: 'artlux/three@1', at: [0, 900], set: { Code: '// C:\\Users\\me\\x.js\nfetch("http://10.1.2.3/a")' } } });
  const k = fine(keepBlock(p, 'water', { library: 'mine' })), all = JSON.stringify([k.block, k.origin]); assert.doesNotMatch(all, /sea\.mp4|STUDIO/); assert.equal(k.block.code, true);
  for (const re of [/sentence/, /"Value 2"/, /example for "Film"/, /path of this PC/, /address of a machine/, /address of the web/]) assert.ok(k.missing.some(m => re.test(m)), String(re)); assert.ok(!k.missing.some(m => /Height/.test(m)));
  for (const re of [/sea\.mp4/, /STUDIO/, /sea\/speed/, /code/]) assert.ok(k.lines.some(l => re.test(l)), String(re));
  // Kept from here, it is this very block: no change is told.
  const q = ok(p, { do: 'setOrigin', as: 'block', id: 'water', from: k.origin! }); assert.equal(statusOf(q, 'water', { id: 'mine', blocks: [k.block] }), 'same');
  const two = keep(p, 'water', { was: k.block.card, name: 'Con' }); assert.deepEqual([two.block.card.id, two.block.card.version], [k.block.card.id, 2]);
  assert.equal(keep(p, 'water', { name: 'Con' }).block.card.id, 'block-con'); assert.equal(keep(p, 'water', { name: 'Été  2' }).block.card.id, 'ete-2'); assert.equal(keep(p, 'water', { name: '水', taken: ['block'] }).block.card.id, 'block_2');
  assert.deepEqual(keep(ok(project(), { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Film', kind: 'content' }] }), 'water', { example: { Film: 'waves.mp4' } }).missing, []); no(keepBlock(p, 'nobody'), /no block/);
});

test('hostile and damaged blocks are told, and never throw', () => {
  const good = saveBlock(keep(project(), 'quiz').block), change = (path: string, f: (d: any) => void) => { const d = JSON.parse(good[path]!); f(d); return { ...good, [path]: JSON.stringify(d) }; };
  assert.ok(openBlock(good).ok);
  const { 'patches/quiz.json': _, ...without } = good, bad: [Record<string, string>, RegExp][] = [
    [{}, /missing/], [without, /main patch/], [{ ...good, 'block.json': '{' }, /damaged/], [{ ...good, 'patches/quiz.json': '[]' }, /object/], [change('block.json', d => { d.format = 9; }), /newer version/], [change('block.json', d => { d.main.id = '../x'; }), /id/], [change('block.json', d => { d.id = '../../x'; }), /id/], [change('block.json', d => { d.version = 0.5; }), /whole/],
    [change('block.json', d => { d.sheet.about = 'x'.repeat(5000); }), /400/], [change('block.json', d => { d.sheet.shelf = 'Drugs'; }), /one of/], [{ ...good, 'block.json': good['block.json']!.replace('"sheet"', '"__proto__": {"a": 1}, "sheet"') }, /reserved/], [change('patches/quiz.json', d => { d.id = 'other'; }), /its id says/],
    [change('patches/quiz.json', d => { d.graph.nodes.t = { use: 'artlux/table@1', at: [0, 0] }; }), /room/], [change('patches/quiz.json', d => { d.graph.nodes.t = { use: 'artlux/warp-core@7', at: [0, 0] }; }), /no node/], [change('patches/quiz.json', d => { d.graph.nodes.t = { use: 'block:gone', at: [0, 0] }; }), /missing/], [change('patches/quiz.json', d => { d.graph.nodes.t = { use: 'puck:quiz', at: [0, 0] }; }), /puck UI/],
    [change('block.json', d => { delete d.channels; }), /no channel/], [{ ...good, 'patches/Quiz.json': good['patches/quiz.json']!.replace('"id": "quiz"', '"id": "Quiz"') }, /capitals/],
  ];
  for (const [files, why] of bad) { const r = openBlock(files); assert.ok(!r.ok, String(why)); assert.match(r.reason, why); }
  const film = saveBlock(keep(ok(project(), { do: 'setPins', as: 'block', id: 'quiz', inputs: [{ name: 'Film', kind: 'content' }] }), 'quiz').block); for (const v of ['../../x', 'C:/x.mp4', '/etc/x', 'a/../b', 'a/b/c/d', 'con.mp4', '.x', 'x.']) { const d = JSON.parse(film['block.json']!); d.example = { Film: v }; assert.equal(openBlock({ ...film, 'block.json': JSON.stringify(d) }).ok, false, v); }
  for (const b of [null, {}, { card: 1 }, { card: {}, patches: {} }, { card: keep(project(), 'quiz').block.card, patches: null }]) no(takeBlock(project(), b as never, 'x', { graph: 'root', at: [0, 0] }), /cannot be/);
  // Random damage: a letter gone, a letter more.
  const r = dice(3); for (let i = 0; i < 2000; i++) { const path = r.of(Object.keys(good)), t = good[path]!, at = r.int(t.length), x = openBlock({ ...good, [path]: t.slice(0, at) + r.of(['', '0', '"', '{', '-', 'e']) + t.slice(at + r.int(3)) }); if (x.ok) saveBlock(x.block); else assert.ok(x.reason); }
  const disk = { id: 'team', name: 'Team', blocks: [{ folder: 'bad', files: bad[2]![0] }, { folder: 'quiz', files: good, look: 'look.webp' }, { folder: 'quiz copy', files: good }], broken: [{ folder: 'x', why: 'y' }] };
  const { view, folders } = openLibrary(disk, { kind: 'team', canWrite: true, look: (f, l) => `ix://${f}/${l}` }); assert.deepEqual(view.broken.map(b => b.folder), ['x', 'bad', 'quiz copy']); assert.equal(view.blocks.length, 1); assert.equal(view.blocks[0]!.look, 'ix://quiz/look.webp'); assert.deepEqual(folders, { quiz: 'quiz' });
  const away = openLibrary({ id: null, name: '', blocks: [], broken: [], away: 'gone' }, { kind: 'team', canWrite: true, last: { id: 'team', name: 'Team' } }).view; assert.deepEqual([away.id, away.name, away.canWrite, away.away], ['team', 'Team', false, 'gone']);
});

test('what lacks on the first page is short, has a place, and is said once', () => {
  assert.deepEqual(lacking(project()), []);
  const p = ok(project(), { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Film', kind: 'content' }, { name: 'Logo', kind: 'content', more: true }] }, { do: 'setSheet', as: 'block', id: 'water', sheet: { needs: ['film', 'light'] } },
    { do: 'removeArrow', machine: { graph: 'root', node: 'logic' }, id: 'a1' }, { do: 'addNode', graph: 'root', id: 'spare', node: { use: 'block:quiz', at: [0, 5000] } }, { do: 'removeNode', graph: 'root', id: 'strip' });
  assert.deepEqual(lacking(p), [{ text: 'Water needs a film', graph: 'root', node: 'water', pin: 'Film' }, { text: 'Water needs a light', graph: 'root', node: 'water' }, { text: 'Evening: nothing leads to it', graph: 'root', node: 'logic', state: 'eve' }, { text: 'Quiz: no state plays it, and nobody sees it', graph: 'root', node: 'spare' }]);
  assert.deepEqual(lacking(ok(p, { do: 'connect', graph: 'root', from: ['spare', 'Wall'], to: ['switch', 'In'] })).filter(l => l.node === 'spare'), []);
});
test('a library of 100 blocks opens quickly', () => {
  const b = keep(project(), 'quiz').block, t0 = performance.now(), r = openLibrary({ id: 'l', name: 'L', broken: [], blocks: Array.from({ length: 100 }, (_, i) => ({ folder: `q${i}`, files: saveBlock({ ...b, card: { ...b.card, id: `q${i}` } }) })) }, { kind: 'mine', canWrite: true }), open = performance.now() - t0;
  assert.equal(r.view.blocks.length, 100); assert.ok(open < 2000, `${open} ms`);
});
test('a played block may give a light that nobody takes', () => {
  const lone = (name: string) => { const p = ok(empty(), { do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', at: [0, 0], machine: { first: '', states: {}, arrows: [] } } }), t = fine(takeBlock(p, block('x', [part('x', {}, { outputs: [{ name, kind: 'colour' }] })]), 'artlux', { state: { graph: 'root', node: 'logic' }, at: [0, 0] })); return checkProject(ok(p, ...t.edits), libraryPins).filter(x => x.text.includes(`gives "${name}"`)).length; };
  assert.deepEqual([lone('Light'), lone('Lamp')], [0, 1]);
});
test('a patch whose name is taken says which block it came with', () => {
  const b = (id: string, name: string) => block(id, [part(id, { in: { use: 'in', at: [0, 0] }, x: stand('veil') }, { name }), part('veil', {}, { name: 'Veil', inputs: [{ name: 'Mine', kind: 'number', value: id === 'one' ? 1 : 2 }] })], { id, name });
  let p = empty(); for (const x of [b('one', 'One'), b('two', 'Two')]) p = ok(p, ...fine(takeBlock(p, x, 'artlux', { graph: 'root', at: [0, 0] })).edits);
  assert.deepEqual(Object.values(p.blocks).map(x => x.name).sort(), ['One', 'Two', 'Veil', 'Veil of Two']);
});
