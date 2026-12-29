// The patches of sound, camera and microphone. A help that opens must not make a noise, light the lamp of a camera or listen: each of them waits for a tap.
import { PD_STARTER } from '@artlux/ix-contracts';
import type { HelpPatch } from '@artlux/ix-contracts';
import { coldToWarm, colours, DARK, image, is, node, of, patch, screen, strip, WARM } from './make.ts';

/** One tap is on, the next one off. */
const onOff = () => node('counter', { Mode: 'Wrap' }, is({ Max: 1 }));
const flat = () => node('renderer-2d', { Size: 'As the screen' }, is({ Background: DARK, Transparent: false }));
export const AV_HELP: HelpPatch[] = [
  patch({ use: of('audio-player'), title: 'AudioPlayer: a sound at each touch', show: 'table', tryThis: 'Tap the table with one finger. A bell sounds, and the strip shines as loud as the bell is. Then set Speed to 0.5.',
    notes: ['Play is wired, so the sound waits for it. Without that wire it plays by itself when the block begins.', 'Again says what a second tap does: from the beginning, or a second bell over the first.', 'Level is how loud it is now. Use it for lights and shapes.'],
    columns: [{ touches: node('touches') }, { bell: node('audio-player', { File: 'assets/bell.wav', Again: 'Over it' }, { name: 'Bell' }) }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > bell.Play; bell.Level > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('video-in'), title: 'VideoIn: the camera of this PC', show: 'table', tryThis: 'Tap the table with one finger: the camera opens. Tap again: it is closed, and its light goes off.',
    notes: ['While the camera is closed you see a still picture. Nothing is recorded, and nothing is sent.', 'Camera is empty: that is the first one of this PC. Click VideoIn to choose another one by its name.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { hills: image('hills.jpg'), camera: node('video-in') }, { choose: node('choose', { Kind: 'Picture' }) }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.At Max > camera.Enabled; camera.Running > choose.Which; hills.Picture > choose.Input 1; camera.Picture > choose.Input 2; choose.Output > wall.Picture' }),
  patch({ use: of('audio-in'), title: 'AudioIn: how loud it is in the room', show: 'table', tryThis: 'Tap the table with one finger: the microphone listens. Clap your hands, then hum. Tap again: it is closed.',
    notes: ['Nobody hears it, and nothing is recorded or sent. It only gives numbers.', 'Loud is all of it. Low is the bass, high is what hisses.', 'The strips stay cold? Set Gain higher.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { ear: node('audio-in') }, { all: coldToWarm() }, { loud: strip('Loud'), low: strip('Low'), high: strip('High') }],
    wires: 'touches.Tapped > count.Up; count.At Max > ear.Enabled; ear.Level > all.Value; all.Colour > loud.Colour; ear.Bass > low.Colour; ear.Treble > high.Colour' }),
  // Those that are computed. The picture moves from the start, the sound waits for the tap.
  patch({ use: of('wind-sound'), title: 'WindSound: hear what moves the grass', show: 'table', tryThis: 'Tap the table with one finger: you hear the wind. Tap again: it fades out. Then set Strength to 1.',
    notes: ['No recording: the wind is computed, and it never repeats.', 'Gust is how strong it is now. Wire it to what the wind moves.', 'Howl is the whistling around ropes and masts.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { wind: node('wind-sound', undefined, is({ Gusts: 1 })) }, { bend: node('map-range', undefined, is({ 'Out Max': 50 })) }, { place: node('transform-2d', undefined, is({ At: [-600, -400, -200, 0, 200, 400, 600].map(x => ({ x, y: 300 })) })) }, { grass: node('rectangle', undefined, is({ At: { x: 0, y: -250 }, Width: 30, Height: 500, Round: 15 })) }, { view: flat() }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.Value > wind.Volume; wind.Gust > bend.Input; bend.Output > place.Rotation; place.Transform > grass.Transform; grass.Layer > view.Layers; view.Picture > wall.Picture' }),
  patch({ use: of('turbine-sound'), title: 'TurbineSound: hear the blade you see', show: 'table', tryThis: 'Tap the table with one finger: each blade swishes on its way down. Then set Distance to 1500, and Speed to 15.',
    notes: ['Angle turns the rotor, so picture and sound cannot run apart.', 'Does your rotor turn already? Then wire its angle into Rotor, and Speed does not count.', 'One node is one turbine. For many far away, one or two are enough.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { turbine: node('turbine-sound') }, { three: node('add', undefined, is({ B: [0, 120, 240] })) }, { turn: node('transform-2d') }, { rotor: node('rectangle', undefined, is({ At: { x: 0, y: -220 }, Width: 50, Height: 420, Round: 25 })) }, { view: flat() }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.Value > turbine.Volume; turbine.Angle > three.A; three.Result > turn.Rotation; turn.Transform > rotor.Transform; rotor.Layer > view.Layers; view.Picture > wall.Picture' }),
  patch({ use: of('water-sound'), title: 'WaterSound: the sea under a boat', show: 'table', tryThis: 'Tap the table with one finger: you hear the sea, and how it slaps at the boat. Then set Rush to 1: the boat goes fast.',
    notes: ['Rise lifts the boat here. The water slaps when the boat moves.', 'Sea is the water all around. Lapping is what one hears at the hull.', 'Rush is the water along a boat that goes.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { water: node('water-sound', undefined, is({ Sea: 0.6 })) }, { high: node('map-range', undefined, is({ 'In Min': -1, 'Out Min': 200, 'Out Max': -200 })) }, { place: node('transform-2d') }, { boat: node('rectangle', undefined, is({ Width: 700, Height: 160, Round: 60 })) }, { view: flat() }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.Value > water.Volume; water.Rise > high.Input; high.Output > place.Translate Y; place.Transform > boat.Transform; boat.Layer > view.Layers; view.Picture > wall.Picture' }),
  patch({ use: of('underwater-sound'), title: 'UnderwaterSound: a sea bed comes alive', show: 'table', tryThis: 'Tap the table with one finger: you hear the sea from below, and it begins to crackle. Tap again: it goes. Then set Depth to 1.',
    notes: ['The more life there is, the louder the sea bed: wire how much has grown into Crackle and Fish.', 'Water is the dull sea around. With Water at 0 only the animals are left, and SoundPlace gives them a place.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { life: node('damper', undefined, is({ Time: 2 })) }, { sea: node('underwater-sound', undefined, is({ Water: 0.3 })) }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > count.Up; count.At Max > sea.Enabled; count.Value > life.Input; life.Output > sea.Crackle; life.Output > sea.Fish; sea.Playing > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('engine-sound'), title: 'EngineSound: it starts, and it stops', show: 'table', tryThis: 'Tap the table with one finger: the engine starts, and the lamps get warm. Tap again: it runs down. Then set Cylinders to 1.',
    notes: ['Speed goes softly from 0 to 1100, through a Damper. That is the start of the engine.', 'Load is how hard it works. For a boat that leaves, let Speed and Load rise together.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { soft: node('damper', undefined, is({ Time: 1.5 })) }, { fast: node('map-range', undefined, is({ 'Out Max': 1100 })) }, { engine: node('engine-sound') }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > count.Up; count.Value > soft.Input; soft.Output > fast.Input; fast.Output > engine.Speed; engine.Playing > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('noise-sound'), title: 'NoiseSound: a puff of steam', show: 'table', tryThis: 'Tap the table with one finger: it hisses once. Then set Low to 40 and High to 300: now it is a dull thud.',
    notes: ['Play is wired, so the sound waits for it. Without that wire it sounds all the time, as a waterfall does.', 'Low and High say which tones are left. Dark lifts the deep ones.'],
    columns: [{ touches: node('touches') }, { puff: node('noise-sound', undefined, is({ Low: 1200, High: 9000, Length: 1.2, Attack: 0.05 })) }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > puff.Play; puff.Playing > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('tone-sound'), title: 'ToneSound: a higher tone at each touch', show: 'table', tryThis: 'Tap the table with one finger, five times: the tone goes up, and then it begins again. Then set Shape to Square.',
    notes: ['Twice as much Pitch is one octave higher: 220, 440, 880.', 'With a long Attack and a long Length, the beep becomes a soft tone.'],
    columns: [{ touches: node('touches') }, { step: node('counter', { Mode: 'Wrap' }, is({ Max: 4 })) }, { pitch: node('map-range', undefined, is({ 'In Max': 4, 'Out Min': 330, 'Out Max': 660 })) }, { beep: node('tone-sound') }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > beep.Play; touches.Tapped > step.Up; step.Value > pitch.Input; pitch.Output > beep.Pitch; beep.Playing > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('sound-place'), title: 'SoundPlace: far, near, left and right', show: 'table', tryThis: 'Tap the table with one finger, near the puck and far from it. Tap on its left and on its right. Use two loudspeakers.',
    notes: ['The finger is where the sound comes from, and the puck is the ears.', 'In a 3D scene: the Transform of the thing into Place, and the Camera of the Renderer into Camera.', 'Near: up to there it is at full volume. Twice as far is half as loud.'],
    columns: [{ touches: node('touches'), puck: node('puck') }, { ear: node('sound-place', undefined, is({ Near: 200, Far: 1500 })) }, { beep: node('tone-sound', undefined, is({ Length: 0.8 })) }, { both: node('multiply') }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.At > ear.Place; puck.At > ear.Listener; touches.Tapped > beep.Play; ear.Volume > beep.Volume; ear.Pan > beep.Pan; ear.Volume > both.A; beep.Playing > both.B; both.Result > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('pd-sound'), title: 'PdSound: a wind made in Pure Data', show: 'table', tryThis: 'Tap the table with one finger: the wind begins. Turn the puck to the right: it becomes a storm. Tap again: it fades away.',
    notes: ['Each pin is an [r name] in the patch: Strength, Gust, Leaves, Ropes, Ear, Rope. Your own patch brings its own pins.', 'To use your own, click PdSound and give it a .pd file. Only plain Pure Data works, without extra libraries.', 'With headphones: give Around a number, and the wind comes from there.'],
    columns: [{ touches: node('touches'), puck: node('puck') }, { count: onOff(), storm: node('map-range', undefined, is({ 'In Max': 360 })) }, { wind: node('pd-sound', { Patch: PD_STARTER }) }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > count.Up; puck.Angle > storm.Input; count.At Max > wind.Enabled; storm.Output > wind.Strength; wind.Playing > mix.Value; mix.Colour > lamps.Colour' }),
];
