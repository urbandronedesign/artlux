// The pins of the first library nodes, in one place: graph computes them, project checks wires with them, room reads them.
// What each one does is said by its `about`; the code is in ix-graph.
import type { Output, Piece, SendBy } from './document.ts';
import type { Pins, PinsOf, PinSpec } from './nodes.ts';
import type { Value, ValueKind } from './values.ts';
import { itemPins, SWAPS, STYLES, WIDGETS } from './widgets.ts';
import { TIMELINE, timelinePins } from './timeline.ts';
import { SAYS_ENTITY, tell } from './says.ts';
import { kindOf, SMALL, SMALL_PINS, swap } from './small.ts';
import { teach } from './words.ts';
import { TOUCH, unitPins, units } from './touch.ts';
import { TRAVEL } from './travel.ts';
import { ACTOR } from './actor.ts';
import { SOUND } from './av.ts';
import { PD_NODES, PD_SOUND, pdPins } from './pd.ts';
import { MADE_NODES } from './sound-fx.ts';
import { TALK, TALK_PINS } from './talk.ts';
import { OBJECTS, TABLE_OBJECT } from './objects.ts';
import { KEY_IN_BY_SETTINGS, KEY_IN_PINS } from './keys.ts';
import { HANDS, PEOPLE, PEOPLE_PINS } from './people.ts';
import { TRACKING_BY_SETTINGS, TRACKING_PINS } from './tracking.ts';
import { LIGHT, lightPins } from './light.ts';
import { WORLD_POINTS } from './worlds.ts';
import { DRAW, SHADER, SHADER_MATERIAL, shaderPins } from './draw.ts';
import { MAX_SIDE, MIN_SIDE, SPACES, THREE_CODE } from './three.ts';

const n = (name: string, value = 0, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, ...more });
const mm = { unit: 'mm' }, degrees = { unit: 'degrees' }, up = { min: 0, max: 1 };
/** Takes a list, for many copies at once, and gives one back (draw.md, §3). */
const many: Partial<PinSpec> = { also: ['list'] };
/** Hidden on the node until a wire arrives; the inspector always has it. */
const seldom = { optional: true } as const;
const ENDS: PinSpec = { name: 'Ends', kind: 'choice', value: 'Between', choices: ['Between', 'On the edge'], ...seldom };
const carried: PinSpec = { name: 'Transform In', kind: 'transform', value: null, ...many }, spot: PinSpec = { name: 'At', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm', ...many };
const transform: PinSpec = { name: 'Transform', kind: 'transform', value: null };
const srt = ['transform', 'srt', 'move', 'rotate', 'scale', 'place', 'size', 'position', 'turn'];
const colour = (name: string, v: number): PinSpec => ({ name, kind: 'colour', value: { r: v, g: v, b: v } });
const page = { name: 'On Page', kind: 'text', value: '' } as const;
// Under the puck nothing can be drawn, so 0, 0 can mean "find a place": every project from before opens unchanged, and going back to it needs no special edit.
const place: PinSpec = { name: 'Place', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm' }, show: PinSpec = { name: 'Show', kind: 'switch', value: true, optional: true }, enabled: PinSpec = { name: 'Enabled', kind: 'switch', value: true, optional: true };
/** The group it stands in, by its id: the designer writes it. Empty: it stands on the page itself. */
const within: PinSpec = { name: 'In', kind: 'text', value: '', optional: true };
export interface LibraryPins extends Pins { name: string; category: string; about: string; tags: string[]; place?: 'root' | 'puck' }

export const LIBRARY: Record<string, LibraryPins> = {
  'artlux/video-file@1': { name: 'VideoFile', category: 'Video', tags: ['film', 'movie', 'content'], about: 'A film of the project. Wire it to a Timeline: that plays it.', in: [], out: [{ name: 'Film', kind: 'content', value: null }], set: [{ name: 'File', kind: 'content', value: null }] },
  'artlux/film-info@1': { name: 'FilmInfo', category: 'Video', tags: ['film', 'length', 'duration', 'seconds', 'how long', 'video info'], about: 'How long a film is. Wire it to Ends After of a Timeline, and the Timeline ends with the film.', in: [{ name: 'Film', kind: 'content', value: null }], out: [{ name: 'Length', kind: 'number', value: 0, unit: 's' }] },
  'artlux/lfo@1': { name: 'LFO', category: 'Animation', tags: ['sine', 'wave', 'metronome', 'every second', 'slow movement', 'phase', 'speed', 'travel', 'go round'], about: 'A soft wave between 0 and 1, for all that swings or breathes. Its second output, Phase, is for what turns or travels. When the speed changes, nothing jumps.', in: [{ name: 'Speed', kind: 'number', value: 1, min: 0, unit: 'per second' }, n('Shift', 0, { unit: 'turns', ...seldom, ...many })], out: [{ name: 'Wave', kind: 'number', value: 0.5, ...many }, { name: 'Phase', kind: 'number', value: 0, ...many }, { name: 'New Wave', kind: 'event', ...seldom }], set: [{ name: 'Shape', kind: 'choice', value: 'Sine', choices: ['Sine', 'Triangle', 'Square', 'Sawtooth'], ...seldom }] },
  'artlux/damper@1': { name: 'Damper', category: 'Animation', tags: ['smooth', 'slow down', 'filter', 'spring', 'swing', 'overshoot'], about: 'Makes a sudden change soft: the output follows the input slowly. For a number, a place, a colour or an angle, or a list of them. With Bounce it swings like a spring.', in: [n('Input', 0, many), { name: 'Time', kind: 'number', value: 0.5, min: 0, unit: 's' }, n('Bounce', 0, { ...up, ...seldom })], out: [n('Output', 0, many)], set: [{ name: 'Kind', kind: 'choice', value: 'Number', choices: ['Number', 'Point', 'Colour', 'Angle'] }] },
  'artlux/multiply@1': { name: '*', category: 'Math', tags: ['multiply', 'scale'], about: 'A times B.', in: [{ name: 'A', kind: 'number', value: 1, also: ['list'] }, { name: 'B', kind: 'number', value: 1, also: ['list'] }], out: [{ name: 'Result', kind: 'number', value: 1, also: ['list'] }] },
  'artlux/map-range@1': { name: 'Map (Range)', category: 'Math', tags: ['map range', 'range', 'remap', 'scale', 'convert'], about: 'Changes one range of numbers into another. A puck that turns from 0 to 360 becomes a light from 0 to 1.', in: [{ name: 'Input', kind: 'number', also: ['list'], value: 0 }, { name: 'In Min', kind: 'number', also: ['list'], value: 0 }, { name: 'In Max', kind: 'number', also: ['list'], value: 1 }, { name: 'Out Min', kind: 'number', also: ['list'], value: 0 }, { name: 'Out Max', kind: 'number', also: ['list'], value: 1 }], out: [{ name: 'Output', kind: 'number', also: ['list'], value: 0 }], set: [{ name: 'Mode', kind: 'choice', value: 'Clamp', choices: ['Float', 'Clamp', 'Wrap', 'Mirror'] }] },
  'artlux/add@1': { name: '+', category: 'Math', tags: ['add', 'plus', 'sum'], about: 'A plus B.', in: [n('A', 0, many), n('B', 0, many)], out: [n('Result', 0, many)] },
  'artlux/subtract@1': { name: '-', category: 'Math', tags: ['subtract', 'minus', 'difference'], about: 'A minus B.', in: [n('A', 0, many), n('B', 0, many)], out: [n('Result', 0, many)] },
  'artlux/divide@1': { name: '/', category: 'Math', tags: ['divide', 'ratio'], about: 'A divided by B. When B is 0, the last good answer stays, and the node says so.', in: [n('A', 1, many), n('B', 1, many)], out: [n('Result', 1, many)] },
  'artlux/modulo@1': { name: 'Modulo', category: 'Math', tags: ['mod', 'rest', 'remainder', 'wrap', 'repeat', '%'], about: 'What is left of A after whole steps of B. It counts up to B, then begins again at 0.', in: [n('A', 0, many), n('B', 1, many)], out: [n('Result', 0, many)] },
  'artlux/power@1': { name: 'Power', category: 'Math', tags: ['pow', 'exponent', 'square', 'root', 'curve', 'gamma'], about: 'A to the power of B. With numbers from 0 to 1 it makes a straight movement into a curve.', in: [n('A', 1, many), n('B', 2, many)], out: [n('Result', 1, many)] },
  'artlux/absolute@1': { name: 'Absolute', category: 'Math', tags: ['abs', 'positive', 'without sign', 'distance'], about: 'The number without its minus sign: -3 becomes 3.', in: [n('Input', 0, many)], out: [n('Output', 0, many)] },
  'artlux/sine@1': { name: 'Sine', category: 'Math', tags: ['sin', 'wave', 'circle', 'curve', 'swing'], about: 'A wave from -1 to 1. Use Cosine for X and Sine for Y, and a thing goes round a circle.', in: [n('Input', 0, { unit: 'turns', ...many })], out: [n('Output', 0, many)] },
  'artlux/cosine@1': { name: 'Cosine', category: 'Math', tags: ['cos', 'wave', 'circle', 'curve', 'swing'], about: 'The same wave as Sine, a quarter of a turn earlier. The two together make a circle.', in: [n('Input', 0, { unit: 'turns', ...many })], out: [n('Output', 1, many)] },
  'artlux/format-number@1': { name: 'FormatNumber', category: 'Math', tags: ['text', 'number to text', 'digits', 'decimals', 'score', 'counter', 'string', 'write'], about: 'Writes a number as a text. A list gives a text for each number.', in: [n('Value', 0, many), n('Decimals', 0, { min: 0, max: 10, ...many }), n('Digits', 1, { min: 1, max: 20, ...many }), { name: 'Before', kind: 'text', value: '', ...many }, { name: 'After', kind: 'text', value: '', ...many }], out: [{ name: 'Text', kind: 'text', value: '0', ...many }] },
  'artlux/point-join@1': { name: 'Point (Join)', category: '2D', tags: ['vector', 'xy', 'pack', 'place', 'position', 'make'], about: 'Makes a point from X and Y. Two lists give a list of points.', in: [n('X', 0, many), n('Y', 0, many)], out: [{ name: 'Point', kind: 'point', value: { x: 0, y: 0 }, ...many }] },
  'artlux/point-split@1': { name: 'Point (Split)', category: '2D', tags: ['vector', 'xy', 'unpack', 'place', 'position'], about: 'The X and the Y of a point, or of each point of a list.', in: [{ name: 'Point', kind: 'point', value: { x: 0, y: 0 }, ...many }], out: [n('X', 0, many), n('Y', 0, many)] },
  'artlux/from-hsl@1': { name: 'FromHSL', category: 'Colour', tags: ['hue', 'saturation', 'lightness', 'hsv', 'rainbow', 'make', 'join'], about: 'Makes a colour from three numbers. Good for a colour that a puck or a wave changes.', in: [n('Hue', 0, { unit: 'turns', ...many }), n('Saturation', 1, { ...up, ...many }), n('Lightness', 0.5, { ...up, ...many })], out: [{ name: 'Colour', kind: 'colour', value: { r: 1, g: 0, b: 0 }, ...many }] },
  'artlux/stopwatch@1': { name: 'Stopwatch', category: 'Animation', tags: ['time', 'seconds', 'clock', 'timer', 'elapsed', 'count up', 'runs'], about: 'Counts the seconds since its block began. It moves everything that has a Time: Noise, Water, a Shader, a model.', in: [{ name: 'Speed', kind: 'number', value: 1 }, { name: 'Reset', kind: 'event', optional: true }], out: [{ name: 'Time', kind: 'number', value: 0, unit: 's' }] },
  'artlux/local-time@1': { name: 'LocalTime', category: 'Animation', tags: ['clock', 'hour', 'now', 'today', 'date', 'watch', 'day'], about: 'The clock of this PC. Its numbers go on softly, so the hands of a clock can follow them. While you try a project without a clock, it is Monday, 12:00.', in: [], out: [n('Hours', 12, { unit: 'h' }), n('Minutes'), n('Seconds'), n('Day', 1), { name: 'Time', kind: 'text', value: '12:00' }, { name: 'Date', kind: 'text', value: '2024-01-01' }, n('Year', 2024, { optional: true }), n('Month', 1, { optional: true }), n('Day Of Month', 1, { optional: true })] },
  'artlux/threshold@1': { name: 'Threshold', category: 'Logic', tags: ['limit', 'greater', 'above', 'below', 'compare', 'crossing'], about: 'Tells when a value goes above a limit. A value that trembles near the limit does not flicker. Nothing fires at the start.', in: [n('Value'), n('Limit', 0.5), n('Margin', 0, { min: 0, ...seldom })], out: [{ name: 'Above', kind: 'switch', value: false }, { name: 'Goes Above', kind: 'event' }, { name: 'Goes Below', kind: 'event' }] },
  'artlux/show@1': { name: 'Show', category: 'System', tags: ['playlist', 'sequence', 'project', 'next', 'back', 'change', 'other project', 'show control', 'programme'], about: 'For a project that is one of several in a show: it goes to another project, and tells what plays now. While you edit, it only says what it would do.', in: [{ name: 'Next', kind: 'event' }, { name: 'Back', kind: 'event' }, { name: 'Go To', kind: 'text', value: '' }, { name: 'Go', kind: 'event' }], out: [{ name: 'Name', kind: 'text', value: '' }, n('Row'), n('Time Left', 0, { unit: 's' }), { name: 'Playing', kind: 'switch', value: false }, { name: 'Started', kind: 'event' }] },
  'artlux/animator@1': { name: 'Animator', category: 'Animation', tags: ['animate', 'movement', 'ramp', 'fade in', 'repeat', 'ease', 'easing', 'delay'], about: 'Goes once from 0 to 1 when Play arrives. Use it to move or to fade something. It can also come back, or repeat. Easing makes it soft, or lets it bounce.', in: [{ name: 'Play', kind: 'event' }, n('Delay', 0, { min: 0, unit: 's', ...seldom }), { name: 'Reset', kind: 'event', ...seldom }], out: [n('Value', 0, up), { name: 'Finished', kind: 'event' }], set: [n('Seconds', 1, { min: 0.01, unit: 's' }), { name: 'Mode', kind: 'choice', value: 'Go', choices: ['Go', 'Go and come back', 'Repeat'] }, { name: 'Easing', kind: 'choice', value: 'Straight', choices: ['Straight', 'Soft', 'Soft start', 'Soft end', 'Overshoot', 'Bounce'] }] },
  'artlux/transition@1': { name: 'Transition', category: 'Animation', tags: ['soft change', 'changed', 'crossfade', 'old and new', 'text change'], about: 'Makes the change from one text, colour or value to another soft. It gives the old one, the new one, and how far the change is. For a number that moves all the time, use Damper. For two pictures, use Blend or Dissolve.', in: [{ name: 'Input', kind: 'text', value: '' }], out: [{ name: 'From', kind: 'text', value: '' }, { name: 'To', kind: 'text', value: '' }, n('Amount', 1, up)], set: [{ name: 'Kind', kind: 'choice', value: 'Text', choices: ['Text', 'Number', 'Switch', 'Colour', 'Point'] }, n('Seconds', 1, { min: 0, unit: 's' })] },
  'artlux/value-to-colour@1': { name: 'ValueToColour', category: 'Colour', tags: ['palette', 'gradient', 'rainbow', 'light'], about: 'Changes a number into a colour of a small palette. Between two colours it mixes them.', in: [n('Value', 0, many)], out: [{ ...colour('Colour', 0), also: ['list'] }], set: [n('Colours', 2, { min: 2, max: 5 }), colour('Colour 1', 0), colour('Colour 2', 1), colour('Colour 3', 1), colour('Colour 4', 1), colour('Colour 5', 1), { name: 'Loop', kind: 'switch', value: false }] },
  'artlux/fill@1': { name: 'Fill', category: 'Colour', tags: ['plain colour', 'background', 'black', 'paint'], about: 'A picture of one plain colour, for a screen.', in: [colour('Colour', 0)], out: [{ name: 'Picture', kind: 'picture', value: null }] },
  'artlux/image-file@1': { name: 'ImageFile', category: 'Picture', tags: ['picture', 'photo', 'still', 'jpg', 'png'], about: 'An image of the project. Wire it to a screen, a strip, a Timeline or a shader.', in: [], out: [{ name: 'Picture', kind: 'picture', value: null }], set: [{ name: 'File', kind: 'content', value: null }] },
  'artlux/transform-2d@1': { name: 'Transform (SRT)', category: '2D', tags: [...srt, 'table'], about: 'Says where a thing is, how large it is and how it is turned. Wire it to the Transform of the thing. On the table it counts in mm; in a picture, 0, 0 is the middle and 1000 units are the height.', in: [carried, spot, n('Rotation', 0, { ...degrees, ...many }), n('Scale X', 1, { ...seldom, ...many }), n('Scale Y', 1, { ...seldom, ...many }), n('Translate X', 0, { ...mm, ...many }), n('Translate Y', 0, { ...mm, ...many })], out: [{ ...transform, ...many }] },
  'artlux/transform-3d@1': { name: 'Transform (SRT)', category: '3D', tags: [...srt, 'tilt'], about: 'Says where a thing stands in 3D, how large it is and how it is turned. Wire it to the Transform of the thing. In a picture 1000 units are its height; on the table they are mm.', in: [carried, spot, n('Rotate X', 0, { ...degrees, ...seldom, ...many }), n('Rotate Y', 0, { ...degrees, ...many }), n('Rotate Z', 0, { ...degrees, ...seldom, ...many }), n('Scale X', 1, { ...seldom, ...many }), n('Scale Y', 1, { ...seldom, ...many }), n('Scale Z', 1, { ...seldom, ...many }), n('Translate X', 0, { ...mm, ...seldom, ...many }), n('Translate Y', 0, { ...mm, ...many }), n('Translate Z', 0, { ...mm, ...seldom, ...many })], out: [{ ...transform, ...many }] },
  'artlux/ndi-receiver@1': { name: 'NDIReceiver', category: 'Video', tags: ['live', 'feed', 'camera', 'network', 'stream', 'input'], about: 'A live picture from another machine or program, over the network (NDI).', in: [], out: [{ name: 'Picture', kind: 'picture', value: null }, { name: 'Running', kind: 'switch', value: false }], set: [{ name: 'Source', kind: 'text', value: '' }] },
  'artlux/spout-receiver@1': { name: 'SpoutReceiver', category: 'Video', tags: ['live', 'feed', 'share', 'program', 'vvvv', 'touchdesigner', 'input'], about: 'A live picture from another program on this PC (Spout), without delay.', in: [], out: [{ name: 'Picture', kind: 'picture', value: null }, { name: 'Running', kind: 'switch', value: false }], set: [{ name: 'Source', kind: 'text', value: '' }] },
  'artlux/scene-file@1': { name: 'SceneFile', category: '3D', tags: ['three.js', 'model', 'content', 'folder'], about: 'A 3D scene that somebody wrote in code: a folder of the project. Wire it to a Layer.', in: [], out: [{ name: 'Scene', kind: 'content', value: null }], set: [{ name: 'File', kind: 'content', value: null }] },
  'artlux/three@1': { name: 'ThreeJS', category: '3D', tags: ['three.js', 'code', 'javascript', 'script', 'custom', 'canvas', 'shader', 'draw', '2d', 'generative', 'webgl'], about: 'Your own three.js code, with your own inputs and outputs. Double-click the node to open the code. It makes a picture, or a thing for the table.', in: [], out: [{ name: 'Picture', kind: 'picture', value: null }], set: [{ name: 'Space', kind: 'choice', value: '3D', choices: [...SPACES] }, n('Width', 1920, { min: MIN_SIDE, max: MAX_SIDE, unit: 'px' }), n('Height', 1080, { min: MIN_SIDE, max: MAX_SIDE, unit: 'px' }), { name: 'Pins', kind: 'text', value: '' }, { name: 'Code', kind: 'text', value: '', lines: true }] },
  'artlux/layer@1': { name: 'Layer', category: '3D', tags: ['three.js', 'model', 'scene', 'thing'], about: 'Shows a 3D scene, written in code, on the table, as long as its block plays. Its other inputs and its events come from the scene.', in: [{ name: 'Scene', kind: 'content', value: null }, transform], out: [{ name: '3D Scene', kind: 'picture', value: null }], set: [{ name: 'Pins', kind: 'text', value: '' }] },
  'artlux/puck@1': { name: 'Puck', category: 'Controls', tags: ['object', 'place', 'angle', 'turn', 'follow'], about: 'Where a puck is and how it is turned. "While it lies there": wire Here. Placed and Lifted are the moments; Placed misses a puck there at the start, and neither fires in a puck UI (use "start" of In). A third puck is Waiting.', in: [], out: [{ name: 'Here', kind: 'switch', value: false }, { name: 'At', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm' }, n('Angle', 0, { min: 0, max: 360, ...degrees }), n('Turns', 0, { unit: 'turns' }), { name: 'Placed', kind: 'event' }, { name: 'Lifted', kind: 'event' }, { name: 'Waiting', kind: 'switch', value: false, optional: true }], set: [{ name: 'Which', kind: 'choice', value: 'This one', choices: ['This one', '1', '2', '3'] }, units()] },
  'artlux/idle@1': { name: 'Idle', category: 'Controls', tags: ['nobody', 'not touched', 'waiting', 'attract', 'asleep', 'inactive', 'screensaver'], about: 'Tells when nobody has used the table for some time, to go back to the start. What only lies still does not count; during a film, hold the time with Busy. People are not heard: wire People.Count, through a Threshold, to Somebody.', in: [{ name: 'Busy', kind: 'switch', value: false }, { name: 'Somebody', kind: 'switch', value: false, optional: true }], out: [{ name: 'Active', kind: 'switch', value: true }, n('Since', 0, { unit: 's' }), { name: 'Goes Idle', kind: 'event' }, { name: 'Goes Active', kind: 'event' }], set: [n('Seconds', 60, { min: 0.1, unit: 's' })] },
  'artlux/framedelay@1': { name: 'FrameDelay', category: 'Logic', tags: ['loop', 'feedback', 'previous'], about: 'Gives the value of the image before. A wire that goes back in a circle needs this node.', in: [{ name: 'Input', kind: 'number', value: 0 }], out: [{ name: 'Output', kind: 'number', value: 0 }], set: [{ name: 'Kind', kind: 'choice', value: 'Number', choices: ['Number', 'Text', 'Switch', 'Colour', 'Point', 'List'], ...seldom }] },
  'artlux/timeline@1': { name: 'Timeline', category: 'Animation', tags: ['sequence', 'film', 'duration', 'loop', 'repeat', 'tracks', 'clips', 'keyframes', 'edit', 'sound', 'soundtrack', 'audio', 'volume', 'mute', 'music'], about: 'Plays films, images and live pictures, one after the other or over each other. Films play with their sound. Double-click the node to open it. Its tracks can also give numbers, colours and events. At the end, the last picture stays.', in: [{ name: 'Start', kind: 'event' }, { name: 'Film 1', kind: 'content', value: null }, { name: 'Film 2', kind: 'content', value: null }, { name: 'Ends After', kind: 'number', value: 0, min: 0, unit: 's', optional: true }, { name: 'Volume', kind: 'number', value: 1, min: 0, max: 1, optional: true }], out: [{ name: 'Picture', kind: 'picture', value: null }, { name: 'Position', kind: 'number', value: 0, unit: 's' }, { name: 'Finished', kind: 'event' }, { name: 'Level', kind: 'number', value: 0, min: 0, max: 1, optional: true }], set: [{ name: 'Length', kind: 'number', value: 10000, min: 1, unit: 'ms' }, { name: 'Loop', kind: 'switch', value: false }, /* Absent in a project of before: its films were silent, and stay so. */ { name: 'Sound', kind: 'switch', value: false, fresh: true }, { name: 'Tracks', kind: 'text', value: '' }] },
  'artlux/hour-to-value@1': { name: 'HourToValue', category: 'Animation', tags: ['day', 'light', 'sun'], about: 'Changes the hour of the day into daylight, with a soft curve. Wire the Hours of a LocalTime to it.', in: [{ name: 'Hour', kind: 'number', also: ['list'], value: 12, min: 0, max: 24, unit: 'h' }], out: [{ name: 'Value', kind: 'number', also: ['list'], value: 1, min: 0, max: 1 }] },
  'artlux/button@1': { name: 'Button', category: 'Interface', tags: ['tap', 'touch'], about: 'A button in a puck UI, or in a block: then it lies on the table while the block plays. A tap fires Pressed. To keep it bright after the tap, wire Lit.', in: [{ name: 'Lit', kind: 'switch', value: false, optional: true }, { name: 'Text', kind: 'text', value: '', optional: true }, show, enabled], out: [{ name: 'Pressed', kind: 'event' }], set: [page, within, place, n('Size', 22, { min: 8, max: 300, ...mm }), { name: 'Shape', kind: 'choice', value: 'Pill', choices: ['Pill', 'Round', 'Square'] }, colour('Colour', 1)] },
  'artlux/dial@1': { name: 'Dial', category: 'Interface', tags: ['turn', 'slider', 'hour'], about: 'A ring or a line around a puck that changes a number. A finger moves along it; or set Turned By to The puck, and turning the puck changes it too. Choose the channel that keeps this number.', in: [show, enabled, { name: 'Text', kind: 'text', value: '', optional: true }, { name: 'Show Text', kind: 'switch', value: true, optional: true }, n('Lowest', 0, { optional: true }), n('Highest', 0, { optional: true }), { name: 'Unit', kind: 'text', value: '', optional: true }], out: [{ name: 'Value', kind: 'number', value: 0 }], set: [page, within, { name: 'Channel', kind: 'text', value: '' }, { name: 'Look', kind: 'choice', value: 'Ring', choices: ['Ring', 'Slider'] }, { name: 'Turned By', kind: 'choice', value: 'A finger', choices: ['A finger', 'The puck'] }, place, n('Size', 0, { min: 0, max: 600, ...mm }), n('Min'), n('Max'), { name: 'Decimals', kind: 'choice', value: 'Automatic', choices: ['Automatic', '0', '1', '2', '3'], optional: true }], place: 'puck' },
  'artlux/label@1': { name: 'Label', category: 'Interface', tags: ['text', 'title', 'words', 'write'], about: 'Words in a puck UI. They show the text that arrives, or else the name of the node.', in: [{ name: 'Text', kind: 'text', value: '' }, show], out: [], set: [page, within, place, n('Size', 10, { min: 2, max: 100, ...mm }), colour('Colour', 1), { name: 'Plate', kind: 'switch', value: false }], place: 'puck' },
  'artlux/picture@1': { name: 'Picture', category: 'Interface', tags: ['image', 'photo', 'logo', 'icon', 'jpg', 'png'], about: 'An image of the project in a puck UI. It is never cut.', in: [show], out: [], set: [{ name: 'File', kind: 'content', value: null }, page, within, place, n('Size', 50, { min: 5, max: 600, ...mm })], place: 'puck' },
  ...WIDGETS,
  'artlux/group@1': { name: 'Group', category: 'Interface', tags: ['layout', 'ring', 'arc', 'row', 'stack', 'column', 'container', 'box', 'arrange'], about: 'Arranges buttons, words and other widgets of a puck UI, in a ring, an arc, a row or a stack. It holds each widget that names it in its setting In, in their order on the patch from top to bottom.', in: [show], out: [], set: [page, within, { name: 'Layout', kind: 'choice', value: 'Ring', choices: ['Ring', 'Arc', 'Row', 'Stack', 'Free'] }, place, n('Distance', 0, { min: 0, max: 400, ...mm }), n('Angle', 0, { min: -360, max: 360, ...degrees }), n('Span', 120, { min: 0, max: 360, ...degrees }), n('Gap', 5, { min: 0, max: 100, ...mm })], place: 'puck' },
  'artlux/puck-page@1': { name: 'PuckPage', category: 'Interface', tags: ['page', 'menu', 'upright', 'south', 'facing', 'side'], about: 'Shows one page of the puck UI: all widgets that have its name in On Page. A number at the end may be missing: for "Film 2" it also finds the page "Film".', in: [{ name: 'Page', kind: 'text', value: '' }, { name: 'Glass', kind: 'number', value: 0, min: 0, max: 400, unit: 'mm', optional: true }], out: [{ name: 'Puck UI', kind: 'picture', value: null }], set: [{ name: 'Faces', kind: 'choice', value: 'Nearest side', choices: ['Nearest side', 'Nearest side, not north', 'South', 'West', 'North', 'East', 'As placed', 'Turns with the puck'] }, colour('Colour', 1), { name: 'Style', kind: 'choice', value: 'Line', choices: [...STYLES] }, { name: 'Otherwise', kind: 'text', value: '', optional: true }], place: 'puck' },
  'artlux/switch@1': { name: 'Route', category: 'Logic', tags: ['router', 'switch', 'send to one of two', 'which screen', 'choose a screen', 'screen', 'left or right', 'demultiplexer'], about: 'Sends one picture to one of two places. The other one gets nothing. To choose one of several inputs, take Switch.', in: [{ name: 'In', kind: 'picture', value: null }, { name: 'Which', kind: 'number', value: 0, min: 0, max: 1 }], out: [{ name: 'Left', kind: 'picture', value: null }, { name: 'Right', kind: 'picture', value: null }] },
  'artlux/transform-video@1': { name: 'Transform', category: 'Video', tags: ['move', 'rotate', 'scale', 'turn', 'size', 'position', 'place', 'smaller', 'screen', 'srt'], about: 'Moves, turns and sizes a picture on its screen. Wire a Transform (SRT) to it. Beside a smaller picture the screen is black.', in: [{ name: 'Picture', kind: 'picture', value: null }, transform], out: [{ name: 'Picture', kind: 'picture', value: null }] },
  'artlux/table@1': { name: 'Table', category: 'Outputs', tags: ['output', 'touch'], about: 'The touch table. Wire here what one sees on it: a picture, things in 3D, and the pucks with their menus.', in: [{ name: 'Background', kind: 'picture', value: null }, { name: '3D Scene', kind: 'picture', also: ['entity'], many: true, value: null }, { name: 'Puck UI', kind: 'picture', many: true, value: [] }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }], place: 'root' },
  'artlux/screen@1': { name: 'Screen', category: 'Outputs', tags: ['output', 'projector', 'wall'], about: 'A screen or a projector. The picture on its input is shown there.', in: [{ name: 'Picture', kind: 'picture', value: null }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }], place: 'root' },
  'artlux/ndi-sender@1': { name: 'NDISender', category: 'Outputs', tags: ['output', 'ndi', 'network', 'stream', 'send', 'share', 'obs', 'resolume', 'another pc'], about: 'Sends its picture over the network (NDI), to other programs and other PCs. No window is needed.', in: [{ name: 'Picture', kind: 'picture', value: null }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }], place: 'root' },
  'artlux/spout-sender@1': { name: 'SpoutSender', category: 'Outputs', tags: ['output', 'spout', 'send', 'share', 'program', 'vvvv', 'touchdesigner', 'resolume', 'same pc'], about: 'Gives its picture to other programs on this PC (Spout, only on Windows). No window is needed.', in: [{ name: 'Picture', kind: 'picture', value: null }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }], place: 'root' },
  'artlux/led-strip@1': { name: 'LEDStrip', category: 'Outputs', tags: ['output', 'light', 'light strip', 'dmx', 'led', 'film', 'sample', 'ambilight'], about: 'A strip of lights. One colour fills it, or each light takes its colour from a picture.', in: [{ name: 'Colour', kind: 'colour', many: true, value: { r: 0, g: 0, b: 0 } }, { name: 'Picture', kind: 'picture', value: null }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }, { name: 'From', kind: 'point', value: { x: 0, y: 0.5 } }, { name: 'To', kind: 'point', value: { x: 1, y: 0.5 } }, n('Width', 0.1, up)], place: 'root' },
  [LIGHT]: { name: 'DMXLight', category: 'Outputs', tags: ['output', 'dmx', 'light', 'lamp', 'fixture', 'moving head', 'par', 'spot', 'wash', 'beam', 'dimmer', 'gobo', 'pan', 'tilt'], about: 'A real light, from a plain lamp to a moving head. Choose it in Outputs, from a library of lamps: its inputs are what that lamp can do. A list gives each of several equal lights its own value.', in: [{ name: 'Dimmer', kind: 'number', also: ['list'], value: 0, min: 0, max: 1 }, { name: 'Colour', kind: 'colour', also: ['list'], value: { r: 1, g: 1, b: 1 } }], out: [], set: [{ name: 'Output', kind: 'text', value: '' }], place: 'root' },
  'artlux/preview@1': { name: 'Preview', category: 'Outputs', tags: ['window', 'viewer', 'monitor', 'see', 'texture', 'look'], about: 'Shows a picture on the canvas before it goes to a screen. The picture goes on unchanged.', in: [{ name: 'Picture', kind: 'picture', value: null }], out: [{ name: 'Picture', kind: 'picture', value: null }] },
  // Lists. A list on a pin of a node that draws makes copies; a node that computes gives a list back, slice by slice.
  'artlux/linear-spread@1': { name: 'LinearSpread', category: 'List', tags: ['many', 'copies', 'row', 'line', 'repeat', 'count'], about: 'A list of numbers with the same distance between them. Use it to put copies in a row.', in: [n('Centre'), n('Width', 1000), n('Phase', 0, { unit: 'turns' }), n('Count', 10, { min: 0 })], out: [{ name: 'Values', kind: 'list', value: [] }], set: [ENDS] },
  'artlux/random-spread@1': { name: 'RandomSpread', category: 'List', tags: ['many', 'copies', 'chance', 'noise', 'count'], about: 'A list of numbers by chance, to throw copies about. For places take two of them, one for X and one for Y, with two different numbers in Seed.', in: [n('Centre'), n('Width', 1000), n('Seed'), n('Count', 10, { min: 0 })], out: [{ name: 'Values', kind: 'list', value: [] }] },
  'artlux/grid-spread@1': { name: 'GridSpread', category: 'List', tags: ['many', 'copies', 'rows', 'columns', 'matrix', 'points'], about: 'A list of places in rows and columns, around 0, 0.', in: [n('Columns', 5, { min: 0 }), n('Rows', 5, { min: 0 }), n('Width', 1000), n('Height', 800)], out: [{ name: 'Points', kind: 'list', value: [] }, { name: 'X', kind: 'list', value: [] }, { name: 'Y', kind: 'list', value: [] }], set: [ENDS] },
  'artlux/circular-spread@1': { name: 'CircularSpread', category: 'List', tags: ['many', 'copies', 'ring', 'round', 'around', 'points'], about: 'A list of places on a circle, clockwise from the top.', in: [n('Count', 12, { min: 0 }), n('Radius', 300), n('Phase', 0, { unit: 'turns' }), n('Part', 1, { min: 0, max: 1 })], out: [{ name: 'Points', kind: 'list', value: [] }, { name: 'X', kind: 'list', value: [] }, { name: 'Y', kind: 'list', value: [] }, { name: 'Angle', kind: 'list', value: [] }] },
  'artlux/cons@1': { name: 'Cons', category: 'List', tags: ['join', 'collect', 'merge', 'together', 'array'], about: 'Makes one list of all that arrives. What stands highest on the canvas comes first.', in: [{ name: 'Input', kind: 'list', many: true, also: ['number', 'colour', 'point', 'text', 'switch', 'transform'], value: [] }], out: [{ name: 'List', kind: 'list', value: [] }, n('Count')] },
  'artlux/get-slice@1': { name: 'GetSlice', category: 'List', tags: ['pick', 'index', 'one', 'item', 'array'], about: 'Takes one thing from a list.', in: [{ name: 'List', kind: 'list', value: [] }, n('Index', 0, many)], out: [n('Value', 0, many), n('Count')], set: [{ name: 'Kind', kind: 'choice', value: 'Number', choices: ['Number', 'Text', 'Switch', 'Colour', 'Point', 'Transform'] }] },
  'artlux/sum@1': { name: 'Sum', category: 'List', tags: ['add', 'total', 'together', 'all', 'array', 'average', 'mean', 'highest', 'lowest', 'largest', 'smallest', 'minmax'], about: 'Adds up all numbers of a list, or of several wires. Under More: the average, the smallest, the largest, and where they stand. For two to four single numbers also Formula: (A + B + C) / 3.', in: [{ name: 'Input', kind: 'list', many: true, also: ['number', 'switch'], value: [] }], out: [n('Sum'), n('Count'), n('Average', 0, seldom), n('Smallest', 0, seldom), n('Largest', 0, seldom), n('Smallest At', -1, seldom), n('Largest At', -1, seldom)] },
  ...SMALL,
  ...TOUCH,
  ...TRAVEL,
  ...ACTOR,
  ...SOUND,
  ...MADE_NODES,
  ...PD_NODES,
  ...TALK,
  ...KEY_IN_PINS,
  ...OBJECTS,
  ...PEOPLE_PINS,
  ...TRACKING_PINS,
  ...DRAW,
  ...WORLD_POINTS,
  // It stands in every graph and does nothing: the piece runs the same without it.
  'artlux/note@1': { name: 'Note', category: 'Help', tags: ['comment', 'text', 'words', 'explain', 'write'], about: 'Words on the canvas, for you and for whoever reads the patch. The visitor never sees them. An empty line begins a new paragraph.', in: [], out: [], set: [{ name: 'Text', kind: 'text', value: '', lines: true }, n('Width', 260, { min: 120, max: 900 })] },
};
tell(LIBRARY);
teach(LIBRARY);

const SCENE_KINDS: ValueKind[] = ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list'];
const ZERO: Partial<Record<string, Value>> = { number: 0, switch: false, text: '', colour: { r: 0, g: 0, b: 0 }, point: { x: 0, y: 0 }, list: [] };
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v), num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function good(v: unknown, kind: string, choices: string[]): boolean {
  switch (kind) {
    case 'number': return num(v);
    case 'switch': return typeof v === 'boolean';
    case 'text': return typeof v === 'string';
    case 'choice': return typeof v === 'string' && choices.includes(v);
    case 'colour': return rec(v) && num(v.r) && num(v.g) && num(v.b);
    case 'point': return rec(v) && num(v.x) && num(v.y);
    default: return Array.isArray(v);
  }
}
export interface ScenePins { in: PinSpec[]; out: PinSpec[]; events: string[]; wrong: string | null }
/** Does this value fit this output of a scene? What the code gives is looked at before it goes into the patch. */
export const fitsPin = (v: unknown, pin: PinSpec): v is Value => good(v, pin.kind, pin.choices ?? []);
/**
 * The setting `Pins` of a *Layer* and of a *ThreeJS*: `{ "inputs": PinSpec[], "outputs": PinSpec[], "events": string[] }`, with the rules of scene.json (scene-host.md §2).
 * All or nothing: one fault, and it is said, and only the fixed pins are there. Half of the pins would look as if all was well.
 */
export function layerPins(text: unknown): ScenePins {
  const bad = (wrong: string): ScenePins => ({ in: [], out: [], events: [], wrong: `Pins cannot be used: ${wrong}` });
  if (text === undefined || text === null || text === '') return { in: [], out: [], events: [], wrong: null };
  let j: unknown;
  try { j = JSON.parse(String(text)); } catch { return bad('it is not JSON'); }
  if (!rec(j)) return bad('it must be { "inputs": [ … ], "events": [ … ] }');
  const inputs = j.inputs ?? [], outputs = j.outputs ?? [], events = j.events ?? [], fixed = ['3D Scene', 'Picture', 'Entity'], fired = new Set(fixed);
  if (!Array.isArray(inputs) || !Array.isArray(outputs) || !Array.isArray(events)) return bad('"inputs", "outputs" and "events" must be lists');
  /** The fault as a text, or the pins. */
  const read = (from: unknown[], names: Set<string>, kinds: ValueKind[], what: string): string | PinSpec[] => {
    const list: PinSpec[] = [];
    for (const i of from) {
      if (!rec(i) || typeof i.name !== 'string' || !i.name.trim()) return `an ${what} has no name`;
      const { name, kind, min, max, unit, choices } = i;
      if (name in Object.prototype || name === 'prototype') return `"${name}" cannot be a name`;
      if (names.has(name)) return `"${name}" is there twice, or is the name of a pin that every node of its kind has`;
      names.add(name);
      if (!kinds.includes(kind as ValueKind)) return `the kind of "${name}" can be ${kinds.join(', ')}`;
      // A picture has no value to start from: until one arrives there is none.
      if (kind === 'picture') { list.push({ name, kind, value: null }); continue; }
      const words = Array.isArray(choices) && choices.every(c => typeof c === 'string') ? choices as string[] : [];
      if (kind === 'choice' && !words.length) return `"${name}" is a choice and needs "choices", a list of words`;
      if (min !== undefined && !num(min) || max !== undefined && !num(max) || num(min) && num(max) && min > max) return `the limits of "${name}" are not two numbers in order`;
      const start = i.value ?? (kind === 'choice' ? words[0]! : ZERO[kind as string]!);
      // Never outside its own limits: 0 is no hour of a scene that goes from 1 to 12.
      const value = kind === 'number' && num(start) ? Math.min(num(max) ? max : Infinity, Math.max(num(min) ? min : -Infinity, start)) : start;
      if (!good(value, kind as string, words)) return `the value of "${name}" is not a ${kind as string}`;
      list.push({ name, kind: kind as ValueKind, value: value as Value, ...(num(min) && { min }), ...(num(max) && { max }), ...(typeof unit === 'string' && { unit }), ...(kind === 'choice' && { choices: words }) });
    }
    return list;
  };
  const into = read(inputs, new Set(['Scene', 'Transform', ...fixed]), [...SCENE_KINDS, 'picture'], 'input');
  if (typeof into === 'string') return bad(into);
  // The values of a node stand together by name: an output would hide the input.
  const both = outputs.find(o => rec(o) && into.some(i => i.name === o.name));
  if (both) return bad(`"${both.name}" is an input and an output: give one of them another name`);
  const out = read(outputs, fired, SCENE_KINDS, 'output');
  if (typeof out === 'string') return bad(out);
  for (const e of events as unknown[]) {
    if (typeof e !== 'string' || !e.trim()) return bad('an event has no name');
    if (e in Object.prototype || e === 'prototype') return bad(`"${e}" cannot be a name`);
    if (fired.has(e)) return bad(`the event "${e}" is there twice, or is the name of an output`);
    fired.add(e);
  }
  return { in: into, out, events: events as string[], wrong: null };
}

const layer = LIBRARY['artlux/layer@1']!, three = LIBRARY[THREE_CODE]!,
  withPins = (fixed: Pins) => (set: Record<string, Value>): Pins => { const p = layerPins(set.Pins); return { ...fixed, in: [...fixed.in, ...p.in], out: [...fixed.out, ...p.out, ...p.events.map((name): PinSpec => ({ name, kind: 'event' }))] }; }, soft = LIBRARY['artlux/transition@1']!;
/** The nodes whose pins depend on their settings. The graph and the check both ask here. */
export const PINS_BY_SETTINGS: Record<string, (set: Record<string, Value>) => Pins> = {
  ...Object.fromEntries(SWAPS[0]!.map(use => [use, (set: Record<string, Value>) => itemPins(use as keyof typeof WIDGETS, set)])),
  [TIMELINE]: set => timelinePins(LIBRARY[TIMELINE]!, set),
  'artlux/layer@1': withPins(layer),
  [THREE_CODE]: set => withPins(set.Space === 'Table' ? { ...three, out: [{ name: 'Entity', kind: 'entity', value: null, about: SAYS_ENTITY }] } : three)(set),
  ...Object.fromEntries([SHADER, SHADER_MATERIAL].map(use => [use, (set: Record<string, Value>): Pins => { const own = DRAW[use]!; return { ...own, in: [...own.in, ...shaderPins(set.Code)] }; }])),
  [PD_SOUND]: pdPins,
  ...SMALL_PINS,
  ...TALK_PINS,
  ...KEY_IN_BY_SETTINGS,
  ...TRACKING_BY_SETTINGS,
  ...Object.fromEntries(['artlux/puck@1', 'artlux/touches@1', TABLE_OBJECT, PEOPLE, HANDS].map(use => [use, unitPins(LIBRARY[use]!)])),
  'artlux/framedelay@1': set => { const d = LIBRARY['artlux/framedelay@1']!, kind = kindOf(set, 'number'); return kind === 'number' ? d : { ...d, in: swap(d.in, ['Input'], kind), out: swap(d.out, ['Output'], kind) }; },
  'artlux/damper@1': set => { const d = LIBRARY['artlux/damper@1']!, kind = { Point: 'point', Colour: 'colour' }[set.Kind as string] as ValueKind | undefined, turns = (l: PinSpec[], name: string) => l.map(p => (p.name === name ? { ...p, unit: 'degrees' } : p)); return kind ? { ...d, in: swap(d.in, ['Input'], kind, { also: ['list'] }), out: swap(d.out, ['Output'], kind, { also: ['list'] }) } : set.Kind === 'Angle' ? { ...d, in: turns(d.in, 'Input'), out: turns(d.out, 'Output') } : d; },
  'artlux/get-slice@1': set => { const d = LIBRARY['artlux/get-slice@1']!, kind = { Text: 'text', Switch: 'switch', Colour: 'colour', Point: 'point', Transform: 'transform' }[set.Kind as string] as ValueKind | undefined; return kind ? { ...d, out: [{ ...d.out[0]!, kind, value: ZERO[kind] ?? null }, d.out[1]!] } : d; },
  'artlux/transition@1': set => {
    const kind = { Number: 'number', Switch: 'switch', Colour: 'colour', Point: 'point' }[set.Kind as string] as ValueKind | undefined ?? 'text', as = (p: PinSpec): PinSpec => ({ name: p.name, kind, value: ZERO[kind]!, about: p.about! });
    return { ...soft, in: soft.in.map(as), out: soft.out.map(p => p.name === 'Amount' ? p : as(p)) };
  },
};
/** The nodes that send a picture to other programs, and how. */
export const SENDERS: Record<string, SendBy> = { 'artlux/ndi-sender@1': 'ndi', 'artlux/spout-sender@1': 'spout' };
export const senderUse = (by: SendBy): string => `artlux/${by}-sender@1`;
/** The node Screen. Its inputs come from the ROOM, the only place where the objects of a projector stand: the one in front first, as in the editor's list. */
export const SCREEN = 'artlux/screen@1', PICTURE = 'Picture', MAX_PIECES = 16;
export function screenPins(outputs: Record<string, Output>, set: Record<string, Value> | undefined): Pins {
  const plain = LIBRARY[SCREEN]!, id = set?.Output, o = typeof id === 'string' && Object.hasOwn(outputs, id) ? outputs[id] : undefined, pieces = o?.kind === 'screen' ? o.pieces : undefined;
  return pieces?.length ? { ...plain, in: inputsOf([...pieces].reverse()).map(name => ({ ...plain.in[0]!, name })) } : plain;
}
/** The pins of a node that stands for something in the room, and gets them from there. Null: any other node. */
export const roomPins = (use: string, outputs: Record<string, Output>, set: Record<string, Value> | undefined): Pins | null => (use === SCREEN ? screenPins(outputs, set) : use === LIGHT ? lightPins(LIBRARY[LIGHT]!, outputs, set) : null);
/** The input an object reads its picture from. */
export const inputOf = (p: Pick<Piece, 'name' | 'input'>): string => p.input ?? p.name;
/** How many pixels its pictures have: a screen may cut a picture that is larger than itself. */
export const pictureSize = (o: { width: number; height: number; picture?: { width: number; height: number } }): { width: number; height: number } => ({ width: o.picture?.width ?? o.width, height: o.picture?.height ?? o.height });
/** Each once, in the order of the objects. */
export const inputsOf = (pieces: readonly Pick<Piece, 'name' | 'input'>[]): string[] => [...new Set(pieces.map(inputOf))];
/** Why an object cannot have this name, or null. It becomes the name of an input. */
export function badPieceName(name: unknown): string | null {
  if (typeof name !== 'string' || !name.trim()) return 'An object needs a name';
  if (name !== name.trim()) return 'A name has no space at its ends';
  if (name.length > 40) return 'This name is too long: 40 letters at most';
  return /[/\u0000-\u001f\u007f]/.test(name) || name in Object.prototype || name === 'prototype' ? `"${name}" cannot be a name` : null;
}
/**
 * What the others of its family can show, and this one cannot: the pictures of a Carousel that is a ButtonRing for a moment. It stays in the
 * file, so that they are there again when it becomes a Carousel again. Never more than that: `Picture 4` only as long as there is a fourth item.
 */
export const restPins = (use: string, set: Record<string, Value>): PinSpec[] => { const mine = libraryPins(use, set)?.set ?? [], out: PinSpec[] = []; for (const u of SWAPS.find(l => l.includes(use)) ?? []) for (const s of libraryPins(u, set)!.set ?? []) if (![...mine, ...out].some(x => x.name === s.name)) out.push(s); return out; };
export const libraryPins: PinsOf = (use, set) => Object.hasOwn(PINS_BY_SETTINGS, use) ? PINS_BY_SETTINGS[use]!(set ?? {}) : Object.hasOwn(LIBRARY, use) ? LIBRARY[use]! : null;

/** What to write into a new node of this kind. */
export function freshSet(use: string): Record<string, Value> | undefined { const l = (Object.hasOwn(LIBRARY, use) ? LIBRARY[use]!.set ?? [] : []).filter(p => p.fresh !== undefined); return l.length ? Object.fromEntries(l.map(p => [p.name, p.fresh!])) : undefined; }
/** The settings of a new node that somebody writes as text. Who writes a Width or a Height means it. The same object: all is said already. */
export function bornSet(use: string, set?: Record<string, Value>): Record<string, Value> | undefined { const fresh = freshSet(use), said = (k: string) => !!set && Object.hasOwn(set, k); return !fresh || Object.keys(fresh).every(said) || ('Size' in fresh && ['Size', 'Width', 'Height'].some(said)) ? set : { ...fresh, ...set }; }
