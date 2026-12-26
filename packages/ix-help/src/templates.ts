// Whole pictures to begin with, for the start page. A lesson is as small as it can be; these are meant to look good, and to make one want to change them.
// Each moves at once and needs no screen: its last node shows it. All that moves goes round, so nothing ever jumps.
import type { Edit, GraphNode, Id } from '@artlux/ix-contracts';
import { clock, to, wave, with_, words } from './draw.ts';
import { graph, is, node, rgb } from './make.ts';
import type { Drawing } from './make.ts';

export interface Template { name: string; about: string; edits: Edit[]; /** The node with the finished picture. */ shows: Id; /** Its window, as parts of the canvas: where no node is. */ spot: { x: number; y: number; w: number } }
/** Placed as the help is. They are edits, for they go into a piece that is open. */
function template(name: string, about: string, shows: Id, spot: Template['spot'], d: Drawing): Template {
  // Placed when it is chosen, not when the app starts.
  const g = graph(d); let edits: Edit[] | undefined;
  return { name, about, shows, spot, get edits() { return edits ??= [...Object.entries(g.nodes).map(([id, n]): Edit => ({ do: 'addNode', graph: 'root', id, node: n as GraphNode })), ...g.wires.map((w): Edit => ({ do: 'connect', graph: 'root', from: w.from, to: w.to }))]; } };
}

export const TEMPLATES: Template[] = [
  template('3D scene', 'A field of towers, and a wave that goes through it', 'renderer', { x: 0.02, y: 0.62, w: 0.3 }, {
    columns: [
      { grid: with_('grid-spread', { Columns: 15, Rows: 15, Width: 1500, Height: 1500 }) },
      { across: with_('add', {}, 'Diagonal') },
      { later: with_('map-range', { 'In Min': -1500, 'In Max': 1500, 'Out Min': 0, 'Out Max': 1.5 }, 'Later'), slow: wave(0.02, 'Around') },
      { wave: wave(0.12, 'Wave') },
      { high: to('High', 40, 460), colours: node('value-to-colour', { Colours: 3, 'Colour 1': rgb('10205c'), 'Colour 2': rgb('c22f6e'), 'Colour 3': rgb('ffb43c') }) },
      { half: with_('multiply', { B: 0.5 }, 'Half'), metal: with_('pbr-material', { Metalness: 0.35, Roughness: 0.3 }) },
      { place: node('transform-3d') },
      { towers: with_('box', { 'Size X': 74, 'Size Z': 74, Round: 10 }), dark: with_('pbr-material', { Colour: rgb('0c1024'), Roughness: 0.6 }, 'Dark') },
      { ground: with_('plane', { Width: 6000, Height: 6000 }), sun: with_('directional-light', { X: 900, Y: 1100, Z: 300, Colour: rgb('ffe2bd'), Intensity: 2.6 }), sky: with_('ambient-light', { Sky: rgb('7f95ff'), Ground: rgb('2a1838'), Intensity: 0.8 }), mist: with_('fog', { Colour: rgb('070a1a'), Near: 1300, Far: 3400 }), camera: with_('orbit-camera', { Pitch: 0.085, Distance: 1750, 'Target Y': 120, Angle: 42 }), look: with_('effects', { Bloom: 0.25, 'Bloom From': 0.85, Vignette: 0.4 }) },
      { renderer: node('renderer-3d', { Size: 'As the screen' }, is({ Background: rgb('070a1a') })) },
    ],
    wires: `grid.X > across.A; grid.Y > across.B; across.Result > later.Input; later.Output > wave.Shift; wave.Wave > high.Input; wave.Wave > colours.Value; colours.Colour > metal.Colour; high.Output > half.A; half.Result > place.Translate Y;
      grid.X > place.Translate X; grid.Y > place.Translate Z; place.Transform > towers.Transform; high.Output > towers.Size Y; metal.Material > towers.Material; dark.Material > ground.Material; slow.Phase > camera.Yaw;
      towers.Entity > renderer.Scene; ground.Entity > renderer.Scene; sun.Entity > renderer.Scene; sky.Entity > renderer.Scene; mist.Entity > renderer.Scene; camera.Camera > renderer.Camera; look.Effects > renderer.Effects` }),
  template('2D poster', 'A sun, rings that turn, and large words', 'renderer', { x: 0.81, y: 0.04, w: 0.17 }, {
    columns: [
      { slow: wave(0.03, 'Around'), radii: with_('linear-spread', { Centre: 285, Width: 230, Count: 9 }, 'Radii'), turns: with_('linear-spread', { Centre: 0, Width: 1.4, Count: 9 }, 'Turns'), breath: wave(0.1, 'Breath') },
      { from: with_('add', {}, 'From'), thick: with_('add', { B: 11 }, 'Outer'), big: to('Big', 128, 142), warm: node('value-to-colour', { Colours: 3, 'Colour 1': rgb('ffd873'), 'Colour 2': rgb('ff7a59'), 'Colour 3': rgb('f4d9ff') }), ranks: with_('linear-spread', { Centre: 0.5, Width: 1, Count: 9 }, 'Ranks') },
      { end: with_('add', { B: 0.62 }, 'To'), ink: node('fill-paint'), light: with_('gradient-paint', { From: rgb('fff3c4'), To: rgb('ff8a3d'), Angle: 90 }, 'SunLight'), night: with_('gradient-paint', { From: rgb('1a1440'), To: rgb('c8385a'), Angle: 90 }, 'Night') },
      { sky: with_('rectangle', { Width: 720, Height: 1010 }, 'Sky'), rings: with_('arc', { At: { x: 0, y: -90 } }, 'Rings'), sun: with_('circle', { At: { x: 0, y: -90 } }, 'Sun'), title: words('SLOW SUN', 84, { At: { x: 0, y: 352 } }), small: node('text-2d', undefined, is({ Text: 'one evening, every evening', Size: 22, At: { x: 0, y: 425 } })) },
      { renderer: node('renderer-2d', { Width: 1080, Height: 1528 }) },
    ],
    wires: `slow.Phase > from.A; turns.Values > from.B; from.Result > end.A; radii.Values > thick.A; ranks.Values > warm.Value; warm.Colour > ink.Colour; breath.Wave > big.Input; big.Output > sun.Radius; light.Paint > sun.Paint; night.Paint > sky.Paint;
      radii.Values > rings.Inside; thick.Result > rings.Radius; from.Result > rings.From; end.Result > rings.To; ink.Paint > rings.Paint;
      sky.Layer > renderer.Layers; rings.Layer > renderer.Layers; sun.Layer > renderer.Layers; title.Layer > renderer.Layers; small.Layer > renderer.Layers` }),
  template('Shader chain', 'Smoke, pushed, mirrored and lit: a window of coloured glass', 'glow', { x: 0.5, y: 0.04, w: 0.34 }, {
    columns: [
      { clock: clock(), slow: wave(0.02, 'Around') },
      { smoke: with_('noise-fx', { Scale: 2.5, Detail: 4 }, 'Smoke'), stripes: with_('stripes-fx', { Count: 7, Angle: 35, Soft: 0.7 }) },
      { push: with_('displace-fx', { X: 320, Y: 220 }) },
      { mirror: with_('kaleidoscope-fx', { Slices: 10, Zoom: 1.2 }), plasma: with_('plasma-fx', { Scale: 2, 'Colour A': rgb('1430a8'), 'Colour B': rgb('e02470'), 'Colour C': rgb('ffc24a') }) },
      { blend: node('blend-fx', undefined, is({ Mode: 'Multiply', Fader: 1 })) },
      { glow: with_('glow-fx', { Strength: 0.45, From: 0.45, Amount: 0.9 }) },
    ],
    wires: 'clock.Time > smoke.Time; clock.Time > plasma.Time; slow.Phase > stripes.Phase; slow.Phase > mirror.Turn; stripes.Picture > push.Picture; smoke.Picture > push.Map; push.Picture > mirror.Picture; mirror.Picture > blend.Picture; plasma.Picture > blend.Picture 2; blend.Picture > glow.Picture' }),
];
