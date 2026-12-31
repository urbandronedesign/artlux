// A name in a text is a name on the screen. Nodes get new names, and a note goes on with the old one: "Clock" stood in five of them long after there was a Stopwatch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, libraryPins, PD_SOUND, READY_SOUNDS, SHELVES, TABLE_FILE } from '@artlux/ix-contracts';
import type { HelpPatch, Lesson, LibraryPins, PinSpec } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { HELP, LESSONS } from '../src/index.ts';

const NOTE = 'artlux/note@1';
/** Words with a large letter that are no name in the app: short forms, makers, keys. */
const FREE = new Set('I GLSL HSL LED LEDs RGB HDR PBR USB NDI OBS DMX GPU UI Library Learn Delete Enter Ctrl Shift G WHY Blender Excel TouchDesigner Windows'.split(' '));
const parts = (s: string): string[] => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const pinsOf = (l: LibraryPins): PinSpec[] => [...l.in, ...(l.set ?? []), ...l.out];
/** A choice is not here: there is a Clock among the wipes, and that says nothing about a note on a lamp. */
const everywhere = new Set([...Object.values(LIBRARY).flatMap(l => [l.name, ...pinsOf(l).map(p => p.name)]), ...SHELVES.flatMap(s => [s.name, ...s.groups.map(g => g.name ?? '')]),
  'Automata', 'Block', 'ForEach', 'Repeat', 'Index', 'Channel', 'Channels', 'Puck UI', 'Details', 'Code', 'Controls', 'Tree', 'Canvas', 'Outputs', 'Logic', 'Content', /* Words on buttons and lists. */ 'Inputs', 'Clip', 'New visit', 'Fit', 'Stack', 'Word', 'Spout', 'Copy the patch', 'Take a .pd file', 'Pure Data', /* A finished block. */ 'Slides', /* Over a help patch and beside a piece, and in the inspector. */ 'Try keys', 'Choose', ...READY_SOUNDS].flatMap(parts));
/** All that a person can read in this patch: names, what is set and what one could choose, states, the pages, and the code. */
const inside = (h: HelpPatch): Set<string> => new Set(parts(JSON.stringify({ ...h.project, root: 0, blocks: 0 }) + graphs(h.project).map(({ graph }) => JSON.stringify(Object.values(graph.nodes).filter(n => n.use !== NOTE))).join() + JSON.stringify(Object.values(h.project.blocks).map(b => [b.name, b.inputs, b.outputs]))
  + graphs(h.project).flatMap(({ graph }) => Object.values(graph.nodes).flatMap(n => (LIBRARY[n.use] ? pinsOf(LIBRARY[n.use]!) : []).flatMap(p => p.choices ?? []).concat(/* Its pins come from its patch. */ n.use === PD_SOUND ? libraryPins(n.use, n.set ?? {})!.in.map(p => p.name) : /* The columns of its table. */ n.use === TABLE_FILE ? libraryPins(n.use, n.set ?? {})!.out.map(p => p.name) : []))).join()));
const wrong = (h: HelpPatch, steps: string[] = []): string[] => {
  const mine = inside(h), told = new Set(steps.flatMap(s => [...s.matchAll(/\bwrite (\p{Lu}\p{L}+)/gu)].map(m => m[1]!))), notes = graphs(h.project).flatMap(g => Object.values(g.graph.nodes)).filter(n => n.use === NOTE).map(n => String(n.set?.['Text'])), out: string[] = [];
  for (const text of [...notes, h.tryThis, ...steps]) for (const said of text.replace(/"[^"]*"/g, '').split(/[.:!?]\s+/)) parts(said).forEach((w, i) => {
    // The first word of a sentence has a large letter anyway: there only a name of two words in one is a name for sure.
    if ((i ? /^\p{Lu}/u : /^\p{Lu}\p{Ll}+\p{Lu}/u).test(w) && !FREE.has(w) && !everywhere.has(w) && !mine.has(w) && !told.has(w) && !everywhere.has(w.replace(/s$/, ''))) out.push(`${w}: ${text}`);
  });
  return out;
};
test('a name in a text is on the screen: a node, a pin, a choice, or something of this patch', () => {
  const l = [...Object.entries(HELP), ...LESSONS.map(x => [`lesson ${x.id}`, x] as const)].flatMap(([k, h]) => wrong(h, (h as Lesson).steps).map(x => `${k}: ${x}`));
  assert.deepEqual(l, []);
});
test('the old name of a node is found', () => { for (const tryThis of ['Look at the Clock.', 'ColourMap paints it.']) assert.equal(wrong({ ...HELP['artlux/lfo@1']!, tryThis }).length, 1, tryThis); });
