// Living pattern and Light mood: what fills a room when nothing else happens.
import type { Value } from '@artlux/ix-contracts';
import { block, colour, comes, gives, MORE, n, number, part, rgb, to, uses } from './make.ts';
import { ACCENT, wait, waits } from './patches.ts';
import { over, sheet, wall } from './tell.ts';

const layer = gives('Layer', 'layer', 'To be drawn.'), five = [1, 2, 3, 4, 5];

// ── Living pattern ──────────────────────────────────────────────────
const chosen = part('if-chosen', 'If it is chosen', [comes('Picture', 'picture', 'A pattern.'), number('This', 1, 1, 20, 'Its number.'), number('Chosen', 1, 1, 20, 'The number that is chosen.')], [layer], {
  notes: ['Route sends the picture to Left only near its number. What goes to Right is wired to nothing, so it is never computed.'],
  columns: [{ apart: n('subtract', {}, { name: 'How far' }) }, { size: n('absolute') }, { gate: n('switch') }, { show: n('draw-picture', { Height: 1000 }) }],
  wires: 'in.Chosen > apart.A; in.This > apart.B; apart.Result > size.Input; in.Picture > gate.In; size.Output > gate.Which; gate.Left > show.Picture; show.Layer > out.Layer' });
const time = number('Time', 0, -100000, 100000, 'The time that moves it.'), fine = number('Fine', 1, 0, 100, 'How fine it is: 2 is twice as fine.'), pick = number('Chosen', 1, 1, 20, 'The number that is chosen.');
const light = colour('Colour', ACCENT, 'The bright colour. The light on water is always white.'), deep = colour('Colour 2', '14324f', 'The deep colour.');
/** One shader. `scale`: how fine it is at 1. */
const pattern = (k: number, id: string, name: string, word: string, scale: number, [a, b]: [deep: string, bright: string | null], more: Record<string, Value> = {}, clock = 'Time', size = 'Scale') => part(`pattern-${id}`, name, [time, fine, light, deep, pick], [layer], {
  columns: [{ scale: n('multiply', { B: scale }, { name: 'Scale' }) }, { shader: n(word, more) }, { pick: uses(chosen, { This: k }) }],
  wires: `in.Time > shader.${clock}; in.Fine > scale.A; scale.Result > shader.${size}; in.Colour 2 > shader.${a}; ${b ? `in.Colour > shader.${b}; ` : ''}shader.Picture > pick.Picture; in.Chosen > pick.Chosen; pick.Layer > out.Layer` });
const patterns = [
  pattern(1, 'clouds', 'Clouds that move', 'noise-fx', 1.8, ['Colour A', 'Colour B'], { Detail: 4 }),
  pattern(2, 'cells', 'Cells that push', 'cells-fx', 5, ['Colour A', 'Colour B'], { Edge: 0.14 }),
  pattern(3, 'water', 'Light on water', 'water-fx', 3.5, ['Colour', null]),
  pattern(4, 'flow', 'Colours that flow', 'plasma-fx', 2.2, ['Colour A', 'Colour B'], { 'Colour C': rgb('f6f1e7') }),
  pattern(5, 'stripes', 'Soft stripes', 'stripes-fx', 5, ['Colour A', 'Colour B'], { Soft: 1, Angle: 65 }, 'Phase', 'Count'),
];
const all = part('five-patterns', 'Five patterns', [time, number('Size', 1, 0.1, 10, 'How large it is: 2 is twice as large.'), light, deep, pick], [layer], {
  columns: [{ fine: n('divide', { A: 1 }, { name: 'Fine' }) }, Object.fromEntries(five.map(k => [`p${k}`, uses(patterns[k - 1]!)])), { all: n('group-2d') }],
  wires: `in.Size > fine.B; ${five.map(k => `in.Time > p${k}.Time; fine.Result > p${k}.Fine; in.Colour > p${k}.Colour; in.Colour 2 > p${k}.Colour 2; in.Chosen > p${k}.Chosen; p${k}.Layer > all.Layers`).join('; ')}; all.Layer > out.Layer` });
const clock = part('slow-clock', 'Slow clock', [number('Speed', 0.5, 0, 10, '1 is a second in each second.')], [gives('Time', 'number', 'A time that goes forth and back, for a shader.')], {
  notes: ['It goes forth for some minutes, then softly back. So it never jumps and never gets too large, however long it runs.'],
  columns: [{ slow: n('multiply', { B: 0.002 }, { name: 'Waves in a second' }) }, { wave: n('lfo') }, { time: to('Time', 0, 160) }], wires: 'in.Speed > slow.A; slow.Result > wave.Speed; wave.Wave > time.Input; time.Output > out.Time' });
const mirror = part('mirror', 'Mirror', [comes('Picture', 'picture', 'Any picture.'), number('Slices', 0, 0, 64, 'So many slices are mirrored round the middle. 0: none.')], [layer], {
  columns: [{ on: n('threshold', { Limit: 0.5 }, { name: 'Is it wanted?' }), turn: n('lfo', { Speed: 0.004 }, { name: 'Turn' }) }, { gate: n('switch') }, { plain: n('draw-picture', { Height: 1000 }, { name: 'As it is' }), slices: n('kaleidoscope-fx') }, { round: n('draw-picture', { Height: 1000 }, { name: 'Mirrored' }) }, { both: n('group-2d') }],
  wires: 'in.Slices > on.Value; in.Picture > gate.In; on.Above > gate.Which; gate.Left > plain.Picture; gate.Right > slices.Picture; in.Slices > slices.Slices; turn.Phase > slices.Turn; slices.Picture > round.Picture; plain.Layer > both.Layers; round.Layer > both.Layers; both.Layer > out.Layer' });
const living = part('pattern', 'Living pattern',
  [number('Pattern', 1, 1, 5, '1: clouds. 2: cells. 3: light on water. 4: colours that flow. 5: soft stripes.'), light, deep, number('Speed', 0.5, 0, 10, 'How fast it moves. 0: it stands still.'), number('Size', 1, 0.1, 10, 'How large it is: 2 is twice as large.'),
    number('Mirror', 0, 0, 64, 'So many slices are mirrored round the middle. 0: none. 6 is a flower.', MORE), number('Seconds', 0, 0, 3600, 'It is finished after so long. 0: it stays.', { ...MORE, unit: 's' })], [wall, over], {
    columns: [{ clock: uses(clock), wait: uses(wait) }, { all: uses(all) }, { first: n('renderer-2d', { Transparent: false }, { name: 'Pattern', set: { Size: 'As the screen' } }) }, { mirror: uses(mirror) }, { sheet: sheet() }],
    wires: `in.Speed > clock.Speed; clock.Time > all.Time; in.Size > all.Size; in.Colour > all.Colour; in.Colour 2 > all.Colour 2; in.Pattern > all.Chosen; all.Layer > first.Layers; first.Picture > mirror.Picture; in.Mirror > mirror.Slices; mirror.Layer > sheet.Layers; sheet.Picture > out.Wall; ${waits('in.Seconds', 'wait')}; wait.finished > wait.Again; wait.finished > out.finished` });

// ── Light mood ──────────────────────────────────────────────────────
const LIGHTS = 24;
const glow = part('light-mood', 'Light mood',
  [number('Hue', 0.09, 0, 1, 'The colour: 0 is red, 0.08 orange, 0.33 green, 0.67 blue, and 1 is red again.'), number('Hue 2', 0.03, 0, 1, 'The other colour. The light goes slowly from one to the other, through all that lie between: 0.03 and 0.09 are near each other.'), number('Bright', 0.8, 0, 1, 'How bright it gets. 0 is dark.'), number('Speed', 0.12, 0, 5, 'How often it breathes in a second.'), number('Waves', 1, 0, 20, 'So many waves run along the strip. 0: all lights breathe together.'),
    number('Least', 0.25, 0, 1, 'How much of the light stays when it breathes out.', MORE), number('Strong', 0.9, 0, 1, 'How strong the colour is. 0 is white.', MORE), number('Seconds', 0, 0, 3600, 'It is finished after so long. 0: it stays.', { ...MORE, unit: 's' })],
  [gives('Light', 'colour', 'For the Colour of a LEDStrip: a list that is stretched along it.'), over], {
    notes: [`Shift is a list of ${LIGHTS}: each light is a little later than the one before. That makes the wave.`],
    columns: [{ later: n('linear-spread', { Centre: 0, Count: LIGHTS }, { name: 'Later' }), full: n('multiply', { B: 0.5 }, { name: 'Full light' }), drift: n('lfo', { Speed: 0.02 }, { name: 'From one to the other' }), wait: uses(wait) }, { breath: n('lfo', {}, { name: 'Breath' }), least: n('multiply', {}, { name: 'Least light' }) }, { bright: to('Lightness', 0, 1), hue: to('Hue', 0, 1) }, { light: n('from-hsl') }],
    wires: `in.Waves > later.Width; later.Values > breath.Shift; in.Speed > breath.Speed; in.Bright > full.A; full.Result > least.A; in.Least > least.B; breath.Wave > bright.Input; least.Result > bright.Out Min; full.Result > bright.Out Max; drift.Wave > hue.Input; in.Hue > hue.Out Min; in.Hue 2 > hue.Out Max; hue.Output > light.Hue; in.Strong > light.Saturation; bright.Output > light.Lightness; light.Colour > out.Light; ${waits('in.Seconds', 'wait')}; wait.finished > wait.Again; wait.finished > out.finished` });

export const MOOD = [
  block(living, { about: 'A picture that moves by itself and never repeats soon: clouds, cells, water, colours or stripes.', tags: ['shader', 'background', 'ambient', 'screensaver', 'calm', 'kaleidoscope', 'texture'], shelf: 'Mood' }),
  block(glow, { about: 'Light strips that breathe slowly from one colour to another.', tags: ['led', 'strip', 'lamp', 'breathe', 'ambient', 'colour', 'wave'], shelf: 'Mood', needs: ['light'] }),
];
