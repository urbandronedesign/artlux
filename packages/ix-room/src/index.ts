// What each output of the room shows now. Pure: values in, description out; the engine package turns it into messages.
import { inputsOf, LIBRARY, LIGHT, packLight, SENDERS } from '@artlux/ix-contracts';
import type { EvaluateRoom, Graph, GraphNode, Id, Layer, Output, Point, Problem, Sampled } from '@artlux/ix-contracts';
import { flatten, num } from './picture.ts';
import type { Flat } from './picture.ts';
import { wanted } from './scenes.ts';
import { lights, paint } from './strip.ts';

export { flatten } from './picture.ts';
export { atRest, dimmed, isLamps, toUniverses } from './strip.ts';
export type { Lamps, UniverseSlice } from './strip.ts';

// By character code, never by the language of the PC, and never by the order in the file.
const sorted = <T>(r: Record<string, T>): [string, T][] => Object.entries(r).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
const NODES: Record<string, { kind: 'screen' | 'strip' | 'light' | 'sender'; pin: string; name: string }> = {
  'artlux/screen@1': { kind: 'screen', pin: 'Picture', name: 'Screen' },
  'artlux/led-strip@1': { kind: 'strip', pin: 'Colour', name: 'LEDStrip' },
  'artlux/ndi-sender@1': { kind: 'sender', pin: 'Picture', name: 'NDISender' },
  'artlux/spout-sender@1': { kind: 'sender', pin: 'Picture', name: 'SpoutSender' },
  [LIGHT]: { kind: 'light', pin: 'Dimmer', name: 'DMXLight' },
};

const STRIP = LIBRARY['artlux/led-strip@1']!.set!;
/** Where a strip reads its picture. A setting that is missing or damaged is as the library has it. */
function line(set: GraphNode['set']): Pick<Sampled, 'from' | 'to' | 'width'> {
  const usual = (name: string) => STRIP.find(p => p.name === name)!.value, inside = (x: number) => Math.min(1, Math.max(0, x));
  const point = (name: string): Point => { const v = set?.[name] as Point | null | undefined, p = num(v?.x) && num(v?.y) ? v! : usual(name) as Point; return { x: inside(p.x), y: inside(p.y) }; };
  return { from: point('From'), to: point('To'), width: inside(num(set?.Width) ? set.Width : usual('Width') as number) };
}

const wired = new WeakMap<Graph, Map<Id, Set<string>>>();
/** The inputs that somebody uses, by a wire, a channel or a value of their own. The others only hold what stands there. */
function driven(graph: Graph, id: Id): Set<string> {
  let all = wired.get(graph);
  if (!all) wired.set(graph, all = new Map());
  let mine = all.get(id);
  if (!mine) all.set(id, mine = new Set([...Object.keys(graph.nodes[id]?.in ?? {}), ...graph.wires.flatMap(w => (w.to[0] === id ? [w.to[1]] : []))]));
  return mine;
}
const NONE: ReadonlySet<string> = new Set();

export const evaluateRoom: EvaluateRoom = (project, values, t) => {
  const problems: Problem[] = [], outputs: Record<Id, Output> = project.room.outputs;
  // Which node feeds which output. The first by id takes it, so the loop goes through the nodes sorted.
  const feeds = new Map<Id, { node: Id; value: unknown; picture: unknown; all: Record<string, unknown> | undefined; set: GraphNode['set'] }>();
  for (const [node, { use, set }] of sorted<GraphNode>(project.root.nodes)) {
    if (!Object.hasOwn(NODES, use)) continue;
    const want = NODES[use]!, id = set?.Output, say = (text: string) => problems.push({ level: 'error', text, node });
    if (typeof id !== 'string' || id === '') { say(`${want.name} has no Output chosen.`); continue; }
    if (!Object.hasOwn(outputs, id)) { say(`The room has no output "${id}".`); continue; }
    const output = outputs[id]!;
    if (output.kind !== want.kind) { say(`${want.name} cannot use "${output.name}": it is a ${output.kind}.`); continue; }
    if (output.kind === 'sender' && output.by !== SENDERS[use]) { say(`${want.name} cannot use "${output.name}": it sends by ${output.by === 'ndi' ? 'NDI' : 'Spout'}.`); continue; }
    const first = feeds.get(id);
    if (first) { say(`"${output.name}" is already used by the node ${first.node}.`); continue; }
    const key = `0/${node}`, has = Object.hasOwn(values, key) ? values[key] : undefined;
    feeds.set(id, { node, value: has?.[want.pin], picture: has?.Picture, all: has, set });
  }

  /** Of the pictures that a page draws: what is none, and what to change. `rest`: what is there instead. */
  const code = (what: string, f: Flat, rest: string, say: (text: string) => void) => {
    if (f.things) say(`${what} got a part of a scene, not a picture: ${rest}. Put a Renderer between them; for a ThreeJS, set its Space to 3D or 2D.`);
    if (f.layer) say(`${what} got a scene that is made for the table: ${rest}. Use a ThreeJS with Space 3D or 2D, or a Renderer.`);
  };

  // Every screen and strip of the room is listed, fed or not: an output that is left out would keep what it showed last.
  const screens: [Id, Layer[]][] = [], sent: [Id, Layer[]][] = [], strips: [Id, number[]][] = [], sampled: [Id, Sampled][] = [], pieces: [Id, Record<string, Layer[]>][] = [];
  for (const [id, output] of sorted(outputs)) {
    const feed = feeds.get(id), say = (text: string, level: Problem['level'] = 'warning') => { if (feed) problems.push({ level, text, node: feed.node }); };
    if (output.kind === 'screen' || output.kind === 'sender') {
      const look = (what: string, value: unknown): Layer[] => {
        const f = flatten(value), { layers, wrong, gap, amount, opacity, full, lost } = f;
        code(what, f, 'it is not there', say);
        if (wrong) say(`${what} got something that is not a picture: black there.`);
        if (gap) say(`${what} got something in a stack that is not a picture: nothing there.`);
        if (opacity) say(`${what} got a stack with an opacity that is not a number: it counts as 0.`);
        if (lost) say(`${what} got a Transform that is not one: its picture is as without it.`);
        if (amount) say(`${what} got a mix whose amount is not a number: it counts as 0.`);
        if (full) say(`${what} got too large a mix: only its first layers are shown.`, 'error');
        return layers;
      };
      if (output.kind === 'sender') { sent.push([id, look(`"${output.name}"`, feed?.value)]); continue; }
      const all = feed?.all;
      if (output.pieces) pieces.push([id, Object.fromEntries(inputsOf(output.pieces).map(k => [k, look(`"${k}" on "${output.name}"`, all && Object.hasOwn(all, k) ? all[k] : undefined)]))]);
      screens.push([id, output.pieces ? [] : look(`"${output.name}"`, feed?.value)]);
    } else if (output.kind === 'strip') {
      // A node with nothing on its input is dark, and so is a strip with no node.
      const { bytes, wrong } = paint(output, feed?.value);
      if (wrong) say(`"${output.name}" got something that is not a colour: black there.`);
      const read = flatten(feed?.picture, true);
      code(`"${output.name}"`, read, 'its colour is shown', say);
      if (read.wrong) say(`"${output.name}" got something on Picture that is not a picture: its colour is shown.`);
      if (read.gap) say(`"${output.name}" got something in a stack that is not a picture: nothing there.`);
      if (read.opacity) say(`"${output.name}" got a stack with an opacity that is not a number: it counts as 0.`);
      if (read.unread) say(`"${output.name}" cannot read a page yet: its colour is shown.`);
      if (read.lost) say(`"${output.name}" got a Transform that is not one: its picture is as without it.`);
      if (read.amount) say(`"${output.name}" got a mix whose amount is not a number: it counts as 0.`);
      if (read.full) say(`"${output.name}" got too large a mix: only its first layers are read.`, 'error');
      // Also while all of it is silent: a film that fades in needs its time to open. With a wrong count nothing is lit.
      if (read.layers.length && !lights(output.count).wrong) sampled.push([id, { layers: read.layers, ...line(feed!.set) }]);
      if (lights(output.count).wrong) problems.push({ level: 'error', text: `"${output.name}" has a wrong number of lights.` });
      strips.push([id, bytes]);
    } else if (output.kind === 'light') {
      const { bytes, wrong, closed } = packLight(output, feed?.all, feed ? driven(project.root, feed.node) : NONE);
      if (wrong.length) say(`"${output.name}" got something on ${wrong.join(', ')} that it cannot use.`);
      if (closed) say(`"${output.name}" is dark: its shutter knows only closed and flashing. Set Strobe or Shutter.`);
      strips.push([id, bytes]);
    }
  }
  const scenes = wanted([...screens.map(s => s[1]), ...pieces.flatMap(p => Object.values(p[1])), ...sampled.map(s => s[1].layers)].flat(), sent.flatMap(s => s[1]));
  return { t, screens: Object.fromEntries([...screens, ...sent]), strips: Object.fromEntries(strips), ...pieces.length && { pieces: Object.fromEntries(pieces) }, ...sampled.length && { sampled: Object.fromEntries(sampled) }, ...scenes.length && { scenes }, problems };
};
