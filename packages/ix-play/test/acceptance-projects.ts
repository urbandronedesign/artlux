// Three small projects of the acceptance tests, written in the real format. Each one was passed through `checkProject`.
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Arrow, Channel, Graph, GraphNode, Machine, NodeDef, Part, PinsOf, Project, State } from '@artlux/ix-contracts';

const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [0, 0], ...more });
const st = (name: string, more: Partial<State> = {}): State => ({ name, at: [0, 0], ...more });
const ar = (id: string, from: string, to: string, when: Arrow['when']): Arrow => ({ id, from, to, when });
const au = (machine: Machine): GraphNode => n('automata', { machine });
const w = (...list: [string, string, string, string][]): Graph['wires'] => list.map(([a, b, c, d]) => ({ from: [a, b], to: [c, d] }));
const ch = (name: string, more: Partial<Channel> = {}): Channel => ({ name, kind: 'number', start: 0, min: 0, max: 1, of: 'table', write: 'all', ...more });
const part = (id: string, graph: Graph, outputs: Part['outputs'] = []): Part => ({ format: 1, id, name: id, inputs: [], outputs, graph });
const FIN: Part['outputs'] = [{ name: 'finished', kind: 'event' }];
const room = (): Project['room'] => ({ format: 1, outputs: {
  table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 },
  strip: { kind: 'strip', name: 'Strip', count: 4, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } } });
const stripNode = (): GraphNode => n('artlux/led-strip@1', { set: { Output: 'strip' } });

/** Blocks inside blocks: the project plays *Outer*, which plays *Inner* twice; *Inner* has states inside a state. */
export const nested = (): Project => structuredClone<Project>({
  format: 1, name: 'Nested', channels: { count: ch('game/count', { max: 100, write: 'logic' }) }, pucks: {}, room: room(),
  blocks: {
    inner: part('inner', { nodes: { in: n('in'), out: n('out'), lfo: n('artlux/lfo@1'), au: au({ first: 'work', states: {
      work: st('Work', { inside: { first: 'x', states: { x: st('X'), y: st('Y', { end: true }) }, arrows: [ar('i1', 'x', 'y', { after: 500 })] } }),
      done: st('Done', { end: true }) }, arrows: [ar('w1', 'work', 'done', { states: 'finished' })] }) }, wires: w(['au', 'finished', 'out', 'finished']) }, FIN),
    outer: part('outer', { nodes: { in: n('in'), out: n('out'), one: n('block:inner'), two: n('block:inner'), au: au({ first: 'a', states: {
      a: st('First', { play: 'one' }), b: st('Second', { play: 'two' }), c: st('Over', { end: true }) },
      arrows: [ar('o1', 'a', 'b', { block: 'finished' }), ar('o2', 'b', 'c', { block: 'finished' })] }) }, wires: w(['au', 'finished', 'out', 'finished']) }, FIN),
  },
  root: { nodes: { go: n('artlux/button@1', { name: 'Go' }), show: n('block:outer'), au: au({ first: 'idle', states: { idle: st('Idle'), play: st('Playing', { play: 'show' }), after: st('After', { sets: [{ channel: 'count', add: 1 }] }) },
    arrows: [ar('p1', 'idle', 'play', { word: 'go' }), ar('p2', 'play', 'after', { block: 'finished' }), ar('p3', 'after', 'idle', { after: 200 })] }) },
    wires: w(['go', 'Pressed', 'au', 'go']) },
});

/** A channel of each puck, a puck UI with two pages, and one grey on the strip for each puck. */
export const lamps = (): Project => structuredClone<Project>({
  format: 1, name: 'Lamps', channels: { tint: ch('lamp/tint', { of: 'puck', start: 0.2 }) }, blocks: {}, room: room(),
  pucks: { lamp: part('lamp', { nodes: {
    in: n('in'), out: n('out'), warm: n('artlux/button@1', { name: 'Warm', set: { 'On Page': 'Home' } }), back: n('artlux/button@1', { name: 'Back', set: { 'On Page': 'Warm' } }),
    dial: n('artlux/dial@1', { name: 'Tint', set: { 'On Page': 'Warm', Channel: 'tint' } }), page: n('artlux/puck-page@1'),
    au: au({ first: 'home', states: { home: st('Home'), warm: st('Warm', { sets: [{ channel: 'tint', to: 0.8 }] }) },
      arrows: [ar('l1', 'home', 'warm', { word: 'warm' }), ar('l2', 'warm', 'home', { word: 'back' })] }) },
    wires: w(['warm', 'Pressed', 'au', 'warm'], ['back', 'Pressed', 'au', 'back'], ['au', 'State', 'page', 'Page'], ['page', 'Puck UI', 'out', 'Puck UI'], ['dial', 'Value', 'out', 'Level']) },
    [{ name: 'Puck UI', kind: 'picture' }, { name: 'Level', kind: 'number' }]) },
  root: { nodes: { p: n('puck:lamp'), table: n('artlux/table@1', { set: { Output: 'table' } }), strip: stripNode() },
    wires: w(['p', 'Puck UI', 'table', 'Puck UI'], ['p', 'Level', 'strip', 'Colour']) },
});

/** The same lamps, and each puck UI also holds its own tint at 0.6 with a node. */
export const heldLamps = (): Project => {
  const p = lamps();
  p.pucks.lamp!.graph.nodes.keep = n(WRITER.use, { set: { Channel: 'tint' }, in: { Input: { value: 0.6 } } });
  return p;
};

/** A node that writes a channel: the library has none yet, and the registry of `ix-play` takes one. */
export const WRITER: NodeDef = {
  use: 'test/writer@1', name: 'Writer', category: 'Test', about: 'Writes its input into the channel.', tags: [],
  in: [{ name: 'Input', kind: 'number', value: 0 }], out: [], set: [{ name: 'Channel', kind: 'text', value: '' }],
  update: (ctx, i) => ({ out: {}, write: [{ channel: ctx.set.Channel as string, value: i.Input as number }] }),
};
export const pinsWithWriter: PinsOf = (use, set) => (use === WRITER.use ? { in: WRITER.in, out: WRITER.out, set: WRITER.set! } : libraryPins(use, set));
export const KNOWN = Object.keys(LIBRARY);

/** A dial of the room, smoothed by a *Damper*, into a strip and into a channel that a value arrow watches. */
export const breath = (): Project => structuredClone<Project>({
  format: 1, name: 'Breath', channels: { level: ch('room/level'), smooth: ch('room/smooth'), lit: ch('room/lit', { max: 100, write: 'logic' }) }, blocks: {}, pucks: {}, room: room(),
  root: { nodes: {
    damper: n('artlux/damper@1', { in: { Input: { channel: 'level' }, Time: { value: 1 } } }), write: n(WRITER.use, { set: { Channel: 'smooth' } }), strip: stripNode(),
    au: au({ first: 'dim', states: { dim: st('Dim'), bright: st('Bright', { sets: [{ channel: 'lit', add: 1 }] }) },
      arrows: [ar('v1', 'dim', 'bright', { value: { all: [{ channel: 'smooth', op: 'above', value: 0.5 }] } }), ar('v2', 'bright', 'dim', { value: { all: [{ channel: 'smooth', op: 'below', value: 0.2 }] } })] }) },
    wires: w(['damper', 'Output', 'write', 'Input'], ['damper', 'Output', 'strip', 'Colour']) },
});
