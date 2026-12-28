// The sounds that are computed and not recorded: pins and texts of their nodes, and what the graph tells the window that plays them.
// The graph says what should sound and how; the samples are made in the thread of the sound card (ix-graph/src/make-sound.ts). Research and numbers: plans/artlux-interactive/sound-effects.md.
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { PinKind, Value } from './values.ts';

export type MadeKind = 'wind' | 'turbine' | 'water' | 'deep' | 'engine' | 'noise' | 'tone';
/** The numbers of each, in their order in `Making.p`. */
export const MADE: Readonly<Record<MadeKind, readonly string[]>> = {
  wind: ['strength', 'howl'], turbine: ['angle', 'turns a second', 'swish', 'hum', 'metres'], water: ['sea', 'rise', 'lapping', 'rush'], deep: ['water', 'depth', 'crackle', 'fish', 'bubbles'], engine: ['turns a minute', 'load', 'cylinders'],
  noise: ['low', 'high', 'dark', 'flutter', 'struck', 'hits', 'attack', 'length'], tone: ['pitch', 'shape', '', '', 'struck', 'hits', 'attack', 'length'],
};
export const MOST_NUMBERS = 8;
/** What such a node remembers. The window plays exactly these (src/interactive/renderer/maker.ts). */
export interface Making {
  is: 'made'; kind: MadeKind; /** Another number: it begins from the start again. */ n: number; seed: number; on: boolean;
  /** 0 to 1: how far it has faded in, and not yet out. */ fade: number; /** Ms, for when its block ends and nobody counts any more. */ fadeOut: number; volume: number; pan: number; /** As in MADE. */ p: number[];
  /** What the node counts for itself: the time of the gusts, the angle of the rotor. */ own: number[];
}
export const SOUND_PLACE = 'artlux/sound-place@1';
export const MAKES: Readonly<Record<string, MadeKind>> = { 'artlux/wind-sound@1': 'wind', 'artlux/turbine-sound@1': 'turbine', 'artlux/water-sound@1': 'water', 'artlux/underwater-sound@1': 'deep', 'artlux/engine-sound@1': 'engine', 'artlux/noise-sound@1': 'noise', 'artlux/tone-sound@1': 'tone' };

type More = Partial<PinSpec>;
const pin = (name: string, kind: PinKind, about: string, more: More = {}): PinSpec => ({ name, kind, ...(kind !== 'event' && { value: null as Value }), about, ...more });
const n = (name: string, value: number, about: string, more: More = {}) => pin(name, 'number', about, { value, ...more });
const seldom = { optional: true } as const, share = { min: 0, max: 1 }, s = { unit: 's', max: 60 };
const heard = (own: PinSpec[], fadeIn = true): PinSpec[] => [...own,
  n('Volume', 1, 'How loud it is: 0 is silent.', share), n('Pan', 0, 'Left or right: -1 is left, 0 the middle, 1 right.', { min: -1, max: 1, ...seldom }),
  ...(fadeIn ? [n('Fade In', 1, 'How long it takes to become as loud as Volume.', { min: 0, ...s, ...seldom })] : []), n('Fade Out', 1, 'How long it takes to fall silent, when it is switched off and at the end of its block.', { min: 0, ...s, ...seldom }),
  pin('Enabled', 'switch', 'Off: it fades out, and on again it fades in.', { value: true, ...seldom })];
const plays = pin('Playing', 'switch', 'On while one hears it.', { value: false }), seed = n('Seed', 1, 'Another number: another run of chance. Give two equal nodes two numbers, or they sound as one.', seldom);
/** Of what can be steady or struck. */
const struck = (length: number): PinSpec[] => [pin('Play', 'event', 'Sounds once, for Length. Nothing wired: it sounds all the time.'), n('Attack', 0.01, 'How long it takes to rise.', { min: 0.002, ...s, ...seldom }), n('Length', length, 'How long one Play sounds until it is silent.', { min: 0.01, ...s })];
const row = (name: string, tags: string, about: string, i: PinSpec[], o: PinSpec[], set: PinSpec[]): LibraryPins => ({ name, category: 'Sound', tags: tags.split(', '), about, in: i, out: o, set });

export const MADE_NODES: Record<string, LibraryPins> = {
  'artlux/wind-sound@1': row('WindSound', 'wind, storm, breeze, gust, howl, weather, air, sound effect, sfx, procedural sound, ambience, nature, synth, noise', 'Wind that is computed, without a recording: it never repeats. Gust says how strong it is at this moment, so that grass, sails or waves move with what one hears.',
    heard([n('Strength', 0.5, 'From no wind at 0 to a storm at 1.', share), n('Gusts', 0.5, 'How much it comes and goes. 0: it blows evenly.', share), n('Howl', 0.2, 'How much it whistles, as around ropes, masts and corners.', share)]),
    [n('Gust', 0, 'How strong the wind is now, 0 to 1, with its gusts. Wire it to what the wind moves.'), plays], [seed]),
  'artlux/turbine-sound@1': row('TurbineSound', 'wind turbine, turbine, windmill, rotor, blades, swish, whoosh, propeller, hum, machine, generator, offshore, wind farm, sound effect, sfx, procedural sound', 'A wind turbine: each of its three blades swishes on its way down, and the generator hums. Angle turns the rotor of the picture, so that one sees the blade that one hears.',
    heard([n('Speed', 10, 'How many turns the rotor makes in a minute. A large one makes 5 to 12. 0: it stands, and is silent.', { min: -40, max: 40, unit: 'per minute' }), n('Rotor', 0, 'The angle of a rotor that turns already. With a wire here Speed does not count.', { unit: 'degrees', ...seldom }),
      n('Swish', 0.5, 'How much each blade stands out. 0: an even rush, as from very far.', share), n('Hum', 0.3, 'How loud the machine is. Its tone rises with Speed.', share), n('Distance', 200, 'How far away it is, in metres. Farther is quieter and duller.', { min: 0, max: 20000 })]),
    [n('Angle', 0, 'Where the rotor is now, 0 to 360. Wire it to Rotate Z of the rotor: 0 is one blade straight up.', { unit: 'degrees' }), plays], [seed]),
  'artlux/water-sound@1': row('WaterSound', 'water, sea, ocean, waves, surf, lapping, splash, bubbles, boat, hull, bow wave, wake, harbour, lake, river, stream, sound effect, sfx, procedural sound, nature', 'Water that is computed: the sea around, small waves that slap at a hull, and the rush along a boat that moves. It never repeats.',
    heard([n('Sea', 0.35, 'How high the waves are: 0 is a pond, 1 a storm. High waves are deeper.', share), n('Lapping', 0.5, 'How much the water slaps and bubbles at a hull or a quay.', share), n('Rush', 0, 'The water along a boat that moves: 0 it lies still, 1 it goes fast.', share)]),
    [n('Rise', 0, 'The slow swell, -1 to 1. Wire it to the height or the tilt of a boat: it slaps when the boat moves.'), plays], [seed]),
  'artlux/underwater-sound@1': row('UnderwaterSound', 'underwater, under water, diving, submarine, deep sea, reef, sea bed, aquarium, fish, shrimp, crackle, snap, bubbles, rumble, soundscape, ocean, sound effect, sfx, procedural sound, nature', 'What one hears under the sea: the dull water, the crackle of small animals, a fish that grunts, bubbles. A sea bed full of life is louder than an empty one.',
    heard([n('Water', 0.5, 'How loud the water itself is. 0: only the animals and the bubbles.', share), n('Depth', 0.5, 'How deep one is. 0 is just under the waves, 1 is far below: darker and calmer.', share), n('Crackle', 0.4, 'How much the small animals of the sea bed snap and crackle, such as shrimps.', share), n('Fish', 0.2, 'How often a fish knocks or grunts.', share), n('Bubbles', 0.2, 'How often bubbles rise.', share)]),
    [plays], [seed]),
  'artlux/engine-sound@1': row('EngineSound', 'engine, motor, diesel, boat, fishing boat, tractor, truck, car, generator, machine, rpm, idle, chug, sound effect, sfx, procedural sound', 'A small diesel engine, as in a fishing boat. Each cylinder is heard, and none is quite like the others.',
    heard([n('Speed', 900, 'Turns in a minute. 700 is idle, 2500 is fast. Below 150 it is silent, so a slow rise from 0 starts it.', { min: 0, max: 6000, unit: 'per minute' }), n('Load', 0.4, 'How hard it works. More is louder and rougher.', share)]),
    [plays], [n('Cylinders', 3, 'How many cylinders it has. One or two chug, six run smoothly.', { min: 1, max: 12 }), seed]),
  'artlux/noise-sound@1': row('NoiseSound', 'noise, white noise, pink noise, brown noise, hiss, steam, wash, whoosh, filter, equalizer, lowpass, highpass, bandpass, sound effect, sfx, procedural sound, synth', 'Plain noise between two tones, to build with: a hiss, a waterfall, steam, a far road. With a wire on Play it is one puff.',
    heard([...struck(0.5), n('Low', 200, 'What is deeper than this is taken away.', { min: 10, max: 20000, unit: 'Hz' }), n('High', 4000, 'What is higher than this is taken away.', { min: 20, max: 20000, unit: 'Hz' }), n('Dark', 0, 'More of the deep tones: 0 hisses, 1 rumbles.', { ...share, ...seldom }), n('Flutter', 0, 'How restless it is.', { ...share, ...seldom })], false),
    [plays], [seed]),
  'artlux/tone-sound@1': row('ToneSound', 'tone, beep, note, oscillator, sine, square, saw, triangle, pitch, hum, signal, chime, blip, synth, synthesizer, sound effect, sfx', 'One tone, to build with: a beep at a touch, a hum, a signal. Pitch may move while it sounds.',
    heard([...struck(0.4), n('Pitch', 440, 'How high it is. Twice as much is one octave higher.', { min: 10, max: 16000, unit: 'Hz' })], false),
    [plays], [pin('Shape', 'choice', 'Sine is soft, Triangle clear, Saw and Square are sharp.', { value: 'Sine', choices: ['Sine', 'Triangle', 'Saw', 'Square'] })]),
  [SOUND_PLACE]: row('SoundPlace', 'spatial sound, distance, listener, ears, pan, stereo, attenuation, far, near, left right, audio source, surround', 'Makes a sound come from a place: it gives the Volume and the Pan for any sound, from where the thing stands and where one looks from.',
    [pin('Place', 'transform', 'Where the sound comes from: the Transform of the thing, or a point.', { also: ['point'] }), pin('Camera', 'camera', 'Where one hears it from: the Camera of the Renderer.'),
      pin('Listener', 'transform', 'The ears at a place instead of a camera, such as a puck. They look to the back.', { also: ['point'], ...seldom }), n('Near', 500, 'Up to this distance it is at full volume, in the units of the scene.', { min: 0.001 }), n('Far', 10000, 'From this distance on it is silent.', { min: 0.001 }), n('Metre', 100, 'How many units are a metre. Only for Distance.', { min: 0.001, ...seldom })],
    [n('Volume', 1, 'Wire it to Volume of the sound. Not for a TurbineSound that has Distance: it would count twice.'), n('Pan', 0, 'Wire it to Pan of the sound.'), n('Distance', 0, 'How far away it is, in metres. For Distance of a TurbineSound.')], []),
};
