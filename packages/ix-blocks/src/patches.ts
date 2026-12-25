// The small patches: each does one thing, and all blocks stand on them. Five of them (and the clock) are on the shelf Patches too.
import { block, colour, comes, gives, MORE, n, number, part, rgb, to, uses, words, yes } from './make.ts';
import type { Pin } from '@artlux/ix-contracts';

/** What every block says the same way. */
export const ACCENT = 'ffb15c', GROUND = '0c111b', INK = rgb('f6f1e7');
export const wide: Pin = number('Wide', 1778, 300, 6000, 'How wide the picture is when it is 1000 high. Wire the Width of the Renderer that draws this here, and it fits every screen, an upright one too.', MORE);
export const accent = (more = {}): Pin => colour('Colour', ACCENT, 'The colour of all that shines.', more);
export const ground: Pin = colour('Ground', GROUND, 'The dark colour behind everything.', MORE);
/** The same input, but on the node. */
const plain = ({ more: _, ...p }: Pin): Pin => p;
const layer = (about: string): Pin => gives('Layer', 'layer', about);

// ── time ────────────────────────────────────────────────────────────
export const wait = part('wait-then-go', 'Wait, then go',
  [number('Seconds', 8, 0, 3600, 'After this time it says finished.'), yes('By itself', true, 'Off: it only counts, and never says finished.'), comes('Again', 'event', 'Counts from 0 again.'), yes('Runs', true, 'Off: the clock stands still.')],
  [gives('Since', 'number', 'Seconds since it began.'), gives('finished', 'event', 'The time is over.')], {
    notes: ['Threshold only speaks when it goes from below to above. FrameDelay is 0 in the first image, so there is always a below.'],
    columns: [{ watch: n('stopwatch'), limit: n('map-range', { 'Out Min': 100000 }, { name: 'Limit' }) }, { late: n('framedelay') }, { over: n('threshold') }],
    wires: 'in.Again > watch.Reset; in.Runs > watch.Speed; in.By itself > limit.Input; in.Seconds > limit.Out Max; watch.Time > late.Input; watch.Time > out.Since; late.Output > over.Value; limit.Output > over.Limit; over.Goes Above > out.finished' });
/** On every block that waits for a person: the next visitor must not find half of what the last one did. */
export const patience = number('Wait', 60, 0, 3600, 'When nobody does anything for so long, it is finished. 0: it waits for ever.', { ...MORE, unit: 's' });
/** 0 seconds is also off, so *By itself* takes the same number. */
export const waits = (from: string, node: string) => `${from} > ${node}.Seconds; ${from} > ${node}.By itself`;
export const nobodyTurns = part('nobody-turns', 'Nobody turns it',
  [number('Turn', 0, -1000, 1000, 'What a hand turns: 1 is once round.'), number('Wait', 60, 0, 3600, 'So many seconds without a hand. 0: for ever.')], [gives('finished', 'event', 'Nobody has turned it for so long.')], {
    notes: ['It compares the value with where it was a moment ago. A puck that lies there trembles a little: that is no hand.', 'The clock stands at 0 as long as somebody turns.'],
    columns: [{ slow: n('damper', { Time: 1 }, { name: 'A moment ago' }) }, { away: n('subtract', {}, { name: 'How far' }) }, { far: n('absolute') }, { moves: n('threshold', { Limit: 0.02 }, { name: 'Is it turned?' }) }, { rests: to('It rests', 1, 0) }, { wait: uses(wait) }],
    wires: `in.Turn > slow.Input; in.Turn > away.A; slow.Output > away.B; away.Result > far.Input; far.Output > moves.Value; moves.Above > rests.Input; rests.Output > wait.Runs; moves.Goes Above > wait.Again; ${waits('in.Wait', 'wait')}; wait.finished > wait.Again; wait.finished > out.finished` });
/** 30 seconds is better than a film that never ends, or that is over at once. */
export const filmLength = part('film-length', 'How long',
  [comes('Film', 'content', 'The film.'), number('Seconds', 0, 0, 3600, 'So long, whatever the film says. 0: as long as the film is.')], [gives('Seconds', 'number', 'How long it plays.')], {
    notes: ['A Map is used as a choice: at 0 it gives Out Min, above 0 it gives Out Max.', 'The length of a film may not be known. Then it is 30 seconds.'],
    columns: [{ info: n('film-info') }, { own: n('map-range', { 'In Max': 0.001, 'Out Min': 30 }, { name: 'Of the film' }) }, { pick: n('map-range', { 'In Max': 0.001 }, { name: 'Yours first' }) }],
    wires: 'in.Film > info.Film; info.Length > own.Input; info.Length > own.Out Max; in.Seconds > pick.Input; own.Output > pick.Out Min; in.Seconds > pick.Out Max; pick.Output > out.Seconds' });
export const comesAndGoes = part('comes-and-goes', 'Comes and goes',
  [number('Since', 0, 0, 100000, 'The time now, in seconds.'), number('Seconds', 5, 0, 3600, 'At this time it is gone.'), number('Fade', 1, 0.05, 10, 'So many seconds to come, and to go.')],
  [gives('Amount', 'number', 'From 0 (gone) to 1 (there).')], {
    columns: [{ begin: n('subtract', {}, { name: 'Goes from' }) }, { up: to('Comes', 0, 1), down: to('Goes', 1, 0) }, { both: n('multiply', {}, { name: 'Both' }) }],
    wires: 'in.Since > up.Input; in.Fade > up.In Max; in.Since > down.Input; in.Seconds > down.In Max; in.Seconds > begin.A; in.Fade > begin.B; begin.Result > down.In Min; up.Output > both.A; down.Output > both.B; both.Result > out.Amount' });
export const appears = part('appears', 'Appears', [number('After', 0.6, 0, 60, 'It begins after so many seconds.')], [gives('Amount', 'number', 'From 0 to 1 in half a second.')], {
  columns: [{ watch: n('stopwatch'), end: n('add', { B: 0.5 }, { name: 'There at' }) }, { amount: to('Amount', 0, 1) }],
  wires: 'watch.Time > amount.Input; in.After > end.A; in.After > amount.In Min; end.Result > amount.In Max; amount.Output > out.Amount' });
/** For the third of two slides: it is over before anybody sees it. */
export const notUsed = part('not-used', 'Not used',
  [number('Number', 1, 1, 20, 'Which one this is.'), number('Count', 4, 1, 20, 'How many there are.')], [gives('finished', 'event', 'This one is too many: go on at once.')], {
    columns: [{ more: n('subtract', {}, { name: 'Too many' }) }, { late: n('framedelay') }, { over: n('threshold') }],
    wires: 'in.Number > more.A; in.Count > more.B; more.Result > late.Input; late.Output > over.Value; over.Goes Above > out.finished' });

// ── numbers ─────────────────────────────────────────────────────────
export const softFollow = part('soft-follow', 'Soft follow',
  [number('Value', 0, -100000, 100000, 'What it follows.'), number('Time', 0.4, 0, 20, 'So many seconds behind.')], [gives('Value', 'number', 'The same, without a jump.')], {
    notes: ['One Damper starts with a jerk. Two in a row start and stop softly.'],
    columns: [{ first: n('damper') }, { second: n('damper') }],
    wires: 'in.Value > first.Input; in.Time > first.Time; first.Output > second.Input; in.Time > second.Time; second.Output > out.Value' });
export const numbers = part('numbers', 'One, two, three',
  [number('Count', 4, 0, 100, 'How many.')], [gives('List', 'number', 'A list: 1, 2, 3 and so on.')], {
    columns: [{ more: n('add', { B: 1 }) }, { half: n('multiply', { B: 0.5 }, { name: 'Centre' }) }, { list: n('linear-spread') }],
    wires: 'in.Count > more.A; more.Result > half.A; half.Result > list.Centre; in.Count > list.Width; in.Count > list.Count; list.Values > out.List' });
export const same = part('same-number', 'The same number',
  [number('A', 0, 0, 100, 'A number, or a list of them.'), number('B', 0, 0, 100, 'What it is compared with.')], [gives('Same', 'number', '1 where they are the same, else 0.')], {
    columns: [{ apart: n('subtract', {}, { name: 'How far' }) }, { size: n('absolute') }, { same: to('Same', 1, 0, { 'In Max': 0.5 }) }],
    wires: 'in.A > apart.A; in.B > apart.B; apart.Result > size.Input; size.Output > same.Input; same.Output > out.Same' });

// ── drawing ─────────────────────────────────────────────────────────
export const fit = part('fit', 'Fit the screen', [plain(wide)],
  [gives('Scale', 'number', 'Letters are this much smaller on a narrow screen.'), gives('Break', 'number', 'Where a line of words must end.'), gives('Wide', 'number', 'The same number again, for all that must know it: so only one wire goes back.')], {
    columns: [{ scale: to('Scale', 0.62, 1, { 'In Min': 563, 'In Max': 1250 }), line: to('Break', 480, 1240, { 'In Min': 563, 'In Max': 1480 }) }],
    wires: 'in.Wide > scale.Input; in.Wide > line.Input; scale.Output > out.Scale; line.Output > out.Break; in.Wide > out.Wide' });
export const fades = part('text-that-fades', 'Text that fades',
  [words('Text', 'Some words', 'What it says.'), number('Size', 60, 4, 400, 'How high a capital is. The picture is 1000 high.'), number('Place', 0, -500, 500, 'How far below the middle.'), number('After', 0.3, 0, 60, 'It comes after so many seconds.'), number('Show', 1, 0, 1, '0: not there. 1: there.'),
    colour('Colour', 'f6f1e7', 'The colour of the letters.', MORE), wide],
  [layer('The words, to be drawn.')], {
    notes: ['Rest goes from 1 to 0 while the words come. Power 3 makes it stop softly. The same number lifts the words and lights them.'],
    columns: [{ watch: n('stopwatch'), end: n('add', { B: 1.1 }, { name: 'There at' }) }, { rest: to('Rest', 1, 0) }, { soft: n('power', { B: 3 }) }, { low: n('multiply', { B: 34 }, { name: 'Below' }), light: to('Light', 0, 1, { 'In Min': 1, 'In Max': 0 }) }, { y: n('add', {}, { name: 'Height' }), fit: uses(fit), ink: n('fill-paint') }, { at: n('point-join'), size: n('multiply', {}, { name: 'Size' }) }, { text: n('text-2d') }],
    wires: `in.After > end.A; watch.Time > rest.Input; in.After > rest.In Min; end.Result > rest.In Max; rest.Output > soft.A; soft.Result > low.A; soft.Result > light.Input; in.Show > light.Out Max; in.Place > y.A; low.Result > y.B; y.Result > at.Y; in.Wide > fit.Wide;
      in.Size > size.A; fit.Scale > size.B; in.Colour > ink.Colour; light.Output > ink.Opacity; at.Point > text.At; in.Text > text.Text; size.Result > text.Size; fit.Break > text.Break; ink.Paint > text.Paint; text.Layer > out.Layer` });
export const card = part('card', 'Card',
  [words('Text', 'A card', 'What stands on it. A list makes many cards.'), comes('At', 'point', 'Where its middle is. A list makes many cards.'), number('Fill', 0, 0, 1, '0: only its edge. 1: full of colour.'), accent(), number('Opacity', 1, 0, 1, '0: not there.'),
    number('Width', 600, 20, 4000, 'How wide it is.', MORE), number('Height', 120, 20, 1000, 'How high it is.', MORE), number('Size', 30, 4, 200, 'How high a capital is.', MORE), number('Round', 28, 0, 500, 'How round its corners are.', MORE)],
  [layer('The card, to be drawn.')], {
    notes: ['The words turn dark when the card is full, so they can always be read.'],
    columns: [{ full: to('Full', 0.1, 1), dark: to('Lightness', 0.94, 0.09, { 'In Min': 0.55, 'In Max': 0.75 }) }, { inside: n('fill-paint'), edge: n('stroke', { Width: 2.5, Opacity: 0.8 }), tint: n('from-hsl', { Hue: 0.11, Saturation: 0.35 }) }, { ink: n('fill-paint'), line: n('multiply', { B: 0.88 }, { name: 'Break' }) }, { plate: n('rectangle'), text: n('text-2d') }, { both: n('group-2d') }],
    wires: `in.Fill > full.Input; in.Fill > dark.Input; full.Output > inside.Opacity; in.Colour > inside.Colour; in.Colour > edge.Colour; dark.Output > tint.Lightness; tint.Colour > ink.Colour; in.Width > line.A; in.At > plate.At; in.Width > plate.Width; in.Height > plate.Height; in.Round > plate.Round;
      inside.Paint > plate.Paint; edge.Paint > plate.Paint; in.At > text.At; in.Text > text.Text; in.Size > text.Size; line.Result > text.Break; ink.Paint > text.Paint; plate.Layer > both.Layers; text.Layer > both.Layers; in.Opacity > both.Opacity; both.Layer > out.Layer` });
export const ring = part('ring-of-things', 'Ring of things',
  [number('Count', 60, 0, 400, 'How many.'), number('Radius', 420, 0, 3000, 'From the middle to each of them.'), number('Size', 8, 0, 200, 'How large the largest gets.'), accent(), number('Waves', 3, 0, 20, 'How many waves run round.'), number('Speed', 0.12, 0, 5, 'Waves in a second.', MORE)],
  [layer('The ring, to be drawn.')], {
    notes: ['Shift is a list: each dot is a little later than the one before. That makes the wave.'],
    columns: [{ shifts: n('linear-spread', { Centre: 0 }, { name: 'Later' }), turn: n('lfo', { Speed: 0.006 }, { name: 'Turn' }) }, { wave: n('lfo', {}, { name: 'Wave' }) }, { size: to('Radius', 0, 1), least: to('Light', 0.12, 0.95), places: n('circular-spread') }, { ink: n('fill-paint') }, { dots: n('circle') }],
    wires: `in.Count > shifts.Count; in.Waves > shifts.Width; shifts.Values > wave.Shift; in.Speed > wave.Speed; turn.Phase > places.Phase; in.Count > places.Count; in.Radius > places.Radius; wave.Wave > size.Input; in.Size > size.Out Max; wave.Wave > least.Input;
      least.Output > ink.Opacity; in.Colour > ink.Colour; places.Points > dots.At; size.Output > dots.Radius; ink.Paint > dots.Paint; dots.Layer > out.Layer` });
/** So far: the ones that are done shine. */
export const steps = part('dots-that-count', 'Dots that count',
  [number('Count', 3, 0, 20, 'How many there are.'), number('Now', 1, 0, 20, 'Which one is now.'), accent(), number('Place', 445, -500, 500, 'How far below the middle.')], [layer('The dots, to be drawn.')], {
    columns: [{ row: n('multiply', { B: 38 }, { name: 'Width' }), list: uses(numbers) }, { x: n('linear-spread'), left: n('subtract', {}, { name: 'Behind' }) }, { light: to('Light', 0.22, 1, { 'In Min': -1, 'In Max': 0 }) }, { at: n('point-join'), ink: n('fill-paint') }, { dots: n('circle', { Radius: 7 }) }],
    wires: 'in.Count > row.A; in.Count > list.Count; row.Result > x.Width; in.Count > x.Count; in.Now > left.A; list.List > left.B; left.Result > light.Input; light.Output > ink.Opacity; in.Colour > ink.Colour; x.Values > at.X; in.Place > at.Y; at.Point > dots.At; ink.Paint > dots.Paint; dots.Layer > out.Layer' });
/** At the foot of a picture. */
export const titles = part('title-and-words', 'Title and words',
  [words('Title', 'A title', 'The large line.'), words('Words', '', 'Smaller, below it.'), number('Show', 1, 0, 1, '0: not there. 1: there.'), accent(), ground, wide], [layer('Both, to be drawn.')], {
    notes: ['The soft dark band lies behind the words, so they can be read on any picture.'],
    columns: [{ dark: n('fill-paint') }, { soft: n('soft', { Blur: 150 }), line: n('fill-paint') }, { band: n('rectangle', { At: { x: 0, y: 470 }, Width: 6000, Height: 360 }, { name: 'Band' }), mark: n('rectangle', { At: { x: 0, y: 222 }, Width: 72, Height: 5 }, { name: 'Mark' }), title: uses(fades, { Size: 50, Place: 306, After: 0.6 }), small: uses(fades, { Size: 29, Place: 398, After: 0.9 }) }, { all: n('group-2d') }],
    wires: `in.Ground > dark.Colour; in.Show > dark.Opacity; dark.Paint > soft.Paint; in.Colour > line.Colour; in.Show > line.Opacity; soft.Paint > band.Paint; line.Paint > mark.Paint; in.Title > title.Text; in.Show > title.Show; in.Wide > title.Wide; in.Words > small.Text; in.Show > small.Show; in.Wide > small.Wide;
      band.Layer > all.Layers; mark.Layer > all.Layers; title.Layer > all.Layers; small.Layer > all.Layers; all.Layer > out.Layer` });

// ── what lies behind ────────────────────────────────────────────────
export const clouds = part('clouds', 'Clouds', [accent(), plain(ground)], [gives('Picture', 'picture', 'Slow clouds of light.')], {
  notes: ['The clouds go slowly forth and back. So they never jump, however long they run.', 'Hue turns the colour to the other side of the circle: warm words stand on cold clouds.'],
  columns: [{ slow: n('lfo', { Speed: 0.004 }, { name: 'Forth and back' }) }, { time: to('Time', 0, 9) }, { clouds: n('noise-fx', { Scale: 1.3, Detail: 3 }, { set: { Width: 960, Height: 540 } }) }, { deep: n('colour-fx', { Hue: 0.52, Saturation: 0.7, Brightness: -0.14 }) }],
  wires: 'slow.Wave > time.Input; time.Output > clouds.Time; in.Ground > clouds.Colour A; in.Colour > clouds.Colour B; clouds.Picture > deep.Picture; deep.Picture > out.Picture' });
export const zoom = part('slow-zoom', 'Slow zoom', [plain(wide)], [gives('Height', 'number', 'Fills the whole screen, and breathes.'), gives('Behind', 'number', 'Much larger, for what lies behind it.')], {
  columns: [{ wave: n('lfo', { Speed: 0.012 }) }, { grow: to('Grow', 1, 1.08), fill: to('Fill the screen', 1000, 5624, { 'In Min': 1778, 'In Max': 10000 }) }, { height: n('multiply', {}, { name: 'Height' }) }, { behind: n('multiply', { B: 3.2 }, { name: 'Behind' }) }],
  wires: 'wave.Wave > grow.Input; in.Wide > fill.Input; fill.Output > height.A; grow.Output > height.B; height.Result > out.Height; height.Result > behind.A; behind.Result > out.Behind' });
export const backdrop = part('backdrop', 'Backdrop',
  [comes('Picture', 'picture', 'Any picture. While there is none, there are clouds.'), number('Shade', 0.4, 0, 1, 'How dark it gets, so that words can be read on it.'), accent(), plain(ground), wide], [layer('It fills the whole picture.')], {
    notes: ['Cons counts what arrives: 0 or 1. So this patch knows if there is a picture.', 'A picture of another shape leaves room at its sides: there one sees itself, large and soft.'],
    columns: [{ there: n('cons', {}, { name: 'Is it there?' }), zoom: uses(zoom) }, { none: to('Not there', 1, 0), clouds: uses(clouds), blur: n('blur-fx', { Strength: 1 }) }, { sky: n('draw-picture', {}, { name: 'Clouds' }), behind: n('draw-picture', { Opacity: 0.4 }, { name: 'Behind' }), sharp: n('draw-picture', {}, { name: 'Picture' }), dark: n('fill-paint') }, { shade: n('rectangle', { Width: 6000, Height: 1000 }, { name: 'Shade' }) }, { all: n('group-2d') }],
    wires: `in.Picture > there.Input; there.Count > none.Input; in.Wide > zoom.Wide; none.Output > sky.Enabled; in.Colour > clouds.Colour; in.Ground > clouds.Ground; clouds.Picture > sky.Picture; zoom.Height > sky.Height; in.Picture > blur.Picture; blur.Picture > behind.Picture; zoom.Behind > behind.Height;
      in.Picture > sharp.Picture; zoom.Height > sharp.Height; in.Ground > dark.Colour; in.Shade > dark.Opacity; dark.Paint > shade.Paint; sky.Layer > all.Layers; behind.Layer > all.Layers; sharp.Layer > all.Layers; shade.Layer > all.Layers; all.Layer > out.Layer` });

// ── space ───────────────────────────────────────────────────────────
export const lookAround = part('look-around', 'Look around',
  [number('Turn', 0, -100, 100, 'Where one stands, in turns round the middle.'), number('Height', 0.045, -0.24, 0.24, 'How high one looks from, in turns.'), number('Distance', 1300, 10, 20000, 'How far away one stands.'), number('Sway', 0.012, 0, 0.5, 'How far it moves by itself.', MORE), number('Target Y', 0, -5000, 5000, 'The height one looks at.', MORE)],
  [gives('Camera', 'camera', 'For the Renderer.')], {
    notes: ['It follows softly, and is never quite still: that makes a thing look real.'],
    columns: [{ soft: uses(softFollow), wave: n('lfo', { Speed: 0.05 }) }, { sway: n('subtract', { B: 0.5 }, { name: 'Left and right' }) }, { size: n('multiply', {}, { name: 'How far' }) }, { yaw: n('add', {}, { name: 'Yaw' }) }, { camera: n('orbit-camera', { Angle: 40 }) }],
    wires: 'in.Turn > soft.Value; wave.Wave > sway.A; sway.Result > size.A; in.Sway > size.B; soft.Value > yaw.A; size.Result > yaw.B; yaw.Result > camera.Yaw; in.Height > camera.Pitch; in.Distance > camera.Distance; in.Target Y > camera.Target Y; camera.Camera > out.Camera' });

const shelf = (about: string, tags: string[]) => ({ about, tags, shelf: 'Patches' as const });
export const SMALL = [
  block(softFollow, shelf('A number that follows another one without a jump.', ['smooth', 'damper', 'ease', 'lag'])),
  block(fades, shelf('Words that rise and light up, and go again.', ['title', 'fade', 'appear', 'subtitle'])),
  block(card, shelf('A round plate with words on it. A list of words makes many.', ['button', 'plate', 'label', 'panel'])),
  block(ring, shelf('A ring of dots, with a wave of light that runs round.', ['circle', 'dots', 'copies', 'wave'])),
  block(lookAround, shelf('A camera that goes round the middle and is never quite still.', ['camera', 'orbit', 'turn', '3d'])),
  block(wait, shelf('Says finished after some seconds.', ['timer', 'delay', 'clock', 'later'])),
];
