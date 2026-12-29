// One test for each point of the review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits, createHistory, did, extractBlock, openProject, pasteNodes, pinsOfNode, saveProject } from '../src/index.ts';
import { broken, freeze, ok, problems, project, refused, wire } from './help.ts';

const logic = { graph: 'root', node: 'logic' }, au = { graph: 'block:quiz', node: 'au' };
const n = (use: string, more: object = {}) => ({ use, at: [0, 0], ...more });
const w = (a: string, b: string) => ({ from: a.split('.') as [string, string], to: b.split('.') as [string, string] });
const errors = (p: Project) => problems(p).filter(x => x.level === 'error');
const warnings = (p: Project) => problems(p).filter(x => x.level === 'warning').map(x => x.text);
const add = (graph: string, id: string, node: object) => ({ do: 'addNode', graph, id, node }) as Edit;
/** A node for one puck only gives its values as themselves. */
const connect = (graph: string, a: string, b: string): Edit => ({ do: 'connect', graph, ...w(a, b) });

test('1: extractBlock refuses to close a loop', () => {
  const chain = broken(p => { p.root = { nodes: { a: n('artlux/multiply@1'), x: n('artlux/multiply@1'), b: n('artlux/multiply@1') }, wires: [w('a.Result', 'x.A'), w('x.Result', 'b.A')] }; });
  // A plain patch may stand round a node in between; a frame is worked out as one, so there it is a loop.
  assert.ok(Array.isArray(extractBlock(chain, 'root', ['a', 'b'], 'made', 'Made')));
  const r = extractBlock(chain, 'root', ['a', 'b'], 'made', 'Made', undefined, { kind: 'repeat', lost: [] });
  assert.ok(!Array.isArray(r) && /loop.*"\*"/.test(r.reason), JSON.stringify(r));
  const delayed = broken(p => { p.root = { nodes: { f: n('artlux/framedelay@1'), m: n('artlux/multiply@1') }, wires: [w('f.Output', 'm.A'), w('m.Result', 'f.Input')] }; });
  // A delay breaks a loop from inside a plain patch too, not from inside a frame.
  assert.ok(Array.isArray(extractBlock(delayed, 'root', ['f'], 'made', 'Made')));
  assert.ok(!Array.isArray(extractBlock(delayed, 'root', ['f'], 'made', 'Made', undefined, { kind: 'repeat', lost: [] })));
  // A loop that was there stays allowed.
  assert.ok(Array.isArray(extractBlock(chain, 'root', ['a', 'x'], 'made', 'Made')));
});

test('2: wires are pruned once, after the whole batch', () => {
  const p = project(), arrow = p.blocks.quiz!.graph.nodes.au!.machine!.arrows[0]!;
  const q = ok(p, { do: 'removeArrow', machine: au, id: 'q1' }, { do: 'addArrow', machine: au, arrow, before: 'q2' });
  assert.equal(q, p);
  const r = ok(p, { do: 'changeState', machine: logic, id: 'quiz', change: { play: null } }, { do: 'changeState', machine: logic, id: 'quiz', change: { play: 'quiz' } });
  assert.deepEqual(r.root.wires, p.root.wires);
  // Two words change places: both wires stay.
  const s = ok(p, { do: 'changeArrow', machine: au, id: 'q1', change: { when: { word: 'wrong' } } }, { do: 'changeArrow', machine: au, id: 'q2', change: { when: { word: 'right' } } });
  assert.ok(wire(s, 'block:quiz', 'square.Pressed', 'au.right') && wire(s, 'block:quiz', 'circle.Pressed', 'au.wrong'));
  const t = ok(p, { do: 'changeArrow', machine: au, id: 'q1', change: { when: { word: 'yes' } } });
  assert.ok(!wire(t, 'block:quiz', 'square.Pressed', 'au.right') && wire(t, 'block:quiz', 'circle.Pressed', 'au.wrong'));
  // Gone at the end, even when a rename moved the wire on the way.
  const u = ok(p, { do: 'renameWord', graph: 'block:quiz', node: 'au', from: 'right', to: 'yes' }, { do: 'removeArrow', machine: au, id: 'q1' });
  assert.ok(!u.blocks.quiz!.graph.wires.some(x => x.to[1] === 'yes'));
});

test('3: edits that would make these errors are refused', () => {
  const p = project(), arrow = (when: object) => ({ do: 'addArrow', machine: logic, arrow: { id: 'z', from: 'rest', to: 'day', when } }) as Edit;
  refused(p, arrow({ after: 0 }), /more than 0/);
  refused(p, { do: 'changeArrow', machine: logic, id: 'a1', change: { when: { after: -5 } } }, /more than 0/);
  refused(p, arrow({ value: { all: [{ channel: 'hour', op: 'above', value: 'x' }] } }), /numbers/);
  refused(p, arrow({ value: { all: [{ channel: 'hour', op: 'is', value: 'x' }] } }), /never be/);
  refused(p, { do: 'changeState', machine: logic, id: 'rest', change: { sets: [{ channel: 'hour', to: 'noon' }] } }, /cannot be set/);
  refused(p, add('root', 'x', n('artlux/timeline@1', { set: { Length: 'long' } })), /needs a number/);
  refused(p, add('root', 'x', n('artlux/timeline@1', { in: { 'Film 1': { value: 7 } } })), /needs a content/);
  refused(p, add('block:water', 'x', n('block:water')), /inside itself/);
  const q = ok(p, add('block:quiz', 'x', n('block:water')));
  refused(q, add('block:water', 'y', n('block:quiz')), /inside itself/);
  refused(p, add('block:water', 'x', n('artlux/screen@1')), /belongs to the room/);
  refused(p, connect('root', 'quiz.Strip', 'switch.Which'), /played by a state/);
  refused(p, { do: 'setChannel', id: 'k', channel: { name: 'k', kind: 'number', start: 0, of: 'puck', write: 'all', keep: true } }, /cannot be kept/);
  refused(p, { do: 'setSetting', graph: 'puck:menu', id: 'hour', name: 'Channel', value: 'nope' }, /no channel "nope"/);
  refused(p, { do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'nope' }, /no output "nope"/);
  refused(p, add('root', 'x', n('artlux/screen@1', { set: { Output: 'nope' } })), /no output/);
  refused(p, { do: 'setPins', as: 'block', id: 'stones', inputs: [{ name: 'Film 1', kind: 'number' }, ...p.blocks.stones!.inputs.slice(1)] }, /A wire hangs on "Film 1"/);
  // These stay allowed, as errors of the check.
  for (const e of [connect('block:water', 'mul.Result', 'mul.B'), { do: 'setChannel', id: 'hour', channel: { ...p.channels.hour!, kind: 'text', start: '' } },
    { do: 'setOutput', id: 'wall', output: { kind: 'table', name: 'W', widthMm: 1, heightMm: 1 } }, add('root', 'p2', n('puck:menu'))] as Edit[]) assert.ok(errors(ok(p, e)).length, JSON.stringify(e));
  ok(q, add('root', 'x', n('block:water')), connect('root', 'x.Strip', 'switch.Which'), { do: 'changeState', machine: logic, id: 'day', change: { play: 'x' } });
});

test('4: a puck UI for every puck gives lists', () => {
  const p = project(), kinds = (q: Project) => pinsOfNode(q, 'root', 'puck', libraryPins)!.out.map(o => o.kind);
  assert.deepEqual(kinds(p), ['event', 'list']);
  assert.deepEqual(kinds(ok(p, { do: 'setPuck', graph: 'root', id: 'puck', puck: 1 })), ['event', 'picture']);
  refused(p, connect('root', 'puck.Puck UI', 'wall.Picture'), /gives a list/);
});

test('5: a mistyped name is refused with the nearest one', () => {
  const p = project();
  refused(p, { do: 'changeState', machine: logic, id: 'rest', change: { plays: 'day' } as any }, /^plays: do you mean play\?$/);
  refused(p, { do: 'setPins', as: 'block', id: 'water', input: [] } as any, /input: do you mean inputs\?/);
  refused(p, add('root', 'x', { ...n('artlux/lfo@1'), inputs: {} }), /inputs: do you mean in\?/);
  refused(p, add('root', 'x', n('artlux/timeline@1', { set: { Lenght: 5 } })), /no setting "Lenght": do you mean Length\?/);
  refused(p, add('root', 'x', n('artlux/timeline@1', { in: { Fim: { value: 'a' } } })), /no input "Fim": do you mean Film [12]\?/);
  refused(p, { do: 'addState', machine: logic, id: 's', state: { name: 'S', at: [0, 0], ends: true } as any }, /do you mean end\?/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { id: 'z', from: 'rest', to: 'day', when: { after: 1, wrd: 'x' } as any } }, /do you mean/);
  refused(p, { do: 'setChannel', id: 'hour', channel: { ...p.channels.hour!, maximum: 3 } as any }, /do you mean/);
  // What a newer version wrote in a file may be handed back.
  const newer = broken(q => { q.channels.hour.glow = 1; });
  assert.equal((ok(newer, { do: 'setChannel', id: 'hour', channel: { ...newer.channels.hour!, max: 30 } }).channels.hour as any).glow, 1);
});

test('6: setPins stays quick in a big project', () => {
  const p: any = JSON.parse(JSON.stringify(project()));
  for (let b = 0; b < 100; b++) {
    const nodes: any = { in: n('in'), out: n('out') }, wires = [];
    for (let i = 0; i < 98; i++) { nodes['n' + i] = n('artlux/multiply@1'); if (i) wires.push(w(`n${i - 1}.Result`, `n${i}.A`)); }
    p.blocks['b' + b] = { format: 1, id: 'b' + b, name: 'B', inputs: [{ name: 'X', kind: 'number' }], outputs: [], graph: { nodes, wires } };
    p.root.nodes['k' + b] = n('block:b' + b);
  }
  freeze(p);
  // The quickest of many: a busy PC makes single runs slow, never all of them; work over the whole project is slow in each.
  const quickest = Math.min(...Array.from({ length: 40 }, () => { const t = performance.now(); ok0(p); return performance.now() - t; }));
  assert.ok(quickest < (process.env.CI ? 20 : 5), `quickest ${quickest} ms`);
});
const ok0 = (p: Project) => assert.ok(applyEdits(p, [{ do: 'setPins', as: 'block', id: 'b5', inputs: [{ name: 'X', kind: 'number' }, { name: 'Z', kind: 'number' }] }], libraryPins).ok);

test('7: pasteNodes refuses a bad clip and never throws', () => {
  const p = project();
  for (const clip of [{}, { nodes: {} }, { nodes: { a: n('automata', { machine: {} }) }, wires: [] }, { nodes: { a: { use: 'artlux/lfo@1' } }, wires: [] }, null, { nodes: { a: n('artlux/lfo@1') }, wires: [{}] },
    ]) {
    const r = pasteNodes(p, 'root', clip as any);
    assert.ok(!Array.isArray(r) && r.reason, JSON.stringify(clip));
  }
  // What only the apply can judge is refused there.
  const unknown = pasteNodes(p, 'root', { nodes: { a: n('artlux/nothing@1') as any }, wires: [] });
  assert.ok(Array.isArray(unknown) && !applyEdits(p, unknown, libraryPins).ok);
});

test('8: an edit that changes nothing gives the same project', () => {
  const p = project();
  const edits: Edit[] = [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'wall' }, { do: 'setInput', graph: 'root', id: 'day', name: 'Time Of Day', input: { channel: 'hour' } },
    { do: 'setChannel', id: 'hour', channel: { ...p.channels.hour! } }, { do: 'changeState', machine: logic, id: 'rest', change: { name: 'Rest' } }, { do: 'setOutput', id: 'wall', output: { ...p.room.outputs.wall! } },
    { do: 'changeArrow', machine: logic, id: 'a2', change: { to: 'day' } }, { do: 'setPins', as: 'block', id: 'water', inputs: [] }];
  for (const e of edits) assert.equal(ok0r(p, e), p, e.do);
  const h = createHistory(p);
  assert.equal(did(h, ok0r(p, edits[0]!)), h);
});
const ok0r = (p: Project, e: Edit) => { const r = applyEdits(p, [e], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };

test('9: a second In can go; changeArrow judges only the change; a Dial leaves a puck UI', () => {
  const two = broken(p => { p.blocks.water.graph.nodes.in2 = n('in'); });
  assert.equal(ok(two, { do: 'removeNode', graph: 'block:water', id: 'in2' }).blocks.water!.graph.nodes.in2, undefined);
  const lost = broken(p => { p.root.nodes.logic.machine.arrows[0].if.all[0].channel = 'gone'; });
  ok(lost, { do: 'changeArrow', machine: logic, id: 'a1', change: { to: 'day' } });
  const made = extractBlock(project(), 'puck:menu', ['hour'], 'knob', 'Knob');
  assert.ok(Array.isArray(made), JSON.stringify(made));
  assert.deepEqual(errors(ok(project(), ...made)), []);
});

test('10: an unused Dial block warns; an inner state has its parent\'s way out', () => {
  const p = ok(project(), { do: 'addPart', as: 'block', part: { format: 1, id: 'k', name: 'Knob', inputs: [], outputs: [], graph: { nodes: {}, wires: [] } } },
    add('block:k', 'd', n('artlux/dial@1', { set: { Channel: 'hour' } })));
  assert.deepEqual(errors(p), []);
  assert.ok(warnings(p).some(t => /only works in a puck UI/.test(t)));
  const inside = { first: 'a', states: { a: { name: 'Intro', at: [0, 0] as [number, number] }, b: { name: 'Loop', at: [0, 0] as [number, number] } }, arrows: [{ id: 'x', from: 'a', to: 'b', when: { after: 100 } }] };
  assert.deepEqual(warnings(ok(project(), { do: 'changeState', machine: logic, id: 'day', change: { inside } })), []);
  // A parent left only when these very states end gives no way out.
  assert.ok(problems(broken(q => { q.blocks.quiz.graph.nodes.au.machine.states.ok.inside.arrows.pop(); })).some(x => /"Page 2" has no way out/.test(x.text)));
});

test('11: a puck UI inside a block, and a choice outside its choices', () => {
  refused(project(), add('block:water', 'x', n('puck:menu')), /cannot stand inside a block/);
  assert.ok(errors(broken(p => { p.blocks.water.graph.nodes.x = n('puck:menu'); })).some(x => /inside a block/.test(x.text)));
  const bad = broken(p => {
    p.channels.c = { name: 'c', kind: 'choice', choices: ['sea', 'sand'], start: 'nope', of: 'table', write: 'all' };
    p.root.nodes.logic.machine.arrows[1].if = { all: [{ channel: 'c', op: 'is', value: 'see' }] };
    p.root.nodes.logic.machine.states.day.sets = [{ channel: 'c', to: 'sky' }];
  });
  assert.equal(errors(bad).filter(x => x.channel === 'c').length, 3);
});

test('12: wires are saved sorted, and a git conflict is named', () => {
  const files = saveProject(project()), from = JSON.parse(files['project.json']!).root.wires.map((x: any) => x.from.join(' '));
  assert.deepEqual(from, [...from].sort());
  const r = openProject({ ...files, 'blocks/water.json': files['blocks/water.json']!.replace('  "graph"', '<<<<<<< HEAD\n  "graph"') });
  assert.ok(!r.ok && r.reason === 'blocks/water.json: this file has an unresolved git conflict');
});

test('13: two Automata that share a block stay two nodes', () => {
  const two = (from: string) => broken(p => {
    const play = (...b: string[]) => n('automata', { machine: { first: 's0', states: Object.fromEntries(b.map((x, i) => ['s' + i, { name: x, at: [0, 0], play: x }])), arrows: [] } });
    p.root = { nodes: { A1: play('b1', 'b2'), A2: play('b2', 'b3'), b1: n('block:stones'), b2: n('block:stones'), b3: n('block:stones') }, wires: [w(`${from}.Strip`, 'b3.Time Of Day')] };
  });
  const loop = (p: Project) => errors(p).filter(x => /loop/.test(x.text)).length;
  assert.equal(loop(two('A1')), 0);
  assert.equal(loop(two('A2')), 1);
});

test('14: an output of an Automata that nothing takes is said', () => {
  const q = ok(project(), { do: 'renamePin', as: 'block', id: 'stones', side: 'out', from: 'Wall', to: 'Film' });
  assert.deepEqual(warnings(q), ['"Stones" gives "Film", nothing takes it']);
});

test('15: a problem names its arrow or output; a strip of 0 lights opens', () => {
  assert.ok(problems(broken(p => { p.root.nodes.logic.machine.arrows[0].when = { after: 0 }; })).some(x => x.arrow === 'a1'));
  assert.ok(problems(broken(p => { p.root.nodes.side.set.Output = 'wall'; })).some(x => x.output === 'wall'));
  for (const count of [0, 1.5]) {
    const files = saveProject(broken(p => { p.room.outputs.strip.count = count; }));
    const r = openProject(files);
    assert.ok(r.ok, r.ok ? '' : r.reason);
    assert.ok(r.problems.some(x => x.output === 'strip' && /number of lights/.test(x.text)));
  }
});
