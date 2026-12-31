// One patch for each node that is not drawn around a puck (those are in widgets.ts), and for the things one makes: Automata, block, puck UI, channel.
// ONE idea each. The node it is about stands in the middle: what comes in on its left, what it does with it on its right, and it is SEEN on a lamp, a screen or the table.
// Where a node changes a value, the value before it has a lamp too: the difference between the two is the node.
import type { HelpPatch, Piece } from '@artlux/ix-contracts';
import { ASIDE, automata, channel, clips, coldToWarm, COLD, colours, DARK, film, FILM_MS, follows, image, is, layer, light, machine, node, of, part, patch, puckUI, rainbow, rgb, scene, screen, sender, strip, table, tracked, WARM } from './make.ts';

const START = { name: 'Start', kind: 'event' as const };
/** A puck with one button. */
const startPuck = () => puckUI('menu', 'PuckUI', { go: node('button', { 'On Page': 'Menu' }, { name: 'Start' }) }, 'go.Pressed > out.Start', [START]);
/** Not under the puck. */
const aside = { 'Translate X': ASIDE.x, 'Translate Y': ASIDE.y };

/** Three slices of one picture on a projector, a third each. */
const third = (name: string, i: number, more: Pick<Piece, 'cornerPin' | 'warp' | 'projMask'>): Piece => ({ name, input: 'Picture', part: [i / 3, 0, 1 / 3, 1], ...more });
/** A window as round as its third. */
const ROUND = Array.from({ length: 64 }, (_, i): [number, number] => [0.5 + 0.5 * Math.cos(i / 32 * Math.PI), 0.5 + 0.5 * Math.sin(i / 32 * Math.PI)]);
/** A sail: 4 × 4 points from x 0.64 to 0.88, its two long edges bent to the right. */
const SAIL = Array.from({ length: 16 }, (_, k): [number, number] => { const row = Math.floor(k / 4), bend = row % 3 ? 0.09 : 0; return [0.64 + (k % 4) * 0.08 + bend, 0.08 + row * 0.28]; });
/** More about a node than one patch can say: `screen:slices` is reached from the help of Screen. */
export const MORE_HELP: Record<string, HelpPatch> = {
  'screen:slices': patch({ use: of('screen'), title: 'Slices: one picture in three parts', show: 'mapping', tryThis: 'Shape: pull a corner of the chosen slice. Cut: pull an edge of it. Or press Polygon, and click around something.',
    notes: ['The film goes to the Wall with one wire. There it is cut into three slices.', 'Round is an ellipse. Slanted has other corners. Bent has a curve. So one projector lights three things.'],
    columns: [{ film: film('waves') }, { play: node('timeline', { Length: FILM_MS, Loop: true }) }, { wall: screen() }], wires: 'film.Film > play.Film 1; play.Picture > wall.Picture',
    cut: { wall: [third('Round', 0, { cornerPin: { tl: [0.04, 0.1], tr: [0.3, 0.1], br: [0.3, 0.9], bl: [0.04, 0.9] }, projMask: { polys: [ROUND], keep: true } }), third('Slanted', 1, { cornerPin: { tl: [0.36, 0.2], tr: [0.6, 0.04], br: [0.6, 0.96], bl: [0.36, 0.8] } }), third('Bent', 2, { cornerPin: { tl: SAIL[0]!, tr: SAIL[3]!, br: SAIL[15]!, bl: SAIL[12]! }, warp: { points: SAIL } })] } }),
};

export const NODE_HELP: HelpPatch[] = [
  // ── blocks ──
  patch({ use: 'block', title: 'Block: a patch inside a node', show: 'outputs', tryThis: 'Double-click Slow to enter the block. Click ValueToColour and choose another Colour 1: both strips change.',
    notes: ['A block is a patch with inputs and outputs. You make it once, and use it as often as you want.', 'Here it stands twice. Only the number on Speed is different.'],
    blocks: [part('pulse', 'Pulse', [{ name: 'Speed', kind: 'number' }], [{ name: 'Light', kind: 'colour' }], { columns: [{ in: { use: 'in' } }, { wave: node('lfo') }, { mix: coldToWarm() }, { out: { use: 'out' } }], wires: 'in.Speed > wave.Speed; wave.Wave > mix.Value; mix.Colour > out.Light', notes: ['Speed comes in on the left. Light goes out on the right.'] })],
    columns: [{ slow: { use: 'block:pulse', name: 'Slow', ...is({ Speed: 0.2 }) }, fast: { use: 'block:pulse', name: 'Fast', ...is({ Speed: 1 }) } }, { left: strip('Left'), right: strip('Right') }], wires: 'slow.Light > left.Colour; fast.Light > right.Colour' }),
  // ── logic ──
  patch({ use: 'automata', title: 'Automata: one state at a time', show: 'table', tryThis: 'Tap the table with one finger. The strip gets warm. After 3 seconds it is cold again.',
    notes: ['The piece is in one state: Rest or Party. An arrow says when it goes to the next one.', 'Tap is a word: an event that comes in on the left. The other arrow waits for 3 seconds.', 'On entering, a state writes the channel "light". The strip follows this channel.'],
    channels: { light: channel('light', 'colour', COLD, { write: 'logic' }) },
    columns: [{ touches: node('touches') }, { logic: automata('Logic', machine({ rest: { name: 'Rest', sets: [{ channel: 'light', to: COLD }] }, party: { name: 'Party', sets: [{ channel: 'light', to: WARM }] } }, [['rest', 'party', { word: 'tap' }], ['party', 'rest', { after: 3000 }]])) }, { lamps: strip('Lamps', undefined, follows('Colour', 'light')) }],
    wires: 'touches.Tapped > logic.tap' }),
  patch({ use: of('threshold'), title: 'Threshold: more than, or less than', show: 'outputs', tryThis: 'Look at both strips. Then set Limit to 0.8: the strip Above is on for a shorter time.',
    notes: ['A wave goes up and down between 0 and 1. The strip Value shows it.', 'Threshold says only yes or no. Above is on as long as the value is higher than Limit.', 'Goes Above and Goes Below are events. They come once, when the value passes the Limit.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.3 })) }, { limit: node('threshold', undefined, is({ Limit: 0.5 })) }, { mix: colours([DARK, WARM]) }, { value: strip('Value'), above: strip('Above') }], wires: 'wave.Wave > value.Colour; wave.Wave > limit.Value; limit.Above > mix.Value; mix.Colour > above.Colour' }),
  patch({ use: of('switch'), title: 'Route: left or right', show: 'outputs', tryThis: 'The picture changes its screen every two seconds. Remove the wire on Which, and write 1 there: it stays on Right.',
    notes: ['One picture comes in. It goes to only one of the two screens.', 'Below 0.5 it goes to Left. From 0.5 on it goes to Right.'],
    columns: [{ hills: image('hills.jpg'), time: node('lfo', undefined, is({ Speed: 0.25 })) }, { way: node('switch') }, { left: screen('Left'), right: screen('Right') }], wires: 'hills.Picture > way.In; time.Phase > way.Which; way.Left > left.Picture; way.Right > right.Picture' }),
  patch({ use: of('framedelay'), title: 'FrameDelay: the value from before', show: 'outputs', tryThis: 'The number grows and grows. Change B of the + to 0.02: it grows faster.',
    notes: ['The + adds a little to its own last result. So it counts up, image after image.', 'A wire that goes back in a circle needs a FrameDelay. It gives the value of the image before.', 'To count taps or other events, take a Counter.'],
    columns: [{ before: node('framedelay') }, { plus: node('add', undefined, is({ B: 0.003 })) }, { mix: rainbow() }, { lamps: strip() }], wires: 'before.Output > plus.A; plus.Result > before.Input; plus.Result > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('show'), title: 'Show: go to another project', show: 'table', tryThis: 'Tap the table with one finger. The node Show says what it would do: the next project would come.',
    notes: ['A show plays several projects, one after the other. You make it in the tab Show.', 'Next, Back and Go only ask. While the show is paused, nothing happens. A project that cannot play is skipped.', 'Started fires when this project has come: here the strip gets warm for a moment. While you edit, it never fires.'],
    columns: [{ touches: node('touches') }, { show: node('show') }, { shine: node('animator', { Seconds: 3, Mode: 'Go and come back' }) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'touches.Tapped > show.Next; show.Started > shine.Play; shine.Value > mix.Value; mix.Colour > lamps.Colour' }),
  // ── time ──
  patch({ use: of('timeline'), title: 'Timeline: films and images in time', show: 'outputs', tryThis: 'Double-click the Timeline: its tracks open below. Pull the image along its track: it comes at another time.',
    notes: ['A Timeline gives time to films and images. What lies on a higher track is in front.', 'The track Light holds a number that moves. Its name is an output of the node, and the lamps take it.', 'A new Timeline has no tracks yet. It plays Film 1, then Film 2, as in lesson 2.'],
    columns: [{ hills: image('hills.jpg'), first: film('count'), second: film('waves') }, { play: tracked(['Image', 'First', 'Second'], [clips('Front', ['Image', 3, 5, 0.5]), clips('Back', ['First', 0, 4], ['Second', 4, 8]), { id: 'light', name: 'Light', kind: 'value', min: 0, max: 1, keys: [{ id: 'l1', t: 0, v: 0.1 }, { id: 'l2', t: 4000, v: 1 }, { id: 'l3', t: 8000, v: 0.1 }] }]) }, { wall: screen(), lamps: strip() }],
    wires: 'hills.Picture > play.Image; first.Film > play.First; second.Film > play.Second; play.Picture > wall.Picture; play.Light > lamps.Colour' }),
  patch({ use: of('animator'), title: 'Animator: one movement', show: 'table', tryThis: 'Tap the table with one finger. The strip gets warm and cold again. Tap in the middle of it: it begins again.',
    notes: ['Each Play starts one movement. Seconds says how long it is.', 'Mode is "Go and come back": from 0 to 1, and to 0 again. Try "Go": it stays at 1.', 'Easing says how it moves: soft, too far, or like a ball that falls.'],
    columns: [{ touches: node('touches') }, { move: node('animator', { Seconds: 2, Mode: 'Go and come back' }) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'touches.Tapped > move.Play; move.Value > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('lfo'), title: 'LFO: a wave that never stops', show: 'outputs', tryThis: 'Compare the two strips. Then change Speed: 1 is once each second, 0.1 is once in ten seconds.',
    notes: ['An LFO moves by itself. Use it for light that breathes, or for a thing that turns.', 'Wave goes up and down, softly. Phase goes up evenly, and jumps back to 0.', 'Shape makes other waves of it. New Wave fires once in each wave: with Speed 1, every second.'],
    columns: [{ lfo: node('lfo', undefined, is({ Speed: 0.3 })) }, { wave: strip('Wave'), phase: strip('Phase') }], wires: 'lfo.Wave > wave.Colour; lfo.Phase > phase.Colour' }),
  patch({ use: of('damper'), title: 'Damper: soft, not sudden', show: 'outputs', tryThis: 'Compare the two strips. Then set Time to 3: the strip Soft is slower.',
    notes: ['Phase goes up evenly, and then jumps from 1 to 0. The strip Raw shows this jump.', 'The strip Soft gets the same value through the Damper. It follows softly, and a little later.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.25 })) }, { soft: node('damper', undefined, is({ Time: 1 })) }, { raw: strip('Raw'), after: strip('Soft') }], wires: 'wave.Phase > raw.Colour; wave.Phase > soft.Input; soft.Output > after.Colour' }),
  patch({ use: of('transition'), title: 'Transition: from the old to the new', show: 'outputs', tryThis: 'Watch the three strips when the colour changes. Then set Seconds to 0.5.',
    notes: ['Every few seconds the colour jumps. Transition keeps the old one and the new one for you.', 'From is the old colour, To is the new one. Amount goes from 0 to 1 while it changes.', 'Damper is for numbers that move all the time. Transition is for a change from one thing to another.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.12 })) }, { step: node('threshold') }, { mix: coldToWarm() }, { change: node('transition', { Kind: 'Colour', Seconds: 2 }) }, { from: strip('From'), to: strip('To'), amount: strip('Amount') }],
    wires: 'wave.Wave > step.Value; step.Above > mix.Value; mix.Colour > change.Input; change.From > from.Colour; change.To > to.Colour; change.Amount > amount.Colour' }),
  patch({ use: of('hour-to-value'), title: 'HourToValue: the light of a day', show: 'outputs', tryThis: 'A whole day goes by in ten seconds. Remove the wire on Hour, and write an hour yourself: 12 is noon.',
    notes: ['The Map makes hours: from 0 to 24.', 'HourToValue makes light of them: 0 at midnight, 1 at noon, and softly between.', 'For the real time, wire Hours of a LocalTime to Hour.'],
    columns: [{ time: node('lfo', undefined, is({ Speed: 0.1 })) }, { hours: node('map-range', undefined, is({ 'Out Max': 24 })) }, { day: node('hour-to-value') }, { mix: colours([DARK, rgb('e0705a'), rgb('9fd8f5')]) }, { sky: node('fill') }, { wall: screen('Sky') }], wires: 'time.Phase > hours.Input; hours.Output > day.Hour; day.Value > mix.Value; mix.Colour > sky.Colour; sky.Picture > wall.Picture' }),
  // ── values ──
  patch({ use: of('map-range'), title: 'Map: another range', show: 'table', tryThis: 'Turn the puck, and read the two numbers of the Map. Then set In Max to 90: a quarter of a turn is enough.',
    notes: ['The puck gives degrees: from 0 to 360. The colour needs a value from 0 to 1.', 'Map changes one range into the other. In Min becomes Out Min, In Max becomes Out Max.'],
    columns: [{ puck: node('puck', { Which: '1' }) }, { range: node('map-range', undefined, is({ 'In Max': 360 })) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'puck.Angle > range.Input; range.Output > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('multiply'), title: '* : one value makes another weaker', show: 'outputs', tryThis: 'Look at the strip Result: it blinks fast, and only when Slow is bright. Set Speed of SlowWave to 0.5.',
    notes: ['Something times 1 stays as it is. Something times 0 is 0.', 'So the slow wave says how strong the fast one is.'],
    columns: [{ slow: node('lfo', undefined, { name: 'SlowWave', ...is({ Speed: 0.15 }) }), fast: node('lfo', undefined, { name: 'FastWave', ...is({ Speed: 2 }) }) }, { times: node('multiply') }, { a: strip('Slow'), b: strip('Fast'), result: strip('Result') }], wires: 'slow.Wave > times.A; fast.Wave > times.B; slow.Wave > a.Colour; fast.Wave > b.Colour; times.Result > result.Colour' }),
  patch({ use: of('add'), title: '+ : never quite dark', show: 'outputs', tryThis: 'Compare the two strips: After never goes out. Then set B to 0.6.',
    notes: ['The wave goes down to 0: the strip Before gets dark.', 'With 0.3 more it never goes below 0.3. Above 1 a lamp is simply full.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.3 })) }, { plus: node('add', undefined, is({ B: 0.3 })) }, { before: strip('Before'), after: strip('After') }], wires: 'wave.Wave > before.Colour; wave.Wave > plus.A; plus.Result > after.Colour' }),
  patch({ use: of('subtract'), title: '- : one up, the other down', show: 'outputs', tryThis: 'Compare the two strips: when one is bright, the other one is dark. Then set A to 0.5.',
    notes: ['1 minus a value turns it round: 0 becomes 1, and 1 becomes 0.', 'Use it when two things share the light, or when more must become less.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.3 })) }, { minus: node('subtract', undefined, is({ A: 1 })) }, { before: strip('Before'), after: strip('After') }], wires: 'wave.Wave > before.Colour; wave.Wave > minus.B; minus.Result > after.Colour' }),
  patch({ use: of('divide'), title: '/ : how many parts of it', show: 'table', tryThis: 'Turn the puck, and read the result: half a turn is 0.5. Then set B to 90: all colours in a quarter of a turn.',
    notes: ['A whole turn has 360 degrees. The angle divided by 360 is a part of a turn.', 'Map can do this too. But Map stops at its end, and / goes on: 720 divided by 360 is 2.'],
    columns: [{ puck: node('puck', { Which: '1' }) }, { turns: node('divide', undefined, is({ B: 360 })) }, { mix: rainbow() }, { lamps: strip() }], wires: 'puck.Angle > turns.A; turns.Result > mix.Value; mix.Colour > lamps.Colour' }),
  // ── pictures ──
  patch({ use: of('video-file'), title: 'VideoFile: a film of your project', show: 'table', tryThis: 'Tap the table with one finger: now one hears the film, a bell at each second. Tap again: it is silent.',
    notes: ['VideoFile only says which film it is. The Timeline plays it, and the Screen shows it.', 'One hears a film when Sound of its Timeline is on. Volume says how loud. Here a tap makes it 1, and the next one 0.', 'Choose embers.mp4 in the list of File. It has no sound.'],
    // Nothing is heard before somebody taps.
    columns: [{ touches: node('touches'), film: film('count') }, { on: node('counter', { Mode: 'Wrap' }, is({ Max: 1 })) }, { play: node('timeline', { Length: FILM_MS, Loop: true, Sound: true }) }, { wall: screen() }], wires: 'touches.Tapped > on.Up; on.At Max > play.Volume; film.Film > play.Film 1; play.Picture > wall.Picture' }),
  patch({ use: of('film-info'), title: 'FilmInfo: how long a film is', show: 'outputs', tryThis: 'Look at Length: this film has 8 seconds. Then take away the wire to Ends After: now the film is cut after 3 seconds.',
    notes: ['Ends After tells the Timeline when to end. So the film plays to its last picture, and begins again.', 'With 0 or no wire, the setting Length of the Timeline counts. Here it is 3 seconds.', 'While nobody knows how long the film is, it gives 0.'],
    columns: [{ film: film('count') }, { info: node('film-info') }, { play: node('timeline', { Length: 3000, Loop: true }) }, { wall: screen() }], wires: 'film.Film > play.Film 1; film.Film > info.Film; info.Length > play.Ends After; play.Picture > wall.Picture' }),
  patch({ use: of('image-file'), title: 'ImageFile: a still picture', show: 'outputs', tryThis: 'Click ImageFile. Choose arrow.png in the list of File. The other picture breathes in the same way.',
    notes: ['A picture needs no Timeline: it has no time. It could go to the Screen directly.', 'Here it goes through a Transform. A slow wave makes it larger and smaller.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { range: node('map-range', undefined, is({ 'Out Min': 0.4 })) }, { hills: image('hills.jpg'), size: node('transform-2d') }, { move: node('transform-video') }, { wall: screen() }], wires: 'wave.Wave > range.Input; range.Output > size.Scale X; range.Output > size.Scale Y; hills.Picture > move.Picture; size.Transform > move.Transform; move.Picture > wall.Picture' }),
  // Without a sender these two must still say something. So a film lies below, and lamps tell when the live clip has its turn.
  patch({ use: of('ndi-receiver'), title: 'NDIReceiver: live from another machine', show: 'outputs', tryThis: 'Click NDIReceiver. Choose a sender in Source. When the lamps are lit, the wall shows its picture.',
    notes: ['The live picture is a clip, as a film is. It lies over the film from 2 to 6 seconds.', 'Nobody sends yet: its clip is empty, and you see the film below. Running is on only while pictures arrive. The lamps Sends show it.', 'The list of Source shows who sends now. A sender that is off today can be written by hand.'],
    columns: [{ live: node('ndi-receiver'), film: film('waves') }, { play: tracked(['Live', 'Film'], [clips('Front', ['Live', 2, 6]), clips('Back', ['Film', 0, 8]), { id: 'light', name: 'Light', kind: 'value', min: 0, max: 1, keys: [{ id: 'l1', t: 0, v: 0, ease: 'hold' }, { id: 'l2', t: 2000, v: 1, ease: 'hold' }, { id: 'l3', t: 6000, v: 0 }] }]) }, { lit: node('value-to-colour') }, { wall: screen(), lamps: strip(), sends: strip('Sends') }],
    wires: 'live.Picture > play.Live; film.Film > play.Film; play.Picture > wall.Picture; play.Light > lamps.Colour; live.Running > lit.Value; lit.Colour > sends.Colour' }),
  patch({ use: of('spout-receiver'), title: 'SpoutReceiver: live from this PC', show: 'outputs', tryThis: 'Click SpoutReceiver. Choose a sender in Source. Its picture covers the film, and the lamps take its colours.',
    notes: ['Spout brings the picture of another program on this PC, without delay. vvvv and TouchDesigner can send it.', 'Nobody sends yet, so you see the film below. The lamps read what is on the wall.', 'The list of Source shows who sends now. A sender that is off today can be written by hand.'],
    columns: [{ live: node('spout-receiver'), film: film('embers') }, { play: tracked(['Live', 'Film'], [clips('Front', ['Live', 0, 8]), clips('Back', ['Film', 0, 8])]) }, { wall: screen(), lamps: strip('Lamps', { From: { x: 0, y: 0.9 }, To: { x: 1, y: 0.9 }, Width: 0.2 }) }],
    wires: 'live.Picture > play.Live; film.Film > play.Film; play.Picture > wall.Picture; play.Picture > lamps.Picture' }),
  patch({ use: of('transform-video'), title: 'Transform: move a picture on a screen', show: 'outputs', tryThis: 'Compare the two screens. Then set Rotation of Transform (SRT) to 90: the picture lies on its side.',
    notes: ['The same picture goes to two screens. Only one of them goes through the Transform.', 'Transform (SRT) says where and how large. 0, 0 is the middle of the screen, and 1000 is its height.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { range: node('map-range', undefined, is({ 'Out Min': -500, 'Out Max': 500 })) }, { arrow: image('arrow.png'), place: node('transform-2d', undefined, is({ 'Scale X': 0.5, 'Scale Y': 0.5 })) }, { move: node('transform-video') }, { before: screen('Before'), after: screen('After') }], wires: 'wave.Wave > range.Input; range.Output > place.Translate X; arrow.Picture > before.Picture; arrow.Picture > move.Picture; place.Transform > move.Transform; move.Picture > after.Picture' }),
  patch({ use: of('fill'), title: 'Fill: a colour as a picture', show: 'outputs', tryThis: 'Watch the wall change its colour. Then click ValueToColour and choose another Colour 1.',
    notes: ['A lamp takes a colour as it is. A screen wants a picture.', 'Fill makes a picture of one colour. Use it for a plain wall, or for black.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { mix: coldToWarm() }, { fill: node('fill') }, { wall: screen(), lamps: strip() }], wires: 'wave.Wave > mix.Value; mix.Colour > fill.Colour; mix.Colour > lamps.Colour; fill.Picture > wall.Picture' }),
  patch({ use: of('value-to-colour'), title: 'ValueToColour: a number paints', show: 'outputs', tryThis: 'Compare the two strips. Then set Colours to 3, and choose a Colour 3.',
    notes: ['A number alone gives only grey light: 0 is dark, 1 is white.', 'ValueToColour takes 0 as the first colour and 1 as the last one. Between them it mixes.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { mix: coldToWarm() }, { value: strip('Value'), colour: strip('Colour') }], wires: 'wave.Wave > value.Colour; wave.Wave > mix.Value; mix.Colour > colour.Colour' }),
  // ── 3D ──
  patch({ use: of('scene-file'), title: 'SceneFile: a 3D scene of your project', show: 'table', tryThis: 'Watch the kite grow and shrink. Then set Speed of the LFO to 1.',
    notes: ['SceneFile only names a folder: scene.js is the code, scene.json says what comes in and goes out.', 'The Layer plays it on the Table. This scene has an input called Size.'],
    columns: [{ kite: scene(), wave: node('lfo', undefined, is({ Speed: 0.2 })), place: node('transform-2d', undefined, is(aside)) }, { layer: layer() }, { table: table() }], wires: 'kite.Scene > layer.Scene; wave.Wave > layer.Size; place.Transform > layer.Transform; layer.3D Scene > table.3D Scene' }),
  patch({ use: of('layer'), title: 'Layer: a scene that hears and speaks', show: 'table', tryThis: 'Tap the kite. It shines for a moment.',
    notes: ['Size, Glow and Tapped are not pins of every Layer. They come from this scene, the kite.', 'A finger on the kite fires Tapped. The Animator hears it, and its value comes back in Glow.'],
    columns: [{ kite: scene(), place: node('transform-2d', undefined, is(aside)), shine: node('animator', { Seconds: 1, Mode: 'Go and come back' }) }, { layer: layer() }, { table: table() }], wires: 'kite.Scene > layer.Scene; place.Transform > layer.Transform; layer.Tapped > shine.Play; shine.Value > layer.Glow; layer.3D Scene > table.3D Scene' }),
  patch({ use: of('transform-2d'), title: 'Transform: a thing follows the puck', show: 'table', tryThis: 'Move the puck and turn it. The kite goes with it. Then set Translate Y to 250: it flies on the other side.',
    notes: ['Transform (SRT) says how large a thing is, how it is turned, and where it is. In this order.', 'At and Angle of the puck come in. The kite takes its place and its direction.'],
    columns: [{ puck: node('puck', { Which: '1' }) }, { place: node('transform-2d', undefined, is({ 'Translate Y': -250 })) }, { kite: scene(), layer: layer() }, { table: table() }], wires: 'puck.At > place.At; puck.Angle > place.Rotation; kite.Scene > layer.Scene; place.Transform > layer.Transform; layer.3D Scene > table.3D Scene' }),
  patch({ use: of('transform-3d'), title: 'Transform in 3D: up, and tilted', show: 'table', tryThis: 'The kite turns and leans to its side. Then set Scale Y to 3: it gets higher.',
    notes: ['X goes to the right, Z down the table, and Y up to you.', 'Rotate Y turns a thing as you turn a puck. Rotate X and Rotate Z lean it.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.1 })) }, { turn: node('map-range', undefined, { name: 'Turn', ...is({ 'Out Max': 360 }) }), lean: node('map-range', undefined, { name: 'Lean', ...is({ 'Out Min': -45, 'Out Max': 45 }) }) }, { place: node('transform-3d', undefined, is({ At: ASIDE, 'Translate Y': 100 })) }, { kite: scene(), layer: layer() }, { table: table() }],
    wires: 'wave.Phase > turn.Input; wave.Wave > lean.Input; turn.Output > place.Rotate Y; lean.Output > place.Rotate Z; kite.Scene > layer.Scene; place.Transform > layer.Transform; layer.3D Scene > table.3D Scene' }),
  // ── table ──
  patch({ use: 'puck', title: 'Puck UI: what stands around a puck', show: 'table', tryThis: 'Press Start beside the puck. The strip gets warm and cold again. Then double-click PuckUI to enter it.',
    notes: ['Inside there is a Button and a PuckPage. The page comes with the puck, and goes with it.', 'Start is an output that you see here. Everything after it is not the affair of the puck.', 'Two pucks can have two of these: choose puck 1 or puck 2 for each.'],
    pucks: [startPuck()], columns: [{ puck: { use: 'puck:menu' } }, { table: table(), move: node('animator', { Seconds: 2, Mode: 'Go and come back' }) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'puck.Puck UI > table.Puck UI; puck.Start > move.Play; move.Value > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('puck'), title: 'Puck: where it is, how it is turned', show: 'table', tryThis: 'Turn the puck: the colour goes with it. Lift it and put it down again: the strip Placed flashes.',
    notes: ['Read the numbers on the node: Here, At, Angle and Turns.', 'Turns can go above 1, and below 0. Placed is an event: it comes once, when the puck comes down.'],
    columns: [{ puck: node('puck', { Which: '1' }) }, { mix: rainbow(), flash: node('animator', { Seconds: 1, Mode: 'Go and come back' }) }, { turned: strip('Turns'), placed: strip('Placed') }], wires: 'puck.Turns > mix.Value; puck.Placed > flash.Play; mix.Colour > turned.Colour; flash.Value > placed.Colour' }),
  patch({ use: of('table-object'), title: 'TableObject: a thing on the table', show: 'table', objects: { stone: { name: 'Stone', width: 120, depth: 80 } }, tryThis: 'Turn the wheel over the stone: the colour goes with it. Double-click the stone: the strip Here gets cold.',
    notes: ['The room has a list of its objects. Click the node to see the name and the size of this one.', 'Only the simulated table knows objects today. A real table does not see them yet.'],
    columns: [{ stone: node('table-object', { Object: 'stone' }) }, { mix: rainbow(), soft: node('damper') }, { warm: coldToWarm() }, { turned: strip('Turns'), here: strip('Here') }], wires: 'stone.Turns > mix.Value; stone.Here > soft.Input; soft.Output > warm.Value; mix.Colour > turned.Colour; warm.Colour > here.Colour' }),
  patch({ use: of('touches'), title: 'Touches: the fingers on the table', show: 'table', tryThis: 'Put a finger on the table and pull it: the kite follows. Tap shortly: it shines.',
    notes: ['At is the place of your finger. When you lift it, the last place stays.', 'Count says how many fingers there are. Tapped is an event: a finger that comes and goes at once.'],
    columns: [{ touches: node('touches') }, { place: node('transform-2d'), shine: node('animator', { Seconds: 1, Mode: 'Go and come back' }) }, { kite: scene(), layer: layer() }, { table: table() }], wires: 'touches.At > place.At; touches.Tapped > shine.Play; kite.Scene > layer.Scene; place.Transform > layer.Transform; shine.Value > layer.Glow; layer.3D Scene > table.3D Scene' }),
  patch({ use: of('idle'), title: 'Idle: nobody is there', show: 'table', tryThis: 'Do not touch the table for 3 seconds: the strip gets cold. Then touch it.',
    notes: ['Active is on while somebody uses the table. After 3 seconds without a hand it goes off.', 'In a real piece take 60 seconds or more. Goes Idle can bring the story back to its beginning.'],
    columns: [{ idle: node('idle', { Seconds: 3 }) }, { soft: node('damper') }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'idle.Active > soft.Input; soft.Output > mix.Value; mix.Colour > lamps.Colour' }),
  // ── outputs ──
  patch({ use: of('table'), title: 'Table: what lies on what', show: 'table', tryThis: 'Look at the table: the page of the puck stands above the kite. Move the puck onto the kite.',
    notes: ['3D Scene is the picture on the table. Puck UI is drawn above it, around the pucks.', 'Background is for a scene that is always there: the ground, and the light on it.'],
    pucks: [startPuck()], columns: [{ kite: scene(), wave: node('lfo', undefined, is({ Speed: 0.3 })), place: node('transform-2d', undefined, is(aside)) }, { puck: { use: 'puck:menu' }, layer: layer() }, { table: table() }],
    wires: 'puck.Puck UI > table.Puck UI; kite.Scene > layer.Scene; wave.Wave > layer.Glow; place.Transform > layer.Transform; layer.3D Scene > table.3D Scene' }),
  patch({ use: of('screen'), title: 'Screen: a picture on a wall', show: 'outputs', tryThis: 'Two walls show the same film at the same moment. Remove one wire: that wall is black.',
    notes: ['Each Screen node is one projector or one monitor. Its setting Output says which one.', 'One picture can go to many screens. The film plays only once.'],
    columns: [{ film: film('embers') }, { play: node('timeline', { Length: FILM_MS, Loop: true }) }, { left: screen('Left'), right: screen('Right') }], wires: 'film.Film > play.Film 1; play.Picture > left.Picture; play.Picture > right.Picture' }),
  patch({ use: of('ndi-sender'), title: 'NDISender: a picture for another PC', show: 'outputs', tryThis: 'Compare Wall and Stream. Then set Speed of the LFO to 1: the film in Stream changes its size faster.',
    notes: ['Other programs, also on another PC, find it by its name: "ArtLux Interactive - Stream". No window is needed.', 'What goes out can be another picture than the one on the wall. Here it grows and shrinks.', 'A help sends nothing. In your project, add a sender in Outputs and switch on Send to the room.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })), film: film('embers') }, { size: node('transform-2d'), play: node('timeline', { Length: FILM_MS, Loop: true }) }, { move: node('transform-video') }, { wall: screen(), stream: sender('ndi', 'Stream') }],
    wires: 'wave.Wave > size.Scale X; wave.Wave > size.Scale Y; film.Film > play.Film 1; play.Picture > wall.Picture; play.Picture > move.Picture; size.Transform > move.Transform; move.Picture > stream.Picture' }),
  patch({ use: of('spout-sender'), title: 'SpoutSender: a picture for this PC', show: 'outputs', tryThis: 'Watch Feed change its colour. Then click ValueToColour and choose another Colour 1.',
    notes: ['Another program on this PC takes the picture, such as vvvv or TouchDesigner. Spout is only on Windows.', 'A help sends nothing. In your project, add a sender in Outputs and switch on Send to the room.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { mix: coldToWarm() }, { fill: node('fill') }, { feed: sender('spout', 'Feed') }], wires: 'wave.Wave > mix.Value; mix.Colour > fill.Colour; fill.Picture > feed.Picture' }),
  patch({ use: of('led-strip'), title: 'LEDStrip: a colour, or a film', show: 'outputs', tryThis: 'Compare the two strips. Then click the strip Film and pull the two round handles: its lights read another place.',
    notes: ['Colour gives all lights the same colour.', 'Picture gives each light its own colour, read from the film along a line. Here it is the lower edge.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { film: film('embers'), mix: coldToWarm() }, { play: node('timeline', { Length: FILM_MS, Loop: true }), plain: strip('Plain') }, { wall: screen(), read: strip('Film', { From: { x: 0, y: 0.85 }, To: { x: 1, y: 0.85 }, Width: 0.2 }) }], wires: 'film.Film > play.Film 1; play.Picture > wall.Picture; play.Picture > read.Picture; wave.Wave > mix.Value; mix.Colour > plain.Colour' }),
  patch({ use: of('dmx-light'), title: 'DMXLight: lamps, and a moving head', show: 'outputs', tryThis: 'No lamp is needed: the windows show the light. Change Count of the LinearSpread, then the Tilt of the head.',
    notes: ['Row is one output with six equal lamps. A list gives each lamp its own value: here its colour, and its place in the wave.', 'Head turns: Pan and Tilt are degrees. The window shows it from above, and the disc is where its light falls.', 'Which lamp it is, and its DMX address, stand in Outputs. The inputs of the node come from there.'],
    columns: [{ six: node('linear-spread', undefined, is({ Centre: 0.5, Width: 1, Count: 6 })) }, { wave: node('lfo', undefined, is({ Speed: 0.3 })), slow: node('lfo', undefined, is({ Speed: 0.1 })) }, { all: rainbow(), round: node('map-range', undefined, is({ 'Out Min': -90, 'Out Max': 90 })) }, { row: light('Row'), head: light('Head', is({ Dimmer: 1, Colour: WARM, Tilt: 50 })) }],
    wires: 'six.Values > wave.Shift; six.Values > all.Value; wave.Wave > row.Dimmer; all.Colour > row.Colour; slow.Wave > round.Input; round.Output > head.Pan' }),
  // ── channels ──
  patch({ use: 'channel', title: 'Channel: a value with a name', show: 'table', tryThis: 'Pull the knob around the puck. Both strips follow, and no wire goes from the puck to them.',
    notes: ['A channel is a value that everybody can read. This one is called "light".', 'The Dial on the puck writes it. Two inputs follow it: Value and Colour. That is all.'],
    channels: { light: channel('light', 'number', 0.3, { min: 0, max: 1 }) }, pucks: [puckUI('menu', 'PuckUI', { light: node('dial', { 'On Page': 'Menu', Channel: 'light' }, { name: 'Light' }) })],
    columns: [{ puck: { use: 'puck:menu' } }, { table: table(), mix: { ...coldToWarm(), ...follows('Value', 'light') } }, { colour: strip('Colour'), value: strip('Value', undefined, follows('Colour', 'light')) }], wires: 'puck.Puck UI > table.Puck UI; mix.Colour > colour.Colour' }),
  // ── help ──
  patch({ use: of('note'), title: 'Note: words on the canvas', show: 'outputs', tryThis: 'Double-click this text and write something. The light goes on as before.',
    notes: ['This is a Note. It does nothing: the piece is the same without it.', 'Say WHY, not what. "Slow, because people read here" helps you in a year. "An LFO" does not.'],
    columns: [{ wave: node('lfo', undefined, is({ Speed: 0.2 })) }, { mix: coldToWarm() }, { lamps: strip() }], wires: 'wave.Wave > mix.Value; mix.Colour > lamps.Colour' }),
];
