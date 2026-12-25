// What each output of the room shows now. Pure: values in, description out; the engine package turns it into messages.
import { LIBRARY } from '@artlux/ix-contracts';
import type { EvaluateRoom, GraphNode, Id, Layer, Output, Point, Problem, Sampled } from '@artlux/ix-contracts';
import { flatten, num } from './picture.ts';
import { lights, paint } from './strip.ts';

export { toUniverses } from './strip.ts';
export type { UniverseSlice } from './strip.ts';

// By character code, never by the language of the PC, and never by the order in the file.
const sorted = <T>(r: Record<string, T>): [string, T][] => Object.entries(r).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
const NODES: Record<string, { kind: 'screen' | 'strip'; pin: string; name: string }> = {
  'artlux/screen@1': { kind: 'screen', pin: 'Picture', name: 'Screen' },
  'artlux/led-strip@1': { kind: 'strip', pin: 'Colour', name: 'LEDStrip' },
};

const STRIP = LIBRARY['artlux/led-strip@1']!.set!;
/** Where a strip reads its picture. A setting that is missing or damaged is as the library has it. */
function line(set: GraphNode['set']): Pick<Sampled, 'from' | 'to' | 'width'> {
  const usual = (name: string) => STRIP.find(p => p.name === name)!.value, inside = (x: number) => Math.min(1, Math.max(0, x));
  const point = (name: string): Point => { const v = set?.[name] as Point | null | undefined, p = num(v?.x) && num(v?.y) ? v! : usual(name) as Point; return { x: inside(p.x), y: inside(p.y) }; };
  return { from: point('From'), to: point('To'), width: inside(num(set?.Width) ? set.Width : usual('Width') as number) };
}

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
    const first = feeds.get(id);
    if (first) { say(`"${output.name}" is already used by the node ${first.node}.`); continue; }
    const key = `0/${node}`, has = Object.hasOwn(values, key) ? values[key] : undefined;
    feeds.set(id, { node, value: has?.[want.pin], picture: has?.Picture, all: has, set });
  }

  // Every screen and strip of the room is listed, fed or not: an output that is left out would keep what it showed last.
  const screens: [Id, Layer[]][] = [], strips: [Id, number[]][] = [], sampled: [Id, Sampled][] = [], pieces: [Id, Record<string, Layer[]>][] = [];
  for (const [id, output] of sorted(outputs)) {
    const feed = feeds.get(id), say = (text: string, level: Problem['level'] = 'warning') => { if (feed) problems.push({ level, text, node: feed.node }); };
    if (output.kind === 'screen') {
      const look = (what: string, value: unknown): Layer[] => {
        const { layers, wrong, amount, full, lost } = flatten(value);
        if (wrong) say(`${what} got something that is not a picture: black there.`);
        if (lost) say(`${what} got a Transform that is not one: its picture is as without it.`);
        if (amount) say(`${what} got a mix whose amount is not a number: it counts as 0.`);
        if (full) say(`${what} got too large a mix: only its first layers are shown.`, 'error');
        return layers;
      };
      const all = feed?.all;
      if (output.pieces) pieces.push([id, Object.fromEntries(output.pieces.map(p => [p.name, look(`"${p.name}" on "${output.name}"`, all && Object.hasOwn(all, p.name) ? all[p.name] : undefined)]))]);
      screens.push([id, output.pieces ? [] : look(`"${output.name}"`, feed?.value)]);
    } else if (output.kind === 'strip') {
      // A node with nothing on its input is dark, and so is a strip with no node.
      const { bytes, wrong } = paint(output, feed?.value);
      if (wrong) say(`"${output.name}" got something that is not a colour: black there.`);
      const read = flatten(feed?.picture, true);
      if (read.wrong) say(`"${output.name}" got something on Picture that is not a picture: its colour is shown.`);
      if (read.unread) say(`"${output.name}" cannot read a 3D scene or a page yet: its colour is shown.`);
      if (read.lost) say(`"${output.name}" got a Transform that is not one: its picture is as without it.`);
      if (read.amount) say(`"${output.name}" got a mix whose amount is not a number: it counts as 0.`);
      if (read.full) say(`"${output.name}" got too large a mix: only its first layers are read.`, 'error');
      // Also while all of it is silent: a film that fades in needs its time to open. With a wrong count nothing is lit.
      if (read.layers.length && !lights(output.count).wrong) sampled.push([id, { layers: read.layers, ...line(feed!.set) }]);
      if (lights(output.count).wrong) problems.push({ level: 'error', text: `"${output.name}" has a wrong number of lights.` });
      strips.push([id, bytes]);
    }
  }
  return { t, screens: Object.fromEntries(screens), strips: Object.fromEntries(strips), ...pieces.length && { pieces: Object.fromEntries(pieces) }, ...sampled.length && { sampled: Object.fromEntries(sampled) }, problems };
};
