import type { Project, Value } from '@artlux/ix-contracts';
import { BLACK, BLUE, but, cut, DONE, Make, machine, ORANGE, PICTURE, pin, poster, RED, rgb, WHITE, GREEN } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { A } from './a.ts';

export const start = (list: typeof A, id: string): Project => list.find(t => t.id === id)!.start();
/** The two wrong ones that every task has: nothing at all, and the untouched beginning. */
export const nothing = (id: string, list = A) => [{ why: 'an empty project', made: { project: new Make('New').project }, misses: 'all' as const }, { why: 'the beginning, untouched', made: { project: start(list, id) }, misses: 'all' as const }];
const own = (space: string, inputs: object[], code: string, more: { outputs?: object[]; events?: string[] } = {}): Record<string, Value> => ({ Space: space, Pins: JSON.stringify({ inputs, outputs: more.outputs ?? [], events: more.events ?? [] }), Code: code });
export { own };
export const slider = (m: Make, id: string, channel: string, name: string, puck: 1 | 2) => m.puckUI(id, name, {}, d => d.add('s', 'arc-slider', { Channel: channel }, { name }).add('l', 'arc-label', { Text: name }).add('p', 'puck-page', { Otherwise: 'Page' }).wire('p.Puck UI > out.Puck UI')).add(`${id}ui`, `puck:${id}`, {}, { puck }).wire(`${id}ui.Puck UI > table.Puck UI`);

// ── a1 ──
const tideWall = (f: (m: Make) => void) => { const m = new Make('Tide').table().screen('Wall'); f(m); m.add('puck', 'puck', { Which: '1' }).wire('puck.Turns > tide.Level; tide.Picture > wall.Picture'); return m.project; };
const LEVEL = pin('Level', 'number', 0, 0, 1);
const tideNodes = tideWall(m => m.block('tide', 'Tide', { in: [LEVEL], out: [PICTURE] }, d => d.add('h', 'map-range', { 'Out Max': 1000 }).add('y', 'map-range', { 'Out Min': 500, 'Out Max': 0 }).add('at', 'point-join').add('p', 'fill-paint', { Colour: BLUE }).add('r', 'rectangle', { Width: 700 }).add('v', 'renderer-2d', { Transparent: false }).wire('in.Level > h.Input; in.Level > y.Input; y.Output > at.Y; at.Point > r.At; h.Output > r.Height; p.Paint > r.Paint; r.Layer > v.Layers; v.Picture > out.Picture')).add('tide', 'block:tide'));
const tideCode = (body: string) => tideWall(m => m.add('tide', 'three', own('2D', [{ name: 'Level', kind: 'number', value: 0, min: 0, max: 1 }], `export default function make({ THREE, stage }) { return { layer() {
  const group = new THREE.Group(), bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#1c4fe0' })); group.add(bar);
  return { group, update({ inputs }) { ${body} } }; } }; }`), { name: 'Tide' }));
const tideShader = tideWall(m => m.add('tide', 'shader', { Code: 'uniform float Level; // 0, 0 to 1\nvoid mainImage(out vec4 c, in vec2 p) { vec2 uv = p / iResolution.xy; c = uv.y < Level && abs(uv.x - 0.5) < 0.2 ? vec4(0.1, 0.3, 0.9, 1.0) : vec4(0.0, 0.0, 0.0, 1.0); }' }, { name: 'Tide' }));
const GROW = 'const h = Math.max(0.001, inputs.Level); bar.visible = inputs.Level > 0; bar.scale.set(600, h * stage.height, 1); bar.position.y = (h - 1) / 2 * stage.height;';

/** A *Dial* follows a finger on its ring; the puck itself only with its setting *Turned By*. */
const tideDial = (by?: string) => { const p = but(cut(tideNodes, 'puck', 'tide'), () => {}), m = new Make('Dial'); m.puckUI('level', 'Level', {}, d => d.add('s', 'dial', { Channel: 'level', ...(by && { 'Turned By': by }) }).add('p', 'puck-page', { Otherwise: 'Page' }).wire('p.Puck UI > out.Puck UI')); return but(p, q => { q.pucks.level = m.project.pucks.level!; q.channels.level = { name: 'level', kind: 'number', start: 0, min: 0, max: 1, of: 'table', write: 'all' }; q.root.nodes.ui = { use: 'puck:level', puck: 1, at: [0, 900] }; q.root.wires.push({ from: ['ui', 'Puck UI'], to: ['table', 'Puck UI'] }); q.root.nodes.tide!.in = { Level: { channel: 'level' } }; }); };

// ── a2 ──
const SNOW = (move: string) => `export default function make({ THREE, stage }) { return { layer({ random }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a1440');
  const MOST = 400, dots = new THREE.InstancedMesh(new THREE.CircleGeometry(9, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MOST); dots.frustumCulled = false; scene.add(dots);
  const each = Array.from({ length: MOST }, () => ({ x: random(), y: random(), v: 0.10 + random() * 0.02 })), m = new THREE.Matrix4(); let way = 0;
  const wrap = x => x - Math.floor(x);
  return { group: scene, update({ t, since, dt, inputs }) { const s = (t - since) / 1000; way += dt / 1000 * inputs.Wind * 0.08;
    dots.count = Math.round(inputs.Amount); for (let i = 0; i < dots.count; i++) { const f = each[i]; ${move} } dots.instanceMatrix.needsUpdate = true; } }; } }; }`;
const FALL = 'dots.setMatrixAt(i, m.makeTranslation((wrap(f.x + way) - 0.5) * stage.width, (wrap(f.y - s * f.v) - 0.5) * stage.height, 0));';
const snow = (code: string) => { const m = new Make('Snow').table().screen('Wall').channel('wind', 'number', 0, { min: -1, max: 1 });
  slider(m, 'windy', 'wind', 'Wind', 1).add('puck', 'puck', { Which: '1' }).add('many', 'map-range', { 'Out Min': 30, 'Out Max': 400 }).add('snow', 'three', own('2D', [{ name: 'Amount', kind: 'number', value: 30, min: 0, max: 400 }, { name: 'Wind', kind: 'number', value: 0, min: -1, max: 1 }], code), { name: 'Snow' }).wire('puck.Here > many.Input; many.Output > snow.Amount; snow.Picture > wall.Picture');
  m.project.root.nodes.snow!.in = { Wind: { channel: 'wind' } }; return m.project; };

// ── a3 ──
const RINGS = (at: string) => `uniform vec3 One; // 1.0, 0.5, 0.06\nuniform vec3 Two; // 0.03, 0.06, 0.25\nvoid mainImage(out vec4 c, in vec2 p) { vec2 q = (p - iResolution.xy * 0.5) / iResolution.y; float r = ${at}; c = vec4(mix(One, Two, smoothstep(0.45, 0.55, abs(fract(r) * 2.0 - 1.0))), 1.0); }`;
const rings = (code: string) => { const m = new Make('Rings').table().screen('Wall').strip('Edge').add('puck', 'puck', { Which: '2' }).add('n', 'map-range');
  m.add('one', 'value-to-colour', { Colours: 2, 'Colour 1': ORANGE, 'Colour 2': GREEN }).add('two', 'value-to-colour', { Colours: 2, 'Colour 1': rgb('08103a'), 'Colour 2': WHITE }).add('rings', 'shader', { Code: code }, { name: 'Rings' });
  return m.wire('puck.Here > n.Input; n.Output > one.Value; n.Output > two.Value; one.Colour > rings.One; two.Colour > rings.Two; rings.Picture > wall.Picture; rings.Picture > edge.Picture').project; };

// ── a4 ──
const STONES = (lie: string, glow: string) => `export default function make({ THREE, table }) { return { layer() {
  const group = new THREE.Group(), shape = new THREE.CylinderGeometry(55, 60, 30, 40);
  const stones = Array.from({ length: 10 }, (_, i) => { const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: '#8a8a8a' })); mesh.userData.touch = true; mesh.position.set(${lie}); group.add(mesh); return { mesh, on: false }; });
  let round = null; return { group,
    tap(hit, emit) { const s = stones.find(s => s.mesh === hit.object); if (s.on) return; s.on = true; if (stones.filter(s => s.on).length === 3) emit('Three'); },
    update({ inputs }) { if (inputs.Round !== round) { round = inputs.Round; for (const s of stones) s.on = false; } for (const s of stones) ${glow}; } }; } }; }`;
const LIE = '250 + (i % 5) * 290, 15, 280 + Math.floor(i / 5) * 370', GLOW = "s.mesh.material.color.set(s.on ? '#ffc800' : '#8a8a8a')";
const stones = (code: string, wait = 6) => { const m = new Make('Stones').table().screen('Wall').channel('round', 'number', 0); m.add('stones', 'three', own('Table', [{ name: 'Round', kind: 'number', value: 0, min: 0, max: 100000 }], code, { events: ['Three'] }), { name: 'Stones' }); m.project.root.nodes.stones!.in = { Round: { channel: 'round' } };
  for (const [id, text] of [['find', 'Find three stones'], ['done', 'Well done']] as const) m.block(id, text, { out: [PICTURE] }, d => poster(d, 'a', text).wire('ar.Picture > out.Picture')).add(id, `block:${id}`);
  m.logic('logic', 'Logic', machine({ find: ['Find', 'find', { sets: [{ channel: 'round', add: 1 }] }], done: ['Done', 'done'] }, [['find', 'done', 'Three', 0.4], ['done', 'find', wait, 0.4]])).wire('stones.Three > logic.Three; logic.Picture > wall.Picture; stones.Entity > table.3D Scene'); return m.project; };

// ── a5 ──
const cards = (f: (m: Make) => void = () => {}) => { const m = new Make('Cards').screen('Left').screen('Right');
  m.block('card', 'Name card', { in: [pin('Title', 'text', 'Title'), pin('Colour', 'colour', BLACK)], out: [PICTURE] }, d => d.add('wave', 'lfo', { Speed: 0.25 }).add('size', 'map-range', { 'Out Min': 260, 'Out Max': 320 }).add('p', 'fill-paint').add('t', 'text-2d').add('r', 'renderer-2d', { Transparent: false }).wire('wave.Wave > size.Input; size.Output > t.Size; in.Title > t.Text; p.Paint > t.Paint; t.Layer > r.Layers; in.Colour > r.Background; r.Picture > out.Picture'));
  m.add('sea', 'block:card').add('fire', 'block:card').wire('sea.Picture > left.Picture; fire.Picture > right.Picture'); const n = m.project.root.nodes; n.sea!.in = { Title: { value: 'Sea' }, Colour: { value: BLUE } }; n.fire!.in = { Title: { value: 'Fire' }, Colour: { value: RED } }; f(m); return m.project; };
void DONE;

export const PROOF_A: Record<string, () => Proof> = {
  'a1-tide': () => ({ right: { nodes: { project: tideNodes }, 'three.js': { project: tideCode(GROW) }, shader: { project: tideShader }, 'a Dial that the puck turns': { project: tideDial('The puck') } }, wrong: [...nothing('a1-tide'), { why: 'a Dial, which only a finger turns', made: { project: tideDial() }, misses: ['blue', 'empty', 'half', 'full', 'back'] },
    { why: 'the bar stands still at a half: nothing moves Level', made: { project: but(cut(tideNodes, 'puck', 'tide'), p => { p.root.nodes.tide!.in = { Level: { value: 0.5 } }; }) }, misses: ['wired', 'empty', 'full', 'back'] },
    { why: 'the code takes Level and does nothing with it', made: { project: tideCode('bar.visible = false; void inputs.Level;') }, misses: ['blue', 'empty', 'half', 'full', 'back'] },
    { why: 'it is wired to nothing', made: { project: cut(tideNodes, 'tide', 'wall') }, misses: ['blue', 'empty', 'half', 'full', 'back'] },
    { why: 'it hangs from the top', made: { project: tideCode(GROW.replace('(h - 1) / 2', '(1 - h) / 2')) }, misses: ['half', 'full', 'back'] },
    { why: 'the code has a fault', made: { project: tideCode(`${GROW} bar.colour.set('red');`) }, misses: ['sound', 'blue', 'empty', 'half', 'full', 'back'] }] }),
  'a2-snow': () => ({ right: { 'three.js': { project: snow(SNOW(FALL)) } }, wrong: [...nothing('a2-snow'),
    { why: 'the flakes stand still', made: { project: snow(SNOW(FALL.replace(' - s * f.v', '').replace(' + way', ''))) }, misses: ['falls', 'wind'] },
    { why: 'the wind is not used in the code', made: { project: snow(SNOW(FALL.replace(' + way', ''))) }, misses: ['wind'] },
    { why: 'no slider around the puck', made: { project: but(snow(SNOW(FALL)), p => { delete p.pucks.windy!.graph.nodes.s; }) }, misses: ['slider', 'wind'] },
    { why: 'Amount is not wired', made: { project: cut(snow(SNOW(FALL)), 'many', 'snow') }, misses: ['more'] }] }),
  'a3-rings': () => ({ right: { shader: { project: rings(RINGS('length(q) * 5.0 - iTime * 0.6')) } }, wrong: [...nothing('a3-rings'),
    { why: 'they run to the middle', made: { project: rings(RINGS('length(q) * 5.0 + iTime * 0.6')) }, misses: ['outside'] },
    { why: 'stripes', made: { project: rings(RINGS('q.x * 5.0 - iTime * 0.6')) }, misses: ['round', 'outside'] },
    { why: 'they stand still', made: { project: rings(RINGS('length(q) * 5.0')) }, misses: ['outside'] },
    { why: 'the strip has one colour', made: { project: but(cut(rings(RINGS('length(q) * 5.0 - iTime * 0.6')), 'rings', 'edge'), p => { p.root.nodes.edge!.in = { Colour: { value: ORANGE } }; }) }, misses: ['strip'] },
    { why: 'the puck does nothing', made: { project: cut(rings(RINGS('length(q) * 5.0 - iTime * 0.6')), 'puck', 'n') }, misses: ['other', 'again'] }] }),
  'a4-stones': () => ({ right: { 'three.js': { project: stones(STONES(LIE, GLOW)) } }, wrong: [...nothing('a4-stones'),
    { why: 'it never glows', made: { project: stones(STONES(LIE, 'void s')) }, misses: ['touch', 'stays', 'two', 'done', 'again'] },
    { why: 'all in one place', made: { project: stones(STONES('800, 15, 465', GLOW)) }, misses: ['stones', 'touch', 'stays', 'two', 'done', 'again'] },
    { why: 'the event goes nowhere', made: { project: cut(stones(STONES(LIE, GLOW)), 'stones', 'logic') }, misses: ['two', 'done', 'again'] },
    { why: 'one touch is enough', made: { project: stones(STONES(LIE, GLOW).replace('length === 3', 'length === 1')) }, misses: ['two', 'again'] },
    { why: 'the stones stay yellow in the next round', made: { project: stones(STONES(LIE, GLOW).replace('for (const s of stones) s.on = false;', '')) }, misses: ['again'] }] }),
  'a5-card': () => ({ right: { block: { project: cards() } }, wrong: [...nothing('a5-card'),
    { why: 'it does not breathe', made: { project: but(cards(), p => { p.blocks.card!.graph.wires = p.blocks.card!.graph.wires.filter(w => w.from[0] !== 'size'); p.blocks.card!.graph.nodes.t!.in = { Size: { value: 280 } }; }) }, misses: ['breathes'] },
    { why: 'the titles are tiny', made: { project: but(cards(), p => { p.blocks.card!.graph.nodes.size!.in = { 'Out Min': { value: 30 }, 'Out Max': { value: 40 } }; }) }, misses: ['large', 'breathes'] },
    { why: 'both say the same', made: { project: but(cards(), p => { p.root.nodes.fire!.in = structuredClone(p.root.nodes.sea!.in!); }) }, misses: ['fire', 'red', 'large', 'breathes'] },
    { why: 'two pictures without a node of my own', made: { project: (() => { const m = new Make('Cards').screen('Left').screen('Right'); for (const [id, text, c] of [['left', 'Sea', BLUE], ['right', 'Fire', RED]] as const) { poster(m, `${id}x`, text, { size: 280, ground: c }).add(`${id}w`, 'lfo', { Speed: 0.25 }).add(`${id}s`, 'map-range', { 'Out Min': 260, 'Out Max': 320 }).wire(`${id}w.Wave > ${id}s.Input; ${id}s.Output > ${id}xt.Size; ${id}xr.Picture > ${id}.Picture`); } return m.project; })() }, misses: ['node', 'twice'] }] }),
};
