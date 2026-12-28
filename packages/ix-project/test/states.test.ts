// What comes and goes with a state keeps its state: when nodes go into a block, are copied, or come into another project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, libraryPins as pins } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Machine, Part, Project, StateRef, Wire } from '@artlux/ix-contracts';
import { applyEdits, bringProject, checkProject, copyNodes, dissolve, extractBlock, makeOwn, makeScene, openProject, pasteNodes, printOf, saveProject, stateName, statesFor, wrapNodes } from '../src/index.ts';

const n = (use: string, x = 0, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, 0], ...more }), wires = (...l: string[]): Wire[] => l.map(s => { const [from, to] = s.split(' > ').map((p): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; }); return { from: from!, to: to! }; });
const machine = (...l: [string, string?][]): Machine => ({ first: l[0]![0], states: Object.fromEntries(l.map(([id, play], i) => [id, { name: id.toUpperCase(), at: [i * 200, 0] as [number, number], ...(play && { play }) }])), arrows: [] });
const block = (id: string): Part => ({ format: 1, id, name: id, inputs: [], outputs: [], graph: { nodes: { in: n('in'), out: n('out', 200), logic: n('automata', 100, { machine: machine(['shut'], ['open']) }) }, wires: [] } });
const show: StateRef[] = [{ graph: 'root', node: 'logic', state: 'quiz' }], own: StateRef[] = [{ node: 'mine', state: 'big' }];
/** Two states, each plays a block. One page for the first scene, one for a state, and in it a button for a state of the first page and one for a state of its own. */
const piece = (): Project => ({ format: FORMAT, name: 'Piece', channels: {}, room: { format: FORMAT, outputs: { t: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } }, blocks: { sea: block('sea'), land: block('land') },
  pucks: { menu: { format: 1, id: 'menu', name: 'Menu', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { in: n('in'), go: n('artlux/button@1', 0, { set: { 'On Page': 'Menu' }, in: { Show: { states: show } } }), more: n('artlux/button@1', 0, { set: { 'On Page': 'Menu' }, in: { Enabled: { states: own } } }), mine: n('automata', 100, { machine: machine(['small'], ['big']) }), page: n('artlux/puck-page@1', 200, { in: { Page: { value: 'Menu' } } }), out: n('out', 400) }, wires: wires('page.Puck UI > out.Puck UI') } } },
  root: { nodes: { logic: n('automata', 300, { machine: machine(['intro', 'sea'], ['quiz', 'land']) }), sea: n('block:sea'), land: n('block:land', 100), one: n('puck:menu', 0, { puck: 1, during: 'sea' }), two: n('puck:menu', 0, { puck: 2, states: [{ node: 'logic', state: 'quiz' }] }), table: n('artlux/table@1', 900, { set: { Output: 't' } }) }, wires: wires('one.Puck UI > table.Puck UI', 'two.Puck UI > table.Puck UI') } });
const ok = (p: Project, edits: Edit[] | { reason: string }): Project => { if (!Array.isArray(edits)) throw new Error(edits.reason); const r = applyEdits(p, edits, pins); if (!r.ok) throw new Error(r.reason); return r.project; }, no = (p: Project, e: Edit): string => { const r = applyEdits(p, [e], pins); assert.ok(!r.ok); return r.reason; }, fine = <T>(r: T | { reason: string }): T => { if (typeof r === 'object' && r && 'reason' in r) throw new Error(r.reason as string); return r as T; };
const errors = (p: Project) => checkProject(p, pins).filter(x => x.level === 'error').map(x => x.text), show_ = (p: Project, part = 'menu', id = 'go', pin = 'Show') => { const v = p.pucks[part]!.graph.nodes[id]!.in?.[pin]; return v && 'states' in v ? v.states : undefined; };

test('it is a right project, is saved and read, and says its states by name', () => {
  const p = piece(); assert.deepEqual(errors(p), []); const back = openProject(saveProject(p)); assert.ok(back.ok); assert.deepEqual(saveProject(back.project), saveProject(p));
  assert.deepEqual(statesFor(p, 'puck:menu').map(r => stateName(p, r, 'puck:menu')).slice(0, 4), ['Automata: INTRO', 'Automata: QUIZ', 'Automata: SMALL', 'Automata: BIG']); assert.equal(stateName(p, { graph: 'block:sea', node: 'logic', state: 'open' }, 'root'), 'sea, Automata: OPEN');
  assert.ok(!statesFor(p, 'root').some(r => r.graph?.startsWith('puck:')), 'the inside of a puck UI is for its own things');
});
test('the scenes and their Automata go into a new block: every link goes along, and nothing is suddenly always there', () => {
  const p = piece(), q = ok(p, extractBlock(p, 'root', ['logic', 'sea', 'land'], 'all', 'All', pins)); assert.deepEqual(errors(q), []);
  assert.deepEqual(q.root.nodes.one!.states, [{ graph: 'block:all', node: 'logic', state: 'intro' }], 'it came with a block that a state plays: now with that state'); assert.equal(q.root.nodes.one!.during, undefined);
  assert.deepEqual(q.root.nodes.two!.states, [{ graph: 'block:all', node: 'logic', state: 'quiz' }]); assert.deepEqual(show_(q), [{ graph: 'block:all', node: 'logic', state: 'quiz' }]); assert.deepEqual(show_(q, 'menu', 'more', 'Enabled'), own);
  const m = ok(p, fine(makeScene(p, 'All', ['logic', 'sea', 'land'])).edits); assert.deepEqual(errors(m), []); assert.equal(m.root.nodes.two!.during, undefined); assert.equal(m.root.nodes.two!.states![0]!.graph, 'block:all');
});
test('a block that no state plays goes into another one: then the new one counts', () => {
  const p = piece(); p.root.nodes.free = n('block:land', 500); p.root.nodes.one!.during = 'free'; const q = ok(p, extractBlock(p, 'root', ['free'], 'around', 'Around', pins)); assert.equal(q.root.nodes.one!.during, 'around'); assert.deepEqual(errors(q), []);
});
test('a switch goes into a ForEach and comes out again: it still asks the state outside', () => {
  const p = piece(), of = (q: Project, path: string, id: string) => { const g = path === 'root' ? q.root : q.blocks[path]!.graph, v = g.nodes[id]?.in?.Input; return v && 'states' in v ? v.states : undefined; }, r: StateRef = { node: 'logic', state: 'quiz' }; p.root.nodes.x = n('artlux/not@1', 600, { in: { Input: { states: [r] } } });
  const q = ok(p, fine(wrapNodes(p, 'root', ['x'], 'each', 'Each', 'each', pins)).edits); assert.deepEqual(of(q, 'each', 'x'), [{ graph: 'root', ...r }]); assert.deepEqual(errors(q).filter(t => /no such state/.test(t)), []);
  const back = ok(q, fine(dissolve(q, 'root', Object.keys(q.root.nodes).find(k => q.root.nodes[k]!.use === 'block:each')!, pins)).edits); assert.deepEqual(of(back, 'root', 'x'), [r]);
});
test('copies ask the copy, and what stays asks what was there', () => {
  const p = piece(), all = ok(p, pasteNodes(p, 'root', copyNodes(p, 'root', ['logic', 'two']), [0, 300], pins)); assert.deepEqual(all.root.nodes.two_2!.states, [{ node: 'logic_2', state: 'quiz' }]); assert.deepEqual(all.root.nodes.two!.states, [{ node: 'logic', state: 'quiz' }]);
  assert.deepEqual(ok(p, pasteNodes(p, 'root', copyNodes(p, 'root', ['two']), [0, 300], pins)).root.nodes.two_2!.states, [{ node: 'logic', state: 'quiz' }]);
  const inside = ok(p, pasteNodes(p, 'puck:menu', copyNodes(p, 'puck:menu', ['go', 'more', 'mine']), [0, 300], pins)); assert.deepEqual([show_(inside, 'menu', 'go_2'), show_(inside, 'menu', 'more_2', 'Enabled')], [show, [{ node: 'mine_2', state: 'big' }]]);
});
test('a puck UI of its own, and one that is only renamed inside: its own state is still its own', () => {
  const p = ok(piece(), []), r = fine(makeOwn(p, 'root', 'two', pins)), q = ok(p, r.edits), id = r.use.slice(5); assert.deepEqual([show_(q, id), show_(q, id, 'more', 'Enabled')], [show, own]); assert.equal(printOf(q.pucks[id]!, q), printOf(p.pucks.menu!, p)); assert.deepEqual(q.root.nodes.two!.states, [{ node: 'logic', state: 'quiz' }]); assert.deepEqual(errors(q), []);
});
test('into another project: with its Automata it asks that one, without it nothing points at a stranger', () => {
  const p = piece(), empty: Project = { format: FORMAT, name: 'Other', channels: {}, blocks: { sea: block('sea') }, pucks: {}, room: { format: FORMAT, outputs: {} }, root: { nodes: { logic: n('automata', 0, { machine: machine(['quiz']) }) }, wires: [] } };
  const with_ = ok(empty, pasteNodes(empty, 'root', copyNodes(p, 'root', ['logic', 'two'], 'p'), [0, 0], pins, { from: 'q' })); assert.deepEqual(with_.root.nodes.two!.states, [{ node: 'logic_2', state: 'quiz' }]); assert.deepEqual(show_(with_), [{ graph: 'root', node: 'logic_2', state: 'quiz' }]); assert.deepEqual(errors(with_), []);
  const bare = ok(empty, pasteNodes(empty, 'root', copyNodes(p, 'root', ['two'], 'p'), [0, 0], pins, { from: 'q' })); assert.equal(bare.root.nodes.two!.states, undefined); assert.equal(show_(bare), undefined); assert.deepEqual(show_(bare, 'menu', 'more', 'Enabled'), own);
  // The whole project as one scene: its Automata is in the new block, which has another name here.
  const from = piece(); delete (from.root.nodes.one as Partial<GraphNode>).during; from.root.nodes.one!.states = [{ node: 'logic', state: 'intro' }]; const b = fine(bringProject(empty, from, { name: 'Sea' })), q = ok(empty, b.edits); const part = q.root.nodes[b.node]!.use;
  assert.deepEqual(b.pucks.map(k => q.root.nodes[k]!.states?.map(r => [r.graph, r.state])), [[[part, 'intro']], [[part, 'quiz']]]); assert.deepEqual(errors(q).filter(t => /while|never/i.test(t)), []); assert.equal(show_(q)![0]!.graph, part);
});
test('by hand: a clear no, and a clear word when the state is gone', () => {
  const p = piece(), e = (states: StateRef[]): Edit => ({ do: 'setPuck', graph: 'root', id: 'one', puck: 1, states });
  assert.match(no(p, e([{ node: 'logic', state: 'nope' }])), /no state "logic\/nope".*There are:.*quiz/); assert.match(no(p, e([])), /names no state/); assert.match(no(p, e([{ graph: 'puck:menu', node: 'mine', state: 'big' }])), /state of its own/);
  assert.match(no(p, { do: 'setInput', graph: 'puck:menu', id: 'go', name: 'Text', input: { states: show } }), /only a switch/);
  const q = ok(p, [e([{ node: 'logic', state: 'intro' }])]); assert.equal(q.root.nodes.one!.during, undefined); assert.equal(ok(q, [{ do: 'setPuck', graph: 'root', id: 'one', puck: 1, during: 'sea' }]).root.nodes.one!.states, undefined, 'one of the two'); assert.equal(ok(q, [{ do: 'setPuck', graph: 'root', id: 'one', puck: 1, states: null }]).root.nodes.one!.states, undefined);
  const gone = ok(p, [{ do: 'removeState', machine: { graph: 'root', node: 'logic' }, id: 'quiz' }]); assert.equal(errors(gone).filter(t => /quiz \(gone\)/.test(t)).length, 2, errors(gone).join('\n'));
  const twice = ok(p, [{ do: 'setPuck', graph: 'root', id: 'one', puck: 2, states: [{ node: 'logic', state: 'quiz' }] }]); assert.ok(errors(twice).some(t => /both the page of puck 2 while "Automata: QUIZ"/.test(t)), errors(twice).join('\n'));
});
