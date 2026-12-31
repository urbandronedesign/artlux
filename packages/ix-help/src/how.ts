// How to make what people look for and no node does alone: snow, a chart, a score. Each belongs to a node (`use`), stands behind it in Learn, and is found by its `words`.
// The key is `how:<word>`. A few good ones: what one node does is its own patch, and what a person wants ready is a block of the Library.
import type { HelpPatch, Machine } from '@artlux/ix-contracts';
import { automata, channel, clips, DARK, film, follows, image, is, node, of, patch, puckUI, rgb, screen, strip, table, tracked, WARM } from './make.ts';
import type { Idea } from './make.ts';
import { clock, look, r2, r3, to, wave, with_, words } from './draw.ts';
import { LAND } from './codes.ts';

const how = (word: string, find: string, idea: Omit<Idea, 'use' | 'show'> & { show?: Idea['show'] }): HelpPatch => ({ ...patch({ use: word === 'automata' ? word : of(word), show: 'outputs', ...idea }), words: find });
/** Its states in rows, so that the drawing of four is not a long strip. */
const inRows = (m: Machine, wide = 2): Machine => ({ ...m, states: Object.fromEntries(Object.entries(m.states).map(([id, s], i) => [id, { ...s, at: [i % wide * 240, Math.floor(i / wide) * 130] as [number, number] }])) });

/** One tap is on, the next one off: a help makes no noise by itself. */
const onOff = () => node('counter', { Mode: 'Wrap' }, is({ Max: 1 }));
const flat = () => node('renderer-2d', { Size: 'As the screen' }, is({ Background: DARK, Transparent: false }));
/** The smallest whole patch: one number, one event, one sound. */
const BELL = String.raw`#N canvas 60 60 640 420 12;
#X text 20 20 pin pitch 440 100 2000 How high the bell is \, in Hz.;
#X text 320 20 event strike Strikes the bell once.;
#X obj 20 60 r pitch;
#X obj 320 60 r strike;
#X obj 20 160 osc~ 440;
#X obj 140 110 * 2.76;
#X obj 140 160 osc~ 1214;
#X msg 320 110 1 4 \, 0 1800 4;
#X obj 320 160 vline~;
#X obj 320 210 *~;
#X obj 140 210 *~ 0.4;
#X obj 20 260 *~;
#X obj 20 310 *~ 0.35;
#X obj 20 360 dac~ 1 2;
#X connect 2 0 4 0;
#X connect 2 0 5 0;
#X connect 5 0 6 0;
#X connect 3 0 7 0;
#X connect 7 0 8 0;
#X connect 8 0 9 0;
#X connect 8 0 9 1;
#X connect 6 0 10 0;
#X connect 4 0 11 0;
#X connect 10 0 11 0;
#X connect 9 0 11 1;
#X connect 11 0 12 0;
#X connect 12 0 13 0;
#X connect 12 0 13 1;
`;

export const HOW_HELP: Record<string, HelpPatch> = {
  'pd-water': how('pd-sound', 'realistic water, sea sound, waves, lapping, hull, boat sound, shore', { title: 'PdSound: water at a boat', show: 'table', tryThis: 'Tap the table with one finger: you hear the sea, and it slaps at the boat. Then click Water and set Rush to 1: the boat goes.',
    notes: ['The boat is seen when the sound plays. One Wave lifts it and goes into Rise too.', 'Sea: how high the waves are. Lapping: the slaps. Hull: how hollow the boat answers.', 'Wave is an event: a tap or a button there makes one wave break beside you.'],
    columns: [{ touches: node('touches') }, { wave: wave(0.15), count: onOff() }, { high: to('Up and down', 160, -160), water: node('pd-sound', { Patch: 'Water' }, { name: 'Water' }) }, { place: node('transform-2d') }, { boat: node('rectangle', undefined, is({ Width: 700, Height: 160, Round: 60 })) }, { view: flat() }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.At Max > water.Enabled; wave.Wave > water.Rise; water.Playing > place.Scale X; wave.Wave > high.Input; high.Output > place.Translate Y; place.Transform > boat.Transform; boat.Layer > view.Layers; view.Picture > wall.Picture' }),
  'pd-turbine': how('pd-sound', 'realistic turbine, windmill, rotor sound, blades, swish, far away', { title: 'PdSound: the blade that one hears', show: 'table', tryThis: 'Tap the table with one finger: each blade swishes on its way down. Then click Turbine and set Distance to 2000: it is far away.',
    notes: ['One angle turns the rotor and goes into Angle. So sound and picture cannot run apart. Speed does not count then.', 'Distance is in metres. Far away it is quieter and duller, so do not make Volume smaller too.', 'Swish is how much each blade stands out, Hum the machine, Tower the soft thump at the tower.'],
    columns: [{ touches: node('touches'), degrees: with_('stopwatch', { Speed: 60 }, 'Degrees') }, { count: onOff() }, { turbine: node('pd-sound', { Patch: 'Turbine' }, { name: 'Turbine' }), three: node('add', undefined, is({ B: [0, 120, 240] })) }, { turn: node('transform-2d') }, { rotor: node('rectangle', undefined, is({ At: { x: 0, y: -220 }, Width: 50, Height: 420, Round: 25 })) }, { view: flat() }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.At Max > turbine.Enabled; degrees.Time > turbine.Angle; degrees.Time > three.A; turbine.Playing > turn.Scale X; three.Result > turn.Rotation; turn.Transform > rotor.Transform; rotor.Layer > view.Layers; view.Picture > wall.Picture' }),
  'pd-own': how('pd-sound', 'make my own sound, pd file, puredata tutorial, bell, first patch, write a patch', { title: 'PdSound: your own patch, a bell', show: 'table', tryThis: 'Tap the table with one finger: the bell rings. Turn the puck, and tap again: it is higher.',
    notes: ['The patch has [r pitch] and [r strike]. So the node has the pins Pitch and Strike.', 'A comment in the patch says the rest: "pin pitch 440 100 2000 How high it is", or "event strike Strikes it".', 'Click Bell, then Copy the patch. Paste it into a text file that ends with .pd. Change it in Pure Data, then Take a .pd file.'],
    columns: [{ touches: node('touches'), puck: node('puck') }, { high: with_('map-range', { 'In Max': 360, 'Out Min': 220, 'Out Max': 1200 }, 'Hz') }, { bell: node('pd-sound', { Patch: BELL }, { name: 'Bell' }), warm: with_('map-range', { 'In Min': 220, 'In Max': 1200, 'Out Min': 0, 'Out Max': 1 }, 'How high') }, { lamps: strip() }],
    wires: 'touches.Tapped > bell.Strike; puck.Angle > high.Input; high.Output > bell.Pitch; high.Output > warm.Input; bell.Playing > warm.Out Max; warm.Output > lamps.Colour' }),
  room: how('puck', 'units, picture under puck, ring around puck, draw at puck, mm to picture, millimetres, puck in 2d', { title: 'A picture makes room for a puck', show: 'table', tryThis: 'Move the puck: the lines make room for it. Turn the puck: they turn too. Lift it: they come back.',
    notes: ['Units of the Puck is on Picture. So At fits what a Renderer draws, and the picture lies right under the puck.', 'Here is the Strength. The Damper makes it soft, so nothing jumps when the puck comes or goes.', 'The Renderer has the size of the table. Its picture is the Background there.'],
    columns: [{ puck: node('puck', { Which: '1', Units: 'Picture' }), grid: with_('grid-spread', { Columns: 27, Rows: 15, Width: 1680, Height: 900 }) }, { soft: with_('damper', { Time: 0.3 }) }, { room: with_('push-away', { Radius: 170 }) }, { place: node('transform-2d') }, { line: with_('rectangle', { Width: 40, Height: 8 }, 'Line') }, { sheet: node('renderer-2d', { Size: 'As the screen' }, is({ Background: DARK, Transparent: false })) }, { table: table() }],
    wires: 'puck.At > room.Places; puck.Here > soft.Input; soft.Output > room.Strength; grid.Points > room.Points; room.Points > place.At; puck.Angle > place.Rotation; place.Transform > line.Transform; line.Layer > sheet.Layers; sheet.Picture > table.Background' }),
  spring: how('damper', 'spring, springy, bouncy, swing back, overshoot, wobble, jelly, lively movement', { title: 'Spring: too far, and back', tryThis: 'Watch the ball swing each time it arrives. Then set Bounce to 0: it only stops softly.',
    notes: ['The wave jumps from one side to the other. The Damper follows it.', 'Bounce near 1 swings for a long time. Time says how fast it is.', 'With Kind, a Damper also follows a place, a colour or an angle.'],
    columns: [{ jump: node('lfo', { Shape: 'Square' }, is({ Speed: 0.3 })) }, { side: to('Side', -500, 500) }, { swing: with_('damper', { Time: 0.4, Bounce: 0.7 }) }, { place: node('transform-2d') }, { ball: with_('circle', { Radius: 120 }) }, { sheet: r2() }],
    wires: 'jump.Wave > side.Input; side.Output > swing.Input; swing.Output > place.Translate X; place.Transform > ball.Transform; ball.Layer > sheet.Layers' }),
  typewriter: how('text-2d', 'typewriter, letter by letter, text writes itself, subtitles, story text, reveal text', { title: 'Typewriter: a text writes itself', tryThis: 'Watch the words come, letter by letter. Then click LFO and set Speed to 0.3: it writes quicker.',
    notes: ['Part says how many letters are there. 0.5 is half of them, 1 is all.', 'More gets to 1 before the wave ends, so there is time to read it all.', 'For one time only: an Animator, with an event on Play. Its Value goes to Part.'],
    columns: [{ wave: wave(0.12) }, { more: with_('map-range', { 'In Max': 0.7, 'Out Max': 1 }, 'More') }, { text: words('One night the sea was quiet.\nNobody was there but the moon.', 80) }, { renderer: r2() }], wires: 'wave.Phase > more.Input; more.Output > text.Part; text.Layer > renderer.Layers' }),
  winner: how('sum', 'winner, who wins, highest score, best, leader, first place', { title: 'Winner: a number and its name', tryThis: 'Watch the bars. The name of the highest one stands on top. Then set Speed to 0.5: the winner changes more often.',
    notes: ['Largest At of Sum says where the largest number stands: 0 is the first.', 'GetSlice takes the name at the same place. So both lists need the same order.', 'Here waves play the points. Of two alike the first one wins.'],
    columns: [{ row: with_('grid-spread', { Columns: 3, Rows: 1, Width: 1000 }) }, { waves: wave(0.15, 'Points') }, { high: to('High', 60, 450), names: node('io-box', { Kind: 'List', List: 'Ada, Ben, Cleo' }, { name: 'Names' }) }, { most: node('sum') }, { who: node('get-slice', { Kind: 'Text' }) }, { bars: with_('rectangle', { Width: 200 }), says: words('', 160, { At: { x: 0, y: -380 } }) }, { sheet: r2() }],
    wires: 'row.X > waves.Shift; waves.Wave > high.Input; high.Output > most.Input; most.Largest At > who.Index; names.Output > who.List; high.Output > bars.Height; row.Points > bars.At; who.Value > says.Text; bars.Layer > sheet.Layers; says.Layer > sheet.Layers' }),
  chart: how('rectangle', 'chart, graph, diagram, bars, plot data, statistics, survey', { title: 'Chart: bars out of a list', tryThis: 'Watch the bars rise. Then click Data and write other numbers in List, with a comma between them.',
    notes: ['Data is a list. A list on Height makes one bar for each number: there is only one Rectangle.', 'High says how much a number counts. Here 10 is the highest, and In Max is 10.', 'All bars have their middle at the lower edge of the sheet. So only the upper half is seen.'],
    columns: [{ data: node('io-box', { Kind: 'List', List: '3, 7, 5, 9, 6, 8' }, { name: 'Data' }), wave: wave(0.1) }, { rise: node('multiply'), row: with_('linear-spread', { Width: 1500, Count: 6 }, 'Row') }, { high: with_('map-range', { 'In Max': 10, 'Out Max': 1700 }, 'High'), foot: with_('transform-2d', { 'Translate Y': 500 }, 'Foot') }, { bars: with_('rectangle', { Width: 170 }) }, { sheet: r2() }],
    wires: 'data.Output > rise.A; wave.Wave > rise.B; rise.Result > high.Input; row.Values > foot.Translate X; high.Output > bars.Height; foot.Transform > bars.Transform; bars.Layer > sheet.Layers' }),
  snow: how('random-spread', 'snow, snowfall, winter, rain, falling, flakes, particles, confetti', { title: 'Snow: many dots that fall', tryThis: 'Watch the snow fall. Then click Across and set Count to 400: it snows harder.',
    notes: ['Across says where each flake falls. Start gives each its own moment, or all would fall in one line.', 'The Phase of the LFO goes from 0 to 1 again and again. Down makes the way from top to bottom of it.', 'Sizes makes small and large flakes. Speed 0.5 and long thin Rectangles are rain.'],
    columns: [{ start: with_('random-spread', { Width: 1, Seed: 2, Count: 200 }, 'Start'), sizes: with_('random-spread', { Centre: 11, Width: 14, Seed: 3, Count: 200 }, 'Sizes') }, { fall: wave(0.07, 'Fall') }, { across: with_('random-spread', { Width: 1900, Count: 200 }, 'Across'), down: to('Down', -530, 530) }, { place: node('point-join') }, { flakes: node('points') }, { sheet: r2('16283f') }],
    wires: 'start.Values > fall.Shift; fall.Phase > down.Input; across.Values > place.X; down.Output > place.Y; place.Point > flakes.Points; sizes.Values > flakes.Size; flakes.Layer > sheet.Layers' }),
  dust: how('particle-system', 'dust, dust in light, snow in 3d, falling snow, plankton, spores, pollen, floating, atmosphere', { title: 'Dust: small things in light, and snow', tryThis: 'Watch the ball go through the dust. Then click ParticleSystem: set Drift Y to -90, Size to 12 and Blend to Cover. Now it snows.',
    notes: ['Nothing is wired to From: so the dust fills its space. Size X, Y and Z say how large that is.', 'Blend is on Light, because dust is bright. Snow hides what is behind it: Cover.', 'The ball is wired to Obstacles too: no dust goes through it.'],
    columns: [{ wave: wave(0.06) }, { way: to('Way', -420, 420) }, { place: node('transform-3d') }, { ball: with_('sphere', { Radius: 120 }, 'Ball'), dust: with_('particle-system', { Count: 4000, Size: 5, Colour: rgb('ffdca8'), Blend: 'Light', Opacity: 0.6, Turbulence: 15, 'Size X': 1500, 'Size Y': 900, 'Size Z': 800, Radius: 125 }) }, { lamp: with_('spot-light', { X: 500, Y: 700, Z: 500, Intensity: 3 }) }, { renderer: r3() }],
    wires: 'wave.Wave > way.Input; way.Output > place.Translate X; place.Transform > ball.Transform; place.Transform > dust.Obstacles; ball.Entity > renderer.Scene; lamp.Entity > renderer.Scene; dust.Entity > renderer.Scene' }),
  slides: how('timeline', 'slideshow, slides, slide show, gallery, images in a row', { title: 'Slideshow: pictures one after the other', tryThis: 'Watch three pictures come and go. Then double-click the Timeline, and pull the arrow along its track.',
    notes: ['Each picture is a clip. It lies one second over the next one, and its fade makes the change soft.', 'Two tracks are enough: one picture here, the next one there, and so on.', 'A film can stand between images. For slides with a button there is the block Slides in the Library.'],
    columns: [{ hills: image('hills.jpg'), arrow: image('arrow.png'), fire: film('embers') }, { play: tracked(['Hills', 'Arrow', 'Fire'], [clips('Front', ['Arrow', 2, 5.5, 1]), clips('Back', ['Hills', 0, 3, 0], ['Fire', 4.5, 8, 0])]) }, { wall: screen() }],
    wires: 'hills.Picture > play.Hills; arrow.Picture > play.Arrow; fire.Film > play.Fire; play.Picture > wall.Picture' }),
  score: how('automata', 'score, points, progress, quest, collect, found all, game, win, achievement, level', { title: 'Score: five taps, and it is won', show: 'table', tryThis: 'Tap the table with one finger, five times. It counts, and then it is warm for 4 seconds.',
    notes: ['The score is a channel. The state Hit adds 1 to it, and Start sets it to 0.', 'Two arrows leave Hit. The first one asks: is the score above 4? If not, the other one goes on to Play.', 'Change what counts: a button, a puck or a thing that one finds can say the word tap too.'],
    channels: { score: channel('score', 'number', 0, { write: 'logic' }), light: channel('light', 'colour', DARK, { write: 'logic' }) },
    columns: [{ touches: node('touches') }, { logic: automata('Game', inRows({ first: 'start',
      states: { start: { name: 'Start', at: [0, 0], sets: [{ channel: 'score', to: 0 }, { channel: 'light', to: DARK }] }, hit: { name: 'Hit', at: [0, 0], sets: [{ channel: 'score', add: 1 }] }, won: { name: 'Won', at: [0, 0], sets: [{ channel: 'light', to: WARM }] }, play: { name: 'Play', at: [0, 0] } },
      arrows: [{ id: 'a1', from: 'start', to: 'hit', when: { word: 'tap' } }, { id: 'a2', from: 'hit', to: 'won', when: { after: 100 }, if: { all: [{ channel: 'score', op: 'above', value: 4 }] } }, { id: 'a3', from: 'hit', to: 'play', when: { after: 100 } }, { id: 'a4', from: 'play', to: 'hit', when: { word: 'tap' } }, { id: 'a5', from: 'won', to: 'start', when: { after: 4000 } }] })) },
      { says: node('format-text', undefined, { in: { Text: { value: '{A} of 5' }, A: { channel: 'score' } } }) }, { text: words('', 200, { At: { x: 0, y: -300 } }) }, { sheet: node('renderer-2d', undefined, { in: { Transparent: { value: false }, Background: { channel: 'light' } } }) }, { table: table() }],
    wires: 'touches.Tapped > logic.tap; says.Result > text.Text; text.Layer > sheet.Layers; sheet.Picture > table.Background' }),
  chance: how('automata', 'by chance, random story, coin, heads or tails, luck, surprise story, random scene, fortune', { title: 'A story by chance: sun or moon', show: 'table', tryThis: 'Tap the table with one finger, a few times. It gets the colour of the sun or of the moon, and nobody knows which one comes.',
    notes: ['An arrow cannot throw dice. Random does it: with Whole on, and To at 1, it gives 0 or 1.', 'The number goes into the channel "dice". A moment later the arrows of Toss ask: is it 1?', 'For three ways, set To to 2 and add a state. Its arrow asks for 2.'],
    channels: { dice: channel('dice', 'number', 0, { min: 0, max: 1 }), sky: channel('sky', 'colour', DARK, { write: 'logic' }) },
    columns: [{ touches: node('touches') }, { dice: node('random', { Whole: true }, is({ To: 1 })) }, { next: node('channel', { Channel: 'dice' }) }, { story: automata('Story', { first: 'toss', states: { toss: { name: 'Toss', at: [0, 65] }, sun: { name: 'Sun', at: [280, 0], sets: [{ channel: 'sky', to: rgb('ffc53d') }] }, moon: { name: 'Moon', at: [280, 130], sets: [{ channel: 'sky', to: rgb('27408b') }] } },
      arrows: [{ id: 'a1', from: 'toss', to: 'sun', when: { after: 200 }, if: { all: [{ channel: 'dice', op: 'is', value: 1 }] } }, { id: 'a2', from: 'toss', to: 'moon', when: { after: 200 } }, { id: 'a3', from: 'sun', to: 'toss', when: { word: 'tap' } }, { id: 'a4', from: 'moon', to: 'toss', when: { word: 'tap' } }] }) }, { colour: { ...node('fill'), ...follows('Colour', 'sky') } }, { table: table() }],
    wires: 'touches.Tapped > dice.Roll; dice.Value > next.Value; touches.Tapped > story.tap; colour.Picture > table.Background' }),
  colour: how('from-hsl', 'colour picker, choose a colour, colour wheel, hue, pick a colour', { title: 'Colour picker: a colour with one finger', show: 'table', tryThis: 'Pull the knob around the puck. The lamps and the wall go through all colours.',
    notes: ['The Dial writes a number from 0 to 1 into the channel "hue".', 'FromHSL makes a colour of it. Lightness 0.5 is the full colour, and 0.8 is a pale one.', 'Add a second Dial for Lightness, and one can choose dark and bright too.'],
    channels: { hue: channel('hue', 'number', 0.6, { min: 0, max: 1 }) }, pucks: [puckUI('menu', 'PuckUI', { hue: node('dial', { 'On Page': 'Menu', Channel: 'hue' }, { name: 'Colour' }) })],
    columns: [{ puck: { use: 'puck:menu' }, mix: { ...node('from-hsl'), ...follows('Hue', 'hue') } }, { table: table(), plain: node('fill') }, { wall: screen(), lamps: strip() }], wires: 'puck.Puck UI > table.Puck UI; mix.Colour > plain.Colour; mix.Colour > lamps.Colour; plain.Picture > wall.Picture' }),
  window: how('camera', 'lens shift, off axis, window, parallax, peep box, diorama, 3d table, depth illusion, head tracking', { title: 'Window: the eye moves, the frame stays', tryThis: 'Watch the frame: it stays still, and the ring behind it moves. Then click Way and set Out Max to 0: the frame moves too.',
    notes: ['The camera goes left and right, and its target too. So it always looks straight ahead.', 'Shift X brings the picture back: minus the way, divided by the width of the picture at the frame. Here 300 of 1767.', 'So a flat table looks like a deep box. When the eye is too high, use Y and Shift Y.'],
    columns: [{ wave: wave(0.15) }, { way: to('Way', -300, 300), back: to('Back', 0.17, -0.17) }, { camera: look(0, 0, 1200), place: with_('transform-3d', { 'Translate Z': -700 }) }, { ring: with_('torus', { Radius: 260, Thickness: 90 }, 'Ring'), frame: with_('path-3d', { 'SVG Path': 'M0 0H1400V800H0Z M40 40V760H1360V40Z', Size: 1400, Depth: 20 }, 'Frame') }, { renderer: r3() }],
    wires: 'wave.Wave > way.Input; wave.Wave > back.Input; way.Output > camera.X; way.Output > camera.Target X; back.Output > camera.Shift X; place.Transform > ring.Transform; ring.Entity > renderer.Scene; frame.Entity > renderer.Scene; camera.Camera > renderer.Camera' }),
  land: how('shader-material', 'terrain, landscape, mountains, heightmap, hills, flight, relief', { title: 'Landscape: fly over mountains', tryThis: 'Watch the mountains go by. Then click Land and set Height to 600: they are steep.',
    notes: ['The land is a flat Plane with very many corners. Its surface pushes each corner up, by noise.', 'Way comes from a Stopwatch. Set its Speed to 3, and you fly faster. The colour comes from the code too.', 'Detail of the Plane says how many corners there are. With few of them the mountains are rough.'],
    columns: [{ seconds: clock() }, { surface: node('shader-material', { Code: LAND }, { name: 'Land' }), fog: with_('fog', { Colour: rgb('0b1026'), Near: 1200, Far: 3000 }) }, { ground: with_('plane', { Width: 5000, Height: 4000, Detail: 200 }), camera: look(0, 700, 1500) }, { sun: with_('directional-light', { X: 900, Y: 500, Z: -300, Intensity: 2.5 }) }, { renderer: r3() }],
    wires: 'seconds.Time > surface.Way; surface.Material > ground.Material; ground.Entity > renderer.Scene; sun.Entity > renderer.Scene; fog.Entity > renderer.Scene; camera.Camera > renderer.Camera' }),
};
