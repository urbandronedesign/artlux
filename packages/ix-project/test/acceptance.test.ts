// Acceptance tests of ix-project, written from build.md §3–§5 and the contracts, not from the code.
// They work as an author would: an empty project, edit by edit, then save, reopen, rename, undo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Edit, Project, SavedMapping, Problem, GraphNode, Part, Channel, Output } from '@artlux/ix-contracts';
import { openProject, saveProject, applyEdits, checkProject, createHistory, did, undo, redo, pinsOfNode, extractBlock, copyNodes, pasteNodes } from '../src/index.ts';

// ---------------------------------------------------------------- helpers
const clone = <T>(x: T): T => structuredClone(x);
const errors = (p: Project): Problem[] => checkProject(p, libraryPins).filter(x => x.level === 'error');
const noErrors = (p: Project, why = '') => assert.deepEqual(errors(p), [], why);
const hasError = (p: Project, why: string) => assert.ok(errors(p).length > 0, `no error for: ${why}`);
const ok = (p: Project, ...edits: Edit[]): Project => {
  const before = clone(p), r = applyEdits(p, edits, libraryPins);
  assert.deepEqual(p, before, 'the input of applyEdits was changed');
  if (!r.ok) assert.fail(`refused edit ${r.index} (${edits[r.index]?.do}): ${r.reason}`);
  return r.project;
};
const readable = (reason: string) => {
  assert.equal(typeof reason, 'string');
  assert.ok(reason.length >= 8 && /[a-z]{3}/i.test(reason) && !/TypeError|undefined|\[object|\n\s+at /.test(reason), `unreadable reason: ${reason}`);
};
/** Refused, with a reason, and nothing changed. Returns the reason. */
const no = (p: Project, ...edits: Edit[]): string => {
  const before = clone(p), r = applyEdits(p, edits, libraryPins);
  assert.deepEqual(p, before, 'a refused edit changed the project');
  if (r.ok) assert.fail(`accepted: ${JSON.stringify(edits)}`);
  assert.ok(!('project' in r), 'a refusal gives no project');
  readable(r.reason);
  return r.reason;
};
/** A wrong thing may be refused by the edit or reported by the check; it may not pass silently. */
const refusedOrError = (p: Project, why: string, ...edits: Edit[]) => {
  const r = applyEdits(p, edits, libraryPins);
  if (r.ok) hasError(r.project, why); else readable(r.reason);
};
const node = (use: string, x = 0, y = 0, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, y], ...more });
const ch = (name: string, more: Partial<Channel> = {}): Channel => ({ name, kind: 'number', start: 0, min: 0, max: 100, of: 'table', write: 'all', ...more });
const strip = (more: Partial<Extract<Output, { kind: 'strip' }>> = {}): Output => ({ kind: 'strip', name: 'Strip', count: 120, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more });
const emptyProject = (): Project => ({ format: 1, name: 'Piece', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const part = (id: string, name: string, outputs: Part['outputs'] = [{ name: 'Level', kind: 'number' }, { name: 'finished', kind: 'event' }]): Part =>
  ({ format: 1, id, name, inputs: [{ name: 'Depth', kind: 'number' }], outputs, graph: { nodes: { in: node('in'), out: node('out', 600, 0) }, wires: [] } });

const AU = { graph: 'root', node: 'logic' };
const INNER = { graph: 'root', node: 'logic', inside: ['play'] };
/** A small piece, made the way an author makes it: one edit at a time. */
function piece(): Project {
  let p = emptyProject();
  const edits: Edit[] = [
    { do: 'setChannel', id: 'score', channel: ch('game/score', { write: 'logic' }) },
    { do: 'setChannel', id: 'speed', channel: ch('sea/speed', { start: 0.5, max: 4 }) },
    { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } },
    { do: 'setOutput', id: 'lamp', output: strip() },
    { do: 'addPart', as: 'block', part: part('water', 'Water') },
    { do: 'addNode', graph: 'block:water', id: 'lfo', node: node('artlux/lfo@1', 200, 0) },
    { do: 'addNode', graph: 'block:water', id: 'mul', node: node('artlux/multiply@1', 400, 0) },
    { do: 'setInput', graph: 'block:water', id: 'lfo', name: 'Speed', input: { channel: 'speed' } },
    { do: 'connect', graph: 'block:water', from: ['lfo', 'Wave'], to: ['mul', 'A'] },
    { do: 'connect', graph: 'block:water', from: ['in', 'Depth'], to: ['mul', 'B'] },
    { do: 'connect', graph: 'block:water', from: ['mul', 'Result'], to: ['out', 'Level'] },
    { do: 'addPart', as: 'puck', part: { ...part('menu', 'PuckUI', [{ name: 'Go', kind: 'event' }]), inputs: [] } },
    { do: 'addNode', graph: 'puck:menu', id: 'go', node: node('artlux/button@1', 200, 0, { name: 'Go', set: { 'On Page': 'Menu' } }) },
    { do: 'connect', graph: 'puck:menu', from: ['go', 'Pressed'], to: ['out', 'Go'] },
    { do: 'addNode', graph: 'root', id: 'puck', node: node('puck:menu', 0, 0) },
    { do: 'addNode', graph: 'root', id: 'sea', node: node('block:water', 200, 100) },
    { do: 'addNode', graph: 'root', id: 'logic', node: node('automata', 400, 0, { name: 'Logic', machine: { first: 'rest', states: { rest: { name: 'Rest', at: [0, 0] } }, arrows: [] } }) },
    { do: 'addState', machine: AU, id: 'play', state: { name: 'Play', at: [200, 0], play: 'sea', inside: { first: 'one', states: { one: { name: 'One', at: [0, 0] } }, arrows: [] } } },
    { do: 'addState', machine: INNER, id: 'end', state: { name: 'End', at: [200, 0], end: true } },
    { do: 'addArrow', machine: INNER, arrow: { id: 'i1', from: 'one', to: 'end', when: { word: 'tap' } } },
    { do: 'addArrow', machine: AU, arrow: { id: 'a1', from: 'rest', to: 'play', when: { word: 'go' } } },
    { do: 'addArrow', machine: AU, arrow: { id: 'a2', from: 'play', to: 'rest', when: { states: 'finished' }, if: { all: [{ channel: 'score', op: 'below', value: 10 }] } } },
    { do: 'addArrow', machine: AU, arrow: { id: 'a3', from: 'play', to: 'rest', when: { after: 5000 } } },
    { do: 'changeState', machine: AU, id: 'rest', change: { sets: [{ channel: 'score', add: 1 }] } },
    { do: 'connect', graph: 'root', from: ['puck', 'Go'], to: ['logic', 'go'] },
    { do: 'addNode', graph: 'root', id: 'strip', node: node('artlux/led-strip@1', 800, 0, { set: { Output: 'lamp' } }) },
    { do: 'connect', graph: 'root', from: ['logic', 'Level'], to: ['strip', 'Colour'] },
  ];
  for (const e of edits) p = ok(p, e);
  return p;
}
const reopen = (p: Project) => {
  const r = openProject(saveProject(p));
  if (!r.ok) assert.fail(`cannot reopen: ${r.reason}`);
  return r;
};

// ---------------------------------------------------------------- the piece
/** Saving writes the wires sorted: their order means nothing. */
const inOrder = <T>(v: T): T => JSON.parse(JSON.stringify(v, (k, x) => (k === 'wires' && Array.isArray(x) ? [...x].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : x)));
test('a piece built edit by edit is good, saved and reopened the same', () => {
  const p = piece();
  noErrors(p);
  const r = reopen(p);
  assert.deepEqual(inOrder(r.project), inOrder(p));
  assert.deepEqual(r.problems.filter(x => x.level === 'error'), []);
  assert.deepEqual(saveProject(r.project), saveProject(p));
});

test('one list of all the edits gives the same as one at a time', () => {
  const p = piece();
  const edits: Edit[] = [{ do: 'moveNode', graph: 'root', id: 'sea', at: [1, 2] }, { do: 'renameNode', graph: 'root', id: 'sea', name: 'Sea' }];
  assert.deepEqual(ok(p, ...edits), ok(ok(p, edits[0]!), edits[1]!));
});

test('the files are the ones the specification names', () => {
  const files = saveProject(piece());
  assert.deepEqual(Object.keys(files).sort(), ['blocks/water.json', 'channels.json', 'project.json', 'pucks/menu.json', 'room.json']);
  for (const [path, text] of Object.entries(files)) assert.equal(JSON.parse(text).format, 1, `${path} has no format`);
});

test('the test project of the contracts has no error and survives saving', () => {
  const p = autumn();
  noErrors(p);
  assert.deepEqual(inOrder(reopen(p).project), inOrder(p));
});

test('pins of the nodes of a project', () => {
  const p = piece();
  const names = (g: string, id: string) => { const x = pinsOfNode(p, g, id, libraryPins); assert.ok(x, `${g} ${id}`); return { in: x.in.map(i => i.name), out: x.out.map(o => o.name) }; };
  const au = names('root', 'logic');
  for (const w of ['go', 'tap']) assert.ok(au.in.includes(w), `word ${w} is an input, also from an inside machine`);
  for (const o of ['Level', 'State', 'finished']) assert.ok(au.out.includes(o), `automata gives ${o}`);
  assert.ok(names('root', 'sea').in.includes('Depth'));
  assert.ok(names('root', 'sea').out.includes('Level'));
  assert.ok(names('block:water', 'in').out.includes('Depth'));
  assert.ok(names('block:water', 'in').out.includes('start'));
  assert.ok(names('block:water', 'out').in.includes('Level'));
  assert.ok(names('root', 'puck').out.includes('Go'));
  assert.equal(pinsOfNode(p, 'root', 'nothing', libraryPins), null);
});

// ---------------------------------------------------------------- renaming loses nothing
test('renaming nodes, parts, states, channels and outputs loses nothing', () => {
  const p = piece();
  const q = ok(p,
    { do: 'renameNode', graph: 'root', id: 'sea', name: 'TheSea' },
    { do: 'renamePart', as: 'block', id: 'water', name: 'Ocean' },
    { do: 'renamePart', as: 'puck', id: 'menu', name: 'Menu2' },
    { do: 'changeState', machine: AU, id: 'play', change: { name: 'Playing' } },
    { do: 'setChannel', id: 'speed', channel: { ...p.channels.speed!, name: 'sea/pace' } },
    { do: 'setOutput', id: 'lamp', output: strip({ name: 'Lamp' }) });
  noErrors(q);
  assert.equal(q.blocks.water!.name, 'Ocean');
  assert.equal(q.pucks.menu!.name, 'Menu2');
  assert.equal(q.root.nodes.sea!.name, 'TheSea');
  assert.deepEqual(q.root.wires, p.root.wires);
  assert.deepEqual(q.blocks.water!.graph, p.blocks.water!.graph);
  assert.deepEqual(q.root.nodes.logic!.machine!.states.play!.inside, p.root.nodes.logic!.machine!.states.play!.inside);
  assert.deepEqual(q.root.nodes.logic!.machine!.arrows, p.root.nodes.logic!.machine!.arrows);
});

test('renamePin keeps every wire, inside and outside', () => {
  const p = piece();
  const q = ok(p, { do: 'renamePin', as: 'block', id: 'water', side: 'out', from: 'Level', to: 'Height' },
    { do: 'renamePin', as: 'block', id: 'water', side: 'in', from: 'Depth', to: 'Deep' },
    { do: 'renamePin', as: 'puck', id: 'menu', side: 'out', from: 'Go', to: 'Begin' });
  noErrors(q);
  assert.equal(q.root.wires.length, p.root.wires.length);
  assert.equal(q.blocks.water!.graph.wires.length, p.blocks.water!.graph.wires.length);
  assert.ok(q.root.wires.some(w => w.from[0] === 'logic' && w.from[1] === 'Height'));
  assert.ok(q.root.wires.some(w => w.from[0] === 'puck' && w.from[1] === 'Begin'));
  assert.ok(q.blocks.water!.graph.wires.some(w => w.from[0] === 'in' && w.from[1] === 'Deep'));
  assert.ok(q.blocks.water!.graph.wires.some(w => w.to[0] === 'out' && w.to[1] === 'Height'));
});

test('renamePin of an input keeps what a block node was given', () => {
  const p = ok(piece(), { do: 'setInput', graph: 'root', id: 'sea', name: 'Depth', input: { value: 3 } });
  const q = ok(p, { do: 'renamePin', as: 'block', id: 'water', side: 'in', from: 'Depth', to: 'Deep' });
  assert.deepEqual(q.root.nodes.sea!.in, { Deep: { value: 3 } });
  noErrors(q);
});

test('renameWord renames the arrows of all levels and keeps the wires', () => {
  const p = ok(piece(), { do: 'connect', graph: 'root', from: ['puck', 'Go'], to: ['logic', 'tap'] });
  const q = ok(p, { do: 'renameWord', graph: 'root', node: 'logic', from: 'tap', to: 'touch' }, { do: 'renameWord', graph: 'root', node: 'logic', from: 'go', to: 'begin' });
  noErrors(q);
  const m = q.root.nodes.logic!.machine!;
  assert.deepEqual(m.states.play!.inside!.arrows[0]!.when, { word: 'touch' });
  assert.deepEqual(m.arrows[0]!.when, { word: 'begin' });
  assert.deepEqual(q.root.wires.filter(w => w.to[0] === 'logic').map(w => w.to[1]).sort(), ['begin', 'touch']);
});

// ---------------------------------------------------------------- every kind of edit, once yes and once no
const HALL: SavedMapping = { format: 1, id: 'hall', name: 'Hall', at: '2026-01-01T10:00:00.000Z', screens: { a: { name: 'Wall', width: 1280, height: 800 } } };
const KINDS: Record<Edit['do'], { yes: Edit[]; no: Edit; after?: (q: Project) => void }> = {
  addNode: { yes: [{ do: 'addNode', graph: 'root', id: 'h', node: node('artlux/hour-to-value@1') }], no: { do: 'addNode', graph: 'root', id: 'sea', node: node('artlux/lfo@1') } },
  removeNode: { yes: [{ do: 'removeNode', graph: 'root', id: 'strip' }], no: { do: 'removeNode', graph: 'root', id: 'ghost' }, after: q => { assert.equal(q.root.nodes.strip, undefined); assert.ok(!q.root.wires.some(w => w.to[0] === 'strip')); } },
  moveNode: { yes: [{ do: 'moveNode', graph: 'root', id: 'sea', at: [7, 8] }], no: { do: 'moveNode', graph: 'root', id: 'ghost', at: [1, 1] }, after: q => assert.deepEqual(q.root.nodes.sea!.at, [7, 8]) },
  renameNode: { yes: [{ do: 'renameNode', graph: 'root', id: 'sea', name: 'N' }], no: { do: 'renameNode', graph: 'root', id: 'ghost', name: 'N' } },
  setPuck: { yes: [{ do: 'setPuck', graph: 'root', id: 'puck', puck: 2 }], no: { do: 'setPuck', graph: 'root', id: 'ghost', puck: 1 }, after: q => assert.equal(q.root.nodes.puck!.puck, 2) },
  setSetting: { yes: [{ do: 'setSetting', graph: 'puck:menu', id: 'go', name: 'On Page', value: 'Other' }], no: { do: 'setSetting', graph: 'puck:menu', id: 'ghost', name: 'On Page', value: 'x' }, after: q => assert.equal(q.pucks.menu!.graph.nodes.go!.set!['On Page'], 'Other') },
  setInput: { yes: [{ do: 'setInput', graph: 'block:water', id: 'mul', name: 'A', input: { value: 2 } }], no: { do: 'setInput', graph: 'block:water', id: 'mul', name: 'Nope', input: { value: 2 } }, after: q => { assert.deepEqual(q.blocks.water!.graph.nodes.mul!.in!.A, { value: 2 }); assert.ok(!q.blocks.water!.graph.wires.some(w => w.to[0] === 'mul' && w.to[1] === 'A'), 'the wire on that input is removed'); } },
  connect: { yes: [{ do: 'connect', graph: 'block:water', from: ['in', 'Depth'], to: ['mul', 'A'] }], no: { do: 'connect', graph: 'root', from: ['puck', 'Go'], to: ['strip', 'Colour'] }, after: q => assert.deepEqual(q.blocks.water!.graph.wires.filter(w => w.to[0] === 'mul' && w.to[1] === 'A').map(w => w.from), [['in', 'Depth']], 'the new wire replaces the old one') },
  disconnect: { yes: [{ do: 'disconnect', graph: 'root', from: ['logic', 'Level'], to: ['strip', 'Colour'] }], no: { do: 'disconnect', graph: 'root', from: ['sea', 'Level'], to: ['strip', 'Colour'] }, after: q => assert.equal(q.root.wires.length, 1) },
  addState: { yes: [{ do: 'addState', machine: AU, id: 's3', state: { name: 'Three', at: [0, 0] } }], no: { do: 'addState', machine: AU, id: 'rest', state: { name: 'Again', at: [0, 0] } } },
  changeState: { yes: [{ do: 'removeArrow', machine: AU, id: 'a2' }, { do: 'changeState', machine: AU, id: 'play', change: { play: null, inside: null, end: true } }, { do: 'changeState', machine: AU, id: 'play', change: { end: null } }], no: { do: 'changeState', machine: AU, id: 'ghost', change: { name: 'x' } }, after: q => { const s = q.root.nodes.logic!.machine!.states.play!; assert.deepEqual(Object.keys(s).filter(k => s[k as keyof typeof s] !== undefined).sort(), ['at', 'name']); } },
  removeState: { yes: [{ do: 'removeState', machine: AU, id: 'play' }], no: { do: 'removeState', machine: AU, id: 'rest' }, after: q => { assert.deepEqual(q.root.nodes.logic!.machine!.arrows, [], 'a state takes its arrows'); assert.equal(q.root.nodes.logic!.machine!.states.play, undefined); } },
  setFirst: { yes: [{ do: 'setFirst', machine: AU, id: 'play' }], no: { do: 'setFirst', machine: AU, id: 'ghost' }, after: q => assert.equal(q.root.nodes.logic!.machine!.first, 'play') },
  addArrow: { yes: [{ do: 'addArrow', machine: AU, arrow: { id: 'a9', from: 'rest', to: 'play', when: { after: 1 } }, before: 'a2' }], no: { do: 'addArrow', machine: AU, arrow: { id: 'a9', from: 'rest', to: 'ghost', when: { after: 1 } } }, after: q => assert.deepEqual(q.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a1', 'a9', 'a2', 'a3']) },
  changeArrow: { yes: [{ do: 'changeArrow', machine: AU, id: 'a2', change: { when: { after: 9 }, if: null } }], no: { do: 'changeArrow', machine: AU, id: 'ghost', change: { to: 'rest' } }, after: q => { const a = q.root.nodes.logic!.machine!.arrows[1]!; assert.deepEqual(a.when, { after: 9 }); assert.equal(a.if, undefined); } },
  moveArrow: { yes: [{ do: 'moveArrow', machine: AU, id: 'a3', before: 'a1' }, { do: 'moveArrow', machine: AU, id: 'a1', before: null }], no: { do: 'moveArrow', machine: AU, id: 'a1', before: 'ghost' }, after: q => assert.deepEqual(q.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a3', 'a2', 'a1']) },
  removeArrow: { yes: [{ do: 'removeArrow', machine: AU, id: 'a2' }], no: { do: 'removeArrow', machine: AU, id: 'ghost' }, after: q => assert.deepEqual(q.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a1', 'a3']) },
  addPart: { yes: [{ do: 'addPart', as: 'block', part: part('other', 'Other') }], no: { do: 'addPart', as: 'block', part: part('water', 'Twice') } },
  removePart: { yes: [{ do: 'removeNode', graph: 'root', id: 'puck' }, { do: 'removePart', as: 'puck', id: 'menu' }], no: { do: 'removePart', as: 'block', id: 'water' }, after: q => assert.deepEqual(q.pucks, {}) },
  renamePart: { yes: [{ do: 'renamePart', as: 'block', id: 'water', name: 'W' }], no: { do: 'renamePart', as: 'block', id: 'ghost', name: 'W' } },
  setPins: { yes: [{ do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Depth', kind: 'number' }, { name: 'Tint', kind: 'colour' }] }], no: { do: 'setPins', as: 'block', id: 'ghost', inputs: [] }, after: q => { assert.equal(q.blocks.water!.inputs.length, 2); assert.equal(q.blocks.water!.outputs.length, 2); } },
  setSheet: { yes: [{ do: 'setSheet', as: 'block', id: 'water', sheet: { about: 'Waves', shelf: 'Mood', needs: ['light'] } }], no: { do: 'setSheet', as: 'block', id: 'water', sheet: { needs: ['gold'] } as never }, after: q => assert.equal(q.blocks.water!.sheet?.about, 'Waves') },
  setRegion: { yes: [{ do: 'addPart', as: 'block', part: { format: 2, id: 'many', name: 'ForEach', inputs: [], outputs: [], region: { kind: 'each', size: [200, 100] }, graph: { nodes: { in: node('in'), out: node('out') }, wires: [] } } }, { do: 'addNode', graph: 'root', id: 'many', node: node('block:many') }, { do: 'setRegion', id: 'many', change: { kind: 'repeat' } }], no: { do: 'setRegion', id: 'water', change: { kind: 'repeat' } }, after: q => assert.deepEqual(q.blocks.many!.region, { kind: 'repeat', size: [200, 100] }) },
  setOrigin: { yes: [{ do: 'setOrigin', as: 'block', id: 'water', from: { library: 'artlux', block: 'water', version: 1, print: 'abc' } }], no: { do: 'setOrigin', as: 'block', id: 'water', from: { library: 'C:/x', block: 'water', version: 1, print: 'abc' } }, after: q => assert.equal(q.blocks.water!.from?.version, 1) },
  renamePin: { yes: [{ do: 'renamePin', as: 'block', id: 'water', side: 'in', from: 'Depth', to: 'D' }], no: { do: 'renamePin', as: 'block', id: 'water', side: 'in', from: 'Ghost', to: 'D' } },
  renameWord: { yes: [{ do: 'renameWord', graph: 'root', node: 'logic', from: 'go', to: 'run' }], no: { do: 'renameWord', graph: 'root', node: 'logic', from: 'ghost', to: 'run' } },
  setChannel: { yes: [{ do: 'setChannel', id: 'c', channel: ch('new/one') }], no: { do: 'setChannel', id: 'c', channel: ch('game/score') } },
  removeChannel: { yes: [{ do: 'setInput', graph: 'block:water', id: 'lfo', name: 'Speed', input: null }, { do: 'removeChannel', id: 'speed' }], no: { do: 'removeChannel', id: 'speed' }, after: q => { assert.equal(q.channels.speed, undefined); assert.equal(q.blocks.water!.graph.nodes.lfo!.in?.Speed, undefined); } },
  setOutput: { yes: [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }], no: { do: 'setOutput', id: 'a.b', output: strip({ universe: 5 }) } },
  setDevice: { yes: [{ do: 'setDevice', id: 'board', device: { kind: 'websocket', name: 'Board', way: 'in', port: 8090 } }], no: { do: 'setDevice', id: 'board', device: { kind: 'websocket', name: 'Board', way: 'in', port: 80 } }, after: q => assert.equal(q.room.devices!.board!.name, 'Board') },
  removeDevice: { yes: [{ do: 'setDevice', id: 'board', device: { kind: 'osc', name: 'Board' } }, { do: 'setDevice', id: 'two', device: { kind: 'osc', name: 'Two' } }, { do: 'removeDevice', id: 'board' }], no: { do: 'removeDevice', id: 'ghost' }, after: q => assert.deepEqual(Object.keys(q.room.devices!), ['two']) },
  setObject: { yes: [{ do: 'setObject', id: 'stone', object: { name: 'Stone', width: 80, depth: 60 } }], no: { do: 'setObject', id: 'stone', object: { name: 'Stone', width: 5, depth: 60 } }, after: q => assert.deepEqual(q.room.objects, { stone: { name: 'Stone', width: 80, depth: 60 } }) },
  removeObject: { yes: [{ do: 'setObject', id: 'stone', object: { name: 'Stone', width: 80, depth: 60 } }, { do: 'setObject', id: 'cup', object: { name: 'Cup', width: 80, depth: 80 } }, { do: 'removeObject', id: 'stone' }], no: { do: 'removeObject', id: 'ghost' }, after: q => assert.deepEqual(Object.keys(q.room.objects!), ['cup']) },
  renamePiece: { yes: [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, pieces: ['Picture', 'B'].map(name => ({ name, cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } })) } }, { do: 'renamePiece', output: 'wall', from: 'B', to: 'Column' }], no: { do: 'renamePiece', output: 'wall', from: 'Ghost', to: 'Column' } },
  setMapping: { yes: [{ do: 'setMapping', id: 'hall', mapping: HALL }], no: { do: 'setMapping', id: 'hall', mapping: { ...HALL, id: 'other' } }, after: q => assert.deepEqual(q.mappings, { hall: HALL }) },
  removeMapping: { yes: [{ do: 'renameNode', graph: 'root', id: 'sea', name: 'N' }, { do: 'setMapping', id: 'hall', mapping: HALL }, { do: 'removeMapping', id: 'hall' }], no: { do: 'removeMapping', id: 'hall' }, after: q => assert.ok(!('mappings' in q)) },
  useMapping: { yes: [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setMapping', id: 'hall', mapping: HALL }, { do: 'useMapping', id: 'hall', on: { a: 'wall' } }], no: { do: 'useMapping', id: 'hall' }, after: q => { const o = q.room.outputs.wall!; assert.ok(o.kind === 'screen' && o.width === 1280); assert.deepEqual(q.room.mapped, { id: 'hall', on: { a: 'wall' } }); } },
  setArea: { yes: [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setArea', id: 'floor', area: { name: 'Floor', from: '', kind: 'people', screens: ['wall'], place: { by: 'numbers', width: 4, height: 3, x: 0, y: 0, turn: 0, mirror: false } } }], no: { do: 'setArea', id: 'floor', area: { name: 'Floor', from: '', kind: 'people', screens: ['lamp'], place: { by: 'numbers', width: 4, height: 3, x: 0, y: 0, turn: 0, mirror: false } } }, after: q => assert.equal(q.room.areas!.floor!.name, 'Floor') },
  removeArea: { yes: [...['Floor', 'Wall'].map((name): Edit => ({ do: 'setArea', id: name, area: { name, from: '', kind: 'people', screens: [], place: { by: 'numbers', width: 4, height: 3, x: 0, y: 0, turn: 0, mirror: false } } })), { do: 'removeArea', id: 'Floor' }], no: { do: 'removeArea', id: 'ghost' }, after: q => assert.deepEqual(Object.keys(q.room.areas!), ['Wall']) },
  renameProject: { yes: [{ do: 'renameProject', name: ' Evening ' }], no: { do: 'renameProject', name: ' ' }, after: q => assert.equal(q.name, 'Evening') },
  removeOutput: { yes: [{ do: 'removeNode', graph: 'root', id: 'strip' }, { do: 'removeOutput', id: 'lamp' }], no: { do: 'removeOutput', id: 'lamp' }, after: q => assert.equal(q.room.outputs.lamp, undefined) },
};
for (const [kind, c] of Object.entries(KINDS)) test(`edit ${kind}: accepted once, refused once`, () => {
  const p = piece(), q = ok(p, ...c.yes);
  assert.notDeepEqual(q, p);
  c.after?.(q);
  noErrors(reopen(q).project, `after ${kind} and reopen`);
  no(p, c.no);
  const r = applyEdits(p, [{ do: 'moveNode', graph: 'root', id: 'sea', at: [9, 9] }, c.no, { do: 'renameNode', graph: 'root', id: 'sea', name: 'z' }], libraryPins);
  assert.ok(!r.ok && r.index === 1, 'the index of the refused edit');
  assert.deepEqual(p, piece(), 'all or nothing');
});

// ---------------------------------------------------------------- removing
test('what is used cannot be removed, and the uses are listed', () => {
  const p = piece();
  assert.match(no(p, { do: 'removePart', as: 'block', id: 'water' }), /sea|water/i);
  no(p, { do: 'removePart', as: 'puck', id: 'menu' });
  assert.match(no(p, { do: 'removeChannel', id: 'score' }), /rest|play|logic|a2/i);
  assert.match(no(p, { do: 'removeOutput', id: 'lamp' }), /strip/i);
  assert.match(no(p, { do: 'removeNode', graph: 'root', id: 'sea' }), /play/i);
  no(p, { do: 'removeState', machine: INNER, id: 'one' });
  no(p, { do: 'removeNode', graph: 'block:water', id: 'in' });
  no(p, { do: 'removeNode', graph: 'block:water', id: 'out' });
});

test('every single use of a channel keeps it', () => {
  const base = ok(emptyProject(), { do: 'setChannel', id: 'c', channel: ch('a/b') },
    { do: 'addNode', graph: 'root', id: 'au', node: node('automata', 0, 0, { machine: { first: 'x', states: { x: { name: 'X', at: [0, 0] }, y: { name: 'Y', at: [1, 0] } }, arrows: [] } }) });
  const m = { graph: 'root', node: 'au' };
  const uses: Edit[][] = [
    [{ do: 'changeState', machine: m, id: 'y', change: { sets: [{ channel: 'c', to: 1 }] } }],
    [{ do: 'addArrow', machine: m, arrow: { id: 'a', from: 'x', to: 'y', when: { value: { any: [{ channel: 'c', op: 'above', value: 1 }] } } } }],
    [{ do: 'addArrow', machine: m, arrow: { id: 'a', from: 'x', to: 'y', when: { word: 'w' }, if: { all: [{ channel: 'c', op: 'is', value: 1 }] } } }],
    [{ do: 'addNode', graph: 'root', id: 'l', node: node('artlux/lfo@1', 0, 0, { in: { Speed: { channel: 'c' } } }) }],
    [{ do: 'addPart', as: 'puck', part: { format: 1, id: 'k', name: 'K', inputs: [], outputs: [], graph: { nodes: { d: node('artlux/dial@1', 0, 0, { set: { Channel: 'c' } }) }, wires: [] } } }],
    [{ do: 'changeState', machine: m, id: 'y', change: { inside: { first: 'z', states: { z: { name: 'Z', at: [0, 0], sets: [{ channel: 'c', to: 1 }] } }, arrows: [] } } }],
  ];
  ok(base, { do: 'removeChannel', id: 'c' });
  uses.forEach((u, i) => { const p = ok(base, ...u); const r = applyEdits(p, [{ do: 'removeChannel', id: 'c' }], libraryPins); assert.equal(r.ok, false, `use ${i} did not keep the channel`); });
});

test('a block played only by an inside state is still used', () => {
  let p = piece();
  p = ok(p, { do: 'addNode', graph: 'root', id: 'sea2', node: node('block:water') }, { do: 'changeState', machine: INNER, id: 'one', change: { play: 'sea2' } });
  no(p, { do: 'removeNode', graph: 'root', id: 'sea2' });
});

// ---------------------------------------------------------------- the errors the specification names
const withNodes = (nodes: Record<string, GraphNode>, wires: [string, string, string, string][] = []): Project => {
  const p = emptyProject();
  p.root = { nodes, wires: wires.map(([a, b, c, d]) => ({ from: [a, b], to: [c, d] })) };
  return p;
};
const mul = () => node('artlux/multiply@1');

test('a loop of values is an error; FrameDelay breaks it; event wires do not count', () => {
  const loop = withNodes({ a: mul(), b: mul() }, [['a', 'Result', 'b', 'A'], ['b', 'Result', 'a', 'A']]);
  hasError(loop, 'loop');
  const self = withNodes({ a: mul() }, [['a', 'Result', 'a', 'A']]);
  hasError(self, 'a node on itself');
  noErrors(withNodes({ a: mul(), b: node('artlux/framedelay@1') }, [['a', 'Result', 'b', 'Input'], ['b', 'Output', 'a', 'A']]));
  noErrors(withNodes({ t: node('artlux/timeline@1'), u: node('artlux/timeline@1') }, [['t', 'Finished', 'u', 'Start'], ['u', 'Finished', 't', 'Start']]));
});

test('a loop through a block, or through an Automata and what it plays, is a loop', () => {
  const p = piece();
  refusedOrError(p, 'block on itself', { do: 'connect', graph: 'root', from: ['sea', 'Level'], to: ['sea', 'Depth'] });
  refusedOrError(p, 'automata on what it plays', { do: 'connect', graph: 'root', from: ['logic', 'Level'], to: ['sea', 'Depth'] });
});

test('a wire from a block that a state plays is an error', () => {
  const p = piece();
  refusedOrError(p, 'played block wired', { do: 'connect', graph: 'root', from: ['sea', 'Level'], to: ['strip', 'Colour'] });
});

test('a part that contains itself is an error, also through another one', () => {
  const p = piece();
  refusedOrError(p, 'itself', { do: 'addNode', graph: 'block:water', id: 'me', node: node('block:water') });
  refusedOrError(p, 'through another', { do: 'addPart', as: 'block', part: part('b2', 'B2') },
    { do: 'addNode', graph: 'block:b2', id: 'w', node: node('block:water') }, { do: 'addNode', graph: 'block:water', id: 'b', node: node('block:b2') });
  const q = clone(p);
  q.blocks.water!.graph.nodes.me = node('block:water');
  hasError(q, 'itself, written by hand');
});

test('conversions on a wire are allowed, other differences are not', () => {
  const p = withNodes({ a: mul(), s: node('artlux/led-strip@1'), sw: node('artlux/switch@1'), t: node('artlux/timeline@1'), sc: node('artlux/screen@1'), f: node('artlux/video-file@1') });
  ok(p, { do: 'connect', graph: 'root', from: ['a', 'Result'], to: ['s', 'Colour'] });
  noErrors(ok(p, { do: 'connect', graph: 'root', from: ['a', 'Result'], to: ['s', 'Colour'] }, { do: 'connect', graph: 'root', from: ['f', 'Film'], to: ['t', 'Film 1'] }, { do: 'connect', graph: 'root', from: ['t', 'Picture'], to: ['sw', 'In'] }, { do: 'connect', graph: 'root', from: ['sw', 'Left'], to: ['sc', 'Picture'] }));
  for (const [from, to] of [[['t', 'Picture'], ['a', 'A']], [['t', 'Finished'], ['a', 'A']], [['a', 'Result'], ['t', 'Start']], [['a', 'Result'], ['sc', 'Picture']]] as [[string, string], [string, string]][]) {
    no(p, { do: 'connect', graph: 'root', from, to });
    const q = clone(p); q.root.wires.push({ from, to });
    hasError(q, `${from} > ${to}`);
  }
});

test('a wire to a missing node or pin is an error', () => {
  for (const w of [['a', 'Result', 'ghost', 'A'], ['ghost', 'Result', 'a', 'A'], ['a', 'Nope', 'b', 'A'], ['a', 'Result', 'b', 'Nope']] as [string, string, string, string][])
    hasError(withNodes({ a: mul(), b: mul() }, [w]), w.join(' '));
});

test('two wires on one value input are an error', () => {
  hasError(withNodes({ a: mul(), b: mul(), c: mul() }, [['a', 'Result', 'c', 'A'], ['b', 'Result', 'c', 'A']]), 'two wires');
});

test('room nodes stand in the project graph only, a Dial in a puck only', () => {
  const p = piece();
  for (const use of ['artlux/screen@1', 'artlux/table@1', 'artlux/led-strip@1']) refusedOrError(p, `${use} in a block`, { do: 'addNode', graph: 'block:water', id: 'r', node: node(use) });
  refusedOrError(p, 'dial in the root', { do: 'addNode', graph: 'root', id: 'd', node: node('artlux/dial@1') });
});

test('two nodes on one output are an error', () => {
  const p = piece();
  refusedOrError(p, 'two nodes on one output', { do: 'addNode', graph: 'root', id: 'strip2', node: node('artlux/led-strip@1', 0, 0, { set: { Output: 'lamp' } }) });
});

test('strips on the same channels, channels and universes', () => {
  const room = (...o: Output[]) => { const p = emptyProject(); o.forEach((x, i) => p.room.outputs[`s${i}`] = x); return p; };
  hasError(room(strip(), strip({ channel: 100 })), 'overlap');
  hasError(room(strip({ channel: 100 }), strip()), 'overlap, other order');
  hasError(room(strip(), strip({ channel: 360 })), 'overlap by one channel');
  noErrors(room(strip(), strip({ channel: 361 })));
  noErrors(room(strip(), strip({ universe: 1 })));
  noErrors(room(strip(), strip({ host: '10.0.0.2' })));
  noErrors(room(strip({ count: 1, channel: 510 })));
  for (const channel of [0, 513, -1]) hasError(room(strip({ count: 1, channel })), `channel ${channel}`);
  for (const universe of [-1, 32768]) hasError(room(strip({ universe })), `artnet ${universe}`);
  for (const universe of [0, 64000]) hasError(room(strip({ universe, protocol: 'sacn' })), `sacn ${universe}`);
  noErrors(room(strip({ universe: 0 }))); noErrors(room(strip({ universe: 32767 })));
  noErrors(room(strip({ universe: 1, protocol: 'sacn' }))); noErrors(room(strip({ universe: 63999, protocol: 'sacn' })));
});

test('names that are reserved cannot become pins', () => {
  const p = piece();
  refusedOrError(p, 'input start', { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Depth', kind: 'number' }, { name: 'start', kind: 'event' }] });
  refusedOrError(p, 'output State', { do: 'setPins', as: 'block', id: 'water', outputs: [{ name: 'Level', kind: 'number' }, { name: 'State', kind: 'text' }] });
});

test('references to things that are not there are errors', () => {
  const break_ = (f: (p: Project) => void, why: string) => { const p = piece(); f(p); hasError(p, why); };
  break_(p => { delete p.channels.speed; }, 'input reads a channel that is gone');
  break_(p => { delete p.channels.score; }, 'state writes a channel that is gone');
  break_(p => { delete p.blocks.water; }, 'block that is gone');
  break_(p => { delete p.pucks.menu; }, 'puck that is gone');
  break_(p => { delete p.room.outputs.lamp; }, 'output that is gone');
  break_(p => { delete p.root.nodes.sea; }, 'a state plays a node that is gone');
  break_(p => { p.root.nodes.logic!.machine!.first = 'ghost'; }, 'first state that is gone');
  break_(p => { p.root.nodes.logic!.machine!.arrows[0]!.to = 'ghost'; }, 'arrow to nowhere');
  break_(p => { p.root.nodes.logic!.machine!.states.play!.inside!.arrows[0]!.from = 'ghost'; }, 'inside arrow from nowhere');
  break_(p => { p.root.nodes.x = node('artlux/ghost@1'); }, 'unknown node of the library');
  break_(p => { p.root.nodes.logic!.machine!.arrows[2]!.when = { after: 0 }; }, 'a time must be more than 0');
});

test('a parent state and an inside one that both play a block: a warning, not an error', () => {
  const p = ok(piece(), { do: 'addNode', graph: 'root', id: 'sea2', node: node('block:water') });
  const q = ok(p, { do: 'changeState', machine: INNER, id: 'one', change: { play: 'sea2' } });
  noErrors(q);
  assert.equal(checkProject(p, libraryPins).filter(x => x.level === 'warning').length + 1 <= checkProject(q, libraryPins).filter(x => x.level === 'warning').length, true, 'no warning');
});

test('a problem says where it is', () => {
  const p = withNodes({ a: mul() }, [['a', 'Result', 'a', 'A']]);
  const e = errors(p)[0]!;
  assert.equal(e.node, 'a'); readable(e.text);
});

// ---------------------------------------------------------------- git-friendly
const changedLines = (a: string, b: string) => {
  const x = a.split('\n'), y = b.split('\n'), count = new Map<string, number>();
  for (const l of x) count.set(l, (count.get(l) ?? 0) + 1);
  let added = 0;
  for (const l of y) { const n = count.get(l) ?? 0; if (n) count.set(l, n - 1); else added++; }
  return { added, grown: y.length - x.length };
};
test('one moved node changes one file and few lines', () => {
  const p = piece();
  for (const [graph, id, file] of [['root', 'sea', 'project.json'], ['block:water', 'lfo', 'blocks/water.json'], ['puck:menu', 'go', 'pucks/menu.json']] as const) {
    const a = saveProject(p), b = saveProject(ok(p, { do: 'moveNode', graph, id, at: [1234, 5678] }));
    assert.deepEqual(Object.keys(b).filter(k => a[k] !== b[k]), [file]);
    const d = changedLines(a[file]!, b[file]!);
    assert.ok(d.added >= 1 && d.added <= 2 && d.grown === 0, `${d.added} lines changed`);
    assert.ok(a[file]!.split('\n').length > 10, 'one line per thing, not one line per file');
    assert.ok(a[file]!.endsWith('\n') && !a[file]!.includes('\r'));
  }
});

const shuffled = (x: unknown): unknown => Array.isArray(x) ? x.map(shuffled) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, shuffled(v)])) : x;
test('the same text whatever the order of the keys', () => {
  for (const p of [piece(), autumn()]) {
    assert.deepEqual(saveProject(shuffled(p) as Project), saveProject(p));
    const files = saveProject(p);
    const r = openProject(Object.fromEntries(Object.entries(files).reverse().map(([k, v]) => [k, JSON.stringify(shuffled(JSON.parse(v)))])));
    assert.ok(r.ok);
    assert.deepEqual(saveProject(r.project), files);
  }
});

test('the order of the arrows is kept, never sorted', () => {
  const p = ok(piece(), { do: 'moveArrow', machine: AU, id: 'a3', before: 'a1' });
  assert.deepEqual(reopen(p).project.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a3', 'a1', 'a2']);
});

test('saving does not change the project', () => {
  const p = piece(), before = clone(p);
  saveProject(p); checkProject(p, libraryPins);
  assert.deepEqual(p, before);
});

// ---------------------------------------------------------------- hostile files
/** Never throws. Refused with a reason, or opened into something that can be checked and saved. */
const hostile = (files: Record<string, string>, why: string): ReturnType<typeof openProject> => {
  let r!: ReturnType<typeof openProject>;
  assert.doesNotThrow(() => { r = openProject(files); }, why);
  if (r.ok) { const p = r.project; assert.doesNotThrow(() => { checkProject(p, libraryPins); saveProject(p); }, why); }
  else readable(r.reason);
  return r;
};
const told = (files: Record<string, string>, why: string) => {
  const r = hostile(files, why);
  // The piece has warnings of its own: only a problem beyond those says that something was noticed.
  assert.ok(!r.ok || JSON.stringify(r.problems) !== JSON.stringify(reopen(piece()).problems), `passed silently: ${why}`);
};
test('a newer format is refused in every kind of file', () => {
  const files = saveProject(piece());
  for (const k of Object.keys(files)) {
    const r = hostile({ ...files, [k]: JSON.stringify({ ...JSON.parse(files[k]!), format: 3 }) }, `newer ${k}`);
    assert.equal(r.ok, false, `newer ${k} was opened`);
  }
});
test('broken and strange files never throw and are never silent', () => {
  const files = saveProject(piece());
  hostile({}, 'no file');
  assert.equal(hostile({ 'channels.json': files['channels.json']! }, 'no project.json').ok, false);
  for (const k of Object.keys(files)) {
    for (const [why, text] of [['cut', files[k]!.slice(0, 40)], ['empty', ''], ['null', 'null'], ['array', '[]'], ['number', '7'], ['text', '"x"'], ['merge conflict', `<<<<<<< a\n${files[k]}`]] as const)
      told({ ...files, [k]: text }, `${why} ${k}`);
    const data = JSON.parse(files[k]!);
    for (const key of Object.keys(data)) for (const bad of [null, 7, 'x', [1], {}]) hostile({ ...files, [k]: JSON.stringify({ ...data, [key]: bad }) }, `${k}: ${key} = ${JSON.stringify(bad)}`);
    told({ ...files, [k]: JSON.stringify({ ...data, format: '1' }) }, `format as text in ${k}`);
  }
});
test('strange things deep inside never throw', () => {
  const files = saveProject(piece());
  const paths: (string | number)[][] = [];
  const walk = (x: unknown, at: (string | number)[]) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { paths.push([...at, k]); walk(v, [...at, k]); } };
  for (const k of ['project.json', 'blocks/water.json']) {
    paths.length = 0; walk(JSON.parse(files[k]!), []);
    for (const path of paths) for (const bad of [null, 'x', []]) {
      const d = JSON.parse(files[k]!); let o = d; for (const s of path.slice(0, -1)) o = o[s]; o[path.at(-1)!] = bad;
      hostile({ ...files, [k]: JSON.stringify(d) }, `${k} ${path.join('.')} = ${JSON.stringify(bad)}`);
    }
  }
});
test('__proto__, ids with a dot and very deep nesting', () => {
  const files = saveProject(piece());
  hostile({ ...files, 'channels.json': '{"format":1,"channels":{"__proto__":{"name":"x","polluted":1}}}' }, 'proto');
  hostile({ ...files, 'project.json': files['project.json']!.replace('{', '{"__proto__":{"polluted":1},') }, 'proto 2');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  told({ ...files, 'blocks/a.b.json': JSON.stringify({ ...JSON.parse(files['blocks/water.json']!), id: 'a.b' }) }, 'id with a dot');
  hostile({ ...files, 'project.json': '['.repeat(100000) + ']'.repeat(100000) }, 'deep');
  hostile({ ...files, 'blocks/water.json': '{"format":1,"id":"water","graph":' + '{"a":'.repeat(20000) + '1' + '}'.repeat(20000) + '}' }, 'deep object');
});
test('ids of edits follow the rule of ids', () => {
  const p = piece();
  for (const id of ['a.b', 'a/b', '', '__proto__', '1x']) {
    no(p, { do: 'addNode', graph: 'root', id, node: node('artlux/lfo@1') });
    no(p, { do: 'addState', machine: AU, id, state: { name: 'S', at: [0, 0] } });
    no(p, { do: 'setChannel', id, channel: ch('z/z') });
    no(p, { do: 'addPart', as: 'block', part: part(id, 'P') });
    no(p, { do: 'addArrow', machine: AU, arrow: { id, from: 'rest', to: 'play', when: { after: 1 } } });
  }
});
test('edits that point nowhere are refused, not thrown', () => {
  const p = piece();
  no(p, { do: 'moveNode', graph: 'block:ghost', id: 'x', at: [0, 0] });
  no(p, { do: 'moveNode', graph: 'nonsense', id: 'sea', at: [0, 0] });
  no(p, { do: 'moveNode', graph: 'root', id: 'constructor', at: [0, 0] });
  no(p, { do: 'setFirst', machine: { graph: 'root', node: 'sea' }, id: 'rest' });
  no(p, { do: 'setFirst', machine: { graph: 'root', node: 'logic', inside: ['rest'] }, id: 'one' });
  no(p, { do: 'addArrow', machine: AU, arrow: { id: 'a1', from: 'rest', to: 'play', when: { after: 1 } } });
});

// ---------------------------------------------------------------- what the author keeps hold of
test('an edit does not keep a hold on what the caller gave', () => {
  const n = node('artlux/lfo@1', 1, 2);
  const q = ok(piece(), { do: 'addNode', graph: 'root', id: 'n', node: n });
  n.at[0] = 999;
  assert.deepEqual(q.root.nodes.n!.at, [1, 2]);
});

test('undo and redo', () => {
  const p0 = piece(), p1 = ok(p0, { do: 'moveNode', graph: 'root', id: 'sea', at: [1, 1] }), p2 = ok(p1, { do: 'renameNode', graph: 'root', id: 'sea', name: 'Q' });
  let h = createHistory(p0);
  assert.deepEqual(undo(h).now, p0); assert.deepEqual(redo(h).now, p0);
  h = did(did(h, p1), p2);
  h = undo(h); assert.deepEqual(h.now, p1);
  h = undo(h); assert.deepEqual(h.now, p0);
  h = undo(h); assert.deepEqual(h.now, p0);
  h = redo(h); assert.deepEqual(h.now, p1);
  h = redo(h); assert.deepEqual(h.now, p2);
  h = redo(h); assert.deepEqual(h.now, p2);
  const p3 = ok(p1, { do: 'moveNode', graph: 'root', id: 'sea', at: [3, 3] });
  h = did(undo(h), p3);
  assert.deepEqual(redo(h).now, p3, 'a new step forgets what was undone');
  assert.deepEqual(undo(h).now, p1);
});

test('the steps of one drag are one step to undo', () => {
  const p0 = piece();
  const at = (x: number) => ok(p0, { do: 'moveNode', graph: 'root', id: 'sea', at: [x, 0] });
  let h = createHistory(p0);
  for (const x of [1, 2, 3]) h = did(h, at(x), 'drag');
  assert.deepEqual(undo(h).now, p0);
  h = did(did(h, at(4), 'drag2'), at(5));
  assert.deepEqual(undo(h).now, at(4));
  assert.deepEqual(undo(undo(h)).now, at(3));
  let g = did(createHistory(p0), at(1), 'drag'); g = did(redo(undo(g)), at(2), 'drag');
  assert.deepEqual(undo(g).now, at(1), 'after undo the gesture is closed');
});

// ---------------------------------------------------------------- copy, paste, extract
test('copy and paste make new nodes with their wires', () => {
  const p = piece();
  const q = ok(p, ...(pasteNodes(p, 'block:water', copyNodes(p, 'block:water', ['lfo', 'mul'])) as Edit[]));
  const g = q.blocks.water!.graph;
  assert.equal(Object.keys(g.nodes).length, 6);
  assert.equal(g.wires.length, p.blocks.water!.graph.wires.length + 1, 'the wire between the two copies');
  noErrors(q);
});

test('a pasted Automata has its own blocks, into another graph or another place', () => {
  const p = piece();
  const q = ok(p, ...(pasteNodes(p, 'root', copyNodes(p, 'root', ['logic'])) as Edit[]));
  noErrors(q);
  const made = Object.keys(q.root.nodes).filter(id => !(id in p.root.nodes));
  assert.equal(made.length, 2, 'the automata and the block it plays');
  const au = made.map(id => q.root.nodes[id]!).find(n => n.use === 'automata')!;
  assert.ok(made.includes(au.machine!.states.play!.play!), 'the copy plays the copy');
  const b = ok(p, { do: 'addPart', as: 'block', part: part('empty', 'Empty') });
  const r = ok(b, ...(pasteNodes(b, 'block:empty', copyNodes(b, 'root', ['logic'])) as Edit[]));
  assert.equal(Object.keys(r.blocks.empty!.graph.nodes).length, 4, 'in, out, the automata and its block');
  noErrors(reopen(r).project);
});

test('extracting a block keeps the piece good and leaves the wires connected', () => {
  let p = piece();
  p = ok(p, { do: 'addNode', graph: 'root', id: 'h', node: node('artlux/hour-to-value@1') }, { do: 'addNode', graph: 'root', id: 'k', node: node('artlux/multiply@1') },
    { do: 'addNode', graph: 'root', id: 'd', node: node('artlux/damper@1') }, { do: 'connect', graph: 'root', from: ['h', 'Value'], to: ['k', 'A'] }, { do: 'connect', graph: 'root', from: ['k', 'Result'], to: ['d', 'Input'] });
  const e = extractBlock(p, 'root', ['k'], 'sun', 'Sun');
  if (!Array.isArray(e)) assert.fail(e.reason);
  const q = ok(p, ...e);
  noErrors(q);
  assert.equal(q.blocks.sun!.name, 'Sun');
  assert.equal(q.root.nodes.k, undefined);
  const b = Object.entries(q.root.nodes).find(([, n]) => n.use === 'block:sun')![0];
  assert.ok(q.root.wires.some(w => w.from[0] === 'h' && w.to[0] === b), 'into the block');
  assert.ok(q.root.wires.some(w => w.from[0] === b && w.to[0] === 'd'), 'out of the block');
  noErrors(reopen(q).project);
});

test('extracting what cannot be a block says why', () => {
  const p = piece();
  for (const [graph, ids, id] of [['block:water', ['in'], 'z'], ['root', ['strip'], 'z'], ['root', ['ghost'], 'z'], ['block:water', ['mul'], 'water']] as const) {
    const e = extractBlock(p, graph, [...ids], id, 'Z');
    if (Array.isArray(e)) refusedOrError(p, `extract ${ids}`, ...e); else readable(e.reason);
  }
});

// ---------------------------------------------------------------- added for mutants that survived
test('a pin that goes takes its wires and what was given to it', () => {
  const p = ok(piece(), { do: 'setInput', graph: 'root', id: 'sea', name: 'Depth', input: { value: 3 } });
  const q = ok(p, { do: 'setPins', as: 'block', id: 'water', inputs: [] });
  assert.equal(q.root.nodes.sea!.in?.Depth, undefined);
  assert.ok(!q.blocks.water!.graph.wires.some(w => w.from[0] === 'in'));
  noErrors(q);
});

test('a pasted node does not lie on its original, and keeps the distances', () => {
  const p = piece(), q = ok(p, ...(pasteNodes(p, 'block:water', copyNodes(p, 'block:water', ['lfo', 'mul'])) as Edit[]));
  const made = Object.entries(q.blocks.water!.graph.nodes).filter(([id]) => !(id in p.blocks.water!.graph.nodes)).map(([, n]) => n.at);
  for (const at of made) assert.ok(!Object.values(p.blocks.water!.graph.nodes).some(n => n.at[0] === at[0] && n.at[1] === at[1]), 'on top of another node');
  assert.equal(Math.abs(made[0]![0] - made[1]![0]), 200);
});

test('a part file whose name is not its id does not pass silently', () => {
  const files = saveProject(piece()), { 'blocks/water.json': w, ...rest } = files;
  told({ ...rest, 'blocks/sea.json': w! }, 'renamed by hand');
  told({ ...files, 'blocks/copy.json': w! }, 'copied by hand');
});

test('a film outside the project folder is an error', () => {
  for (const File of ['C:\\films\\sea.mp4', '/home/x/sea.mp4', '../sea.mp4', 'assets/../../sea.mp4'])
    refusedOrError(piece(), File, { do: 'addNode', graph: 'root', id: 'f', node: node('artlux/video-file@1', 0, 0, { set: { File } }) });
  noErrors(ok(piece(), { do: 'addNode', graph: 'root', id: 'f', node: node('artlux/video-file@1', 0, 0, { set: { File: 'assets/sea.mp4' } }) }));
});
