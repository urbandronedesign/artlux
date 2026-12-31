// Writes the project beside it: `node examples/interactive-trails/make-project.mts`. No media: the light is drawn by the code of one ThreeJS node (trails.mjs).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT, libraryPins, type Edit, type Part, type Pin, type Project, type Value } from '@artlux/ix-contracts';
import { applyEdits, checkProject, openProject, saveProject } from '@artlux/ix-project';

const here = fileURLToPath(new URL('.', import.meta.url)), root = 'root';
/** A checkout on Windows may have other line ends: the project holds the plain ones. */
const CODE = readFileSync(join(here, 'trails.mjs'), 'utf8').replace(/\r\n/g, '\n');

// ── the block *Trails* ──────────────────────────────────────────────
const number = (name: string, value: number, min: number, max: number, about: string): Pin => ({ name, kind: 'number', value, min, max, about });
const inputs: Pin[] = [
  { name: 'Points', kind: 'list', value: [], about: 'Where each one is now: the Points of People.' },
  { name: 'Ids', kind: 'list', value: [], about: 'The lasting number of each one: the Ids of People. Its colour comes from it.' },
  number('Shift', 0, 0, 100, 'Moves the colours on. The floor has 0 and the wall 1, so that no two are alike.'),
  number('Amount', 1, 0, 3, 'How many lights each one leaves behind.'),
  number('Life', 3.5, 0.5, 10, 'How long a light lives, in seconds.'),
  number('Size', 1, 0.3, 3, 'How large each light is.'),
  number('Spread', 1, 0, 3, 'How far the lights drift from the way.'),
  number('Brightness', 1, 0, 2, 'How bright everything is, but for the night behind.'),
];
const nodePins = JSON.stringify({ inputs: inputs.map(({ name, kind, value, min, max }) => ({ name, kind, value, ...(min !== undefined && { min, max }) })), outputs: [], events: [] });
const wire = (s: string) => { const pin = (p: string): [string, string] => { const t = p.trim(), i = t.indexOf('.'); return [t.slice(0, i), t.slice(i + 1)]; }, [a, b] = s.split('>'); return { from: pin(a!), to: pin(b!) }; };
const trails: Part = {
  format: FORMAT, id: 'trails', name: 'Trails',
  inputs, outputs: [{ name: 'Picture', kind: 'picture', about: 'A trail of light behind each one, on a night that is nearly black.' }],
  sheet: { about: 'A trail of glowing particles behind each person or hand, each with a colour of its own.' },
  graph: {
    nodes: {
      note: { use: 'artlux/note@1', at: [0, -160], set: { Text: 'One node of three.js draws everybody at once. A light is written once, when it is born; the graphics card moves it from its age.', Width: 420 } },
      in: { use: 'in', at: [0, 0] },
      light: { use: 'artlux/three@1', name: 'Trails of light', at: [280, 0], set: { Space: '2D', Pins: nodePins, Code: CODE } },
      out: { use: 'out', at: [560, 0] },
    },
    wires: [...inputs.map(p => wire(`in.${p.name} > light.${p.name}`)), wire('light.Picture > out.Picture')],
  },
};

// ── the first page ──────────────────────────────────────────────────
const edits: Edit[] = [{ do: 'addPart', as: 'block', part: trails }];
const note = (id: string, y: number, Text: string) => edits.push({ do: 'addNode', graph: root, id, node: { use: 'artlux/note@1', at: [0, y], set: { Text, Width: 720 } } });
const node = (id: string, use: string, at: [number, number], name: string, set?: Record<string, Value>, values: Record<string, Value> = {}) => edits.push({ do: 'addNode', graph: root, id, node: { use, at, name, ...(set && { set }),
  ...(Object.keys(values).length && { in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) }) } });
note('about', -144, 'TRAILS\n\nA trail of light behind everybody, each in a colour of their own, on the floor and on the wall. No table and no puck. Try it: Controls, People for the floor; Controls, Touch on the picture of Wall for a hand.');
note('floorNote', 8, 'THE FLOOR\n\nPeople says where everybody is and gives each one a number that stays. Trails leaves the light behind them.');
node('walkers', 'artlux/people@1', [0, 128], 'People on the floor', { Where: 'Floor' });
node('floorTrails', 'block:trails', [280, 128], 'Trails of the floor');
node('floor', 'artlux/screen@1', [560, 128], 'Floor', { Output: 'floor' });
note('wallNote', 432, 'THE WALL\n\nWhere is Wall: one point for each hand. The same block, with Shift 1: its colours never meet those of the floor.');
node('hands', 'artlux/people@1', [0, 552], 'Hands on the wall', { Where: 'Wall' });
node('wallTrails', 'block:trails', [280, 552], 'Trails of the wall', undefined, { Shift: 1, Size: 1.15 });
node('wall', 'artlux/screen@1', [560, 552], 'Wall', { Output: 'wall' });
const wires = 'walkers.Points > floorTrails.Points; walkers.Ids > floorTrails.Ids; floorTrails.Picture > floor.Picture; hands.Points > wallTrails.Points; hands.Ids > wallTrails.Ids; wallTrails.Picture > wall.Picture';

// ── the room and the files ──────────────────────────────────────────
const lies = { by: 'numbers' as const, width: 5.825, height: 3.125, x: 0, y: 0, turn: 0 as const, mirror: false };
let p: Project = {
  format: FORMAT, name: 'Trails', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {},
  room: {
    format: FORMAT, outputs: { floor: { kind: 'screen', name: 'Floor', width: 1920, height: 1080 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } },
    areas: { floor: { name: 'Floor', from: 'SOL', kind: 'people', screens: ['floor'], place: lies, join: 0.8 }, wall: { name: 'Wall', from: 'MUR', kind: 'touch', screens: ['wall'], place: lies } },
  },
};
const apply = (l: Edit[]) => { const r = applyEdits(p, l, libraryPins); if (!r.ok) throw new Error(`${r.index}: ${r.reason}`); p = r.project; };
apply(edits);
apply(wires.split(';').map(s => ({ do: 'connect' as const, graph: root, ...wire(s) })));
const wrong = checkProject(p, libraryPins, () => false); if (wrong.length) throw new Error(JSON.stringify(wrong, null, 1));

/** Every file of the project by its path: what the test compares with the tree. */
export const files: Record<string, string> = saveProject(p);
if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  const back = openProject(files); if (!('project' in back)) throw new Error(JSON.stringify(back));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(here, f)), { recursive: true }); writeFileSync(join(here, f), text); }
  console.log(`${Object.keys(files).length} files, ${Object.values(files).reduce((s, t) => s + t.length, 0)} bytes`);
}
