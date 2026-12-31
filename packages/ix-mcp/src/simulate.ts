// A visit played with nobody and no window: ix-play on a copy, pucks with real feet, and a page that says what happened.
// Its result never goes to a room: nothing here knows a lamp or the piece that runs.
import { clockLater, dateParts, daysLater, hasItems, KEY_IN, keysAsked, MAX_BARCODE, PLAYS, itemsOf, libraryPins, MAX_TEXT, HEARS_FINGERS, HEARS_SENSOR, hearsSensor, MAX_VALUES, NOON, oscAddress, PLAIN_NAME, PUCKS, PUCKS_AT_ONCE, pucksOf, weekdayOf, WRITES } from '@artlux/ix-contracts';
import type { Graph, Hand, KeyFacts, KeySource, KeyState, LogLine, ObjectPose, PeopleFacts, PhoneFacts, Registry, PlayOut, ScreenFinger, Project, PuckId, Folders, Tables, TalkFacts, TalkValue, TouchFrame, Visit } from '@artlux/ix-contracts';
import { createKeyHearing, handsOf, playFrame, shownPage, startPlay, testFeet, testTable, touchable } from '@artlux/ix-play';
import { graphAt, graphs, pinsOfNode } from '@artlux/ix-project';
import { feedsOf } from '@artlux/ix-graph';
// By its own door: what turns a hand on a wall into a finger is what the app does with it.
import { createHandFingers } from '@artlux/ix-puck/hands';
import type { HandArea } from '@artlux/ix-puck/hands';
import { asked, keyNode, keyOf, onKeyboard } from './keys.ts';
import type { KeyMeant } from './keys.ts';
import { createPhoneVisit, isPhoneVerb, PHONE_VERBS, phoneNodes, wrongPhoneMove } from './phones.ts';
import type { PhoneVerb } from './phones.ts';
import { INTO_PUCK } from './loose.ts';
import { hasCode } from './outline.ts';
import { channelAt, deviceNames, find, objectNames } from './say.ts';
import { among, id, line, middle, only, quote, refuse, sentence, some, value } from './text.ts';
import type { Schema } from './text.ts';
import { placeOfPuck } from './eyes.ts';
import { framePlace } from './runs.ts';
import { channels, onTable, outputs, pucks, puckOf, room, runsOf, spotOf, spots, states } from './visit.ts';
import type { Spot } from './visit.ts';

export const MAX_SECONDS = 600, MAX_MOVES = 100, MOST_WALKING = 30;
const FRAME = 1000 / 30, WORK_MS = 40;
export interface Move { wait?: number; until?: string; within?: number; place?: PuckId; at?: [number, number]; angle?: number; lift?: PuckId; tap?: [number, number]; down?: string; move?: string; up?: string; who?: string; hold?: number; press?: string; turn?: string; to?: unknown; puck?: PuckId; set?: string; go?: string; newVisit?: true; look?: true; key?: string; code?: string; values?: string[]; clock?: string; day?: number; message?: string; put?: string; take?: string; off?: string; on?: string; person?: string; where?: string; join?: number; leave?: number; back?: number; phone?: number; vote?: number[] }
export const VERBS = ['wait', 'until', 'place', 'lift', 'tap', 'down', 'move', 'up', 'press', 'turn', 'set', 'go', 'newVisit', 'look', 'clock', 'message', 'put', 'take', 'off', 'on', 'person', 'key', 'code'] as const;
/** "puck:menu/Films": the item of the only menu that has it. */
function itemName(p: Project, s: string): string {
  const [, id, name] = /^puck:([^/]+)\/([^/]+)$/.exec(s) ?? [], g = id !== undefined && Object.hasOwn(p.pucks, id) ? p.pucks[id]!.graph : null;
  if (!g || Object.entries(g.nodes).some(([k, n]) => k === name || n.name?.toLowerCase() === name!.toLowerCase())) return s;
  const l = Object.entries(g.nodes).flatMap(([k, n]) => (hasItems(n.use) ? itemsOf(n.set?.Items).items.filter(i => i.toLowerCase() === name!.toLowerCase()).map(i => `puck:${id}/${k}/${i}`) : []));
  return l.length === 1 ? l[0]! : s;
}
/** What goes with each verb, so that a field in the wrong place is not silently left out. */
export const WITH: Record<string, string[]> = { until: ['within'], place: ['at', 'angle'], tap: ['hold', 'who', 'where'], down: ['at', 'where'], move: ['at', 'within', 'where'], press: ['puck'], turn: ['to', 'puck'], set: ['to', 'puck'], go: ['puck'], look: ['values'], clock: ['day'], message: ['to'], put: ['at', 'angle'], person: ['at', 'within', 'where'], key: ['hold', 'to'], phone: ['to', 'hold'], vote: ['hold'] };
const puck: Schema = { type: 'integer', enum: [...PUCKS] };
export const MOVE: Schema = { type: 'object', additionalProperties: false, properties: {
  wait: { type: 'number', minimum: 0, maximum: MAX_SECONDS, description: 'seconds' }, until: { type: 'string', description: 'a state, as "root/logic/quiz": waits until entered' }, within: { type: 'number', minimum: 0, maximum: MAX_SECONDS, description: 'until: seconds at most (30). move: how long the way takes' },
  place: { ...puck, description: 'puts this puck on the table, or moves it. At most two play' }, at: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: 'with place, down and move: mm from the top left corner' }, angle: { type: 'number', description: 'with place: degrees' }, lift: puck,
  tap: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: 'a finger: the table in mm, or a wall. 3D things hear it only with the tool see' }, hold: { type: 'number', minimum: 0, maximum: 60, description: 'tap, key: stays so long while the next moves go on' }, who: { type: 'string', maxLength: 20, description: 'whose finger' },
  down: { type: 'string', maxLength: 20, description: 'a finger with a name of yours stays: {"down": "ana", "at": [400, 300]}' }, move: { type: 'string', maxLength: 20, description: 'this finger goes on to "at"' }, up: { type: 'string', maxLength: 20 },
  press: { type: 'string', description: 'a button, as "puck:menu/start", a menu item, as "puck:menu/choices/Films", or an event of your code, as "root/stones/Found"' }, turn: { type: 'string', description: 'a dial, slider, toggle, pad or carousel, as "puck:menu/hour". Or "puck": the puck itself, "to" degrees since it was put down, to the right' }, to: { description: 'turn, set: new value; toggle true/false, XYPad {"x":0.5,"y":0.5}, Carousel an item. key: true down, false up' }, puck: { ...puck, description: 'whose, when there are several' },
  set: { type: 'string', description: 'channel id: tries a value' }, go: { type: 'string', description: 'the author jumps to this state' }, newVisit: { type: 'boolean', enum: [true] },
  message: { type: 'string', maxLength: 300, description: 'device/name' }, put: { type: 'string', description: 'an object comes on the table' }, take: { type: 'string' },
  person: { type: 'string', description: 'comes on the floor, or walks to "at". "take": leaves' },
  where: { type: 'string', description: 'floor or wall: "at" from its middle, 1000 high' },
  off: { type: 'string', description: 'a live Source stops sending; "on": again' }, on: { type: 'string' },
  key: { type: 'string', description: 'KeyIn: "a", "Space" or node' }, code: { type: 'string', description: 'barcode' },
  clock: { type: 'string', description: '17:59 or 2026-12-31 17:59 (first: Monday noon)' }, day: { type: 'integer', minimum: 1, maximum: 7 },
  look: { type: 'boolean', enum: [true], description: 'tells what is on now' }, values: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 20, description: 'with look: also what these give, as "block:water/lfo"' },
} };

/** The date of "2026-12-31 23:59". */
const dateIn = (s: string) => /^(\d{4}-\d\d-\d\d)[ T]/.exec(s.trim())?.[1];
/** "17:59", with or without a date before it, in ms since midnight. */
const timeOf = (s: string): number | null => { const m = /^(\d{1,2})(?:[:h](\d{2}))?(?::(\d{2}))?$/.exec(s.trim().slice(dateIn(s) ? 11 : 0)), [h, n, c] = [Number(m?.[1]), Number(m?.[2] ?? 0), Number(m?.[3] ?? 0)]; return m && (!dateIn(s) || dateParts(dateIn(s))) && h < 24 && n < 60 && c < 60 ? ((h * 60 + n) * 60 + c) * 1000 : null; };
/** The puck itself, not a dial around it. */
const isPuck = (m: Move): boolean => /^puck ?[1-3]?$/.test(String(m.turn));
/** An event of own code: "root/stones/Found". */
function codeEvent(p: Project, s: string): { path: string; node: string; pin: string } | null {
  const i = s.lastIndexOf('/'), j = s.lastIndexOf('/', i - 1), path = s.slice(0, j), node = s.slice(j + 1, i), pin = s.slice(i + 1), g = j > 0 ? graphAt(p, path) : undefined;
  return g && Object.hasOwn(g.nodes, node) && hasCode(g.nodes[node]!.use) && pinsOfNode(p, path, node, libraryPins)?.out.some(o => o.name === pin && o.kind === 'event') ? { path, node, pin } : null;
}
/** What can be pressed on it by name: the items of a menu, or the sign on a time line. */
const TIME = 'artlux/time-ring@1', partsOf = (n: { use: string; set?: Record<string, unknown> } | undefined): string[] => (!n ? [] : hasItems(n.use) ? itemsOf(n.set?.Items as never).items : n.use === TIME && n.set?.Plays !== PLAYS[2] ? ['Play'] : []);
/** What a hand is put on. The item of a menu stands behind its node, as if it were a part of it. */
function thingAt(p: Project, at: string) {
  // "menu/start" without its graph: the node comes one step earlier.
  const words = at.split('/'), n = graphAt(p, words[0]!) || words.length > 1 && find(p, words[0]!).node === undefined ? 2 : 1, rest = words.slice(n), place = find(p, words.slice(0, n).join('/'));
  const items = partsOf(place.node).map(id => ({ id })), item = rest.length ? rest.join('/') : undefined;
  return { ...place, item: item === undefined ? undefined : only(item, items) ?? item };
}
/** "sensor/distance": who says what. By OSC the name is an address. */
function messageOf(p: Project, s: string): { device: string; name: string } | null {
  const i = s.indexOf('/'), device = only(i < 0 ? s : s.slice(0, i), deviceNames(p)), name = i < 0 ? '' : s.slice(i + 1).trim(); if (device === undefined) return null;
  return { device, name: p.room.devices![device]!.kind === 'osc' ? oscAddress(name || PLAIN_NAME) : name || PLAIN_NAME };
}
/** What a board can say: a number, a text, true or false, or a list of those. */
const sayable = (v: unknown): v is TalkValue => { const one = (x: unknown) => typeof x === 'string' && x.length <= MAX_TEXT || typeof x === 'boolean' || typeof x === 'number' && Number.isFinite(x); return Array.isArray(v) ? v.length <= MAX_VALUES && v.every(one) : one(v); };
const senderOf = (feed: string) => feed.slice(feed.indexOf('/') + 1);
/** Which area each one is in, by the script so far: a person, and a finger that is down. '' is the table. */
interface Where { spots: Spot[]; who: Map<string, string>; down: Map<string, string> }
const nobodyYet = (p: Project): Where => ({ spots: spots(p), who: new Map(), down: new Map() });
/** The area of a move, as written or as understood. Undefined: the table. */
function spotFor(p: Project, m: Move, v: string, at: string, w: Where): Spot | undefined {
  let s: Spot | undefined;
  if (m.where !== undefined) {
    const id = only(m.where, w.spots);
    if (id === undefined) refuse(`${at}: ${among('area', m.where, w.spots)}`);
    s = w.spots.find(x => x.id === id);
  }
  if (v === 'person') return s ?? w.spots.find(x => x.id === w.who.get(m.person!)) ?? w.spots[0];
  const before = v === 'move' ? w.down.get(m.move!) : undefined;
  if (before !== undefined) { if (s && s.id !== before) refuse(`${at}: this finger is down ${before ? 'somewhere else' : 'on the table'}. Lift it first: {"up": ${quote(m.move, 20)}}.`); return w.spots.find(x => x.id === before); }
  if (!s) return Object.values(p.room.outputs).some(o => o.kind === 'table') ? undefined : w.spots.find(x => x.touch);
  if (!s.touch) refuse(`${at}: a floor feels no finger. For somebody there: {"person": "ana", "where": ${quote(s.name, 60)}, "at": [0, 0]}.`);
  return s;
}
/** Everything a script names is looked at before it starts: a wrong name in the tenth move should not cost nine. */
function verb(p: Project, m: Move, i: number, w: Where): (typeof VERBS)[number] | PhoneVerb {
  if (m.look !== undefined) delete m.puck; /* A look shows every puck. */
  // The moves for phones are not named in the list of verbs until the node Phone is offered (step P4).
  const has = [...VERBS, ...PHONE_VERBS].filter(v => m[v] !== undefined), at = `Move ${i + 1}`;
  if (has.length !== 1) refuse(`${at}: ${has.length ? `${has.join(' and ')} are two moves: write them one after the other` : `it needs one of ${VERBS.join(', ')}`}. Example: [{"place": 1}, {"press": "puck:menu/start"}, {"until": "root/logic/quiz", "within": 20}, {"look": true}]`);
  // A big button of a box is "pressed" too.
  if (has[0] === 'press' && !codeEvent(p, String(m.press)) && (keyNode(p, String(m.press)) || !String(m.press).includes('/') && typeof keyOf(p, String(m.press)) !== 'string')) { m.key = String(m.press); delete m.press; delete m.puck; return verb(p, m, i, w); }
  const v = has[0]!, stray = Object.keys(m).find(k => k !== v && !WITH[v]?.includes(k));
  if (stray) refuse(`${at}: ${quote(stray)} does not go with ${v}${WITH[v] ? `, only ${WITH[v].join(' and ')}` : ''}.`);
  if ((v === 'turn' || v === 'set') && m.to === undefined) refuse(`${at}: say the new value, as {"${v}": ${quote(m[v])}, "to": 18}.`);
  const nr = m.place ?? m.lift ?? m.puck ?? (isPuck(m) ? Number(/\d$/.exec(m.turn!)?.[0] ?? 1) : undefined);
  if (nr !== undefined && !pucksOf(p).includes(nr as PuckId)) refuse(`${at}: this project knows no puck ${nr}. It does as soon as something is for it: {"do": "makePuck", "puck": ${nr}, …}, or setPuck on a puck UI.`);
  if (v === 'set') channelAt(p, m.set!);
  if (isPhoneVerb(v)) {
    if (!phoneNodes(p).length) refuse(`${at}: this project has no node Phone, so no phone can do anything.`);
    const wrong = wrongPhoneMove(v, m);
    if (wrong) refuse(`${at}: ${wrong}`);
  }
  if (v === 'key') {
    const k = keyOf(p, m.key!);
    if (typeof k === 'string') refuse(`${at}: ${k}`);
    const to = m.to as unknown, n = to === undefined ? undefined : to === true || to === 'true' || to === 'down' ? 1 : to === false || to === 'false' || to === 'up' ? 0 : typeof to === 'number' ? to : NaN;
    // A stick and a knob have a way between: only they take a number that is neither.
    if (n !== undefined && !(n >= -1 && n <= 1)) refuse(`${at}: "to" is true (stays down) or false (lets go), for a stick or a knob a number from -1 to 1. Without "to" the key is pressed and let go.`);
    m.key = (k as KeyMeant).name; if (n === undefined) delete m.to; else m.to = n;
  }
  if (v === 'code') {
    if (!keysAsked(p).reader) refuse(`${at}: no node reads codes. ${asked(p)}${Object.values(keysAsked(p).keys).some(l => l.length) ? ' For a reader: KeyIn with the setting Source "Reader".' : ''}`);
    if (!m.code || /[\p{Cc}]/u.test(m.code) || [...m.code].length > MAX_BARCODE) refuse(`${at}: "code" is what the reader reads, as "4006381333931": 1 to ${MAX_BARCODE} letters on one line.`);
  }
  const spot = v === 'tap' || v === 'down' || v === 'move' || v === 'person' ? spotFor(p, m, v, at, w) : undefined;
  if ((v === 'down' || v === 'move') && !m.at) refuse(`${at}: say where, as {"${v}": ${quote(m[v], 20)}, "at": ${spot ? '[0, 0]}, in units of the picture' : '[400, 300]}, in mm from the top left corner'}.`);
  if (v === 'clock' && timeOf(m.clock!) === null) refuse(`${at}: "clock" is a time of day, as {"clock": "17:59"}, or with a date, as {"clock": "2026-12-31 23:59"}.`);
  const date = v === 'clock' ? dateIn(m.clock!) : undefined; if (date && m.day !== undefined && weekdayOf(date) !== m.day) refuse(`${at}: ${date} is day ${weekdayOf(date)} of the week, not ${m.day}. Leave "day" out.`);
  if (v === 'message') {
    if (!messageOf(p, m.message!)) refuse(`${at}: ${deviceNames(p).length ? among('device', m.message!.split('/')[0]!, deviceNames(p)) : 'the room has no device. Only the author adds one: the button Devices on the page Outputs.'} Example: {"message": "sensor/distance", "to": 12.3}.`);
    if (m.to !== undefined && !sayable(m.to)) refuse(`${at}: "to" is a number, a text, true, false, or a list of those.`);
  }
  // The same word takes away a thing and somebody from the floor.
  if (v === 'put' || v === 'take' && !(w.who.has(m.take!) && only(m.take!, objectNames(p)) === undefined)) { const o = only(m[v]!, objectNames(p)); if (o === undefined) refuse(`${at}: ${objectNames(p).length ? among('object', m[v]!, objectNames(p)) : 'the room has no object. Make one with the edit setObject, and a node TableObject that looks for it.'}`); m[v] = o; }
  if ((v === 'off' || v === 'on') && !feedsOf(p).some(k => senderOf(k) === m[v])) refuse(`${at}: ${feedsOf(p).length ? among('sender', m[v]!, feedsOf(p).map(k => ({ id: senderOf(k) }))) : 'no NDIReceiver or SpoutReceiver has a Source yet.'}`);
  if (v === 'person' && !hearsSensor(p)) refuse(`${at}: no node hears who is on the floor. Add People, or a zone, first.`);
  const there = v === 'tap' ? m.tap : m.at;
  if (spot && there && (Math.abs(there[0]) > spot.wide + 1 || Math.abs(there[1]) > 500)) refuse(`${at}: that is beside the ${spot.touch ? 'wall' : 'floor'}. "at" is from [-${spot.wide}, -500] to [${spot.wide}, 500], with 0, 0 in the middle.`);
  if (v === 'person') w.who.set(m.person!, spot!.id);
  if (v === 'down' || v === 'move') w.down.set(m[v]!, spot?.id ?? '');
  if (v === 'up') w.down.delete(m.up!);
  // Kept as it was understood: the move is played by it.
  if (spot) m.where = spot.id; else delete m.where;
  for (const s of m.values ?? []) if (!framePlace(p, s) && !find(p, s).id) refuse(`${at}: ${quote(s)} is a graph. Name a node, as "block:water/lfo".`);
  const place = v === 'go' || v === 'until' ? find(p, m[v]!) : null;
  if (place && (v === 'go' || v === 'until') && !place.state) refuse(`${at}: ${quote(m[v])} is not a state. Write graph/automata/state, as "root/logic/rest".`);
  if (v === 'press') m.press = itemName(p, String(m.press));
  if (v === 'turn' && isPuck(m)) { if (typeof m.to !== 'number' || Math.abs(m.to) > 36_000) refuse(`${at}: say how far in degrees, as {"turn": "puck", "puck": 1, "to": 180}.`); }
  else if (v === 'press' && codeEvent(p, m.press!)) { /* It is fired as the code would do it. */ }
  else if (v === 'press' || v === 'turn') {
    const place = thingAt(p, m[v]!), use = place.node?.use ?? '', menu = hasItems(use) || use === TIME && v === 'press', fits = (u: string) => u === TIME && v === 'press' || u === 'artlux/button@1' ? v === 'press' : hasItems(u) || (v === 'turn' && Object.hasOwn(WRITES, u));
    const known = Object.keys(place.graph.nodes).sort().filter(k => fits(place.graph.nodes[k]!.use)).map(k => ({ id: `${place.path}/${k}`, name: place.graph.nodes[k]!.name ?? k }));
    // What a finger on the glass or a hand on a wall reaches is not pressed by name.
    const wall = w.spots.find(s => s.touch), touched = /^artlux\/touch/.test(use) || HEARS_FINGERS.includes(use) ? ` A touch is a move of its own: {"tap": ${wall ? `[0, 0], "where": ${quote(wall.name, 60)}` : '[400, 300]'}}.` : '';
    if (!fits(use) || (place.item !== undefined && !(menu && v === 'press'))) refuse(`${at}: ${quote(m[v])} is not ${v === 'press' ? 'a button or an item of a menu' : 'a thing that is turned or set'}.${touched}${v === 'press' && Object.hasOwn(WRITES, use) ? ' Use {"turn": …, "to": …}.' : ''} ${known.length ? `Here: ${some(known.map(k => k.id), 12)}.` : `There is none in ${line(place.path, 80)}.`}`);
    if (menu && v === 'press') { const items = partsOf(place.node); /* What stands in a list from a wire is known only when it runs: then the hand says it. */ const listed = hasItems(use) && (place.graph.wires.some(w => w.to[0] === place.id && w.to[1] === 'Things') || !!place.node!.in?.Things); if (place.item === undefined || !listed && !items.includes(place.item)) refuse(`${at}: ${place.item === undefined ? 'say which item' : `there is no item ${quote(place.item, 60)}`}. There is: ${some(items.map(i => quote(`${place.path}/${place.id}/${i}`, 200)), 8)}.`); }
    if (v === 'turn' && !place.node!.set?.Channel) refuse(`${at}: this ${menu ? 'menu writes' : 'thing writes'} no channel yet: set its setting "Channel".`);
  }
  return v;
}

const WALK = 1.2;
/** One on a floor, or a hand on a wall. `u`, `v`: in units of its picture. `x`, `y`: metres from the middle, y down, as the facts have them. `n`: the number of the hand. */
interface Dot { spot: Spot; id: number; n: number; u: number; v: number; x: number; y: number; speed: number; direction: number }
/** Places of a picture as the sensor would tell them: by the marks of the area where it has some. */
function lie(spot: Spot, u: number, v: number): { x: number; y: number } {
  if (spot.map) { const [x, y] = spot.map.back([u, v]); return { x, y: -y }; }
  return { x: u * spot.height / 1000, y: v * spot.height / 1000 };
}

/** Every area of the room, with who is on it. */
function factsOf(l: Spot[], dots: Dot[]): PeopleFacts {
  return Object.fromEntries(l.map(s => [s.name, { width: s.width, height: s.height, heard: true, ...(s.touch && { touch: true as const }), ...(s.all && { all: true as const }),
    people: dots.filter(d => d.spot.id === s.id).map(d => ({ id: d.id, x: d.x, y: d.y, speed: d.speed, direction: d.direction, ...(s.map && { at: { x: Math.round(d.u * 10) / 10, y: Math.round(d.v * 10) / 10 } }) })) }]));
}

/** Whoever can draw looks on. `image`: each one, in its order; what a scene has said is taken with `hands`. `look`: at each {"look": true}, and at the end when there was none. */
export interface Eyes { image(p: Project, out: PlayOut, t: number): Promise<void>; hands(): Hand[]; look(p: Project, out: PlayOut, t: number): Promise<void> }
/** What one person did. `answered`: something changed, or a node heard it. A word that no arrow waits for is no answer. Null: it cannot be told here. */
export interface Act { who: string; what: string; t: number; answered: boolean | null }
export interface SimulateOptions { eyes?: Eyes; /** Every act is put in here. */ acts?: Act[]; /** Asked when the script is over: what is done next, seen what is there. Null: nothing more. */ more?: (out: PlayOut, t: number) => Move | null; signal?: AbortSignal; /** Computing time at most. */ maxMs: number; now: () => number; /** The sheets of the project, for *TableFile*. */ tables?: Tables; folders?: Folders; /** For tests: the nodes, when one is not offered yet. */ registry?: Registry }
/** The same, wherever it is computed: here, or in a thread of its own (apart.ts). */
export type Simulate = (p: Project, script: Move[], o: Omit<SimulateOptions, 'now' | 'eyes' | 'acts' | 'more'>) => Promise<string>;

export const MAX_RUNNING = 20_000;
/** How many nodes there are with every copy counted. A block with 500 nodes, 500 times in another one, is a small text and 250,000 nodes in each image. */
export function running(p: Project): number {
  const known = new Map<string, number>();
  const of = (use: string, g: Graph | undefined): number => {
    const k = known.get(use);
    if (k !== undefined || !g) return k ?? 0;
    // A block inside itself is refused elsewhere: here it only must not go on without end.
    known.set(use, 0);
    let n = 0;
    for (const x of Object.values(g.nodes)) n += 1 + (/^(block|puck):/.test(x.use) ? of(x.use, graphAt(p, x.use)) * (x.use.startsWith('puck:') ? 2 : 1) : 0);
    known.set(use, n);
    return n;
  };
  return of('root', p.root);
}
export const tooMany = (n: number) => `With every copy of its blocks this piece has ${n} nodes to compute in each image, and ${MAX_RUNNING} is the most. Use fewer copies, or smaller blocks`;

/** Where a line happened, as `look`, `until` and `go` name it: beside the names, so nobody has to guess the id. */
function placeOf(l: LogLine, parts: Map<string, string>): string {
  if (l.kind !== 'enter') { if (l.channel) return `channel:${id(l.channel)}`; if (!l.machine) return l.run === undefined ? '' : line(parts.get(String(l.run)) ?? '', 200); }
  const [run, node, ...chain] = l.machine?.split('/') ?? [], part = parts.get(run ?? '');
  if (part === undefined || node === undefined) return '';
  const at = [part, node, ...chain, ...(l.state === undefined ? [] : [l.state])];
  return line(at.join('/'), 300);
}
/** Which states and copies there are: when it differs from what the values were computed with, the room is still one image behind. */
const shape = (v: Visit) => JSON.stringify([v.visit, Object.keys(v.runs), Object.entries(v.machines).map(([k, m]) => [k, m.at, m.since])]);

interface Finger { id: number; x: number; y: number; until: number }
/** A key that the script holds down. `until`: when it is let go by itself. */
interface Held extends KeyMeant { code: string; key: string; until: number }
/** Fingers on a page have numbers from here on. */
const PAGE = 1e6, MAX_FINGERS = 10;
/** One line for each person, when there are several. */
function people(acts: Act[]): string[] {
  const all = [...new Set(acts.map(a => a.who))]; if (all.length < 2) return [];
  return all.map(w => { const l = acts.filter(a => a.who === w), no = l.filter(a => a.answered === false), blind = l.filter(a => a.answered === null).length; return `${/^puck \d$/.test(w) ? `the person at ${w}` : w === 'a finger' ? 'fingers' : line(w, 30)} did ${l.length} ${l.length === 1 ? 'act' : 'acts'}, ${l.length - no.length - blind} answered${no.length ? `; NOT answered: ${some(no.map(a => `${a.what} (${(a.t / 1000).toFixed(1)} s)`), 4)}` : ''}${blind ? `, ${blind} without an answer of the logic: only a picture tells (see)` : ''}`; });
}

export async function simulate(p: Project, given: Move[], o: SimulateOptions): Promise<string> {
  const where = nobodyYet(p), script = given.map(m => ({ ...m })), verbs = script.map((m, i) => verb(p, m, i, where)), total = script.reduce((n, m, i) => n + (m.wait ?? (verbs[i] === 'until' ? m.within ?? 30 : 0)), 0);
  if (total > MAX_SECONDS) refuse(`The script lasts ${total} s: ${MAX_SECONDS} s at most. Jump over what is long with {"go": "<state>"}.`);
  // A finger that was never put down cannot go on: said before anything is played.
  const down = new Set<string>(); for (const [i, m] of script.entries()) { if (m.down !== undefined) { if (down.size >= MAX_FINGERS) refuse(`Move ${i + 1}: ${MAX_FINGERS} fingers at once are the most.`); down.add(m.down); } const f = m.move ?? m.up; if (f !== undefined && !down.has(f)) refuse(`Move ${i + 1}: no finger ${quote(f, 20)} is down here. First {"down": ${quote(f, 20)}, "at": [400, 300]}.`); if (m.up !== undefined) down.delete(m.up); }
  const acts = o.acts ?? [], fingers = new Map<string, Finger>(); let page: Finger | null = null, said = 0, ids = 9000;
  const lines: string[] = [], problems = new Set<string>(), t0 = o.now(), touch: Partial<Record<PuckId, TouchFrame['points']>> = {}, table = Object.values(p.room.outputs).find(x => x.kind === 'table'), parts = new Map([['0', 'root']]);
  // Noon on a Monday, until the script says otherwise: a visit that is tried must not depend on when it is tried.
  let noon = { ...NOON, at: 0 }; const clock = (at: number) => clockLater({ ms: noon.ms, day: noon.day, date: noon.date! }, at - noon.at);
  // Keys and codes go through what the app itself hears them with, so a short tap or a fast code is what it would be there. A pad or a MIDI device is told as its facts: what is down, and what changed.
  const keyAsked = keysAsked(p), hearing = createKeyHearing(() => keyAsked), down1 = new Map<string, Held>(), pads = (['Gamepad', 'MIDI'] as const).map(source => ({ source, now: new Map<string, KeyState>(), changes: [] as KeyState[] }));
  const onKeys = (): { keys?: KeyFacts } => {
    const heard = hearing.facts(), others = pads.filter(d => keyAsked.keys[d.source].length).map(d => [d.source, { there: true, now: [...d.now.values()], ...(d.changes.length && { changes: d.changes.splice(0) }) }] as const);
    return heard || others.length ? { keys: { ...heard, ...Object.fromEntries(others) } } : {};
  };
  const goes = (k: { source: KeySource; code: string; key: string }, value: number, when: number) => {
    if (k.source === 'Keyboard') hearing.press({ key: k.key, code: k.code, down: value !== 0, t: when });
    else { const d = pads.find(d => d.source === k.source)!, is: KeyState = { code: k.code, down: Math.abs(value) >= 0.5, value }; if (value) d.now.set(k.code, is); else d.now.delete(k.code); d.changes.push(is); }
  };
  /** What a KeyIn gave since the move began, to be told. */
  let gave: string[] = [];
  const keyGave = (x: PlayOut) => {
    for (const f of x.fired) {
      const part = parts.get(String(f.run)) ?? play.visit.runs[f.run]?.part, at = keyNodes.find(k => k.node === f.node && (part === undefined || k.path === part));
      if (at) gave.push(`${line(at.at, 100)}: ${f.pin}${f.pin === 'Read' ? ` ${value(x.values[`${f.run}/${f.node}`]?.Text as never, 60)}` : ''}`);
    }
  };
  const keyNodes = graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use === KEY_IN).map(([node]) => ({ path, node, at: `${path}/${node}` })));
  // Made-up phones: with a Phone, the node is told in every image who is here, also when nobody is.
  const phoneAt = phoneNodes(p), phones = phoneAt.length ? createPhoneVisit() : null;
  const onPhones = (now: number, visit?: number): { phones?: PhoneFacts } => {
    if (!phones) return {};
    const f = phones.facts(now, visit);
    if (f.began) say('a new visit: the phones of the old one are gone');
    for (const id of f.lifted) say(`phone ${id} lets go`);
    return { phones: f.phones };
  };
  let again = { line: '', n: 1 };
  /** The taps that a Phone gave since the move began. */
  let taps: string[] = [];
  const phoneGave = (x: PlayOut) => {
    for (const f of x.fired) {
      const part = parts.get(String(f.run)) ?? play.visit.runs[f.run]?.part, n = f.pin === 'Pressed' && phoneAt.find(k => k.node === f.node && (part === undefined || k.path === part));
      if (n) taps.push(n.at);
    }
  };
  // Every device is there and says nothing, until a move says otherwise.
  const facts0: TalkFacts | undefined = p.room.devices && Object.fromEntries(Object.entries(p.room.devices).map(([k, d]) => [k, { kind: d.kind, there: true, open: true, links: 1, now: {} }]));
  let { play, out } = startPlay(p, 0, { table: testTable(p), clock: clock(0), ...(o.tables && { tables: o.tables }), ...(o.folders && { folders: o.folders }), ...(facts0 && { talk: facts0 }), ...(hearsSensor(p) && { people: factsOf(where.spots, []) }), ...onKeys(), ...onPhones(0), ...(o.registry && { registry: o.registry }) }), t = 0, turn = t0, news = 0, stopped = '', left = -1, entered: { place: string; t: number }[] = [];
  const spot: Partial<Record<PuckId, [number, number]>> = {}, angles: Partial<Record<PuckId, number>> = {};
  // What the piece sends goes nowhere: only the last value of each name is told.
  const sent = new Map<string, string>();
  const tells = () => (sent.size ? [`sent to devices: ${some([...sent].map(([k, x]) => `${k} = ${x}`), 12)}`] : []);
  let objects: readonly ObjectPose[] = [];
  // A floor that sees everybody at once, and exactly: how a real one loses people is seen on the page Controls.
  const floor = hearsSensor(p), crowd = new Map<string, Dot>(), pressing = new Map<string, Dot>(); let born = 1;
  const onFloor = (): { people?: PeopleFacts } => (floor ? { people: factsOf(where.spots, [...crowd.values(), ...pressing.values()]) } : {});
  // A hand on a wall is both, as with the real sensor: a point for who hears it, and a finger of the screen of the wall.
  const hands = createHandFingers(), lifted: number[] = [], walls: HandArea[] = where.spots.filter(s => s.touch).map(s => ({ id: s.id, from: s.id, map: s.map, size: s.size, screens: s.screens }));
  let onWall: ScreenFinger[] = [], touchedWall = false;
  const onScreens = (): { screens?: { points: ScreenFinger[]; ups: number[] } } => {
    const dots = [...crowd.values(), ...pressing.values()].filter(d => d.spot.touch);
    if (!dots.length && !touchedWall) return {};
    touchedWall = true;
    const now = hands.step(dots.map(d => ({ n: d.n, surface: d.spot.id, x: d.x, y: -d.y })), lifted.splice(0), walls);
    if (now) onWall = now.points;
    return { screens: { points: onWall, ups: now?.ups ?? [] } };
  };
  const dot = (spot: Spot, u: number, v: number, was?: Dot): Dot => ({ spot, u, v, ...lie(spot, u, v), id: was?.id ?? born, n: was?.n ?? born++, speed: 0, direction: was?.direction ?? 0 });
  /** Gone for good: its hand is told as lifted, or the finger would be taken back and no tap. */
  const lift = (from: Map<string, Dot>, key: string) => { const d = from.get(key); if (d?.spot.touch) lifted.push(d.n); from.delete(key); };
  /** Where each one is, and what the nodes that hear the sensor say. */
  const at = (d: Dot) => `${Math.round(d.u)}, ${Math.round(d.v)}`, many = (s: Spot) => where.spots.filter(x => x.touch === s.touch).length > 1;
  const onAreas = (): string[] => where.spots.flatMap(s => {
    const l = [...[...crowd].map(([k, d]) => [k, d] as const), ...[...pressing].map(([k, d]) => [k.startsWith('tap ') ? 'one' : k, d] as const)].filter(([, d]) => d.spot.id === s.id);
    return l.length ? [`on the ${s.touch ? 'wall' : 'floor'}${many(s) ? ` ${quote(s.name, 60)}` : ''}: ${some(l.map(([k, d]) => `${line(k, 20)} at ${at(d)}`), 30)}`] : [];
  });
  /** Of a node that gives nothing but a picture: how many are in it. */
  const drawnBy = (n: Graph['nodes'][string]): string => { const s = spotOf(p, n), many = s ? [...crowd.values(), ...pressing.values()].filter(d => d.spot.id === s.id).length : 0; return `${many} ${s?.touch ? many === 1 ? 'hand' : 'hands' : many === 1 ? 'person' : 'people'} in its picture`; };
  /** `all`: also those without a switch, with their count, and where their wires go. */
  const senses = (all: boolean): string[] => Object.values(play.visit.runs).flatMap(r => Object.entries(graphAt(p, r.part)?.nodes ?? {}).flatMap(([i, n]) => {
    const values = out.values[`${r.id}/${i}`];
    if (!HEARS_SENSOR.has(n.use) || !values) return [];
    const pins = (pinsOfNode(p, r.part, i, libraryPins)?.out ?? []).filter(x => !x.optional), on = pins.find(x => x.kind === 'switch'), count = pins.find(x => x.kind === 'number' && !x.many);
    if (!on && !all) return [];
    const says = on ? `${[values[on.name]].flat().some(x => x === true) ? 'somebody' : 'nobody'} is inside` : count ? `${count.name} = ${value(values[count.name] as never, 40)}` : drawnBy(n);
    const to = all ? graphAt(p, r.part)!.wires.filter(w => w.from[0] === i).map(w => `${w.to[0]}.${w.to[1]}`) : [];
    return [`${r.part}/${i}: ${says}${all ? to.length ? `, wired to ${some(to, 6)}` : ', no wire leaves it' : ''}`];
  }));
  const silent = new Set<string>();
  let facts = facts0, loud = false; const quietly = (): TalkFacts => Object.fromEntries(Object.entries(facts!).map(([k, { heard: _, ...f }]) => [k, f]));
  const hear = (x: PlayOut) => {
    keyGave(x);
    phoneGave(x);
    const saw = phones?.shows(x.phone ?? null);
    if (saw) say(saw);
    for (const s of x.said ?? []) if (sent.size < 200 || sent.has(`${id(s.device)} ${quote(s.name, 60)}`)) sent.set(`${id(s.device)} ${quote(s.name, 60)}`, value(s.value as never, 60));
    for (const v of [x.visit, play.visit]) for (const r of Object.values(v.runs)) parts.set(String(r.id), r.part);
    for (const l of x.log) if (l.kind !== 'leave') {
      const at = placeOf(l, parts), [as, id] = at.split(/[:/]/), own = as === 'block' ? p.blocks[id!] : as === 'puck' ? p.pucks[id!] : undefined;
      // What a finished block of the library does not use inside is no news to whoever put it in.
      if (l.kind === 'unheard' && own?.from && /no wire leaves/.test(l.text)) continue;
      // An output with no wire is often meant so (Changed of a counter, a button that only writes its channel): said quietly, so that it does not read as a fault.
      const open = l.kind === 'unheard' && /no wire leaves/.test(l.text), loud = l.kind !== 'enter' && l.kind !== 'set', more = [at, l.kind === 'late' ? 'harmless: what sent it had already ended' : '', open ? 'no fault if nothing should follow' : ''].filter(Boolean).join('; ');
      news++; if (!loud || l.kind === 'clamped') said++;
      if (l.kind === 'enter') entered.push({ place: at, t: l.t });
      const said1 = `  ${(l.t / 1000).toFixed(2)} ${loud && !open ? l.kind.toUpperCase() : l.kind} ${sentence(p, l.text, 240)}${more ? ` [${more}]` : ''}`;
      // Twenty phones tap at once: the same line is said once, with how often.
      if (phones && lines.at(-1) === (again.n > 1 ? `${again.line} (${again.n} times)` : again.line) && said1 === again.line) lines[lines.length - 1] = `${said1} (${++again.n} times)`;
      else { lines.push(said1); again = { line: said1, n: 1 }; }
    }
    for (const q of x.problems) if (problems.size < 1000) problems.add(`${q.level}: ${sentence(p, q.text, 200)}`);
  };
  const frame = async (dt: number, hands: Hand[] = [], fullLog = false) => {
    if (stopped) return;
    t += dt;
    for (const [k, f] of fingers) if (t >= f.until) { fingers.delete(k); lift(pressing, k); left = t; }
    for (const [k, h] of down1) if (t >= h.until) { down1.delete(k); goes(h, 0, t); say(`the key ${quote(h.name, 40)} is let go`); }
    ({ play, out } = playFrame(play, { t, clock: clock(t), ...(o.tables && { tables: o.tables }), ...(o.folders && { folders: o.folders }), ...(facts && { talk: facts }), ...(objects.length && { objects }), ...onFloor(), ...onScreens(), ...onKeys(), ...onPhones(t, play.visit.visit), ...(silent.size && { feeds: feedsOf(p).filter(k => !silent.has(senderOf(k))) }), touch: [...Object.values(touch).flat(), ...[...[...fingers.values()].filter(f => f.id >= 0), ...(page ? [page] : [])].map(({ id, x, y }) => ({ id, x, y }))], hands: [...hands, ...(page ? [{ t, kind: 'taken' as const, finger: page.id }] : []), ...(o.eyes?.hands().map(h => ({ ...h, t })) ?? [])] }, { fullLog }));
    hear(out); if (loud) { facts = quietly(); loud = false; }
    // A finger on the page of a puck is for that page: nothing that lies under it is touched.
    await o.eyes?.image(p, out.touches.some(e => e.kind === 'finger' && e.id >= PAGE) ? { ...out, touches: out.touches.filter(e => e.kind !== 'finger' || e.id < PAGE) } : out, t);
    // The app must not stand still while an assistant tries something.
    const now = o.now();
    if (now - turn > WORK_MS) { await new Promise(r => setTimeout(r)); turn = o.now(); }
    if (o.signal?.aborted) stopped = 'cancelled'; else if (now - t0 > o.maxMs) stopped = `it took more than ${Math.round(o.maxMs / 1000)} s to compute`;
  };
  /** Until `ready`, or for `ms`. */
  const run = async (ms: number, ready: () => boolean = () => false): Promise<boolean> => { for (const end = t + ms; !stopped && !ready() && t < end - 1e-6;) await frame(Math.min(FRAME, end - t)); return ready(); };
  /** An image in no time: the states, the pages and the room are then of one moment, and nothing waits to be said. */
  const settle = async () => { await frame(0, [], true); for (let n = 0; n < 4 && shape(out.visit) !== shape(play.visit); n++) await frame(0, [], true); };
  const say = (text: string) => lines.push(`${(t / 1000).toFixed(2)} s: ${text}`), under = (list: string[]) => lines.push(...list.map(l => `  ${l}`));
  // Two images: the hand is heard in the first, and what it ordered from the nodes happens in the second.
  const hand = async (by: { k?: PuckId | undefined } | null, ...h: Hand[]) => {
    // Whoever presses has a finger on the glass, or Idle would say that nobody is there. It lies beside the puck, towards the middle of the table.
    if (by) { const [x, y] = by.k && spot[by.k] || [0, 0], w = table?.kind === 'table' ? table : { widthMm: 1660, heightMm: 930 }, dx = w.widthMm / 2 - x, dy = w.heightMm / 2 - y, d = Math.hypot(dx, dy); page = { id: PAGE + ids++, x: by.k ? x + (d < 1 ? 100 : dx / d * 100) : 5, y: by.k ? y + (d < 1 ? 0 : dy / d * 100) : 5, until: Infinity }; }
    await frame(FRAME, h, true); page = null;
    const sent = play.orders.flatMap(x => (x.kind === 'event' ? [`${line(parts.get(String(x.run)) ?? play.visit.runs[x.run]?.part ?? '', 80)}/${id(x.node)} hears ${quote(x.pin, 60)}`] : []));
    if (sent.length) { news++; said++; lines.push(`  -> ${some([...new Set(sent)], 8)}`); }
    await frame(FRAME, [], true);
  };
  const act = (who: string, what: string, answered: boolean | null = said > 0) => { acts.push({ who, what, t, answered }); };
  const inState = (at: string) => { const f = find(p, at), chain = f.chain.slice(0, -1), last = f.chain.at(-1); return runsOf(play.visit, f.path).some(r => play.visit.machines[[r.id, f.id, ...chain].join('/')]?.at === last); };

  say('a new visit starts');
  hear(out);
  await frame(FRAME);
  await settle();
  for (let i = 0; !stopped; i++) {
    if (i >= script.length) { const next = script.length < 1000 && t < MAX_SECONDS * 1000 ? o.more?.(out, t) : null; if (!next) break; const taken = { ...next }; verbs.push(verb(p, taken, i, where)); script.push(taken); }
    const m = script[i]!;
    const v = verbs[i]!;
    news = said = 0; entered = []; gave = []; taps = [];
    if (v === 'wait') { say(`wait ${m.wait} s`); await run(m.wait! * 1000); }
    else if (v === 'until') {
      const goal = m.until!, met = () => entered.find(e => e.place === goal);
      say(`until ${line(goal, 200)}`);
      if (inState(goal)) lines.push('  it is active already');
      else if (await run((m.within ?? 30) * 1000, () => inState(goal) || !!met())) { const e = met(); if (!inState(goal) && e) lines.push(`  REACHED at ${(e.t / 1000).toFixed(2)} s, and already left again`); }
      else if (!stopped) { await settle(); say(`NOT REACHED in ${m.within ?? 30} s. The states now:`); const l = states(p, out.visit); under(l.slice(0, 30)); if (l.length > 30) lines.push(`  … ${l.length - 30} more lines, at the end of this answer`); }
    }
    else if (v === 'place') {
      const k = m.place!, [x, y] = placeOfPuck(table, k, m.at);
      say(`puck ${k} on the table`);
      // It lies there already: a hand lifts it and puts it back at once, so that its puck UI goes on.
      if (touch[k] && play.visit.pucks[k]?.here) { delete touch[k]; await run(700); lines.push('  it lay there: lifted, and put back within a second, so its puck UI goes on. To begin anew, use {"lift"} first'); }
      spot[k] = [x, y]; angles[k] = m.angle ?? 0; touch[k] = testFeet(k, x, y, m.angle ?? 0);
      if (await run(2000, () => !!play.visit.pucks[k]?.here || !!out.waiting?.some(q => q.puck === k)) && !play.visit.pucks[k]?.here) { await frame(FRAME); lines.push(`  puck ${k} WAITS: ${PUCKS_AT_ONCE} pucks play at once. It has no puck UI and gives no event until another one is lifted`); }
      else if (play.visit.pucks[k]?.here) await frame(FRAME); else if (!stopped) lines.push('  the table did not recognise it: is it on the other puck?');
    }
    else if (v === 'lift') { const k = m.lift!; say(`puck ${k} lifted`); if (!play.visit.pucks[k]?.here && touch[k]) { delete touch[k]; lines.push('  it only waited'); await run(3000, () => !out.waiting?.some(q => q.puck === k)); } else if (!play.visit.pucks[k]?.here) lines.push('  it was not on the table'); else { delete touch[k]; await run(3000, () => !play.visit.pucks[k]?.here); await frame(FRAME); } }
    else if (v === 'tap' && m.where !== undefined) {
      const s = where.spots.find(x => x.id === m.where)!, [u, w] = m.tap!, name = m.who ?? 'a finger', key = `tap ${i}`;
      say(`${m.who ? `the finger of ${line(name, 20)}` : name} at ${u}, ${w} on the wall${many(s) ? ` ${quote(s.name, 60)}` : ''}`);
      pressing.set(key, dot(s, u, w)); await run(150);
      // A tap leaves at once. One that is held stays while the next moves go on, until its time is over.
      if (m.hold) { fingers.set(key, { id: -1, x: 0, y: 0, until: t + m.hold * 1000 }); lines.push(`  it stays there for ${m.hold} s`); } else { lift(pressing, key); await run(150); }
      act(name, `tap ${u}, ${w}`, said > 0 || null);
      if (!said && !stopped) { lines.push('  no logic answered it. A finger on a picture button or on a 3D thing is not felt here'); under(senses(true)); }
    }
    else if (v === 'tap') { const [x, y] = m.tap!, who = m.who ?? 'a finger', key = `tap ${i}`; say(`${m.who ? `the finger of ${line(who, 20)}` : who} at ${x}, ${y}`); fingers.set(key, { id: ids++, x, y, until: m.hold ? t + m.hold * 1000 : Infinity }); await run(150); if (m.hold) lines.push(`  it stays there for ${m.hold} s`); else { fingers.delete(key); await run(150); } act(who, `tap ${x}, ${y}`, said > 0 || null); if (!news && !stopped) lines.push(o.eyes ? `  nothing answered it${m.hold ? ' so far' : ''}` : '  NOT TRIED: simulate has no eyes, so a finger on a thing in 3D (Touchable, own code) is not felt here. This is no fault of the piece. Call see with this same script'); }
    else if ((v === 'down' || v === 'move') && m.where !== undefined) {
      const name = m[v]!, s = where.spots.find(x => x.id === m.where)!, [u, w] = m.at!, was = pressing.get(name);
      say(`the finger of ${line(name, 20)} ${v === 'down' ? 'comes down at' : 'goes to'} ${u}, ${w} on the wall${many(s) ? ` ${quote(s.name, 60)}` : ''}`);
      if (!was) { pressing.set(name, dot(s, u, w)); await run(150); }
      else { const n = Math.max(3, Math.round((m.within ?? 0.3) * 1000 / FRAME)); for (let j = 1; j <= n && !stopped; j++) { pressing.set(name, dot(s, was.u + (u - was.u) * j / n, was.v + (w - was.v) * j / n, was)); await frame(FRAME); } }
      act(name, `${v} ${u}, ${w}`, said > 0 || null); if (!said && !stopped) { lines.push('  no logic answered it so far'); under(senses(true)); }
    }
    else if (v === 'down' || v === 'move') {
      const who = m[v]!, [x, y] = m.at!, f = fingers.get(who); say(`the finger of ${line(who, 20)} ${v === 'down' ? 'comes down at' : 'goes to'} ${x}, ${y}`);
      if (v === 'down') { fingers.set(who, { id: ids++, x, y, until: Infinity }); await run(150); }
      else if (f) { const n = Math.max(3, Math.round((m.within ?? 0.3) * 1000 / FRAME)), [x0, y0] = [f.x, f.y]; for (let j = 1; j <= n && !stopped; j++) { f.x = x0 + (x - x0) * j / n; f.y = y0 + (y - y0) * j / n; await frame(FRAME); } }
      act(who, `${v} ${x}, ${y}`, said > 0 || null); if (!news && !stopped) lines.push(o.eyes ? '  no logic answered it so far: look at the picture' : '  NOT TRIED: a finger on a thing in 3D or on own code is only felt with the tool see');
    }
    else if (v === 'up') { say(`the finger of ${line(m.up!, 20)} leaves`); fingers.delete(m.up!); lift(pressing, m.up!); await run(100); }
    else if (v === 'turn' && isPuck(m)) {
      const k = m.puck ?? (Number(/\d$/.exec(m.turn!)?.[0] ?? 1) as PuckId), pose = () => play.pucks.find(x => x.puck === k); say(`puck ${k} is turned to ${m.to}°`);
      if (!play.visit.pucks[k]?.here || !touch[k]) lines.push('  it is not on the table: use {"place": ' + k + '} first');
      else { const [x, y] = spot[k]!, from = angles[k]!, by = (m.to as number) - (pose()?.turned ?? 0), n = Math.max(1, Math.ceil(Math.abs(by) / 8)); for (let j = 1; j <= n && !stopped; j++) { touch[k] = testFeet(k, x, y, angles[k] = from + by * j / n); await frame(FRAME); } await frame(FRAME); act(`puck ${k}`, `turn the puck to ${m.to}`, said > 0 || null); }
    }
    else if (v === 'press' && codeEvent(p, m.press!)) {
      const e = codeEvent(p, m.press!)!, r = runsOf(play.visit, e.path, m.puck)[0]; say(`the code of ${line(m.press!, 200)} fires its event, as you ask`);
      if (!r) lines.push(`  NOT POSSIBLE: ${line(e.path, 80)} is not running: no active state plays it`); else { await hand({}, { t, kind: 'press', run: r.id, node: e.node, pin: e.pin }); act('a finger', line(m.press!, 100)); if (!news && !stopped) lines.push('  nothing changed: is the event wired to a word that the active state waits for?'); }
    }
    else if (v === 'press' || v === 'turn') {
      const f = thingAt(p, m[v]!), runs = runsOf(play.visit, f.path, m.puck), r = runs[0], k = r && puckOf(play.visit, r), scene = !!r && f.node!.use === 'artlux/button@1' && onTable(p, out.visit, out.values, r, f.id!), thing = r && touchable(p, out.visit, out.values).find(x => x.run === r.id && x.node === f.id),
        does = scene ? [{ kind: 'press' as const, run: r.id, node: f.id!, pin: 'Pressed' }] : thing ? handsOf(p, thing, v === 'press' ? (f.item === undefined ? {} : { item: f.item }) : { to: m.to as never }) : null, page = r ? shownPage(p, out.visit, out.values, r) : null, on = f.node!.set?.['On Page'];
      say(`${v} ${line(m[v]!, 200)}${v === 'turn' ? ` to ${value(m.to as never, 60)}` : ''}${k ? ` (puck ${k})` : ''}`);
      if (!r) lines.push(`  NOT POSSIBLE: ${line(f.path, 80)} is not running${f.path.startsWith('puck:') ? `. ${m.puck ? `Puck ${m.puck}` : 'No puck'} is on the table with this UI: use {"place": 1} first` : ': no active state plays it'}`);
      else if (typeof does === 'string') lines.push(`  NOT POSSIBLE: ${line(does, 400)}`);
      else if (!does) lines.push(`  NOT POSSIBLE: ${
        k === undefined ? `it is only shown around a puck, and this one is in ${line(f.path, 80)}: ${INTO_PUCK}`
        : r.puck === undefined ? 'it stands in a block inside a puck UI, and only what stands in the puck UI itself is shown'
        : page === null ? 'nobody sees it: this puck UI has no PuckPage that shows a page'
        : !on || on === page ? 'it is hidden or stopped now, by its input Show or Enabled'
        : `it stands on page ${quote(on, 40)}, the puck shows ${quote(page, 40)}`}`);
      else {
        if (runs.length > 1 && m.puck === undefined) lines.push(`  ${runs.length} copies are running, this is ${k ? `the one of puck ${k}: say "puck" for the other` : 'the first'}`);
        await hand({ k: r.puck }, ...does.map(h => ({ ...h, t }))); act(k ? `puck ${k}` : 'a finger', `${v} ${line(m[v]!, 100)}${v === 'turn' ? ` to ${value(m.to as never, 30)}` : ''}`);
        if (!news && !stopped) lines.push('  nothing changed');
      }
    }
    else if (v === 'set') { say(`the author sets ${id(m.set!)} to ${value(m.to as never, 60)}`); const each = p.channels[m.set!]!.of === 'puck'; await hand(null, { t, kind: 'set', channel: m.set!, value: m.to as never, ...(each && { puck: m.puck ?? 1 }) }); if (!news && !stopped) lines.push('  nothing changed: it has this value already'); }
    else if (v === 'go') {
      const f = find(p, m.go!), r = runsOf(play.visit, f.path, m.puck)[0];
      say(`the author goes to ${line(m.go!, 200)}`);
      if (!r) lines.push(`  NOT POSSIBLE: ${line(f.path, 80)} is not running`); else await hand(null, { t, kind: 'go', machine: [r.id, f.id, ...f.chain.slice(0, -1)].join('/'), state: f.chain.at(-1)! });
    }
    else if (v === 'clock') { const now = clock(t), date = dateIn(m.clock!) ?? daysLater(now.date!, ((m.day ?? now.day) - now.day + 7) % 7); noon = { ms: timeOf(m.clock!)!, day: weekdayOf(date), date, at: t }; say(`it is ${line(m.clock!, 19)} now`); await run(200); }
    else if (v === 'message') {
      const { device, name } = messageOf(p, m.message!)!, said = (m.to ?? true) as TalkValue; say(`the device ${id(device)} says ${quote(name, 60)}: ${value(said as never, 60)}`);
      facts = { ...facts, [device]: { ...facts![device]!, now: { ...facts![device]!.now, [name]: said }, heard: [{ name, value: said }] } }; loud = true;
      await hand(null); if (!news && !stopped) lines.push('  no logic answered it: does a receiver listen to this device and this name? Look, with the receiver in "values"');
    }
    else if (v === 'person' || v === 'take' && crowd.has(m.take!)) {
      const name = m[v]!, before = crowd.get(name), spot = v === 'take' ? before!.spot : where.spots.find(x => x.id === m.where)!, was = before?.spot.id === spot.id ? before : undefined;
      const u = m.at?.[0] ?? was?.u ?? 0, w = m.at?.[1] ?? was?.v ?? 0, on = spot.touch ? `the wall${many(spot) ? ` ${quote(spot.name, 60)}` : ''}` : `the floor${many(spot) ? ` ${quote(spot.name, 60)}` : ''}`;
      say(`${line(name, 20)} ${v === 'take' ? `leaves ${on}` : was ? 'walks' : `comes on ${on}`}${m.at ? ` to ${m.at[0]}, ${m.at[1]}` : ''}`);
      if (v === 'take') { lift(crowd, name); await run(200); }
      else if (!was) { if (!before && crowd.size + pressing.size >= MOST_WALKING) lines.push(`  NOT POSSIBLE: ${MOST_WALKING} people at once are the most`); else { if (before) lift(crowd, name); crowd.set(name, dot(spot, u, w)); } await run(200); }
      else {
        const to = lie(spot, u, w), way = Math.hypot(to.x - was.x, to.y - was.y), sec = Math.max(FRAME / 1000, m.within ?? way / WALK), n = Math.ceil(sec * 1000 / FRAME), direction = way ? (Math.atan2(to.x - was.x, was.y - to.y) * 180 / Math.PI + 360) % 360 : was.direction;
        for (let j = 1; j <= n && !stopped; j++) { crowd.set(name, { ...dot(spot, was.u + (u - was.u) * j / n, was.v + (w - was.v) * j / n, was), speed: way / sec, direction }); await frame(FRAME); }
        crowd.set(name, { ...dot(spot, u, w, was), direction }); await frame(FRAME);
      }
      act(line(name, 20), `${v}${m.at ? ` ${m.at[0]}, ${m.at[1]}` : ''}`, said > 0 || null);
      // Silence of the logic is no silence of the piece: what the nodes give is said, and where it goes.
      if (!said && !stopped) { lines.push('  no logic answered it: what is wired to the sensor gets it all the same'); under(senses(true)); }
    }
    else if (v === 'put' || v === 'take') {
      const o = m[v]!, was = objects.find(x => x.object === o), size = table?.kind === 'table' ? table : { widthMm: 1660, heightMm: 930 };
      say(`the object ${id(o)} ${v === 'take' ? 'is taken away' : was ? 'is moved' : 'comes on the table'}`);
      if (v === 'take' && !was) lines.push('  it was not on the table');
      objects = [...objects.filter(x => x.object !== o), ...(v === 'put' ? [{ object: o, at: m.at ? { x: m.at[0], y: m.at[1] } : was?.at ?? { x: size.widthMm / 2, y: size.heightMm / 2 }, angle: m.angle ?? was?.angle ?? 0 }] : [])];
      await run(200); act('an object', `${v} ${id(o)}`, said > 0 || null);
      if (!news && !stopped) lines.push('  no logic answered it: is there a TableObject with this Object? Look, with that node in "values"');
    }
    else if (v === 'off' || v === 'on') {
      say(`the sender ${quote(m[v], 80)} ${v === 'off' ? 'stops' : 'sends'}`); if (v === 'off') silent.add(m[v]!); else silent.delete(m[v]!);
      await hand(null); if (!news && !stopped) lines.push('  no logic answered it: is Running of its receiver wired? Look, with that node in "values"');
    }
    else if (v === 'key' || v === 'code') {
      const k = v === 'key' ? keyOf(p, m.key!) as KeyMeant : null, to = m.to as number | undefined, is = k && (k.source === 'Keyboard' ? onKeyboard(k.name) : { code: k.name, key: k.name });
      // By its place: "a" and "KeyA" are one key.
      const name = `${k?.source}/${is?.code.toLowerCase()}`, was = down1.get(name);
      if (k) {
        const held: Held = { ...k, ...is!, until: m.hold ? t + m.hold * 1000 : Infinity };
        say(`the key ${quote(k.name, 40)} ${to === 0 ? 'is let go' : to !== undefined ? `goes down${to === 1 ? '' : ` to ${value(to)}`} and stays` : m.hold ? `goes down and stays ${m.hold} s` : 'is pressed and let go'}`);
        if (to === 0 && !was) lines.push('  it was not down');
        else if (was && to !== 0 && k.source === 'Keyboard') lines.push(`  it is down already: {"key": ${quote(k.name, 40)}, "to": false} lets it go`);
        else {
          if (to !== 0) { goes(held, to ?? 1, t); down1.set(name, held); await hand(null); await run(150); }
          if (to === 0 || to === undefined && !m.hold) { down1.delete(name); goes(was ?? held, 0, t); await hand(null); await run(150); }
        }
      } else {
        say(`the reader reads ${quote(m.code, 60)}`);
        // As a reader types: one letter a thousandth of a second after another, and Enter.
        for (const [j, c] of [...m.code!, 'Enter'].entries()) { const is = c === 'Enter' ? { code: c, key: c } : onKeyboard(c); for (const down of [true, false]) hearing.press({ ...is, down, t: t + j }); }
        await hand(null); await run(150);
      }
      lines.push(...[...new Set(gave)].map(x => `  ${x}`));
      // To let go is no act of its own, unless something waited for it.
      if (to !== 0 || said > 0) act(k ? 'a finger' : 'a reader', k ? `key ${line(k.name, 40)}` : `code ${quote(m.code, 40)}`, said > 0 || null);
      // What goes down or is read is heard by a node that runs: else its block, its puck UI or its Enabled is off.
      if (!stopped && !gave.length && to !== 0 && !(was && k)) lines.push('  NOT HEARD: no KeyIn that runs now hears it. Is Enabled off, or does its block or puck UI not play?');
      else if (!said && to !== 0 && !stopped) lines.push('  no logic answered it: what is wired to KeyIn gets it all the same');
    }
    else if (isPhoneVerb(v)) {
      const ph = phones!, is = v === 'join' ? ph.join(m.join!, t) : v === 'leave' ? ph.leave(m.leave!) : v === 'back' ? ph.back(m.back!, t) : v === 'phone' ? ph.one(m.phone!, m.to, m.hold, t) : ph.vote(m.vote!, m.hold, t);
      if (is.no) { say(v === 'vote' ? 'the phones vote' : v === 'join' ? 'phones join' : `phone ${m.phone ?? m.leave ?? m.back}`); lines.push(`  NOT POSSIBLE: ${line(is.no, 600)}`); }
      else {
        say(is.said!);
        await hand(null);
        for (const at of new Set(taps)) lines.push(`  ${line(at, 100)}: Pressed${taps.length > 1 ? ` ${taps.length} times` : ''}`);
        // While a finger is down: Votes of buttons count only then.
        lines.push(`  ${ph.told(out)}`);
        await run(150);
        if (is.lift) { for (const id of is.lift) ph.lift(id, t); await hand(null); await run(150); }
        if ((v === 'phone' || v === 'vote') && m.to !== false) {
          act(v === 'vote' ? 'the phones' : `phone ${m.phone}`, v === 'vote' ? `vote ${m.vote!.join(', ')}` : `phone ${value(m.to as never, 30)}`, said > 0 || null);
          if (!said && !stopped) lines.push('  no logic answered it: what is wired to Phone gets it all the same');
        }
      }
    }
    else if (v === 'newVisit') { say('a new visit'); await hand(null, { t, kind: 'newVisit' }); }
    else { say('look'); if (left >= 0) { lines.push(`  the finger left at ${(left / 1000).toFixed(2)} s, so this look is without it: a longer "hold" keeps it there`); left = -1; } if (phones) lines.push(`  ${phones.told(out)}`); if (down1.size) lines.push(`  keys down: ${some([...down1.values()].map(h => quote(h.name, 40)), 10)}`); const glass = [...fingers].filter(([, f]) => f.id >= 0); if (glass.length) lines.push(`  fingers${table ? ' on the table' : ''}: ${some(glass.map(([k, f]) => `${k.startsWith('tap ') ? 'one' : line(k, 20)} at ${Math.round(f.x)}, ${Math.round(f.y)}`), 10)}`); under([...onAreas(), ...(floor ? senses(false) : [])]); under([...room(p, out.room, out.visit, out.values), ...pucks(p, out.visit, out.values, out.waiting), ...states(p, out.visit).filter(l => !l.startsWith('  ')), ...tells(), ...outputs(p, out.visit, out.values, m.values ?? [])]); }
    if (v !== 'look') await settle();
    else if (!stopped) await o.eyes?.look(p, out, t);
  }
  if (o.eyes && !stopped && !script.at(-1)?.look) await o.eyes.look(p, out, t);
  if (stopped) say(`STOPPED: ${stopped}. What follows is the state at this moment.`);
  const changed = channels(p, out.visit, false), bad = [...problems];
  const end = [`## at the end, ${(t / 1000).toFixed(2)} s`, ...states(p, out.visit), ...pucks(p, out.visit, out.values, out.waiting), ...room(p, out.room, out.visit, out.values), ...(phones ? [phones.told(out)] : []), ...tells(), `channels that changed: ${some(changed, 30)}`, ...people(acts), ...(bad.length ? ['problems while it played:', ...bad.slice(0, 20), ...(bad.length > 20 ? [`… ${bad.length - 20} more problems: tool check has those of the piece`] : [])] : [])];
  return [...middle(lines, 7500), ...middle(end, 4000)].join('\n');
}
