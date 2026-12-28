// Writes the project beside it: `node examples/interactive-orbit/make-project.mts`. The block comes from the library of the app (packages/ix-blocks/src/viewer.ts), the mill from the help (packages/ix-help/scripts/make-mill.ts).
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT, libraryPins, type Edit, type Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, openProject, saveProject, takeBlock } from '@artlux/ix-project';
import { BUILT } from '../../packages/ix-blocks/src/index.ts';

const here = fileURLToPath(new URL('.', import.meta.url)), root = 'root', pin = (s: string): [string, string] => { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; };
const node = (id: string, word: string, at: [number, number], more: object = {}): Edit => ({ do: 'addNode', graph: root, id, node: { use: `artlux/${word}@1`, at, ...more } });
const wires = (list: string): Edit[] => list.split(';').filter(l => l.trim()).map(l => { const [a, b] = l.split('>'); return { do: 'connect', graph: root, from: pin(a!.trim()), to: pin(b!.trim()) }; });
const change = (p: Project, edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); if (!r.ok) throw new Error(r.reason); return r.project; };

const WORDS = ['Roof: It keeps the rain out. It has eight sides, as the tower.', 'Wheel: The wind turns it. It goes round once in four seconds.', 'Tower: It is wide below and narrow above, so that the wind cannot throw it over.', 'Door: The miller goes in here, with the corn.'].join('\n');
let p: Project = { format: FORMAT, name: 'Orbit', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 934 } } } };
const b = BUILT.find(b => b.card.id === 'model-viewer')!, taken = takeBlock(p, { card: b.card, patches: { blocks: b.blocks, pucks: b.pucks }, code: false }, 'artlux', { graph: root, at: [720, 40] });
if ('reason' in taken) throw new Error(taken.reason);
p = change(p, taken.edits); const viewer = taken.node;
p = change(p, [
  node('size', 'io-box', [240, 200], { name: 'Size', set: { Kind: 'Number', Value: 1000, Min: 100, Max: 5000 } }),
  node('wave', 'lfo', [0, 0], { name: 'Wind', in: { Speed: { value: 0.25 } } }), node('time', 'map-range', [240, 0], { name: 'Seconds', in: { 'Out Min': { value: 0 }, 'Out Max': { value: 4 } } }),
  node('mill', 'model-file', [480, 40], { name: 'Mill', set: { File: 'assets/mill.glb' } }),
  node('table', 'table', [1010, 60], { name: 'Table', set: { Output: 'table' } }),
  node('note1', 'note', [0, -190], { set: { Text: 'One finger goes around the mill. Two fingers zoom. Three fingers move it. Tap a part of it. Tap twice, and you see it as in the beginning.', Width: 300 } }),
  node('note2', 'note', [340, -190], { set: { Text: 'Your own model: click Mill and choose your file. Size is how large its longest side is. The parts are the objects that have a name in Blender.', Width: 300 } }),
  node('note3', 'note', [680, -190], { set: { Text: 'Words says something about each part, one line for each: the name, a colon, and the words. Double-click the block to see how it is made.', Width: 300 } }),
  ...wires(`wave.Phase > time.Input; time.Output > mill.Time; size.Output > mill.Size; mill.Entity > ${viewer}.Model; size.Output > ${viewer}.Size; ${viewer}.Picture > table.Background`),
]);
p = { ...p, root: { ...p.root, nodes: { ...p.root.nodes, [viewer]: { ...p.root.nodes[viewer]!, in: { ...p.root.nodes[viewer]!.in, Words: { value: WORDS } } } } } };
const wrong = checkProject(p, libraryPins, f => f === 'assets/mill.glb'); if (wrong.length) throw new Error(JSON.stringify(wrong, null, 1));

const files = saveProject(p), back = openProject(files); if (!('project' in back)) throw new Error(JSON.stringify(back));
rmSync(join(here, 'blocks'), { recursive: true, force: true });
for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(here, f)), { recursive: true }); writeFileSync(join(here, f), text); }
mkdirSync(join(here, 'assets'), { recursive: true }); copyFileSync(new URL('../../packages/ix-help/assets/mill.glb', import.meta.url), join(here, 'assets/mill.glb'));
console.log(`${Object.keys(files).length} files, ${readFileSync(join(here, 'project.json')).length} bytes of project.json`);
