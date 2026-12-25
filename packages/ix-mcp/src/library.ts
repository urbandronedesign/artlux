// "Something that makes a value soft" finds Damper. What can be put in a graph, by plain words, with its pins and one line that adds it.
import { LIBRARY, SHELVES } from '@artlux/ix-contracts';
import { HELP, helpOf } from '@artlux/ix-help';
import type { PinSpec, Project } from '@artlux/ix-contracts';
import { graphAt } from '@artlux/ix-project';
import { example, pinText } from './outline.ts';
import { DATA, json, quote } from './text.ts';

interface Thing { use: string; name: string; category: string; about: string; tags: string[]; in?: PinSpec[]; out?: PinSpec[]; set?: PinSpec[]; place?: string; add: unknown; /** A name of the project: data. */ foreign?: true }
const PLACE: Record<string, string> = { root: 'stands in root only', puck: 'stands in a puck UI only (or in a block used only there)' };

const BUILT: Thing[] = [
  { use: 'automata', name: 'Automata', category: 'Logic', tags: ['states', 'state', 'machine', 'logic', 'arrow', 'when', 'if', 'condition', 'after', 'wait', 'timer', 'event', 'transition', 'story', 'order'],
    about: 'All logic: states and arrows. A state can play a block ("play": the id of its node in the same graph; then an arrow can leave when {"block": "finished"}), hold its own states, and write channels on entering. Its inputs are the words of its arrows; its outputs are those of the block it plays, plus finished (event, when an end state is reached) and State (text, the name of the state).',
    add: { do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', name: 'Logic', machine: { first: 'rest', states: { rest: { name: 'Rest' }, film: { name: 'Film' } }, arrows: [{ id: 'a1', from: 'rest', to: 'film', when: { word: 'start' } }, { id: 'a2', from: 'film', to: 'rest', when: { after: 10000 } }] } } } },
  { use: 'block:<id>', name: 'New block', category: 'Block', tags: ['block', 'patch', 'group', 'part', 'scene', 'quiz', 'game', 'new'], about: 'A graph with an edge: its inputs come out of the node in, its outputs go into the node out. Content (films) always comes in by an input. Its node in also gives the event start, each time the block begins: built in, only to be wired. An event output named finished ends it. addPart makes it, then addNode places it.',
    add: [{ do: 'addPart', as: 'block', part: { id: 'intro', name: 'Intro', inputs: [{ name: 'Film', kind: 'content' }], outputs: [{ name: 'Wall', kind: 'picture' }, { name: 'finished', kind: 'event' }] } }, { do: 'addNode', graph: 'root', id: 'intro', node: { use: 'block:intro' } }] },
  { use: 'puck:<id>', name: 'New puck UI', category: 'Puck UI', tags: ['puck', 'object', 'menu', 'page', 'panel', 'interface', 'new'], about: 'What is drawn around a puck on the table: buttons, dials, pages. It stands in root, for every puck, or for one with "puck": 1. Two pucks with different pages: two of them, one with "puck": 1 and one with "puck": 2, both wired into Puck UI of the Table. The node PuckPage shows a page: the buttons and dials whose setting On Page has its name, and those that name none. Without a PuckPage nobody sees any.',
    add: [{ do: 'addPart', as: 'puck', part: { id: 'panel', name: 'Panel', outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }],
      graph: { nodes: { go: { use: 'artlux/button@1', name: 'Start', set: { 'On Page': 'Menu' } }, page: { use: 'artlux/puck-page@1', in: { Page: { value: 'Menu' } } } }, wires: [{ from: ['go', 'Pressed'], to: ['out', 'Start'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } }, { do: 'addNode', graph: 'root', id: 'panel', node: { use: 'puck:panel' } }] },
  { use: 'channel', name: 'New channel', category: 'Channels', tags: ['channel', 'variable', 'value', 'score', 'count', 'memory', 'share', 'send', 'receive', 'language', 'new'], about: 'A value with a name that everything can read: an input follows it, a dial turns it, a state writes it, an arrow looks at it. Not a node. The name is what people read ("game/score"); all edits, and simulate, call it by its id: {"channel": "score"}.',
    add: { do: 'setChannel', id: 'score', channel: { name: 'game/score', kind: 'number', start: 0, min: 0, max: 100, of: 'table', write: 'logic' } } },
];

const node = (id: string, use: string, more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, ...more } });
const wire = (from: string, out: string, to: string, into: string) => ({ do: 'connect', graph: 'root', from: [from, out], to: [to, into] });
/** Several nodes that belong together: what a list of single nodes does not teach. A test applies each one. */
const RECIPES: Thing[] = [
  { use: 'recipe', name: 'A light that follows a puck', category: 'Recipe', tags: ['light', 'follow', 'follows', 'puck', 'turn', 'angle', 'dim'], about: 'Turning the puck from 0 to 360 degrees takes the lamps from dark to full. If the piece has its LEDStrip already, wire into that one. For a colour instead of grey, put ValueToColour (Loop on) before the strip.',
    add: [node('puck', 'puck', { set: { Which: '1' } }), node('range', 'map-range', { in: { 'In Max': { value: 360 } } }), node('lamps', 'led-strip'), wire('puck', 'Angle', 'range', 'Input'), wire('range', 'Output', 'lamps', 'Colour')] },
  { use: 'recipe', name: 'Light around a film', category: 'Recipe', tags: ['film', 'light', 'led strip', 'ambilight', 'edge', 'around', 'follows', 'sample', 'colours'], about: 'Wire the same picture that goes to the Screen also to Picture of each LEDStrip: it is opened once, and all show the same moment. The first light reads the picture at From, the last one at To; 0,0 is the top left corner, 1,1 the bottom right one. Left edge going up: From 0,1 To 0,0. Right edge going up: From 1,1 To 1,0. Top: From 0,0 To 1,0. Bottom: From 0,1 To 1,1. Middle: From 0,0.5 To 1,0.5. The other way round: exchange From and To. Width is the band each light averages, as a part of the height: 0.3 is calm, 0 is lively. Colour lies under the picture: where the picture fades out, the colour comes back. A 3D scene or a page cannot be read by a strip yet, and no colour of the film comes back to the nodes. Give the VideoFile its file, and the Screen and strips their outputs.',
    add: [node('film', 'video-file'), node('play', 'timeline'), node('wall', 'screen'), node('left', 'led-strip', { name: 'Left', set: { From: { x: 0, y: 1 }, To: { x: 0, y: 0 }, Width: 0.2 } }), node('right', 'led-strip', { name: 'Right', set: { From: { x: 1, y: 1 }, To: { x: 1, y: 0 }, Width: 0.2 } }), wire('film', 'Film', 'play', 'Film 1'), ...['wall', 'left', 'right'].map(x => wire('play', 'Picture', x, 'Picture'))] },
  { use: 'recipe', name: 'A thing that follows a puck and turns with it', category: 'Recipe', tags: ['thing', 'object', '3d', 'follow', 'follows', 'puck', 'turns', 'moves', 'under'], about: 'The 3D scene is made around its own point 0, 0, and stands where the puck is. Give the SceneFile its folder, and wire 3D Scene to the Table. For a thing beside the puck that goes round with it, wire a second Transform (SRT) after the first, by Transform In, with its Translate.',
    add: [node('model', 'scene-file'), node('puck', 'puck', { set: { Which: '1' } }), node('place', 'transform-2d'), node('thing', 'layer'), wire('puck', 'At', 'place', 'At'), wire('puck', 'Angle', 'place', 'Rotation'), wire('place', 'Transform', 'thing', 'Transform'), wire('model', 'Scene', 'thing', 'Scene')] },
  { use: 'recipe', name: 'A film that is moved and turned by a puck', category: 'Recipe', tags: ['film', 'video', 'picture', 'moved', 'moves', 'turned', 'turns', 'follow', 'puck', 'wall', 'screen'], about: 'The film on the wall goes where the puck is on the table, and turns with it. On a screen 0, 0 is the middle, so Translate takes away half of the table: -830 and -465 for one of 1660 x 930 mm. Scale makes the film smaller; beside it the screen is black.',
    add: [node('puck', 'puck', { set: { Which: '1' } }), node('place', 'transform-2d', { in: { 'Translate X': { value: -830 }, 'Translate Y': { value: -465 }, 'Scale X': { value: 0.4 }, 'Scale Y': { value: 0.4 } } }), node('film', 'video-file'), node('play', 'timeline'), node('move', 'transform-video'), node('wall', 'screen'), wire('puck', 'At', 'place', 'At'), wire('puck', 'Angle', 'place', 'Rotation'), wire('place', 'Transform', 'move', 'Transform'), wire('film', 'Film', 'play', 'Film 1'), wire('play', 'Picture', 'move', 'Picture'), wire('move', 'Picture', 'wall', 'Picture')] },
  { use: 'recipe', name: 'A soft change of text in a 3D scene', category: 'Recipe', tags: ['soft', 'change', 'text', 'choice', 'crossfade', 'old', 'new', 'language'], about: 'The scene draws the text From and the text To at once, and mixes them by Amount. Its inputs are written in Pins, exactly as in its scene.json. Wire the text that changes into Input.',
    add: [node('change', 'transition', { set: { Kind: 'Text', Seconds: 0.6 } }), node('words', 'layer', { set: { Pins: json({ inputs: [{ name: 'From', kind: 'text' }, { name: 'To', kind: 'text' }, { name: 'Amount', kind: 'number', value: 1, min: 0, max: 1 }], events: [] }) } }), ...['From', 'To', 'Amount'].map(x => wire('change', x, 'words', x))] },
  { use: 'recipe', name: 'A button that stays lit', category: 'Recipe', tags: ['button', 'lit', 'stays', 'toggle', 'on', 'off', 'highlight', 'selected', 'choice'], about: 'One tap lights it, another puts it out: two states, a channel, and the input Lit that follows the channel. Anything else can follow the same channel. Leave Place out: each thing on a page finds its own place around the puck.',
    add: [{ do: 'setChannel', id: 'lit', channel: { name: 'puck/lit', kind: 'switch', start: false, of: 'puck', write: 'logic' } }, { do: 'addPart', as: 'puck', part: { id: 'lamp', name: 'Lamp', outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { tap: { use: 'artlux/button@1', name: 'Light', in: { Lit: { channel: 'lit' } } }, page: { use: 'artlux/puck-page@1' },
      state: { use: 'automata', name: 'OnOff', machine: { first: 'off', states: { off: { name: 'Off', sets: [{ channel: 'lit', to: false }] }, on: { name: 'On', sets: [{ channel: 'lit', to: true }] } }, arrows: [{ id: 'a1', from: 'off', to: 'on', when: { word: 'tap' } }, { id: 'a2', from: 'on', to: 'off', when: { word: 'tap' } }] } } }, wires: [{ from: ['tap', 'Pressed'], to: ['state', 'tap'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } }, { do: 'addNode', graph: 'root', id: 'lamp', node: { use: 'puck:lamp', puck: 1 } }] },
  { use: 'recipe', name: 'A menu with several choices', category: 'Recipe', tags: ['menu', 'choices', 'choice', 'choose', 'several', 'five', 'buttons', 'items', 'options', 'circular', 'around'], about: 'One RadialMenu with one line in Items for each choice, not one Button for each: they share the ring and never overlap. Each item is an event output with its name: wire it to a word of the Automata, and give each state its way back. ButtonRing and Carousel are used in the same way. In a visit: {"press": "puck:choice/menu/Films"}.',
    add: [{ do: 'addPart', as: 'puck', part: { id: 'choice', name: 'Choice', outputs: [{ name: 'Puck UI', kind: 'picture' }, ...['Films', 'Quiz', 'Map'].map(name => ({ name, kind: 'event' }))], graph: { nodes: { menu: { use: 'artlux/radial-menu@1', set: { Items: 'Films\nQuiz\nMap' } }, page: { use: 'artlux/puck-page@1' } }, wires: [{ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }, ...['Films', 'Quiz', 'Map'].map(i => ({ from: ['menu', i], to: ['out', i] }))] } } }, { do: 'addNode', graph: 'root', id: 'choice', node: { use: 'puck:choice', puck: 1 } },
      { do: 'addNode', graph: 'root', id: 'chosen', node: { use: 'automata', name: 'Chosen', machine: { first: 'none', states: { none: { name: 'None' }, films: { name: 'Films' }, quiz: { name: 'Quiz' }, map: { name: 'Map' } }, arrows: ['films', 'quiz', 'map'].map((to, i) => ({ id: `a${i + 1}`, from: 'none', to, when: { word: to } })) } } }, wire('choice', 'Films', 'chosen', 'films'), wire('choice', 'Quiz', 'chosen', 'quiz'), wire('choice', 'Map', 'chosen', 'map')] },
  { use: 'recipe', name: 'Back to rest when nobody is there', category: 'Recipe', tags: ['nobody', 'idle', 'rest', 'attract', 'back', 'leave', 'left', 'abandoned', 'reset'], about: 'Idle gives the word nobody to the logic. In a piece that has its Automata, add an arrow with the word nobody there and wire Idle to it.',
    add: [node('idle', 'idle', { set: { Seconds: 60 } }), { do: 'addNode', graph: 'root', id: 'story', node: { use: 'automata', name: 'Story', machine: { first: 'rest', states: { rest: { name: 'Rest' }, busy: { name: 'Busy' } }, arrows: [{ id: 'a1', from: 'rest', to: 'busy', when: { word: 'start' } }, { id: 'a2', from: 'busy', to: 'rest', when: { word: 'nobody' } }] } } }, wire('idle', 'Goes Idle', 'story', 'nobody')] },
];

/** The same edits with ids that are free here: an example that is copied must not change something that is there. */
function free(p: Project, add: unknown): unknown {
  let text = JSON.stringify(add);
  for (const e of ([add].flat() as { do: string; as?: 'block' | 'puck'; id?: string; graph?: string; part?: { id: string } }[]).filter(e => e.do !== 'connect')) {
    const there = e.do === 'setChannel' ? p.channels : e.do === 'addPart' ? p[`${e.as!}s`] : graphAt(p, e.graph!)?.nodes ?? {}, old = e.part?.id ?? e.id!;
    let n = 1;
    while (Object.hasOwn(there, n > 1 ? `${old}${n}` : old)) n++;
    if (n < 2) continue;
    text = text.replaceAll(`"id":"${old}"`, `"id":"${old}${n}"`).replace(`"game/${old}"`, `"game/${old}${n}"`);
    if (e.do === 'addNode') text = text.replaceAll(`["${old}",`, `["${old}${n}",`);   // its wires
    if (e.part) text = text.replaceAll(`:${old}"`, `:${old}${n}"`);
  }
  return JSON.parse(text);
}

const simple = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const EMPTY = new Set('a an the to of in on it is and or with for that some something when from by my i want need make makes how do can node nodes'.split(' '));
function score(word: string, t: Thing): number {
  const n = simple(t.name), stem = word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word, near = (s: string) => simple(s).split(/[^\p{L}\p{N}]+/u).some(x => x.startsWith(stem));
  if (n === word || simple(t.use) === word) return 100;
  if (t.tags.some(x => simple(x) === word)) return 70;
  if (stem.length > 1 && n.includes(stem)) return 60;
  return t.tags.some(near) ? 50 : near(t.category) ? 40 : near(t.about) ? 15 : 0;
}

export function search(p: Project, words: string, max: number): string {
  const things: Thing[] = [...BUILT, ...RECIPES, ...Object.keys(LIBRARY).sort().map((use): Thing => { const l = LIBRARY[use]!; return { use, ...l, add: { do: 'addNode', graph: l.place === 'puck' ? `puck:${Object.keys(p.pucks).sort()[0] ?? '<id>'}` : 'root', id: use.replace(/^artlux\/|@.*$/g, ''), node: { use } } }; }),
    ...(['block', 'puck'] as const).flatMap(k => Object.keys(p[`${k}s`]).sort().map((i): Thing => { const x = p[`${k}s`][i]!; return { use: `${k}:${i}`, name: x.name, category: 'of this project', about: `This ${k === 'block' ? 'block' : 'puck UI'} once more, with other content.`, tags: [i], in: x.inputs, out: x.outputs, foreign: true, add: { do: 'addNode', graph: 'root', id: i, node: { use: `${k}:${i}` } } }; }))];
  const list = simple(words).split(/\s+/).flatMap(w => (/^[-+*/]$/.test(w) ? [w] : w.split(/[^\p{L}\p{N}*]+/u))).filter(w => w && !EMPTY.has(w)).slice(0, 12);
  const name = (t: Thing) => (t.foreign ? quote(t.name, 60) : t.name);
  // As it lies on the shelves where a person looks: the way a piece is made, the most used first.
  const on: Record<string, string> = { 'new block': 'block:<id>', 'new puck': 'puck:<id>', 'new channel': 'channel' }, called = (use: string) => `${things.find(t => t.use === (on[use] ?? use))?.name ?? use} (${on[use] ?? use})`;
  const all = `Everything there is:\n${SHELVES.map(s => `${s.name} (${s.about.charAt(0).toLowerCase()}${s.about.slice(1)}): ${s.groups.map(g => (g.name ? `${g.name}: ` : '') + g.uses.map(called).join(', ')).join('; ')}.`).join('\n')}`;
  if (!list.length) return all;
  // One word asks for a node, a sentence for a recipe.
  // A word that fits half of the library ("value") says little: each one counts less the more it finds.
  const scores = list.map(w => { const all = things.map(t => score(w, t) * (list.length < 2 && RECIPES.includes(t) ? 0.8 : 1)), n = all.filter(Boolean).length; return all.map(s => s / Math.sqrt(n || 1)); });
  const found = things.map((t, i) => ({ t, i, s: scores.reduce((n, l) => n + l[i]!, 0) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i);
  if (!found.length) return `Nothing fits these words. ${all}`;
  const pins = (label: string, l: PinSpec[] | undefined) => (l?.length ? [`  ${label}: ${l.slice(0, 20).map(pinText).join(', ')}${l.length > 20 ? ` … ${l.length - 20} more: look at it` : ''}`] : []);
  // The best answer comes with a patch that uses it: one sees what is wired into it, and with which numbers. The others have none, to stay short.
  const help = (t: Thing) => (t.foreign || t.use === 'recipe' ? undefined : HELP[helpOf(t.use)]);
  const top = found.slice(0, max), lines = top.flatMap(({ t }, i) => [`${t.use}  ${name(t)} [${t.category}] ${t.about}${t.place ? ` It ${PLACE[t.place]}.` : ''}`, ...pins('in', t.in), ...pins('out', t.out), ...pins('set', t.set), `  add: ${json(free(p, t.add))}`, ...(i === 0 && help(t) ? [`  example, its help patch (its files are not in this project): ${example(help(t)!)}`] : [])]);
  return (found.slice(0, max + 12).some(x => x.t.foreign) ? `${DATA}\n` : '') + lines.join('\n') + (found.length > max ? `\nAlso: ${found.slice(max, max + 12).map(x => `${name(x.t)} (${x.t.use})`).join(', ')}${found.length > max + 12 ? ` … ${found.length - max - 12} more: use other words` : ''}` : '');
}
