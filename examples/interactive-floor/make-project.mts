// Writes the project beside it and its pictures: `node examples/interactive-floor/make-project.mts`. All media are made here: two small drawings (drawings.mts) and two shaders (shaders.mts).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT, libraryPins, type Edit, type Machine, type Project, type Value } from '@artlux/ix-contracts';
import { applyEdits, checkProject, openProject, saveProject } from '@artlux/ix-project';
import { KOI, STONE } from './drawings.mts';
import { FLOOR_WATER, WALL_PICTURES } from './shaders.mts';

const here = fileURLToPath(new URL('.', import.meta.url)), root = 'root';
const rgb = (hex: string) => ({ r: parseInt(hex.slice(0, 2), 16) / 255, g: parseInt(hex.slice(2, 4), 16) / 255, b: parseInt(hex.slice(4, 6), 16) / 255 });
const BLACK = rgb('000000'), WHITE = rgb('ffffff');

// ── how the nodes are written down ──────────────────────────────────
// The first page is read from top to bottom, one group after the other: a note says what it is for, under it the nodes from left to right.
interface Bare { word: string; name?: string; set?: Record<string, Value>; values?: Record<string, Value>; machine?: Machine }
const n = (word: string, values: Record<string, Value> = {}, more: { name?: string; set?: Record<string, Value> } = {}): Bare => ({ word, values, ...more });
const formula = (name: string, Formula: string, values: Record<string, Value> = {}) => n('formula', values, { name, set: { Formula } });
const sheet = (name: string, values: Record<string, Value> = {}) => n('renderer-2d', values, { name, set: { Size: 'As the screen' } });

const edits: Edit[] = [], wires: string[] = [];
let top = 0, groups = 0;
const group = (title: string, about: string, columns: Record<string, Bare>[], list: string) => {
  edits.push({ do: 'addNode', graph: root, id: `group${++groups}`, node: { use: 'artlux/note@1', set: { Text: `${title}\n\n${about}`, Width: 700 }, at: [0, top] } });
  const high = columns.map((c, i) => Object.entries(c).reduce((y, [id, b]) => {
    const use = b.word === 'automata' ? 'automata' : `artlux/${b.word}@1`, pins = libraryPins(use, b.set ?? {});
    const values = Object.fromEntries(Object.entries(b.values ?? {}).map(([k, value]) => [k, { value }]));
    edits.push({ do: 'addNode', graph: root, id, node: { use, at: [i * 272, top + 120 + y], ...(b.name && { name: b.name }), ...(b.set && { set: b.set }), ...(Object.keys(values).length && { in: values }), ...(b.machine && { machine: b.machine }) } });
    // A node is as high as what stands in it: one row for each pin and setting, and its picture.
    const rows = pins ? pins.in.filter(p => !p.optional).length + pins.out.filter(p => !p.optional).length + (pins.set?.length ?? 0) : 6;
    return y + 24 * (rows + 1) + (b.word === 'renderer-2d' ? 96 : 0) + 32;
  }, 0));
  wires.push(...list.split(';').map(s => s.trim()).filter(Boolean));
  top += Math.ceil((120 + Math.max(...high) + 96) / 8) * 8;
};

// ── PEOPLE AND STONES ───────────────────────────────────────────────
// The three stones are one list of places, in the units of a picture: 1000 high, from its middle. The zone, the stones that are drawn and their light all read it.
group('PEOPLE AND STONES', 'People says where everybody on the floor is. Three stones lie in a row, written down once as a list of places. HitZone says who stands on which one, after half a second.', [
  { who: n('people', {}, { name: 'People', set: { Where: 'Floor' } }), across: n('linear-spread', { Width: 1620, Count: 3 }, { name: 'Three places' }) },
  { places: n('point-join', { Y: 200 }, { name: 'Stone places' }) },
  { stones: n('hit-zone', { Width: 380, Margin: 30, 'In After': 0.5, 'Out After': 0.8 }, { name: 'On a stone?' }) },
  { lit: n('damper', { Time: 0.7 }, { name: 'Light on a stone' }) },
], 'across.Values > places.X; who.Points > stones.Points; who.Ids > stones.Ids; who.Count > stones.Here; places.Point > stones.Zone At; stones.Inside > lit.Input');

group('FISH', 'Seven koi go about slowly and turn to look where they go. PushAway makes them swim aside when somebody comes near.', [
  { fx: n('wanderer', { Speed: 0.04, Width: 1600, Count: 7, Seed: 4 }, { name: 'Across', set: { Fixed: true } }), fy: n('wanderer', { Speed: 0.04, Width: 820, Count: 7, Seed: 12 }, { name: 'Down', set: { Fixed: true } }) },
  { fishAt: n('point-join', {}, { name: 'Fish places' }) },
  { aside: n('push-away', { Radius: 340, Soft: 0.8 }, { name: 'Swim aside' }) },
  { turn: n('heading', { Smooth: 0.7 }, { name: 'Look ahead', set: { Looks: 'Right', Upright: false } }), sizes: n('linear-spread', { Centre: 132, Width: 80, Count: 7 }, { name: 'Sizes' }) },
  { koi: n('svg-file', {}, { name: 'Koi', set: { File: 'assets/koi.svg' } }) },
  { fish: sheet('Fish alone') },
], 'fx.Value > fishAt.X; fy.Value > fishAt.Y; fishAt.Point > aside.Points; who.Points > aside.Places; aside.Points > turn.Points; turn.Transform > koi.Transform; sizes.Values > koi.Size; koi.Layer > fish.Layers');

group('WHERE ONE WALKS', 'A soft light stays for two seconds where somebody went (Feedback). A ring opens around each one, again and again. The water bends with both.', [
  { white: n('fill-paint', { Colour: WHITE, Opacity: 1 }, { name: 'White' }), clock: n('stopwatch', {}, { name: 'Time' }) },
  { soft: n('soft', { Blur: 38 }, { name: 'Soft' }), phase: formula('Ring phase', '(A * 0.5 + B * 0.37) % 1') },
  { wake: n('circle', { Radius: 80 }, { name: 'Under the feet' }), grow: formula('Ring size', '90 + 240 * A'), fade: formula('Ring fade', '(1 - A) * (1 - A) * 0.8') },
  { trail: sheet('Trail', { Transparent: false, Background: BLACK }), line: n('stroke', { Width: 16 }, { name: 'Ring line' }) },
  { kept: n('feedback-fx', { Stay: 0.975, Zoom: 1 }, { name: 'Two seconds' }), rings: n('circle', {}, { name: 'Rings' }) },
  { back: n('draw-picture', { Height: 1000 }, { name: 'Tail' }) },
  { marks: sheet('Marks in the water', { Transparent: false, Background: BLACK }) },
], 'white.Paint > soft.Paint; soft.Paint > wake.Paint; who.Points > wake.At; wake.Layer > trail.Layers; trail.Picture > kept.Picture; kept.Picture > back.Picture; clock.Time > phase.A; who.Ids > phase.B; phase.Result > grow.A; phase.Result > fade.A; who.Points > rings.At; grow.Result > rings.Radius; fade.Result > line.Opacity; line.Paint > rings.Paint; back.Layer > marks.Layers; rings.Layer > marks.Layers');

group('THE FLOOR', 'The water with the fish in it, and on top the three stones. A stone that somebody stands on gets its colour: rose, gold or jade.', [
  { water: n('shader', {}, { name: 'Water', set: { Code: FLOOR_WATER } }), hue: formula('Colour of each', 'if(A < 0 - 100, 0.93, if(A > 100, 0.43, 0.11))'), bright: formula('Light of each', 'A * 0.95'), tinted: formula('Glow of each', 'A * 0.55'), lie: formula('Turn of each stone', 'A * 0.075') },
  { colours: n('from-hsl', { Saturation: 0.95, Lightness: 0.66 }, { name: 'Rose, gold, jade' }), stoneAt: n('transform-2d', {}, { name: 'At each place' }) },
  { thin: n('stroke', { Width: 7, Opacity: 0.38 }, { name: 'Thin ring' }), ring: n('stroke', { Width: 26 }, { name: 'Lit ring' }), pool: n('fill-paint', {}, { name: 'Pool of light' }) },
  { glow: n('soft', { Glow: 55 }, { name: 'Glow' }), haze: n('soft', { Blur: 70 }, { name: 'Haze' }) },
  // The higher a node stands, the further behind it is drawn: the water, the light around the stones, the stones.
  { bed: n('draw-picture', { Height: 1000 }, { name: 'Water below' }), halo: n('circle', { Radius: 205 }, { name: 'Stone light' }), rocks: n('svg-file', { Size: 400 }, { name: 'Stones', set: { File: 'assets/stone.svg' } }) },
  { ground: sheet('Floor picture', { Transparent: false, Background: BLACK }) },
  { floor: n('screen', {}, { name: 'Floor', set: { Output: 'floor' } }) },
], 'marks.Picture > water.Marks; fish.Picture > water.Fish; water.Picture > bed.Picture; across.Values > hue.A; hue.Result > colours.Hue; places.Point > stoneAt.At; stoneAt.Transform > rocks.Transform; across.Values > lie.A; lie.Result > stoneAt.Rotation; colours.Colour > thin.Colour; colours.Colour > ring.Colour; colours.Colour > pool.Colour; lit.Output > bright.A; lit.Output > tinted.A; bright.Result > ring.Opacity; tinted.Result > pool.Opacity; ring.Paint > glow.Paint; pool.Paint > haze.Paint; haze.Paint > halo.Paint; glow.Paint > halo.Paint; thin.Paint > halo.Paint; places.Point > halo.At; bed.Layer > ground.Layers; rocks.Layer > ground.Layers; halo.Layer > ground.Layers; ground.Picture > floor.Picture');

// ── WHICH PICTURE ───────────────────────────────────────────────────
// The number that is wanted goes into a channel; the state machine listens to the channel, and each state writes the number of its picture into a second one.
const STATES = { quiet: ['Quiet', 0], lilies: ['Lilies', 1], moon: ['Moon', 2], flies: ['Fireflies', 3], all: ['All three', 4] } as const;
const AT: Record<string, [number, number]> = { quiet: [240, 0], lilies: [0, 120], moon: [160, 260], flies: [380, 260], all: [500, 120] };
const ids = Object.keys(STATES) as (keyof typeof STATES)[];
const stoneIs = (value: number) => ({ value: { all: [{ channel: 'stone', op: 'is' as const, value }] } });
const logic: Machine = {
  first: 'quiet',
  states: Object.fromEntries(ids.map(id => [id, { name: STATES[id][0], at: AT[id]!, sets: [{ channel: 'picture', to: STATES[id][1] }] }])),
  arrows: [
    ...ids.flatMap(from => ids.filter(to => to !== from && to !== 'quiet').map(to => ({ id: `${from}-${to}`, from, to, when: stoneIs(STATES[to][1]) }))),
    ...ids.filter(id => id !== 'quiet').map(from => ({ id: `${from}-quiet`, from, to: 'quiet', when: { word: 'Nobody' } })),
  ],
};
group('WHICH PICTURE', 'Whoever stepped on a stone last chooses the picture of the wall; three stones at once give the fourth. Idle hears the people too (Somebody): after 20 seconds with nobody, the wall is quiet again.', [
  { newest: formula('Newest stone', 'if(A, 10000 - B, 0)'), many: n('sum', {}, { name: 'Stones taken' }), somebody: n('threshold', { Limit: 0.5 }, { name: 'Somebody?' }) },
  { which: n('sum', {}, { name: 'Which is newest' }), rest: n('idle', {}, { name: 'Nobody there', set: { Seconds: 20 } }) },
  { wanted: formula('Wanted picture', 'if(A >= 3, 4, if(A >= 1, B + 1, 0))') },
  { stone: n('channel', {}, { name: 'Stone', set: { Channel: 'stone' } }) },
  { logic: { word: 'automata', name: 'Wall pictures', machine: logic } },
], 'stones.Inside > newest.A; stones.Time > newest.B; stones.Inside > many.Input; newest.Result > which.Input; many.Sum > wanted.A; which.Largest At > wanted.B; wanted.Result > stone.Value; who.Count > somebody.Value; somebody.Above > rest.Somebody; rest.Goes Idle > logic.Nobody');

group('A HAND ON THE WALL', 'A finger (or a hand, with a sensor at the wall) makes rings where it is, and one koi comes swimming to it. It goes again after a while.', [
  { hands: n('touches', {}, { name: 'Hands', set: { Where: 'wall', Units: 'Picture' } }) },
  { tap: n('mono-flop', { Seconds: 1.8 }, { name: 'Ring of a tap' }), stay: n('mono-flop', { Seconds: 9 }, { name: 'The koi stays' }), pulse: formula('Ring phase of a hand', '(A * 0.7) % 1') },
  { tapSize: formula('Tap ring size', '470 - 240 * A'), tapFade: formula('Tap ring fade', 'A / 1.8'), handSize: formula('Hand ring size', '170 + 220 * A'), handFade: formula('Hand ring fade', '(1 - A) * 0.9'), come: n('damper', { Time: 2.6 }, { name: 'The koi comes', set: { Kind: 'Point' } }), here: n('damper', { Time: 1.2 }, { name: 'The koi is seen' }) },
  { tapLine: n('stroke', { Width: 18 }, { name: 'Line of a tap' }), handLine: n('stroke', { Width: 14 }, { name: 'Line of a hand' }), look: n('heading', { Smooth: 0.4 }, { name: 'The koi looks', set: { Looks: 'Right', Upright: false } }) },
  { tapRing: n('circle', {}, { name: 'Tap ring' }), handRing: n('circle', {}, { name: 'Hand ring' }) },
  { waves: sheet('Waves of hands', { Transparent: false, Background: BLACK }) },
], 'hands.Down > tap.Start; hands.Down > stay.Start; tap.Time Left > tapSize.A; tap.Time Left > tapFade.A; hands.Duration > pulse.A; pulse.Result > handSize.A; pulse.Result > handFade.A; hands.At > come.Input; come.Output > look.Points; stay.On > here.Input; tapFade.Result > tapLine.Opacity; handFade.Result > handLine.Opacity; tapLine.Paint > tapRing.Paint; handLine.Paint > handRing.Paint; hands.At > tapRing.At; tapSize.Result > tapRing.Radius; hands.Points > handRing.At; handSize.Result > handRing.Radius; tapRing.Layer > waves.Layers; handRing.Layer > waves.Layers');

group('THE WALL', 'One shader draws the five pictures of the pond. Transition makes the change from one to the next soft.', [
  { shown: n('channel', {}, { name: 'Picture', set: { Channel: 'picture' } }) },
  { soften: n('transition', {}, { name: 'Soft change', set: { Kind: 'Number', Seconds: 2.5 } }) },
  { view: n('shader', {}, { name: 'Wall pictures shader', set: { Code: WALL_PICTURES } }) },
  { viewed: n('draw-picture', { Height: 1000 }, { name: 'The pond' }), guest: n('svg-file', { Size: 125 }, { name: 'The koi of the wall', set: { File: 'assets/koi.svg' } }) },
  { front: sheet('Wall picture', { Transparent: false, Background: BLACK }) },
  { wall: n('screen', {}, { name: 'Wall', set: { Output: 'wall' } }) },
], 'shown.Value > soften.Input; soften.From > view.From; soften.To > view.To; soften.Amount > view.Amount; waves.Picture > view.Touch; view.Picture > viewed.Picture; look.Transform > guest.Transform; here.Output > guest.Opacity; viewed.Layer > front.Layers; guest.Layer > front.Layers; front.Picture > wall.Picture');

// ── the room and the files ──────────────────────────────────────────
const lies = { by: 'numbers' as const, width: 5.825, height: 3.125, x: 0, y: 0, turn: 0 as const, mirror: false };
let p: Project = {
  format: FORMAT, name: 'Pond', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {},
  channels: { stone: { name: 'wall/stone', kind: 'number', start: 0, of: 'table', write: 'all' }, picture: { name: 'wall/picture', kind: 'number', start: 0, of: 'table', write: 'logic' } },
  room: {
    format: FORMAT, outputs: { floor: { kind: 'screen', name: 'Floor', width: 1920, height: 1080 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } },
    areas: { floor: { name: 'Floor', from: 'SOL', kind: 'people', screens: ['floor'], place: lies }, wall: { name: 'Wall', from: 'MUR', kind: 'touch', screens: ['wall'], place: lies } },
  },
};
const apply = (l: Edit[]) => { const r = applyEdits(p, l, libraryPins); if (!r.ok) throw new Error(r.reason); p = r.project; };
apply(edits);
apply(wires.map(w => { const pin = (s: string): [string, string] => { const t = s.trim(), i = t.indexOf('.'); return [t.slice(0, i), t.slice(i + 1)]; }, [a, b] = w.split('>'); return { do: 'connect', graph: root, from: pin(a!), to: pin(b!) }; }));
const media = { 'assets/koi.svg': KOI, 'assets/stone.svg': STONE };
const wrong = checkProject(p, libraryPins, f => f in media); if (wrong.length) throw new Error(JSON.stringify(wrong, null, 1));

/** Every file of the project by its path: what the test compares with the tree. */
export const files: Record<string, string> = { ...saveProject(p), ...media };
if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  const back = openProject(saveProject(p)); if (!('project' in back)) throw new Error(JSON.stringify(back));
  rmSync(join(here, 'assets'), { recursive: true, force: true });
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(here, f)), { recursive: true }); writeFileSync(join(here, f), text); }
  console.log(`${Object.keys(files).length} files, ${Object.values(files).reduce((s, t) => s + t.length, 0)} bytes`);
}
