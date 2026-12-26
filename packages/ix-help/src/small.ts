// The patches of the small nodes: decide, keep and count, chance, words, zones, a value on the canvas, and the node Channel.
// Two of them are also examples of a whole idea: Switch is a film that is never the same twice in a row, AND is a counter that waits for a puck.
import type { HelpPatch, Value } from '@artlux/ix-contracts';
import { ASIDE, channel, COLD, coldToWarm, colours, DARK, film, follows, is, layer, node, of, patch, rgb, scene, screen, strip, table, WARM } from './make.ts';
import type { Idea } from './make.ts';
import { PLANE } from './codes.ts';
import { fill, r2, to, wave, with_, words } from './draw.ts';

const h = (word: string, idea: Omit<Idea, 'use' | 'show'> & { show?: Idea['show'] }): HelpPatch => patch({ use: of(word), show: 'outputs', ...idea });
/** Dark or warm: off and on. */
const lit = () => colours([DARK, WARM]), box = (name: string, set: Record<string, Value>) => node('io-box', set, { name });

export const SMALL_HELP: HelpPatch[] = [
  // ── logic: decide ──
  h('choose', { title: 'Switch: another film each time', tryThis: 'Every 4 seconds another film comes, never the same twice in a row. Remove the wire on Which: now it is always the first one.',
    notes: ['Three films come in. Which says the one that goes on: 0 is the first.', 'Random takes another number when the Timeline begins again: then its Position goes back below 2.', 'With Kind, a Switch also chooses pictures, numbers, texts and colours.'],
    columns: [{ again: with_('threshold', { Limit: 2 }) }, { dice: node('random', { Whole: true, 'Allow Duplicates': false }, is({ To: 2 })), sea: film('waves'), fire: film('embers'), count: film('count') }, { choose: node('choose', { Kind: 'Film' }) }, { play: node('timeline', { Length: 4000, Loop: true }) }, { wall: screen() }],
    wires: 'play.Position > again.Value; again.Goes Below > dice.Roll; dice.Value > choose.Which; sea.Film > choose.Input 1; fire.Film > choose.Input 2; count.Film > choose.Input 3; choose.Output > play.Film 1; play.Picture > wall.Picture' }),
  h('equal', { title: '= asks: are they the same?', show: 'table', tryThis: 'Turn the puck to the right, by a quarter of a turn. There the strip gets warm.',
    notes: ['Round makes steps of 30 degrees. So one need not turn to exactly 90.', '= says yes or no: are the two values the same? A lock with a secret number is made like this.'],
    columns: [{ puck: node('puck', { Which: '1' }) }, { step: with_('round', { Step: 30 }) }, { same: with_('equal', { B: 90 }) }, { mix: lit() }, { lamps: strip() }], wires: 'puck.Angle > step.Input; step.Output > same.A; same.Result > mix.Value; mix.Colour > lamps.Colour' }),
  h('and', { title: 'AND: two things must be true', show: 'table', tryThis: 'Tap the table with one finger, three times. The strip gets warm, because the puck is there too.',
    notes: ['The Counter counts the taps. At Max is on from the third one.', 'AND is on only when all that arrives is on: three taps, and a puck on the table.'],
    columns: [{ touches: node('touches'), puck: node('puck', { Which: '1' }) }, { count: with_('counter', { Max: 3 }) }, { both: node('and') }, { mix: lit() }, { lamps: strip() }],
    wires: 'touches.Tapped > count.Up; count.At Max > both.Input; puck.Here > both.Input; both.Output > mix.Value; mix.Colour > lamps.Colour' }),
  h('or', { title: 'OR: one of them is enough', tryThis: 'Compare the three strips. Then set Speed of Slow wave to 1: Any is dark for a shorter time.',
    notes: ['Two waves go up and down. Above one half a wave counts as on.', 'OR is on when at least one is on. The strip Any is dark only while both are low.'],
    columns: [{ slow: wave(0.13, 'Slow wave'), fast: wave(0.4, 'Fast wave') }, { any: node('or') }, { mix: lit() }, { first: strip('Slow'), second: strip('Fast'), lamps: strip('Any') }],
    wires: 'slow.Wave > any.Input; fast.Wave > any.Input; slow.Wave > first.Colour; fast.Wave > second.Colour; any.Output > mix.Value; mix.Colour > lamps.Colour' }),
  h('not', { title: 'NOT: the other way round', tryThis: 'Watch the two strips: always one of them is on. Then set Limit to 0.8: Day gets shorter, Night gets longer.',
    notes: ['Threshold says when it is day. NOT makes the opposite of it: it is not day.', 'So you need no second Threshold for the night.'],
    columns: [{ sun: wave(0.2, 'Sun') }, { bright: node('threshold') }, { not: node('not') }, { warm: lit(), cold: colours([DARK, COLD]) }, { day: strip('Day'), night: strip('Night') }],
    wires: 'sun.Wave > bright.Value; bright.Above > warm.Value; bright.Above > not.Input; not.Output > cold.Value; warm.Colour > day.Colour; cold.Colour > night.Colour' }),
  h('changed', { title: 'Changed: something is new', tryThis: 'Each time the strip Steps changes, the strip Flash gets warm for a moment. Set Step to 0.5: it flashes less often.',
    notes: ['Round makes steps of a value that goes up evenly.', 'Changed fires when a new value arrives. It takes numbers, words, colours and lists.'],
    columns: [{ time: wave(0.1) }, { step: node('round', { Mode: 'Down' }, is({ Step: 0.25 })) }, { news: node('changed') }, { shine: node('animator', { Seconds: 0.8, Mode: 'Go and come back' }) }, { mix: lit() }, { steps: strip('Steps'), flash: strip('Flash') }],
    wires: 'time.Phase > step.Input; step.Output > steps.Colour; step.Output > news.Input; news.Changed > shine.Play; shine.Value > mix.Value; mix.Colour > flash.Colour' }),
  // ── logic: keep and count ──
  h('sample-hold', { title: 'S+H: keep the value of one moment', show: 'table', tryThis: 'Tap the table with one finger. The strip Kept takes the light that Moving has now, and holds it.',
    notes: ['The strip Moving goes up and down all the time.', 'S+H means sample and hold: take a value, and keep it. Sample is the moment.', 'With Kind it also keeps a colour, a text or a place.'],
    columns: [{ light: wave(0.23), touches: node('touches') }, { keep: node('sample-hold') }, { moving: strip('Moving'), kept: strip('Kept') }], wires: 'light.Wave > keep.Input; light.Wave > moving.Colour; touches.Tapped > keep.Sample; keep.Output > kept.Colour' }),
  h('counter', { title: 'Counter: each tap adds one', show: 'table', tryThis: 'Tap the table with one finger, a few times. Each tap makes the strip warmer. Then set Mode to Wrap and go on.',
    notes: ['Each event on Up adds one. Down takes one away, and Reset goes back to Min.', 'Clamp stays at the highest number. With Wrap it begins again.'],
    columns: [{ touches: node('touches') }, { count: with_('counter', { Max: 4 }) }, { range: node('map-range', undefined, is({ 'In Max': 4 })) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'touches.Tapped > count.Up; count.Value > range.Input; range.Output > mix.Value; mix.Colour > lamps.Colour' }),
  h('mono-flop', { title: 'MonoFlop: on for some seconds', show: 'table', tryThis: 'Tap the table with one finger. The strip is on for 2 seconds. Then set Seconds to 0.5.',
    notes: ['Start switches it on. After its time it goes off by itself.', 'When it goes off, Ended fires. So you can also use it to wait before the next thing.', 'Again says what a tap does while it is on: begin again, or nothing.'],
    columns: [{ touches: node('touches') }, { on: with_('mono-flop', { Seconds: 2 }) }, { mix: lit() }, { lamps: strip() }], wires: 'touches.Tapped > on.Start; on.On > mix.Value; mix.Colour > lamps.Colour' }),
  // ── values ──
  h('lerp', { title: 'Lerp: a mix of A and B', tryThis: 'Watch the strip Mix go from A to B and back. Then click Lerp and choose another colour for B.',
    notes: ['Amount says how much of B is in the mix. At 0 you get A, at 1 you get B.', 'With Kind it mixes numbers, colours or places.'],
    columns: [{ wave: wave(0.2) }, { mix: node('lerp', { Kind: 'Colour' }, is({ A: rgb('1b4fd8'), B: rgb('ffd166') })) }, { amount: strip('Amount'), lamps: strip('Mix') }], wires: 'wave.Wave > amount.Colour; wave.Wave > mix.Amount; mix.Result > lamps.Colour' }),
  h('round', { title: 'Round: in steps, not evenly', tryThis: 'Compare the two hands of the clock. Then set Step to 90: the short hand has only four places.',
    notes: ['The long hand turns evenly. Round takes its angle to the nearest step of 30.', 'Use it for a puck that snaps, or for whole numbers with Step 1.'],
    columns: [{ time: wave(0.08) }, { turn: to('Turn', 0, 360) }, { step: with_('round', { Step: 30 }) }, { even: node('transform-2d'), snaps: node('transform-2d') }, { long: with_('rectangle', { Width: 12, Height: 900 }), short: with_('rectangle', { Width: 60, Height: 480, Round: 30 }) }, { sheet: r2() }],
    wires: 'time.Phase > turn.Input; turn.Output > even.Rotation; turn.Output > step.Input; step.Output > snaps.Rotation; even.Transform > long.Transform; snaps.Transform > short.Transform; long.Layer > sheet.Layers; short.Layer > sheet.Layers' }),
  h('random', { title: 'Random: a new colour at each touch', show: 'table', tryThis: 'Tap the table with one finger, again and again. Each tap gives another colour, and nobody knows which one.',
    notes: ['Roll takes a new number by chance. Until the next Roll it stays.', 'FromHSL makes a colour of it. With From 0 and To 0.2 only warm colours come.'],
    columns: [{ touches: node('touches') }, { dice: node('random') }, { colour: with_('from-hsl', { Lightness: 0.5 }) }, { lamps: strip() }], wires: 'touches.Tapped > dice.Roll; dice.Value > colour.Hue; colour.Colour > lamps.Colour' }),
  h('format-text', { title: 'FormatText: words with a number', show: 'table', tryThis: 'Tap the table with one finger. The number in the sentence goes up. Then click FormatText and write other words.',
    notes: ['{A} is the place for what arrives on A, and {B} for B.', 'All the rest stays as you write it. A number is written short.'],
    columns: [{ touches: node('touches') }, { count: with_('counter', { Max: 7 }) }, { says: with_('format-text', { Text: '{A} of {B} found', B: '7' }) }, { words: words('', 150) }, { sheet: r2() }, { wall: screen() }], wires: 'touches.Tapped > count.Up; count.Value > says.A; says.Result > words.Text; words.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  // ── time ──
  h('wanderer', { title: 'Wanderer: moves by chance, softly', tryThis: 'Watch the dots go about. Then set Speed to 2: they get nervous. Set Count to 60: now there are many.',
    notes: ['A Random jumps. A Wanderer goes softly, and never the same way twice.', 'Value is one number: use it for a light that breathes. Points are places.'],
    columns: [{ flies: with_('wanderer', { Speed: 0.4, Width: 900, Count: 14 }), gold: fill('ffd166') }, { dot: with_('circle', { Radius: 16 }) }, { sheet: r2() }], wires: 'flies.Points > dot.At; gold.Paint > dot.Paint; dot.Layer > sheet.Layers' }),
  // ── lists ──
  h('random-item', { title: 'RandomItem: draw one out of a list', show: 'table', tryThis: 'Tap the table with one finger. Each tap draws another word, and all five come before one comes again.',
    notes: ['The list stands in the IOBox. Write other words there, with a comma between them.', 'Order is "Each once", like a bag that one draws from until it is empty. Then all are in it again.', 'All Seen fires when the last one has come.'],
    columns: [{ touches: node('touches'), list: box('Bag', { Kind: 'List', List: 'Moon, Hill, Sea, Wind, Tree' }) }, { draw: node('random-item', { Kind: 'Text', Order: 'Each once' }) }, { words: words('', 200) }, { sheet: r2() }, { wall: screen() }],
    wires: 'touches.Tapped > draw.Roll; list.Output > draw.List; draw.Value > words.Text; words.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  h('randomizer', { title: 'Randomizer: the same, in another order', show: 'table', tryThis: 'Tap the table with one finger. The letters change their places, like cards that are mixed.',
    notes: ['A list goes in, and the same list comes out in another order. Nothing is lost.', 'It stays until the next Shuffle. With Fixed on, it is the same order at each start.'],
    columns: [{ touches: node('touches'), letters: box('Letters', { Kind: 'List', List: 'A, B, C, D, E' }) }, { cards: node('randomizer'), row: with_('grid-spread', { Rows: 1, Width: 1300 }) }, { words: words('', 160) }, { sheet: r2() }, { wall: screen() }],
    wires: 'touches.Tapped > cards.Shuffle; letters.Output > cards.List; cards.List > words.Text; row.Points > words.At; words.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  // ── places ──
  h('distance', { title: 'Distance: the closer, the larger', tryThis: 'Watch the dot: near the middle it is large. Then click Distance and move From: now it is large at another place.',
    notes: ['From is the middle of the sheet, To is the dot that goes about.', 'Distance says how far one is from the other. The Map makes a size of it. Angle says in which direction.'],
    columns: [{ fly: with_('wanderer', { Speed: 0.5, Width: 1000 }), gold: fill('ff8a1f') }, { far: node('distance') }, { size: with_('map-range', { 'In Max': 500, 'Out Min': 180, 'Out Max': 15 }, 'Size') }, { dot: node('circle') }, { sheet: r2() }],
    wires: 'fly.Points > far.To; fly.Points > dot.At; far.Distance > size.Input; size.Output > dot.Radius; gold.Paint > dot.Paint; dot.Layer > sheet.Layers' }),
  h('heading', { title: 'Heading: it looks where it goes', tryThis: 'Watch the paper planes: each one looks where it flies. Then set Smooth to 1: they turn slowly.',
    notes: ['Points go in. Transform has the place and the turn, so the shape needs nothing on At.', 'The plane is drawn as it flies to the right. Drawn another way, choose it in Looks.', 'With Upright, a plane that flies back is mirrored. Without it, it lies on its back.'],
    columns: [{ fly: with_('wanderer', { Speed: 0.35, Width: 850, Count: 6 }), gold: fill('ffd166') }, { looks: node('heading') }, { plane: with_('path', { 'SVG Path': PLANE }) }, { sheet: r2() }], wires: 'fly.Points > looks.Points; looks.Transform > plane.Transform; gold.Paint > plane.Paint; plane.Layer > sheet.Layers' }),
  h('push-away', { title: 'PushAway: the dots make room', tryThis: 'Watch the dots make room for the large one. Then set Strength to -1: now they come to it.',
    notes: ['The grid gives the dots their places. Places says what they keep away from: here a dot that goes about.', 'It can also be At of a Puck, or Points of Touches. Set Units there to Picture.', 'Radius stays free. With Soft, the dots around it move a little too.'],
    columns: [{ grid: with_('grid-spread', { Columns: 25, Rows: 13, Width: 1700, Height: 880 }), guest: with_('wanderer', { Speed: 0.4, Width: 900 }, 'Guest'), gold: fill('ff8a1f') }, { room: with_('push-away', { Radius: 170 }), large: with_('circle', { Radius: 60 }, 'Large') }, { dots: with_('circle', { Radius: 11 }, 'Dots') }, { sheet: r2() }],
    wires: 'grid.Points > room.Points; guest.Points > room.Places; room.Points > dots.At; guest.Points > large.At; gold.Paint > large.Paint; dots.Layer > sheet.Layers; large.Layer > sheet.Layers' }),
  h('sample-path', { title: 'SamplePath: an arrow goes along a line', tryThis: 'Watch the arrow go along the line, and look where it goes. Then set Speed of the LFO to 0.05: it goes slowly.',
    notes: ['The same text goes to both. Path draws the line, and SamplePath says where on it the arrow is.', 'Part goes from 0 to 1. A list of numbers gives many places at once.', 'The arrow is drawn looking to the right. So Angle turns it along the line.'],
    columns: [{ line: box('Line', { Kind: 'Text', Text: 'M-750 250 C-450 -650 -150 -450 0 0 S500 650 750 -250' }), go: wave(0.12) }, { walk: node('sample-path'), ink: with_('stroke', { Colour: rgb('4c6fff'), Width: 10 }) }, { place: node('transform-2d') }, { way: node('path', undefined, { name: 'Way' }), arrow: with_('path', { 'SVG Path': 'M60 0 L-45 -45 L-20 0 L-45 45 Z' }, 'Arrow') }, { sheet: r2() }],
    wires: 'line.Output > walk.SVG Path; line.Output > way.SVG Path; go.Phase > walk.Part; walk.Points > place.At; walk.Angle > place.Rotation; place.Transform > arrow.Transform; ink.Paint > way.Paint; way.Layer > sheet.Layers; arrow.Layer > sheet.Layers' }),
  h('hit-zone', { title: 'HitZone: is somebody there?', show: 'table', tryThis: 'Put one finger on the kite and hold it: the kite shines. Go away with the finger: it is dark again.',
    notes: ['The zone is a circle around the kite. Inside is on while a finger is in it.', 'Goes In and Goes Out fire once. Wire At of a Puck to Points, and it waits for the puck.'],
    columns: [{ touches: node('touches') }, { zone: with_('hit-zone', { 'Zone At': ASIDE, Width: 400 }) }, { place: with_('transform-2d', { 'Translate X': ASIDE.x, 'Translate Y': ASIDE.y }), model: scene() }, { kite: layer() }, { table: table() }], wires: 'touches.Points > zone.Points; zone.Inside > kite.Glow; place.Transform > kite.Transform; model.Scene > kite.Scene; kite.3D Scene > table.3D Scene' }),
  // ── a value on the canvas, and a channel ──
  h('io-box', { title: 'IOBox: a value to pull, and to look at', tryThis: 'Pull the number in Speed to the right: the light gets faster. Read the number in Look: it is the light of now.',
    notes: ['Without a wire on Input, an IOBox gives the value that you write.', 'With a wire it shows what arrives. Put it wherever you want to know a value.'],
    columns: [{ speed: box('Speed', { Value: 0.3, Max: 2 }) }, { wave: node('lfo') }, { look: box('Look', {}) }, { lamps: strip() }], wires: 'speed.Output > wave.Speed; wave.Wave > look.Input; look.Output > lamps.Colour' }),
  h('channel', { title: 'Channel: write a value for everybody', tryThis: 'Both strips follow the channel. Remove the wire on Value: the channel keeps its last value, and both strips stay.',
    notes: ['The wave goes into the Channel, and the node writes it into "light". With no wire on Value, a Channel only reads.', 'Near has a wire. Far has none: its Colour follows the channel. So can anything, also inside a block.'],
    channels: { light: channel('light', 'number', 0, { min: 0, max: 1 }) },
    columns: [{ wave: wave(0.2) }, { light: node('channel', { Channel: 'light' }) }, { near: strip('Near'), far: strip('Far', undefined, follows('Colour', 'light')) }], wires: 'wave.Wave > light.Value; light.Value > near.Colour' }),
];
