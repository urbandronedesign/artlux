// What people typed when they looked for a node (plans/artlux-interactive/node-gaps.md, "The search"), and what they must get. One table for both searches: the node browser and the assistant.
/** The word, then the names of which one must be among the first three. */
const FOUND = `
  maprange, mapclamp, clamp, normalize, normalise, remap, map: Map (Range)
  interpolate: Lerp, Transition
  sqrt: Power
  negate: -, *
  polar, circlespread, spiral: CircularSpread, PolarCoordinates
  vector2, vec2, xy: Point (Join), Point (Split)
  oscillator, sinewave, sawtooth: LFO
  ease, tween: Animator, Damper
  bezier: Curve, Path
  >, <, greater than, less than: Threshold
  ifelse, statemachine, state machine: Automata
  tostring: FormatNumber
  day of week: LocalTime
  today's date: LocalTime
  videoplayer, player, video, movie: VideoFile
  filetexture, show image, texture, image: ImageFile
  artnet, sacn, light, led strip: LEDStrip
  knob: Dial
  checkbox: Toggle
  colorramp: ValueToColour
  scenewindow: Renderer
  transformsrt, translate: Transform (SRT)
  publicchannel, variable: New channel, Channel
  router, route: Route
  lookat, orbitcontrols: Camera, OrbitCamera
  instancing, instancer, clone: LinearSpread, GridSpread, CircularSpread, RandomSpread, CopyToPoints
  pointcloud: Points, Scatter
  opacity: Fill
  color, colour, colors, color picker: FromHSL, ValueToColour, ColourMaterial, ColourAdjust
  text size: Text
  pause, restart, reset, timer 10 seconds, timer: Stopwatch, Timeline, MonoFlop, Counter
  quantize, quantise, ceil, snap, round, floor, nearest number: Round
  lerp, mix, blend numbers: Lerp, Blend
  wander, randomwalk, simplexnoise, fireflies: Wanderer
  square wave, blink: LFO
  bang, press: Button
  flipflop, counter, count, togedge, count clicks, points: Counter, Changed, Points
  monoflop, delay, wait, pulse, hold for a time: MonoFlop, LFO, Automata
  s+h, sample and hold, sample, hold, keep value, freeze: S+H
  gate, and, all of them, both: AND
  or, any: OR
  not, invert switch, opposite: NOT, Invert
  equals, =, equal, same, is: =
  changed, onchange, change, detect change: Changed
  iobox, slider value, print, log, console, debug, watch value: IOBox
  concat, join text, stringbuilder, template, sentence: FormatText
  proximity, zone, inside, area: HitZone
  drag, drag and drop, drop, snap, puzzle, pick up: Drag
  distance, length between, how far: Distance
  angle: Distance, Puck, Transform (SRT)
  select, choose, switch, multiplexer, choice: Switch
  fract, frac, %: Modulo
  min, max, percent: Map (Range)
  random, chance, dice, roll, surprise: Random, RandomItem
  randomize, randomise, randomizer, shuffle, scramble: Randomizer
  random item, raffle, draw one, pick random: RandomItem
  seed: RandomSpread, Randomizer
  random points: RandomSpread, Scatter
  scatter, surface scatter: Scatter
  wind, sway, breeze, drift: MovePoints
  swarm: MovePoints, Flock
  flock, boids, fish, shoal, school of fish, birds: Flock
  sea, ocean, lake, harbour, aquarium, underwater, waterline, caustics, float, boat: Sea
  water: Sea, Water
  push, push away, repel, attract, magnet: MovePoints
  push away, repel, pushaway, avoid, make room, keep out, obstacle, step aside, separation: PushAway
  flee: Flock, PushAway
  samplepath, follow path, motion path, along a line, point on path, travel, rail, pathfollower, walk, spline: SamplePath
  heading, look where you go, direction, look ahead, orient, steer, autorotate, face forward: Heading
  gpu, gpu instancing: CopyToPoints
  relation, who does what, network, food web, ecosystem, who eats whom, partners: Relations
  separate, split text, split string, tokenize, text to list: Separate
  decompose, split transform, get position, xyz: Decompose
  walk to, go to, come back, creep, character, npc: Actor
  gray, grey: MapColour, Fill
  center, centre: LinearSpread, RandomSpread, Wanderer, GridSpread
  write channel, store value, shared value: Channel, New channel
  folder: SceneFile
  arduino, esp32, esp8266, sensor, microcontroller, websocket: WebSocketReceiver, WebSocketSender
  people, visitors, lidar, floor sensor, crowd, person tracking, interactive floor: People
  osc, udp, touchdesigner, qlab, touchosc: OSCReceiver, OSCSender
  metronome: LFO
  typewriter, letter by letter: Text
  qr, qr code, barcode: QRCode
  keyboard, barcode reader, button box, buzzer, gamepad, joystick, manette, midi, midi controller: KeyIn
  spring, bounce, elastic: Damper
  sort, reverse, ranking, alphabetical: Sort
  minmax, highest, lowest: Sum
  average, mean: Sum, Formula
  expression, formula, equation, calculate, math expression: Formula
  snow, rain, fire, smoke, dust, sparks, plankton, bubbles, confetti, emitter, particle, particlesystem, particle system: ParticleSystem
  csv, spreadsheet, excel, filereader, read file, database, open data: TableFile
  slideshow, slide show, photo gallery, folder, image sequence, foldertexture: PictureFolder
  world to screen, worldtoscreen, project, label, 3d to 2d, callout: WorldToScreen
`;
/** Nobody has built it: that is said, and no node is shown that would not help. */
const HONEST = `physics, collision, serial, http, mqtt, skeleton, syphon,
  json, xml, queue, ringbuffer, zip, resample, uppercase, substring, before and after, screenshot, record, chart, graph, fps, framecounter,
  dropdown, lottie, teapot, heightmap, phyllotaxis, tooltip`;
/** Of whoever builds touch from every screen: hittest, raycast, multitouch, tuio, gesture, pinch, swipe, long press, hold finger. Of the frames: foreach, for loop. Of sound and cameras: sound, music, microphone, webcam, fft, beat. */
const split = (s: string) => s.split(',').map(w => w.trim()).filter(Boolean);
export const WANTED: [word: string, names: string[]][] = FOUND.trim().split('\n').flatMap(l => { const i = l.lastIndexOf(': '), names = split(l.slice(i + 2)); return split(l.slice(0, i)).map(w => [w, names] as [string, string[]]); });
export const NOT_THERE: string[] = split(HONEST.replace(/\n/g, ' '));
/** The same in French, as students write: for the node browser and for the assistant. */
export const WANTED_IN_FRENCH: [string, string[]][] = [
  ['eau', ['Water']], ['la mer', ['Sea']], ['bouton', ['Button']], ['minuteur', ['Stopwatch', 'Countdown']], ['neige', ['ParticleSystem', 'Biomes']], ['montagne', ['Land', 'World']], ['particules', ['ParticleSystem', 'ForEach']],
  ['bruit du vent', ['WindSound']], ['compte à rebours', ['Countdown']], ['bandeau led', ['LEDStrip']], ['suivre un chemin', ['SamplePath', 'Path']], ['machine à états', ['Automata']], ['au hasard', ['Random', 'RandomItem', 'RandomSpread']],
  ['flou', ['Blur']], ['couleur', ['FromHSL', 'Colour', 'Color']], ['texte', ['Text']], ['écran', ['Screen']], ['palet', ['Puck']], ['caméra', ['Camera']], ['musique', ['AudioPlayer']],
];
