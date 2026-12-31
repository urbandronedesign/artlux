// The words by which a person finds a node: one list for the node browser and for the assistant, so that both know the same ones. Pure.
import { SHELVES } from './shelves.ts';
import type { LibraryPins } from './library.ts';

/** Small letters, without accents, and one spelling: colour and color, grey and gray, centre and center are the same word. */
export const simple = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/colour/g, 'color').replace(/grey/g, 'gray').replace(/centre/g, 'center').replace(/metre/g, 'meter').replace(/(?<=analog|dialog|catalog)ue/g, '').replace(/programme/g, 'program').replace(/travell/g, 'travel')
  // Not every "ise": noise, raise and exercise are no American words with a z.
  .replace(/(random|normal|color|poster|quant|synchron|visual|minim|maxim|initial|organ|pixel|hexagon)is(?=e|ing)/g, '$1iz');
/** Without spaces, brackets and lines: "maprange" is Map (Range), and "mono flop" is MonoFlop. A name that is only a sign stays one. */
export const tight = (s: string): string => { const t = simple(s); return t.replace(/[^\p{L}\p{N}]+/gu, '') || t.trim(); };
/** One and many are the same word. */
const one = (w: string): string => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
/** "RandomSpread" is two words, and so is "Random spread". */
const apart = (s: string): string[] => simple(s.replace(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(one);
/** Words that say nothing beside others. Alone they are the name of a node: AND, OR. */
const SMALL = new Set('a an the and or of to with for by is my some'.split(' '));
/** The words to look for. A number beside a word is an amount: "timer 10 seconds". */
export function wordsOf(text: string): string[] {
  const all = simple(text).split(/\s+/).filter(Boolean), some = all.filter(w => !SMALL.has(w) && !/^\d+$/.test(w));
  return some.length ? some : all;
}

/** For whom a word is meant first, when many have it: "light" in a room is the strip. */
const FIRST = new Map<string, Set<string>>();

export interface Sought { /** Its `use`, or the key of what one makes. */ key: string; name: string; /** Its shelf and its category. */ where: string; tags: readonly string[]; about: string }
/** 0: no. Higher is better. A whole word comes before the beginning of a longer one, or "rain" would be a rainbow. */
export function score(word: string, s: Sought): number {
  const w = one(word), near = (l: string[]) => l.some(x => x.startsWith(w)), names = apart(s.name);
  if (simple(s.name) === word || tight(s.name) === tight(word)) return 100;
  if (FIRST.get(w)?.has(s.key)) return 90;
  if (names.includes(w)) return 80;
  // What is written * is still called multiply: before a filter that can also do that.
  if (s.key === `artlux/${word}@1`) return 75;
  if (s.tags.some(t => simple(t) === word || one(tight(t)) === one(tight(word)) && /[\p{L}\p{N}]/u.test(word))) return 70;
  const tags = s.tags.map(apart);
  if (tags.some(t => t.includes(w))) return 65;
  if (!/[\p{L}\p{N}]/u.test(word)) return 0;   // a sign is a name or nothing
  if (tight(s.name).startsWith(w)) return 60;
  if (near(names)) return 55;
  if (tags.some(near)) return 50;
  if (w.length > 2 && tight(s.name).includes(w)) return 45;
  const where = apart(s.where), about = apart(s.about);
  return where.includes(w) ? 40 : near(where) ? 30 : about.includes(w) ? 20 : near(about) ? 10 : 0;
}
/** From here on the word itself is in the name or among the search words, not only its beginning or its place. */
export const WHOLE = 65;
/** All that was written is one name or one search word: "sample and hold", "map range". As good as a word of it, or 0. */
export function exact(text: string, s: Sought): number { const t = tight(text); return !t ? 0 : tight(s.name) === t ? 100 : s.tags.some(x => tight(x) === t) ? 70 : 0; }

/**
 * More words for what is there: how vvvv, cables.gl and other programs call it, and what a person says who has never seen one. `!`: this one is meant first.
 * What a node says of itself stands in its own row; here is what somebody typed and did not find.
 */
const WORDS: Record<string, string> = {
  'key-in': 'keyboard!, barcode reader!, barcode scanner!, scanner!, button box, buzzer, arcade button, big button, keypress, key pressed, rfid card, gamepad, joystick, game controller, xbox, playstation, thumbstick, midi, midi controller, midi keyboard, knob, fader, launchpad',
  'map-range': 'maprange, mapclamp, clamp, normalize, limit, map!, percent, min, max',
  transition: 'interpolate, tween, crossfade text',
  power: 'sqrt, square root, ^', formula: 'expr, vexpr, math expression, mathexpression, price, average, mean',
  'sample-hold': 'sample!',
  subtract: 'negate, minus one',
  multiply: 'times, product, x, negate, amount',
  add: 'offset',
  modulo: 'fract!, frac!, fractional, every second, loop round',
  'circular-spread': 'polar!, circlespread, clock face, instancing, clone, spiral',
  'linear-spread': 'instancing, clone, spread, stairs, series, range, centre',
  'grid-spread': 'instancing, clone, table of, centre',
  'mono-flop': 'delay!', counter: 'clicks, count clicks',
  'random-spread': 'instancing, clone, random list, randomspread2d, random points, seed',
  'point-join': 'vector2, vec2, join xy',
  'point-split': 'vector2, vec2, split xy',
  lfo: 'slow wave, oscillator, sinewave, sawtooth, breathe, pulse, blink, swing, wave generator, square wave, metro, timer every, tick',
  animator: 'ease, easing, tween, ramp, delay, restart, bounce in, stagger',
  'curve-3d': 'bezier',
  'path-3d': 'extrude svg, extrusion, 3d logo, 3d icon, thick shape, cookie, cut out, silhouette',
  path: 'bezier',
  'svg-file': 'svgloader, load svg, vector graphic, vectorimage, clipart, pictogram, illustration, drawing file, coloured paths, line drawing, layers of a drawing',
  'sample-path': 'figure eight, figure of eight, lemniscate, pathfollower, pathfollow, getpoint, get point at, point on spline, path point, point path, position on line, along line, arrow on a line, run along, circuit, route on a map',
  people: 'floor projection, person tracking, people tracking, floor sensor, laser scanner, footsteps, footprints, somebody comes, who is there, head count',
  drag: 'draggable objects, drag drop, put in order by hand, matching game, move cards, tangram, throw',
  'push-away': 'separate, separation, clearance, scare, scatter from finger, flee, shy, bubble around',
  heading: 'lookat 2d, look at, rotate to direction, turn to movement, bearing, nose first, autorotate, auto rotate',
  threshold: '>, <, greater than, less than, larger, smaller, higher than, compare number',
  automata: 'ifelse, if else, statemachine, story, order, sequence of events, wait',
  'format-number': 'tostring, number text, points shown',
  'local-time': 'day of week, weekday, time of day, wall clock, calendar, month, today\'s date, birthday',
  'video-file': 'videoplayer, player, play film, mp4, file',
  'film-info': 'film length',
  'video-in': 'camera picture!, webcam!, videoin!, photo booth, see myself',
  'audio-player': 'sound!, audio!, music!, play music, volume!, loudness!, jingle, soundtrack, playsound, audio file',
  'wind-sound': 'sound of wind, wind noise, storm sound', 'water-sound': 'sound of water, sea sound, wave sound, ocean sound', 'underwater-sound': 'underwater noise, sound of a reef, diving sound, sea bed sound, fish sound', 'turbine-sound': 'sound of a turbine, wind turbine noise', 'engine-sound': 'engine noise, motor sound, boat engine, outboard',
  'noise-sound': 'white noise!, oscillator noise, sound filter, rain sound', 'tone-sound': 'synth!, synthesizer!, oscillator!, beep!', 'pd-sound': 'real wind, real water, real turbine, realistic sound, pure data!, puredata!, libpd!, sound code, my sound, patch a sound', 'sound-place': '3d sound!, spatial sound, panner, listener!, sound position',
  'audio-in': 'microphone!, mic!, audioin!, beat!, fft!, spectrum!, audio analysis, sound reactive, vu meter',
  'image-file': 'filetexture, show image, texture!, image!, file',
  'led-strip': 'artnet, art-net, sacn, light!, lamps, leds, neopixel',
  'dmx-light': 'dmx!, moving head!, movinghead, fixture!, par!, wash!, dimmer!, lyre, scanner, projector lamp, stage light, spotlight, enttec, usb dmx, artnet, sacn, rgbw, strobe, fog machine, hazer, gdtf, fixture library, fixture profile, my lamps',
  dial: 'knob, fader',
  toggle: 'checkbox, on off, tick',
  button: 'click, bang, press!, trigger',
  'value-to-colour': 'colorramp, color ramp, number to colour',
  'from-hsl': 'color picker, colour wheel, colour from numbers, colour!',
  'renderer-3d': 'scenewindow',
  'transform-2d': 'transformsrt, translate',
  'transform-3d': 'transformsrt, translate',
  'new channel': 'publicchannel, public channel, global, shared, remember, score, store',
  camera: 'lookat, look at, lens shift, tilt shift, off axis, off-axis, frustum, view offset, head tracked, window view, anamorphic', 'orbit-camera': 'orbitcontrols, lookat, look at',
  points: 'pointcloud, many dots',
  'sdf-melt': 'metaballs!, smooth union!, smooth min, blend shapes, melting!, merge shapes', 'sdf-thing': 'sdf!, raymarcher, signed distance field!, distance field, melting shapes, implicit', 'sdf-shape': 'crystal, sponge, helix!, gyroid!', 'sdf-displace': 'rock!, stone!', 'sdf-cut': 'boolean, csg',
  world: 'terrain!, landscape!, mountain!, mountains!, open world, vista, no man\'s sky', land: 'terrain!, heightfield!, landscape!, island!, mountain!, dunes!, canyon!, noise terrain, world machine, gaea', erode: 'erosion!, hydraulic erosion', biomes: 'snow line, season, seasons!, vegetation, ground cover', 'world-point': 'terrain height!, height at, snap to ground, stick to ground',
  fill: 'solid', 'fill-paint': 'opacity, transparent',
  'text-2d': 'text size, font size, big words, typewriter!, letter by letter, writes itself, reveal text', 'text-3d': 'text size, font size',
  stopwatch: 'pause, restart, reset, timer!, count time',
  timeline: 'pause, restart, video player, play films, sequencer, cue',
  damper: 'spring!, bounce, bouncy, elastic, smooth colour, smooth position, smooth angle, ease, smooth value, soft, inertia, lag, lowpass, slow!',
  puck: 'marker, fiducial, tangible, two pucks', table: 'touch table',
  'puck-page': 'pages', 'radial-menu': 'choices',
  'scene-file': 'folder', 'noise-fx': 'fog of noise, smoke',
  'glow-fx': 'shine', screen: 'beamer, monitor, display',
  preview: 'texture window, see picture',
  'get-slice': 'getspread, element, nth, take one',
  sum: 'total!, average!, mean!, add up, add all, sum of list, how many are on',
  cons: 'list!, make list, append, add to list',
  'transform-video': 'zoom picture, scale picture',
  framedelay: 'frame before, last value',
  'new foreach': 'foreach!, for each!, for loop!, loop!, region!, iterate, map, each, every item, many, for all, spreads, copies with memory, particles',
  'new repeat': 'repeat!, for loop, loop, region, iterate, times, rounds, while, recursion, recursive, accumulate, again and again',
  idle: 'nobody there', note: 'documentation',
  // What a room with a sensor means by these: the finished picture of who is there, and the one place. A floor to round a number, and the zone of a puck, stay right behind.
  'tracking-picture': 'floor!, trail!, tracking!, footsteps!, walk, steps on the floor, interactive floor',
  'trigger-zone': 'zone!, stay!, stays!, spot!, place on the floor, place floor, somebody at the door, same place, standing still, nobody for a while',
};
const keyOf = (word: string): string => (/^(automata|new .+)$/.test(word) ? word : `artlux/${word}@1`);
const MORE = new Map<string, string[]>();
for (const [k, l] of Object.entries(WORDS)) MORE.set(keyOf(k), l.split(', ').map(t => { if (!t.endsWith('!')) return t; const w = one(simple(t.slice(0, -1))); FIRST.set(w, (FIRST.get(w) ?? new Set()).add(keyOf(k))); return t.slice(0, -1); }));
/** Those of what is no node of the library: Automata, New block, New puck UI, New channel. */
export const moreWords = (key: string): string[] => MORE.get(key) ?? [];
/** Gives each node its words. */
export function teach(library: Record<string, LibraryPins>): void { for (const [use, l] of Object.entries(library)) { const more = MORE.get(use); if (more) l.tags = [...l.tags, ...more.filter(t => !l.tags.includes(t))]; } }
/** For the test: words of something that is not there. */
export const untaught = (library: Record<string, LibraryPins>): string[] => { const made = new Set(SHELVES.flatMap(s => s.groups.flatMap(g => g.uses))); return [...MORE.keys()].filter(k => !library[k] && !made.has(k)); };

/** What nobody has built, or what is made in another way. Only said when no node has the word itself. Never a wrong node instead. */
const ANSWERS: [words: string, say: string][] = [
  ['physics, collision, gravity, ragdoll', 'There is no physics yet. A soft movement, or a spring: Damper, or Wanderer.'],
  ['serial, usb serial, tcp, http, mqtt, bluetooth', 'No node speaks over a USB cable, MQTT, HTTP or Bluetooth yet. A board with Wi-Fi can use WebSocketReceiver and WebSocketSender, a program OSCReceiver and OSCSender.'],
  ['skeleton, body tracking, face, face tracking, pose', 'No node finds a face or a body in a picture yet. VideoIn shows the camera, and FrameDifference shows what moves.'],
  ['reverb, echo sound, equalizer, mixer sound', 'No node changes the sound of another one yet. AudioPlayer plays a file, and nodes such as WindSound and ToneSound make a sound.'],
  ['syphon', 'Syphon is not there yet. NDIReceiver works on Windows and on a Mac.'],
  ['json, xml, sql', 'No node reads this kind of data. Save it as a table, CSV: TableFile reads that.'],
  ['script, eval', 'Maths in one line: Formula. More than that: write code in a ThreeJS or a Shader.'],
  ['reduce, queue, ringbuffer, zip, resample', 'No node does this with a list yet. One thing out of a list: GetSlice. All added up, the average, the largest: Sum.'],
  ['uppercase, lowercase, substring, split text, replace', 'No node changes the letters of a text yet. Words and values into one text: FormatText.'],
  ['quiz, question, questions, riddle', 'There is a ready block for this: Quiz, in the Library. Many questions: Quiz from a table.'],
  ['memory game, matching cards, find the pairs', 'There is a ready block for this: Pairs, in the Library.'],
  ['sorting game, put into groups, what belongs where', 'There is a ready block for this: Into the right place, in the Library.'],
  ['scoreboard, score board, points of teams', 'There is a ready block for this: Scores, in the Library.'],
  ['before after, before and after, compare pictures', 'There is a ready block for this: Before and after, in the Library.'],
  ['languages, translate text, translation', 'There is a ready block for this: Language, in the Library.'],
  ['while, while loop, do while', 'Nothing runs until something is true: that could stop the image. Repeat runs a number of times.'],
  ['screenshot, record, recorder, export, capture', 'No node saves a picture or a film.'],
  ['chart, graph, plot data, diagram', 'No node draws a chart. Make one from Rectangles, with a list on Height. The numbers can come from a TableFile.'],
  ['fps, frame rate, framecounter, performance', 'No node tells how fast the piece runs. Double-click a picture on a node, then press F2: there it stands.'],
  ['console, log, print', 'To look at a value, use IOBox.'],
  ['dropdown, text field, input field, colorpicker', 'There is no such widget yet. See the category Interface for those that are there.'],
  ['lottie, gif', 'This kind of file cannot be played yet. Films come in with VideoFile.'],
  ['tooltip, teapot, heightmap, phyllotaxis, pdf, web page, browser, iframe', 'There is no node for this.'],
];
const SAID = new Map(ANSWERS.flatMap(([l, say]) => l.split(', ').map(w => [one(tight(w)), say] as const)));
/** What to say to these words when no node has them. Null: we do not know them either. */
export function answer(text: string): string | null { const all = SAID.get(one(tight(text))); if (all) return all; for (const w of wordsOf(text)) { const s = SAID.get(one(tight(w))); if (s) return s; } return null; }
