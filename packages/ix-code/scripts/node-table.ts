// The tables of nodes for the skill node-scenes, made from the library, so that they can never say a pin that is not there:
//   node packages/ix-code/scripts/node-table.ts      after each change of a node; a test says when it was forgotten.
// SKILL.md has only the nodes that most scenes need (MAIN), so it does not grow with the library: a new node goes into the file of its category, and into the one file
// for a chat that can read no other (ALL). What a scene does not need is in none of them, and what all nodes of a group have is said once.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DRAW, LIBRARY, SHELVES } from '@artlux/ix-contracts';
import type { PinSpec, Shelf, Value } from '@artlux/ix-contracts';

const at = (name: string) => new URL(`../skill/${name}`, import.meta.url);
export const SKILL = at('node-scenes/SKILL.md'), MORE = at('node-scenes/more.md'), PICTURE = at('node-scenes/from-picture.md'), ASSETS = at('node-scenes/assets.md'), READABLE = at('node-scenes/readable.md'), FORMULA = at('node-scenes/formula.md'), RECIPES = ['water', 'particles', 'many', 'meadow', 'puck', 'light', 'scenes', 'camera', 'room', 'sound', 'sdf', 'table'].map(n => at(`node-scenes/recipes-${n}.md`)), ALL = at('node-scenes-in-one-file.md');
/** The files of the other nodes, by category. A category that stands in none of them is an error, not a hole. */
export const FILES: Record<string, string[]> = { 'nodes-numbers': ['Time', 'Numbers', 'Input', 'Tracking'], 'nodes-3d': ['3D'], 'nodes-sdf': ['SDF'], 'nodes-2d': ['2D'], 'nodes-pictures': ['Pictures', 'Outputs'], 'nodes-sound': ['Sound'] };
/** The nodes that most scenes need. For a new one that belongs here, take another one out: the test holds the size. */
const MAIN = new Set(`lfo damper stopwatch map-range multiply add sine cosine image-file from-hsl
  renderer-3d box sphere plane cylinder quad text-3d group-3d pbr-material directional-light spot-light skybox-light camera orbit-camera effects transform-3d
  renderer-2d rectangle circle line points text-2d draw-picture fill-paint stroke gradient-paint transform-2d
  noise-fx blur-fx glow-fx blend-fx linear-spread random-spread grid-spread circular-spread cons preview screen`.split(/\s+/));
export const FROM = '<!-- nodes: made by scripts/node-table.ts -->', TO = '<!-- end of nodes -->';
/** Categories that make no scene, and single nodes for which there is a simpler way or which need more than this form says. */
const NO_SHELF = ['Patch', 'Logic', 'Interface', 'Outputs'], NO = ['transition', 'hour-to-value', 'layer', 'scene-file', 'spout-receiver', 'idle', 'touch-3d', 'touch-2d', 'axis-and-grid', /* they wait for an event or a finger, and a scene has none */ 'random', 'random-item', 'randomizer', 'hit-zone', 'drag', 'touch-gesture', 'touch-orbit', 'touch-places', 'audio-player', 'model-parts', /* a machine, a camera or a microphone that has to be there */ 'ndi-receiver', 'video-in', 'audio-in', 'osc-receiver', 'websocket-receiver', 'people', 'hands', 'trigger-zone', /* seldom needed */ 'distance', 'three', 'shader', 'shader-material',
  /* effects for a camera, or for one look only: the search of the app knows them */ 'frame-difference-fx', 'ascii-fx', 'dither-fx', 'crt-fx', 'emboss-fx', 'hexagonize-fx', 'lens-fx', 'bulge-fx', 'polar-fx', 'oil-paint-fx', 'reaction-diffusion-fx', 'tunnel-fx', 'halftone-fx', 'dilate-fx', 'shift-rgb-fx'];
/** What stands in the text of the skill, or is hardly ever changed. Of a node that draws, what is hidden on the canvas is left out too, but for these. */
const NO_PIN = new Set(['Enabled', 'Transform In', 'Tracks', 'Ends', 'Fixed', 'Reset']), YES_PIN = new Set(['Target X', 'Target Y', 'Target Z', 'Round', 'Repeat', 'Break']);
/** In the file of its category, but not in the one file for a chat, which has no room for what few scenes want. */
const NOT_IN_ONE = new Set(['tracking-picture', 'qr-code', 'picture-folder', 'foam-ring', 'wake', 'foam-patch', 'wind-sound', 'turbine-sound', 'water-sound', 'underwater-sound', 'engine-sound', 'noise-sound', 'tone-sound', 'sound-place', 'pd-sound', 'sdf-plane', 'sdf-shape', 'sdf-cylinder', 'sdf-cone', 'sdf-torus', 'sdf-intersect', 'sdf-transform', 'sdf-repeat', 'sdf-mirror', 'sdf-twist', 'sdf-bend', 'sdf-stretch', 'sdf-round', 'sdf-shell', 'sdf-displace', 'sdf-ripples', 'sdf-slice', 'erode', 'biomes', 'world-point', 'led-panel-fx', 'halo-fx', 'checkerboard-fx', 'cells-fx', 'levels-fx', 'threshold-fx', 'posterize-fx', 'radial-blur-fx', 'directional-blur-fx', 'sharpen-fx', 'twirl-fx', 'dissolve-fx', 'wipe-fx', 'drop-shadow-fx']);
const EXTRA = ['preview', 'screen', 'table'];

const short = (use: string) => use.replace(/^artlux\/|@1$/g, '');
const hex = (v: Value) => { const c = v as { r: number; g: number; b: number }; return `#${[c.r, c.g, c.b].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`; };
const UNIT: Record<string, string> = { ms: ' ms', s: ' s', turns: ' turns', degrees: '°', 'per second': ' per second' };
function start(p: PinSpec): string {
  const v = p.value;
  if (p.kind === 'choice') { const first = p.fresh ?? v; return `=${[first, ...p.choices!.filter(c => c !== first && !/^(Lean|Push) Away$/.test(c) /* they want a finger, and a scene has none */)].join('/')}`; };
  if (p.kind === 'colour') return v ? `=${hex(v)}` : '<colour>';
  if (p.kind === 'point' && !p.many) { const q = v as { x: number; y: number }; return `=${q.x},${q.y}`; }
  if (p.kind === 'text') { const t = String(v ?? ''); return `="${t.length > 24 ? `${t.slice(0, 16)}…` : t}"`; } // A whole SVG path tells nobody more than its beginning.
  if (p.kind === 'number') return `=${v}${UNIT[p.unit ?? ''] ?? ''}`;
  if (p.kind === 'switch') return `=${v}`;
  return `<${p.kind === 'content' ? 'file' : p.many ? p.kind.replace(/y$/, 'ie') + 's' : p.kind}>`;
}
/** Only limits that one would not expect: 0 to 1, and "not below 0", are said by the name. */
const limits = (p: PinSpec): string => (p.kind === 'number' && p.max !== undefined && p.max !== 1 && p.unit !== 'px' && p.max < 100 ? ` (${p.min} to ${p.max})` : '');
const pin = (p: PinSpec): string => `${p.name}${p.also?.includes('list') ? '*' : ''}${start(p)}${limits(p)}`;
/** The first sentence, when it is short and says more than the name does. */
const about = (use: string): string => { const l = LIBRARY[use]!, one = (/^.*?[.](?= |$)/.exec(l.about)?.[0] ?? '').slice(0, -1); return one.length > (l.category === 'Shader' ? 40 : 75) /* the name of an effect says most of it */ || one.split(' ').length < 4 || (one.match(/[\w-]+/g) ?? []).every(w => l.name.toLowerCase().includes(w.toLowerCase()) || /^(a|an|the|of|by|to)$/i.test(w)) ? '' : one; };
const pinsOf = (use: string): string[] => { const l = LIBRARY[use]!; return [...l.in, ...l.set ?? []].filter(p => !NO_PIN.has(p.name) && p.unit !== 'px' && !(p.optional && DRAW[use] && !YES_PIN.has(p.name))).map(pin); };

/** `shelves`: only these. `main`: only the nodes that most scenes need. */
export function nodeTable({ shelves, main, inOne }: { shelves?: string[]; main?: boolean; inOne?: boolean } = {}): string {
  const out: string[] = [];
  for (const { shelf, group, uses } of groups(main).filter(g => !shelves || shelves.includes(g.shelf)).map(g => (inOne ? { ...g, uses: g.uses.filter(u => !NOT_IN_ONE.has(short(u))) } : g))) {
    // What all of them have, and what all of them give, once.
    const all = uses.map(pinsOf), many = uses.length > 2, same = many ? all[0]!.filter(p => all.every(l => l.includes(p))) : [];
    const gives = uses.map(u => LIBRARY[u]!.out.filter(p => p.kind !== 'event').map(p => p.name + (p.kind === 'list' || p.many ? '[]' : '')).join(', ')), one = many && gives.every(x => x === gives[0]);
    const head = `${shelf}${group ? `, ${group}` : ''}`;
    out.push(`**${HEADS[head] ?? head}**${one ? ` → ${gives[0]}` : ''}${same.length ? `. All have: ${same.join(', ')}` : ''}`);
    uses.forEach((u, i) => {
      const own = all[i]!.filter(p => !same.includes(p)), says = about(u);
      out.push(`- \`${short(u)}\`${own.length ? ` ${own.join(', ')}` : ''}${one ? '' : ` → ${gives[i] || 'nothing'}`}${says ? `. ${says}` : ''}`);
    });
    out.push('');
  }
  return out.join('\n').trimEnd();
}
/** A first group goes by the name of its category alone: a table is read by a model, and each word of it counts. */
const PLAIN = new Set(['Calculate', 'Room', 'Play and hear']);
/** Heads that say more in fewer words than category and group. */
const HEADS: Record<string, string> = { 'Numbers, Make a list': 'Lists', 'Numbers, Use a list': 'Lists, take', 'Pictures, Mix': 'Mix' };
/** In *Pictures* the films and colours come first, in one block, and then the effects: what all effects of a group have is then said once. */
const sorted = (s: Shelf): Shelf['groups'] => { if (s.name !== 'Pictures') return s.groups.map(g => (PLAIN.has(g.name ?? '') ? { uses: g.uses } : g)); const effect = (u: string) => DRAW[u]?.category === 'Shader'; return [{ uses: s.groups.flatMap(g => g.uses.filter(u => !effect(u))) }, ...s.groups.map(g => ({ ...g, uses: g.uses.filter(effect) }))]; };
function groups(main = false): { shelf: string; group: string | undefined; uses: string[] }[] {
  const outputs: Shelf = { name: 'Outputs', about: '', groups: [{ uses: EXTRA.map(n => `artlux/${n}@1`) }] };
  return [...SHELVES.filter(s => !NO_SHELF.includes(s.name)), outputs].flatMap(s => sorted(s).map(g => ({ shelf: s.name, group: g.name, uses: g.uses.filter(u => LIBRARY[u] && (EXTRA.includes(short(u)) || !NO.includes(short(u))) && LIBRARY[u]!.place !== 'puck' && (!main || MAIN.has(short(u)))) }))).filter(g => g.uses.length);
}
/** What there is besides, only by name: a model that knows a name can ask for it, and one that does not makes it up. */
const others = (): string => Object.entries(FILES).map(([file, shelves]) => `- \`${file}.md\`: ${groups().filter(g => shelves.includes(g.shelf)).flatMap(g => g.uses).map(short).filter(u => !MAIN.has(u)).join(', ')}`).join('\n');
const lf = (s: string) => s.replace(/\r\n/g, '\n'), read = (u: URL) => lf(readFileSync(u, 'utf8'));
const between = (text: string, table: string): string => {
  const t = lf(text), a = t.indexOf(FROM), b = t.indexOf(TO);
  if (a < 0 || b < a) throw new Error('The marks of the table are gone from the skill');
  return `${t.slice(0, a + FROM.length)}\n${table}\n${t.slice(b)}`;
};
/** SKILL.md with the table of today. */
export const skillNow = (text = read(SKILL)): string => between(text, `${nodeTable({ main: true })}

**The other nodes**, only by name. Their pins stand in these files beside this one; read the file before you use one of them, and never guess a pin. You cannot read files? Then do it with the nodes above.
${others()}
- \`more.md\`: pucks and fingers, things that travel, SVG drawings, ForEach, and examples with light, a film and your own code

**A story, a quiz, a game, several visitors:** \`experience.md\` first (needs the app). **More than 15 nodes, or patches:** \`readable.md\`. **Maths in several steps:** \`formula.md\`.

**Whole scenes to begin from**, complete: read the one nearest to the wish, and change it.
- \`recipes-water.md\`: a lake cut open; platforms and a boat with white water; a shoal that flees
- \`recipes-sdf.md\`: shapes that melt or are cut; corals
- \`recipes-land.md\`: mountains, islands, seasons
- \`recipes-particles.md\`: snow, dust or plankton; a stream between two things
- \`recipes-many.md\`: a tree that grows with a puck; a forest, and a camera with two places
- \`recipes-meadow.md\`: flowers of several parts, each in its own colour, in the wind
- \`recipes-puck.md\`: a lens that shows another time; topics around a puck with a card; a ring of things and what each does with the others
- \`recipes-words.md\`: a sentence for each thing and what it does, beside the puck
- \`recipes-table.md\`: a chart, or texts, from a CSV file
- \`recipes-light.md\`: morning to night with a dial; light as in a photo
- \`recipes-scenes.md\`: a house, a room, a drawer: several scenes, chapters or projects in one
- \`recipes-camera.md\`: one camera from a map to a close view, without a cut; a view between two others
- \`recipes-room.md\`: a sensor board, a real lamp, a stone or thing on the table, NDI
- \`recipes-people.md\`: people on a floor
- \`recipes-sound.md\`: wind, sea, engine, turbine
- \`ready-blocks.md\`: blocks of the library for names, a finger and a puck in a 3D scene
- \`from-picture.md\`: from a sketch to a piece in steps, a good look, honest facts, usual mistakes, cost, own models
- \`assets.md\`: light files: how large pictures and models may be, how to ask for them, many copies, baking in Blender, when it is too heavy`);
/** Every file that is made, by its place. */
export function made(): Map<URL, string> {
  const lost = groups().map(g => g.shelf).filter(s => !Object.values(FILES).flat().includes(s)); if (lost.length) throw new Error(`${lost[0]}: a category without a file, see FILES`);
  const gone = [...MAIN].filter(u => !groups(true).some(g => g.uses.includes(`artlux/${u}@1`))); if (gone.length) throw new Error(`${gone[0]}: not in the library, see MAIN`);
  const skill = skillNow(), legend = /^`Name=value`.*$/m.exec(skill)![0], before = '## When the person brings their nodes';
  const full = between(skill, nodeTable({ inOne: true })).replace(/^\| [^|]* \| `recipes-\w+\.md` \|\n/gm, '' /* That chat reads no file. */).replace(before, () => `${read(MORE).replace(/^# .*\n+/, '').replace(/^### Points on a ring[^]*?(?=^## )/m, '').trimEnd()}\n\n${read(ASSETS).split(/^(?=## )/m).slice(1).filter(p => !p.startsWith('## Bake')).join('').trimEnd()}\n\n${before}`);
  return new Map([[SKILL, skill], [ALL, full], ...Object.entries(FILES).map(([file, shelves]) => [at(`node-scenes/${file}.md`), `<!-- Made by scripts/node-table.ts. Do not edit. -->\n# Nodes: ${shelves.join(', ')}\n\n${legend}\n\n${nodeTable({ shelves })}\n`] as [URL, string])]);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) for (const [file, text] of made()) { writeFileSync(file, text); console.log(`${String(text.length).padStart(6)} letters  ${file.pathname.split('/skill/')[1]}`); }
