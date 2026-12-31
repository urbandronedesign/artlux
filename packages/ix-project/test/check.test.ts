import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Problem } from '@artlux/ix-contracts';
import { broken, problems, project } from './help.ts';

function says(change: (p: any) => void, level: Problem['level'], text: RegExp, where: Partial<Problem> = {}, has?: (f: string) => boolean): void {
  const found = problems(broken(change), has);
  const hit = found.find(x => x.level === level && text.test(x.text) && Object.entries(where).every(([k, v]) => x[k as keyof Problem] === v));
  assert.ok(hit, `no ${level} ${text} ${JSON.stringify(where)} in ${JSON.stringify(found, null, 1)}`);
}
const quiet = (change: (p: any) => void, text: RegExp) => assert.deepEqual(problems(broken(change)).filter(x => text.test(x.text)), []);
const logic = (p: any) => p.root.nodes.logic.machine;
const put = (p: any, id: string, use: string, more = {}) => { p.root.nodes[id] = { use, at: [0, 0], ...more }; };
const w = (p: any, a: string, ap: string, b: string, bp: string) => p.root.wires.push({ from: [a, ap], to: [b, bp] });

test('the test project has no problem', () => {
  assert.deepEqual(problems(project()), []);
  assert.deepEqual(problems(project(), () => true), []);
});

test('loops of values', () => {
  const two = (p: any) => { put(p, 'm1', 'artlux/multiply@1'); put(p, 'm2', 'artlux/multiply@1'); w(p, 'm1', 'Result', 'm2', 'A'); w(p, 'm2', 'Result', 'm1', 'A'); };
  says(two, 'error', /loop/, { part: 'root', node: 'm1' });
  says(p => { put(p, 'm1', 'artlux/multiply@1'); w(p, 'm1', 'Result', 'm1', 'A'); }, 'error', /loop/);
  quiet(p => { put(p, 'm1', 'artlux/multiply@1'); put(p, 'd', 'artlux/framedelay@1'); w(p, 'm1', 'Result', 'd', 'Input'); w(p, 'd', 'Output', 'm1', 'A'); }, /loop/);
  // The Automata and the block it plays are one node.
  says(p => { put(p, 'm1', 'artlux/multiply@1'); w(p, 'logic', 'Strip', 'm1', 'A'); w(p, 'm1', 'Result', 'day', 'Time Of Day'); }, 'error', /loop/);
  // Events do not loop: they wait for the next round.
  quiet(p => { put(p, 't', 'artlux/timeline@1'); w(p, 't', 'Finished', 't', 'Start'); }, /loop/);
});

test('wires', () => {
  says(p => w(p, 'water', 'Strip', 'switch', 'Which'), 'error', /wire from the Automata/, { node: 'water' });
  says(p => w(p, 'dunes', 'Film', 'switch', 'In'), 'error', /gives a content, but "In" takes a picture/, { node: 'switch' });
  says(p => w(p, 'ghost', 'x', 'switch', 'In'), 'error', /not there/, { node: 'ghost' });
  says(p => w(p, 'dunes', 'Nope', 'switch', 'In'), 'error', /output that is not there/);
  says(p => w(p, 'dunes', 'Film', 'switch', 'Nope'), 'error', /input that is not there/);
  says(p => w(p, 'forest', 'Film', 'day', 'Film 1'), 'error', /Two wires feed "Film 1"/);
  says(p => w(p, 'dunes', 'Film', 'day', 'Film 1'), 'error', /twice/);
});

test('a list goes into a pin that takes many, and into no other colour pin', () => {
  const dial = (p: any) => { p.blocks.water.outputs[1].kind = 'list'; p.blocks.stones.outputs[1].kind = 'list'; p.blocks.quiz.outputs[1].kind = 'list'; };
  quiet(dial, /takes a colour/);
  says(p => { dial(p); put(p, 't', 'artlux/switch@1'); w(p, 'logic', 'Strip', 't', 'Which'); }, 'error', /gives a list, but "Which" takes a number/);
  quiet(p => { p.root.nodes.strip.in = { Colour: { value: [{ r: 1, g: 0, b: 0 }] } }; }, /needs a colour/);
  says(p => { p.root.nodes.strip.in = { Colour: { value: [1] } }; }, 'error', /needs a colour/);
});

test('parts and nodes', () => {
  says(p => { p.blocks.water.graph = { nodes: { ...p.blocks.water.graph.nodes, me: { use: 'block:water', at: [0, 0] } }, wires: [] }; }, 'error', /contains itself/, { part: 'block:water' });
  says(p => { p.blocks.water.graph.nodes.q = { use: 'block:quiz', at: [0, 0] }; p.blocks.quiz.graph.nodes.a = { use: 'block:water', at: [0, 0] }; }, 'error', /contains itself/, { part: 'block:quiz' });
  says(p => { delete p.blocks.water; }, 'error', /block "water" is missing/, { node: 'water' });
  says(p => { delete p.pucks.menu; }, 'error', /puck UI "menu" is missing/);
  says(p => put(p, 'x', 'artlux/nothing@1'), 'error', /no node "artlux\/nothing@1"/);
  says(p => put(p, 'x', 'in'), 'error', /only inside/);
  says(p => { p.blocks.water.graph.nodes.in2 = { use: 'in', at: [0, 0] }; }, 'error', /two nodes In/);
  says(p => { p.blocks.water.graph.nodes.t = { use: 'artlux/table@1', at: [0, 0] }; }, 'error', /belongs to the room/);
  says(p => put(p, 'd', 'artlux/dial@1'), 'error', /only works in a puck UI/);
  says(p => { p.pucks.menu.graph.nodes.hour.set.Channel = 'zz'; }, 'error', /turns a channel/);
  says(p => { p.pucks.menu.graph.nodes.hour.set.Channel = ''; }, 'warning', /turns no channel/);
  says(p => { p.pucks.menu.graph.nodes.hour.set.Channel = 'score'; }, 'warning', /only the logic/);
  says(p => { p.root.nodes.day.in['Time Of Day'] = { value: 'noon' }; }, 'error', /needs a number/);
  says(p => { p.root.nodes.day.in.Nope = { value: 1 }; }, 'warning', /does not have/);
  says(p => { p.blocks.stones.graph.nodes.tl.set.Length = 'x'; }, 'error', /setting "Length"/);
  says(p => { p.root.nodes['a b'] = { use: 'artlux/lfo@1', at: [0, 0] }; }, 'error', /bad id/);
});

test('buttons that nobody can see', () => {
  says(p => { const g = p.pucks.menu.graph; delete g.nodes.page; g.wires = g.wires.filter((w: any) => w.from[0] !== 'page' && w.to[0] !== 'page'); }, 'warning', /Nobody will see .*a PuckPage is missing/);
  quiet(() => {}, /Nobody will see/);
});

test('room', () => {
  says(p => { p.root.nodes.side.set.Output = 'wall'; }, 'error', /both send to "Wall"/, { node: 'wall' });
  says(p => { p.root.nodes.side.set.Output = 'zz'; }, 'error', /not in the room/);
  says(p => { delete p.room.outputs.side; }, 'error', /not in the room/);
  says(p => { p.root.nodes.side.set.Output = 'strip'; }, 'error', /needs a screen/);
  says(p => { delete p.root.nodes.side.set.Output; }, 'warning', /no output chosen/);
});

test('two puck UIs: which puck has which, by the rule of the logic, and no word when all is well', () => {
  const second = (more = {}) => (p: any) => { put(p, 'p2', 'puck:menu', more); w(p, 'p2', 'Puck UI', 'table', 'Puck UI'); }, first = (puck: number, then: (p: any) => void) => (p: any) => { p.root.nodes.puck.puck = puck; then(p); };
  quiet(first(1, second({ puck: 2 })), /./); quiet(second({ puck: 2 }), /./);      // the one for every puck then serves puck 1
  says(first(2, second({ puck: 2 })), 'error', /both the page of puck 2/); says(second(), 'error', /both the page of every puck: choose/);
  says(p => { first(1, second({ puck: 2 }))(p); put(p, 'p3', 'puck:menu'); }, 'warning', /never seen/, { node: 'p3' });
});
test('a puck UI without a wire to the Table is told; through a Route it has one', () => {
  const lone = (more = {}) => (p: any) => { p.root.nodes.puck.puck = 1; put(p, 'p2', 'puck:menu', { puck: 2, ...more }); };
  says(lone(), 'warning', /no wire to "Puck UI" of the Table/, { node: 'p2' }); quiet(p => { lone()(p); delete p.root.nodes.table; p.root.wires = p.root.wires.filter((x: any) => x.to[0] !== 'table'); }, /no wire to/);
  says(p => { lone()(p); w(p, 'p2', 'Puck UI', 'switch', 'In'); }, 'warning', /no wire to "Puck UI"/, { node: 'p2' });
  quiet(p => { lone()(p); put(p, 's', 'artlux/switch@1'); w(p, 'p2', 'Puck UI', 's', 'In'); w(p, 's', 'Left', 'table', 'Puck UI'); }, /no wire to/);
});
test('an input that takes several has several wires, but never the same twice', () => {
  const more = (p: any) => { put(p, 'm', 'artlux/multiply@1'); w(p, 'm', 'Result', 'strip', 'Colour'); };
  quiet(more, /./); says(p => { more(p); w(p, 'm', 'Result', 'strip', 'Colour'); }, 'error', /twice/);
});

test('LED strips', () => {
  const strip = (more: object) => ({ kind: 'strip', name: 'Two', count: 10, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more });
  const two = (more: object) => (p: any) => { p.room.outputs.two = strip(more); };
  // The first strip: 120 lights, channels 1 to 360 of universe 0.
  says(two({ channel: 360 }), 'error', /"Strip" and "Two" use the same channels/);
  quiet(two({ channel: 361 }), /same channels/);
  quiet(two({ host: '10.0.0.2' }), /same channels/);
  quiet(two({ universe: 1, protocol: 'sacn' }), /same channels/);
  // 170 lights fit in a universe: the 171st is in the next one.
  says(p => { p.room.outputs.strip.count = 171; p.room.outputs.two = strip({ universe: 1, channel: 3 }); }, 'error', /same channels/);
  quiet(p => { p.room.outputs.strip.count = 171; p.room.outputs.two = strip({ universe: 1, channel: 4 }); }, /same channels/);
  // Two channels left: the strip goes on in the next universe, so it meets one that starts there.
  says(p => { p.room.outputs.strip.channel = 511; p.room.outputs.two = strip({ universe: 1, count: 1 }); }, 'error', /same channels/);
  quiet(two({ universe: 1, channel: 511, count: 1 }), /same channels/);
});

test('LED strips: limits', () => {
  const strip = (more: object) => (p: any) => { Object.assign(p.room.outputs.strip, more); };
  says(strip({ channel: 0 }), 'error', /channel must be/);
  says(strip({ channel: 513 }), 'error', /channel must be/);
  says(strip({ universe: 32768 }), 'error', /does not exist/);
  says(strip({ universe: -1 }), 'error', /does not exist/);
  says(strip({ protocol: 'sacn', universe: 0 }), 'error', /does not exist/);
  says(strip({ protocol: 'sacn', universe: 64000 }), 'error', /does not exist/);
  says(strip({ universe: 32767, count: 171 }), 'error', /up to universe 32768/);
  says(strip({ universe: 32767, channel: 511 }), 'error', /up to universe 32768/);
  quiet(strip({ universe: 32767, count: 170 }), /universe/);
  says(strip({ count: 0 }), 'error', /number of lights/);
  says(strip({ count: 1.5 }), 'error', /number of lights/);
  says(strip({ order: 'xyz' }), 'error', /order of the colours/);
  says(strip({ protocol: 'dmx' }), 'error', /protocol/);
  quiet(strip({ count: 1e9, channel: 5 }), /same channels/);
});

test('channels', () => {
  says(p => { p.channels.hour.name = 'sea/speed'; }, 'error', /Two channels are named/);
  says(p => { p.channels.hour.start = true; }, 'error', /first value/, { channel: 'hour' });
  says(p => { p.channels.hour.start = 30; }, 'warning', /outside its limits/);
  says(p => { p.channels.hour.min = 99; }, 'error', /lowest/);
  says(p => { p.channels.score.keep = true; p.channels.score.of = 'puck'; }, 'error', /cannot be kept/);
  says(p => { p.channels['a.b'] = { ...p.channels.hour, name: 'z' }; }, 'error', /bad id/);
  says(p => { delete p.channels.speed; }, 'error', /follows a channel that is not there/, { part: 'block:water' });
  says(p => { p.channels.speed.of = 'puck'; }, 'error', /say which puck/, { node: 'lfo' });
  quiet(p => { p.channels.speed.of = 'puck'; p.blocks.water.graph.nodes.lfo.in.Speed.puck = 1; }, /which puck/);
  // A block used only inside a puck UI is around that puck.
  quiet(p => { p.channels.speed.of = 'puck'; delete p.root.nodes.water; p.pucks.menu.graph.nodes.w = { use: 'block:water', at: [0, 0] }; }, /which puck/);
  says(p => { p.channels.hour.kind = 'text'; p.channels.hour.start = ''; }, 'error', /is a text, but "Time Of Day" needs a number/);
});

test('machines', () => {
  says(p => { logic(p).first = 'zz'; }, 'error', /first state is missing/, { node: 'logic' });
  says(p => { logic(p).states.lost = { name: 'Lost', at: [0, 0] }; }, 'warning', /"Lost" can never be reached/, { state: 'lost' });
  says(p => { logic(p).arrows.pop(); }, 'warning', /"Quiz" has no way out/, { state: 'quiz' });
  says(p => { logic(p).arrows[0].to = 'zz'; }, 'error', /not there/);
  says(p => { logic(p).arrows[0].when = { after: 0 }; }, 'error', /more than 0/);
  says(p => { logic(p).arrows[0].fade = -1; }, 'error', /"Rest" to "Evening": the fade must be from 0 to 60 s/);
  says(p => { logic(p).arrows[0].fade = 60001; }, 'error', /from 0 to 60 s/);
  says(p => { logic(p).arrows[1].id = 'a1'; }, 'error', /two arrows/);
  says(p => { delete logic(p).states.rest.play; logic(p).arrows[0].when = { block: 'finished' }; }, 'error', /plays none/);
  says(p => { p.blocks.stones.graph.wires.pop(); }, 'warning', /never says "finished"/);
  says(p => { logic(p).arrows[0].when = { states: 'finished' }; }, 'error', /states inside/);
  says(p => { logic(p).states.day.play = 'zz'; }, 'error', /plays a node that is not there/, { state: 'day' });
  says(p => { logic(p).states.day.play = 'dunes'; }, 'error', /only play a block/);
  says(p => { p.root.wires.shift(); }, 'warning', /no wire brings the word "start"/);
  says(p => { logic(p).states.rest.inside = { first: 'i', states: { i: { name: 'I', at: [0, 0], play: 'day', end: true } }, arrows: [] }; }, 'warning', /both play a block/, { state: 'rest' });
  says(p => { p.blocks.water.outputs[1].kind = 'colour'; }, 'error', /not of the same kind/, { node: 'logic' });
  says(p => { delete p.root.nodes.logic.machine; }, 'error', /no states/);
});

test('values in states and conditions', () => {
  const sets = (s: object) => (p: any) => { logic(p).states.day.sets = [s]; };
  says(sets({ channel: 'zz', to: 1 }), 'error', /writes a channel that is not there/);
  says(sets({ channel: 'hour', to: 'x' }), 'error', /this value is not/, { channel: 'hour' });
  says(sets({ channel: 'hour', to: 99 }), 'warning', /outside the limits/);
  says(p => { p.channels.hour.kind = 'text'; sets({ channel: 'hour', add: 1 })(p); }, 'error', /not a number/);
  const cond = (line: object) => (p: any) => { logic(p).arrows[0].if = { all: [line] }; };
  says(cond({ channel: 'zz', op: 'is', value: 1 }), 'error', /looks at a channel/);
  says(cond({ channel: 'hour', op: 'is', value: true }), 'error', /value compared/);
  says(cond({ channel: 'hour', op: 'above', value: 'x' }), 'error', /only works with numbers/);
  says(p => { p.channels.hour.of = 'puck'; cond({ channel: 'hour', op: 'is', value: 1, who: 'this' })(p); }, 'warning', /no "this" puck/);
  says(p => { logic(p).arrows[0].when = { value: { any: [{ channel: 'zz', op: 'is', value: 1 }] } }; delete logic(p).arrows[0].if; }, 'error', /looks at a channel/);
});

test('the pins of a Layer: a broken text is said before the piece runs', () => {
  says(p => put(p, 'l', 'artlux/layer@1', { set: { Pins: '{' } }), 'error', /Pins cannot be used: it is not JSON/, { part: 'root', node: 'l' });
  quiet(p => put(p, 'l', 'artlux/layer@1', { set: { Pins: '{"inputs":[{"name":"Hour","kind":"number"}]}' } }), /Pins/); quiet(p => put(p, 'l', 'artlux/layer@1'), /Pins/);
});

test('a strip that reads a picture: the line stays inside it, a film needs a Timeline', () => {
  const strip = (set: object) => (p: any) => { p.root.nodes.strip.set = { Output: 'strip', ...set }; };
  says(strip({ From: { x: 0, y: 1.2 } }), 'warning', /From is a part of the picture/, { node: 'strip' }); says(strip({ To: { x: -1, y: 0 } }), 'warning', /To is a part/); says(strip({ Width: 3 }), 'warning', /Width is a part/);
  quiet(strip({ From: { x: 0, y: 1 }, To: { x: 0, y: 1 }, Width: 0 }), /./); quiet(p => { put(p, 'tl', 'artlux/timeline@1'); w(p, 'tl', 'Picture', 'strip', 'Picture'); }, /./);
  says(p => w(p, 'sea', 'Film', 'strip', 'Picture'), 'error', /gives a content, but "Picture" takes a picture\. A film needs a Timeline/);
});

test('files of the project', () => {
  says(() => {}, 'error', /"assets\/sea.mp4" is missing/, { node: 'sea' }, f => f !== 'assets/sea.mp4');
  for (const bad of ['C:/a.mp4', '../a.mp4', '/a.mp4', 'assets\\..\\..\\a']) says(p => { p.root.nodes.sea.set.File = bad; }, 'error', /outside the project/);
  says(p => { p.root.nodes.sea.set.File = null; }, 'warning', /no file yet/);
});

test('the order of a file changes nothing, and the list is stable', () => {
  const mess = (p: any) => { p.root.nodes.side.set.Output = 'wall'; delete p.channels.speed; logic(p).states.lost = { name: 'Lost', at: [0, 0] }; put(p, 'm1', 'artlux/multiply@1'); put(p, 'm2', 'artlux/multiply@1'); w(p, 'm1', 'Result', 'm2', 'A'); w(p, 'm2', 'Result', 'm1', 'A'); };
  const turned = (v: any): any => Array.isArray(v) ? v.map(turned) : typeof v === 'object' && v ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, k === 'arrows' || k === 'at' || k === 'from' || k === 'to' || k === 'inputs' || k === 'outputs' || k === 'sets' ? x : k === 'wires' ? [...(x as any[])].reverse() : turned(x)])) : v;
  const a = broken(mess);
  assert.ok(problems(a).length >= 4);
  assert.deepEqual(problems(turned(a)), problems(a));
});
test('a table that comes in by Other File needs no File of its own', () => {
  const towns = (more = {}) => (p: any) => put(p, 'towns', 'artlux/table-file@1', { set: { Columns: 'Town' }, ...more });
  says(towns(), 'warning', /has no file yet/, { node: 'towns' }); quiet(towns({ in: { 'Other File': { value: 'assets/towns.csv' } } }), /has no file yet/);
});
