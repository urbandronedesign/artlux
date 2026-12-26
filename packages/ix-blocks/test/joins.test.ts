// The Menu finds its place by itself: placed in any order, without one wire by hand, a visitor goes everywhere with the puck alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Id, Project } from '@artlux/ix-contracts';
import { checkProject, lacking, takeBlock } from '@artlux/ix-project';
import { Player } from './player.ts';
import { blockOf, change, empty } from './stage.ts';

/** As the Library does it: the first block makes the Logic, and is its first state. */
function put(p: Project, id: Id): Project {
  const wall = blockOf(id).card.main.as === 'block', at: [number, number] = [0, 0];
  if (wall && !p.root.nodes.logic) p = change(p, [{ do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', name: 'Logic', at: [500, 0], machine: { first: 's', states: { s: { name: 'State 1', at: [0, 0] } }, arrows: [] } } }]);
  const m = p.root.nodes.logic?.machine, into = m && Object.keys(m.states).find(s => m.states[s]!.play === undefined && /^State \d+$/.test(m.states[s]!.name));
  const t = takeBlock(p, blockOf(id), 'artlux', wall ? { state: { graph: 'root', node: 'logic' }, at: [Object.keys(m!.states).length * 200, 0], ...(into !== undefined && { into }) } : { graph: 'root', at });
  assert.ok(!('reason' in t), JSON.stringify(t)); return change(p, t.edits);
}
const orders = (l: Id[]): Id[][] => (l.length < 2 ? [l] : l.flatMap((x, i) => orders([...l.slice(0, i), ...l.slice(i + 1)]).map(r => [x, ...r]))), built = (l: Id[]) => l.reduce(put, empty());
const errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text), machine = (p: Project) => p.root.nodes.logic!.machine!;
/** The button of the Menu that leads to this state. */
const choice = (p: Project, name: string, menu = 'menu') => `choice${[1, 2, 3, 4].find(k => { const v = p.root.nodes[menu]!.in?.[`Choice ${k}`]; return v && 'value' in v && v.value === name; })}`;

orders(['attract', 'film', 'quiz', 'menu']).map((o, i) => [...o.slice(0, i % 5), 'object', ...o.slice(i % 5)]).forEach(order => test(`${order.join(', ')}: everywhere with the puck alone`, () => {
  const p = built(order); assert.deepEqual(errors(p), []); assert.deepEqual(lacking(p).map(l => l.text).filter(t => /Menu|nothing leads/.test(t)), []);
  const r = new Player(p, { puck: true }).go(2000), press = (node: string) => r.press(node).go(1200).state;
  assert.equal(r.state, 'Attract'); assert.equal(press('start'), 'Menu'); assert.equal(press(choice(p, 'Film')), 'Film'); assert.equal(press('filmBack'), 'Menu'); assert.equal(press(choice(p, 'Quiz')), 'Quiz');
  r.go(1500).press('answers', '2').go(300); assert.equal(r.of('score', r.run('block:quiz')).State, '1');
  // Two visitors at the thing: one turns the puck, the other does not. It turns by itself too, so only the two together say something.
  const thing = (deg: number) => { const q = new Player(p, { puck: true }).go(2000); q.press('start').go(1200).press(choice(p, 'Object')).go(1200); assert.equal(q.state, 'Object'); for (let i = 0; i < 9; i++) { q.angle += deg / 9; q.go(100); } q.go(3000); assert.deepEqual([...q.said], []); return JSON.stringify(q.of('turning', q.run('block:object')).Transform); };
  assert.notEqual(thing(90), thing(0)); assert.equal(thing(0), thing(0));
  assert.deepEqual([...r.said], []);
}));
test('the puck turns the thing in every order, over one Puck node', () => {
  for (const order of orders(['attract', 'film', 'object', 'quiz', 'menu'])) { const p = built(order), pucks = Object.keys(p.root.nodes).filter(n => p.root.nodes[n]!.use === 'artlux/puck@1'); assert.equal(pucks.length, 1, order.join()); assert.deepEqual(p.root.wires.filter(w => w.to[1] === 'Turn'), [{ from: [pucks[0], 'Turns'], to: ['object', 'Turn'] }], order.join()); }
});
test('what turns the thing already stays, and what was cut stays cut', () => {
  const turned = (p: Project) => p.root.wires.filter(w => w.to[1] === 'Turn'), plain = built(['attract', 'object']); assert.deepEqual(turned(plain), []); assert.ok(!plain.root.nodes.puck);
  const lfo = change(plain, [{ do: 'addNode', graph: 'root', id: 'lfo', node: { use: 'artlux/lfo@1', at: [0, 900] } }, { do: 'connect', graph: 'root', from: ['lfo', 'Wave'], to: ['object', 'Turn'] }]); assert.deepEqual(turned(put(lfo, 'menu')), turned(lfo)); assert.ok(!put(lfo, 'menu').root.nodes.puck);
  const said = put(change(plain, [{ do: 'setInput', graph: 'root', id: 'object', name: 'Turn', input: { value: 0.25 } }]), 'menu'); assert.deepEqual(turned(said), []);
  const mine = put(change(plain, [{ do: 'addNode', graph: 'root', id: 'mine', node: { use: 'artlux/puck@1', at: [0, 900] } }]), 'menu'); assert.deepEqual(turned(mine), [{ from: ['mine', 'Turns'], to: ['object', 'Turn'] }]);
  const cut = change(mine, [{ do: 'disconnect', graph: 'root', from: ['mine', 'Turns'], to: ['object', 'Turn'] }]); for (const id of ['film', 'menu']) assert.deepEqual(turned(put(cut, id)), []);
  assert.equal(turned(put(mine, 'object')).length, 2); assert.equal(Object.values(put(mine, 'object').root.nodes).filter(n => n.use === 'artlux/puck@1').length, 1);
});
test('all six: the film ends, a slide goes back, the thing goes back, and a menu alone goes to Attract', () => {
  const p = built(['attract', 'film', 'slides', 'object', 'quiz', 'menu']), r = new Player(p, { puck: true }).go(1500), press = (node: string) => r.press(node).go(1200).state; press('start');
  assert.equal(press(choice(p, 'Slides')), 'Slides'); r.press('slideNext').go(1000).press('slideBack').go(1000); assert.equal(r.state, 'Slides'); for (let i = 0; i < 4; i++) r.press('slideNext').go(1000); assert.equal(r.state, 'Menu');
  assert.equal(press(choice(p, 'Object')), 'Object'); assert.equal(press('objectBack'), 'Menu'); assert.equal(press(choice(p, 'Film')), 'Film'); assert.equal(press('filmNext'), 'Menu', 'Next ends it'); r.go(61_000); assert.equal(r.state, 'Attract');
});
test('a finger on the wall opens the menu too', () => { const r = new Player(built(['menu', 'attract', 'film']), { puck: true }).go(1500).tap('block:attract').go(1000); assert.equal(r.state, 'Menu'); });
test('what stands there stays, and nothing is made twice', () => {
  const plain = built(['attract', 'film', 'quiz']), id = (name: string) => Object.keys(machine(plain).states).find(s => machine(plain).states[s]!.name === name)!, at = { graph: 'root', node: 'logic' };
  const mine = change(plain, [{ do: 'addArrow', machine: at, arrow: { id: 'x', from: id('Attract'), to: id('Film'), when: { word: 'Start' } } }, { do: 'addArrow', machine: at, arrow: { id: 'y', from: id('Film'), to: id('Quiz'), when: { block: 'finished' } } }, { do: 'connect', graph: 'root', from: ['logic', 'Start'], to: ['logic', 'Start'] }]);
  const t = takeBlock(mine, blockOf('menu'), 'artlux', { graph: 'root', at: [0, 900] }); assert.ok(!('reason' in t)); const p = change(mine, t.edits);
  assert.deepEqual(machine(p).arrows.slice(0, 2), machine(mine).arrows); assert.equal(machine(p).first, machine(mine).first); for (const w of mine.root.wires) assert.ok(p.root.wires.some(x => JSON.stringify(x) === JSON.stringify(w)));
  assert.ok(!machine(p).arrows.slice(2).some(a => a.from === id('Attract') || (a.from === id('Film') && 'block' in a.when))); assert.deepEqual(errors(p), []);
  // Taken away by hand, it does not come back with the next block.
  const cut = change(p, [{ do: 'disconnect', graph: 'root', from: ['menu', 'Next'], to: ['film', 'Next'] }]), next = put(cut, 'slides'); assert.ok(!next.root.wires.some(w => w.from[1] === 'Next' && w.to[0] === 'film')); assert.ok(next.root.wires.some(w => w.from[1] === 'Next' && w.to[0] === 'slides'));
});
test('a second Menu is for the second puck and says the same; for a third there is none', () => {
  const p = built(['attract', 'film', 'quiz', 'menu', 'menu']), two = Object.keys(p.root.nodes).filter(n => p.root.nodes[n]!.use.startsWith('puck:')); assert.equal(two.length, 2); assert.deepEqual(errors(p), []);
  assert.equal(choice(p, 'Quiz', two[0]), choice(p, 'Quiz', two[1])); assert.equal(Object.values(machine(p).states).filter(s => s.name === 'Menu').length, 1);
  assert.ok(lacking(put(p, 'menu')).some(l => /no puck is free/.test(l.text)));
});
test('five for four choices: the last one is a thing to do', () => {
  const p = built(['attract', 'menu', 'film', 'slides', 'object', 'quiz', 'film']); assert.ok(Object.values(machine(p).states).some(s => s.name === 'Film 2')); assert.ok(lacking(p).some(l => l.text === 'Film 2: nothing leads to it'));
});
test('a Menu alone says what it waits for', () => { const l = lacking(put(empty(), 'menu')).map(x => x.text); assert.deepEqual(l, ['Menu: no Logic tells it the state']); });
test('a state with a name of its own has its choice and a way back', () => {
  const plain = built(['attract', 'film']), film = Object.keys(machine(plain).states).find(s => machine(plain).states[s]!.name === 'Film')!, p = put(change(plain, [{ do: 'changeState', machine: { graph: 'root', node: 'logic' }, id: film, change: { name: 'The sea' } }]), 'menu');
  const r = new Player(p, { puck: true }).go(1500), press = (node: string) => r.press(node).go(1200).state; press('start'); assert.equal(press(choice(p, 'The sea')), 'The sea'); assert.equal(press('filmBack'), 'Menu');
});
test('a choice without a block has no words, and gets them with the block', () => {
  const said = (p: Project) => [1, 2, 3, 4].map(k => { const v = p.root.nodes.menu!.in?.[`Choice ${k}`]; return v && 'value' in v ? v.value : null; }), p = built(['attract', 'film', 'menu']);
  assert.deepEqual(said(p), ['Film', '', '', '']); assert.deepEqual(said(put(p, 'quiz')), ['Film', 'Quiz', '', '']); assert.deepEqual(said(put(built(['menu']), 'film')), ['Film', '', '', '']);
  const mine = change(p, [{ do: 'setInput', graph: 'root', id: 'menu', name: 'Choice 2', input: { value: 'Soon' } }]); assert.deepEqual(said(put(mine, 'quiz')), ['Film', 'Soon', 'Quiz', '']);
});
test('a visit that is left comes back to Attract by itself, from every state', () => {
  let p = built(['attract', 'film', 'slides', 'object', 'quiz', 'menu']); const slides = Object.values(machine(p).states).find(s => s.name === 'Slides')!.play!;
  p = change(p, [{ do: 'setInput', graph: 'root', id: slides, name: 'By itself', input: { value: false } }]); assert.deepEqual(errors(p), []);
  const left = (name: string, more: (r: Player) => void = () => {}) => {
    const r = new Player(p, { puck: true, step: 50 }).go(1500), was: string[] = []; r.press('start').go(1200); if (name !== 'Menu') r.press(choice(p, name)).go(1200); assert.equal(r.state, name); more(r);
    for (let s = 0; s < 130 && r.state !== 'Attract'; s++) { if (was.at(-1) !== r.state) was.push(r.state as string); r.go(1000); }
    assert.equal(r.state, 'Attract', name); assert.deepEqual([...r.said], [], name); return was;
  };
  assert.deepEqual(['Menu', 'Film', 'Slides', 'Object', 'Quiz'].map(s => left(s)), [['Menu'], ['Film', 'Menu'], ['Slides', 'Menu'], ['Object', 'Menu'], ['Quiz', 'Menu']]);
  // Half a quiz, and the next one finds a new one.
  left('Quiz', r => { r.go(1500).press('answers', '2').go(12_000); assert.equal(r.of('logic', r.run('block:quiz')).State, 'Question 2'); });
});
// ── Dial and Language ───────────────────────────────────────────────
const seats = (p: Project) => p.root.wires.filter(w => w.to[1] === 'Puck UI').map(w => w.from[0]).sort(), shows = (p: Project, puck: 1 | 2) => { const v = new Player(p, { puck: true }).go(500).now.out.visit; return v.runs[v.pucks[puck]?.run ?? -1]?.node; };
test('a Dial and a Language stand on the table by themselves, before and after the others', () => {
  for (const id of ['dial', 'language']) for (const order of orders([id, 'attract', 'object'])) { const p = built(order); assert.deepEqual(seats(p), [id], order.join()); assert.deepEqual(errors(p), []); assert.equal(shows(p, 1), id); assert.ok(!lacking(p).some(l => l.node === id), order.join()); }
  // The puck turns the ring, so it does not turn the thing as well.
  for (const order of orders(['dial', 'object'])) assert.ok(!built(order).root.nodes.puck, order.join()); assert.ok(built(['language', 'object']).root.nodes.puck);
});
test('a Dial beside a Menu is for the second puck; the Menu stays as it is', () => {
  const was = built(['attract', 'film', 'menu']), p = put(was, 'dial'); assert.deepEqual(seats(p), ['dial', 'menu']); assert.equal(p.root.nodes.dial!.puck, 2); assert.deepEqual(p.root.nodes.menu, was.root.nodes.menu); assert.equal(shows(p, 1), 'menu');
  for (const w of was.root.wires) assert.ok(p.root.wires.some(x => JSON.stringify(x) === JSON.stringify(w))); assert.deepEqual(errors(p), []);
});
test('a third one takes no puck from the two that stand there, and says so', () => {
  for (const order of orders(['menu', 'dial', 'language'])) {
    const was = built(['attract', ...order.slice(0, 2)]), p = put(was, order[2]!); assert.equal(shows(p, 1), shows(was, 1), order.join()); assert.deepEqual(errors(p), []);
    assert.deepEqual(lacking(p).filter(l => /no puck is free/.test(l.text)).map(l => l.node), [order[2]], order.join());
  }
});
test('a wire that goes elsewhere stays, and what was cut stays cut; the list of things to do says it', () => {
  const p = built(['dial']), cut = change(p, [{ do: 'disconnect', graph: 'root', from: ['dial', 'Puck UI'], to: ['table', 'Puck UI'] }]); assert.ok(lacking(cut).some(l => l.node === 'dial' && /not wired to the table/.test(l.text)));
  const next = put(put(cut, 'film'), 'language'); assert.deepEqual(seats(next), ['language']);
});
