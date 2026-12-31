// Frames whose inside runs many times: ForEach, once for each item of a list, and Repeat, a chosen number of rounds (plans/artlux-interactive/regions.md).
// A frame is a block of its own with the field `region`, and exactly one node shows it. All that says what its edge is stands here once.
import { partPins, type Part, type Pin } from './document.ts';
import type { PinSpec } from './nodes.ts';
import type { PinKind } from './values.ts';

export type RegionKind = 'each' | 'repeat';
/** `size`: the least room inside, between the two edges and below the head, as the author dragged it. */
export interface Region { kind: RegionKind; size: [number, number] }
/** Only a block file with a frame says this format: an older app then refuses the project with a reason, and does not open it with a hole in it. */
export const PART_FORMAT = 2;
export const REGION_NAMES: Record<RegionKind, string> = { each: 'ForEach', repeat: 'Repeat' };
export const REGION_SAYS: Record<RegionKind, string> = {
  each: 'Runs what is inside once for each item of a list. Each run has its own memory: 20 fish have 20 Dampers. For copies that differ only in place, size or colour, a list on a pin is far cheaper',
  repeat: 'Runs what is inside a number of rounds, one after the other in the same image. With a carry, each round goes on with what the round before gave: a sum, a chain, a branch',
};
/** Runs of one frame, and of all frames together, also inside each other. More never freezes the piece: the first ones run, and it is said. */
export const REGION_RUNS = 1000, ALL_RUNS = 2000;
/** Nodes times runs, all together: above it one is told that this is heavy. */
export const HEAVY_RUNS = 10_000;
/** In all frames together. A picture has its own room on the graphics card: 55 MB for a Renderer in full HD, measured, so 32 are close to 2 GB. A ThreeJS has its own code: one slow one is as many slow ones. */
export const RUN_PICTURES = 32, RUN_CODES = 64;
/** The left edge has them already, so no pin of the author can. */
export const INDEX = 'Index', COUNT = 'Count', KEY = 'Key';
const RESERVED = [INDEX, COUNT, KEY, 'start'];

/** On the canvas: the width of an edge, the height of the head, and the free room that a new frame leaves around its nodes. A node at x, y inside stands at the place of the frame + EDGE + x, HEAD + y. */
export const REGION_EDGE = 112, REGION_HEAD = 24, REGION_PAD = 24, REGION_LEAST: [number, number] = [168, 72], REGION_MOST = 20_000;
/** A list has no lists in it, an event is heard by all, a file stays outside, and only the page knows where points are. */
const WHOLE_ONLY: readonly PinKind[] = ['event', 'list', 'content', 'points'];
export const canSplit = (kind: PinKind): boolean => !WHOLE_ONLY.includes(kind);
/** The list beside an event that goes out: which runs it was. */
export const indexOfEvent = (name: string): string => `${name} ${INDEX}`;

const one = (use: string, side: 'in' | 'out', pin: Pin): PinSpec => { const { also: _, ...p } = partPins(use, side, [pin])[0]!; return p; };
const index: PinSpec = { name: INDEX, kind: 'number', about: 'The number of this run. The first one is 0' };
/**
 * The pins of a frame. `outside`: of its node. `inside`: `in` gives the outputs of *In*, `out` the inputs of *Out*.
 */
export function regionPins(part: Pick<Part, 'id' | 'inputs' | 'outputs'> & { region: Region }, where: 'outside' | 'inside', side: 'in' | 'out'): PinSpec[] {
  const use = `block:${part.id}`, repeat = part.region.kind === 'repeat';
  if (where === 'inside') return side === 'in'
    ? [...part.inputs.map(p => (p.edge ? one(use, 'in', p) : partPins(use, 'in', [p])[0]!)), index, { name: COUNT, kind: 'number', about: 'How many runs there are' }, { name: 'start', kind: 'event', about: 'In the first image of this run, also when it comes later' }]
    : part.outputs.map(p => (p.edge ? one(use, 'out', p) : partPins(use, 'out', [p])[0]!));
  if (side === 'in') return [
    repeat ? { name: COUNT, kind: 'number', value: 4, min: 0, max: REGION_RUNS, about: `How many rounds. ${REGION_RUNS} at most` } : { name: KEY, kind: 'list', optional: true, about: 'A name or a number for each item. A run then belongs to its key: when the order changes, each keeps its memory' },
    ...part.inputs.map((p): PinSpec => (p.edge === 'split' ? { ...one(use, 'in', p), also: ['list'] } : p.edge ? one(use, 'in', p) : partPins(use, 'in', [p])[0]!)),
  ];
  return part.outputs.flatMap((p): PinSpec[] => (p.edge === 'carry' ? [one(use, 'out', p)]
    : p.kind === 'event' ? [one(use, 'out', p), { name: indexOfEvent(p.name), kind: 'list', about: `Which runs gave "${p.name}" the last time` }]
      : [{ name: p.name, kind: 'list', ...(p.about !== undefined && { about: p.about }) }]));
}

/** What does not hold together in the edge of a part, in words; or null. A part without a frame has no marks at all. */
export function regionBad(part: Part): string | null {
  const { region } = part, pins = [...part.inputs, ...part.outputs];
  if (!region) { const p = pins.find(x => x.edge); return p ? `"${p.name}" is marked as "${p.edge}", and only ForEach and Repeat have such marks` : null; }
  const name = REGION_NAMES[region.kind], taken = [...part.inputs, ...part.outputs].find(p => RESERVED.includes(p.name));
  if (taken) return `"${taken.name}" is a pin that ${name} has already`;
  for (const p of part.inputs) if (p.edge === 'split' && !canSplit(p.kind)) return p.kind === 'points'
    ? `"${p.name}" cannot be cut up: only the picture knows these places. Run over the number of points, and give the things to CopyToPoints`
    : `"${p.name}" is ${/^[aeiou]/.test(p.kind) ? 'an' : 'a'} ${p.kind}: it cannot be cut up, each run gets all of it`;
  for (const p of part.outputs) if (p.edge === 'split') return `"${p.name}" goes out: only an input can be cut up`;
  for (const [mine, others] of [[part.inputs, part.outputs], [part.outputs, part.inputs]] as const) for (const p of mine) if (p.edge === 'carry') {
    if (p.kind === 'event') return `"${p.name}" is an event: a round carries values only`;
    const twin = others.find(x => x.name === p.name);
    if (!twin || twin.edge !== 'carry') return `"${p.name}" is carried from round to round, so it must stand on both edges`;
    if (twin.kind !== p.kind) return `"${p.name}" is ${p.kind} on one edge and ${twin.kind} on the other`;
  }
  for (const p of part.outputs) if (p.kind === 'event' && part.outputs.some(x => x.name === indexOfEvent(p.name))) return `"${indexOfEvent(p.name)}" is the list that belongs to the event "${p.name}"`;
  for (const p of part.outputs) if (p.kind === 'content') return `"${p.name}" is a file: it does not go out of ${name}`;
  // A folder of pictures may go in: PictureFolder takes another picture out of it in each run.
  for (const p of part.inputs) if (p.kind === 'content' && !/^Folder/.test(p.name)) return `"${p.name}" is a file: put what plays it outside of ${name}, and wire its picture in`;
  if (part.outputs.some(p => p.kind === 'points')) return `Points do not go out of ${name}: CopyToPoints takes one set of them`;
  return null;
}
