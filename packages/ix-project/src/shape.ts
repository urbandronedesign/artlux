// Is this data the shape of the contract? Used on files AND on edits, so nothing gets in by an edit that an open would refuse.
// Only shape: a pointer to something that is not there is for checkProject, which can show it on the canvas.
// Unknown fields pass (a newer version may have written them); jsonBad has already looked at them.
import { badPieceName, BLOCK_SHELVES, MAX_GROUP_NAME, MAX_PIECES, MAX_STATE_REFS, MOST_SENT, NEEDS, PATCH_SHELF, PUCKS, REF_KINDS, REGION_MOST } from '@artlux/ix-contracts';
import type { Pin } from '@artlux/ix-contracts';
import { badName, fits, get, isDeviceName, hint, isId, isObj, splitUse } from './core.ts';

/**
 * Set for what an edit hands in: a field nobody knows is then a typing mistake, not the work of a newer version.
 * `old` is what is there now: its fields may be handed back.
 */
export interface Strict { old?: unknown }
/** Null when right, else "<place> <what is wrong>". */
export type Shape = (v: unknown, at: string, strict?: Strict) => string | null;
const under = (strict: Strict | undefined, k: string | number): Strict | undefined =>
  strict && { old: isObj(strict.old) ? get(strict.old, String(k)) : Array.isArray(strict.old) ? strict.old[Number(k)] : undefined };

const must = (ok: (v: unknown) => boolean, what: string): Shape => (v, at) => (ok(v) ? null : `${at || 'it'} must be ${what}`);
const str = must(v => typeof v === 'string', 'a text');
const name = must(v => typeof v === 'string' && v !== '' && !badName(v), 'a name (not empty, not a reserved word)');
const num = must(Number.isFinite, 'a number');
const whole = (min: number) => must(v => Number.isInteger(v) && (v as number) >= min, `a whole number from ${min}`);
const pixels = must(v => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 8192, 'a whole number from 1 to 8192');
/** Of what is sent to other programs: each picture goes through the memory. */
const sendable = must(v => Number.isInteger(v) && (v as number) >= 16 && (v as number) <= MOST_SENT, `a whole number from 16 to ${MOST_SENT}`);
const positive = must(v => Number.isFinite(v) && (v as number) > 0, 'a number above 0');
const id = must(isId, 'an id (a letter, then letters, digits, - or _)');
const yes = must(v => v === true, 'true or absent');
const any = must(v => v !== undefined, 'a value');
const oneOf = (...list: unknown[]) => must(v => list.includes(v), `one of ${list.join(', ')}`);
const at2 = must(v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite), 'two numbers');
const pinRef = must(v => Array.isArray(v) && v.length === 2 && isId(v[0]) && typeof v[1] === 'string' && !badName(v[1]), '[node, pin]');
const join = (at: string, k: string) => (at ? `${at}.${k}` : k);

/** `?` after a key: may be absent. */
const obj = (fields: Record<string, Shape>): Shape => {
  const known = Object.keys(fields).map(k => k.replace('?', ''));
  return (v, at, strict) => {
    if (!isObj(v)) return `${at || 'it'} must be an object`;
    const typo = strict && Object.keys(v).find(k => !known.includes(k) && !(isObj(strict.old) && Object.hasOwn(strict.old, k)));
    if (typo !== undefined) return `${join(at, typo)}${hint(typo, known)}`;
    for (const [key, shape] of Object.entries(fields)) {
      const optional = key.endsWith('?'), k = optional ? key.slice(0, -1) : key, x = get(v, k);
      if (x === undefined) { if (!optional) return `${join(at, k)} is missing`; continue; }
      const e = shape(x, join(at, k), under(strict, k));
      if (e) return e;
    }
    return null;
  };
};
const list = (item: Shape): Shape => (v, at, strict) => {
  if (!Array.isArray(v)) return `${at} must be a list`;
  for (let i = 0; i < v.length; i++) { const e = item(v[i], `${at}[${i}]`, under(strict, i)); if (e) return e; }
  return null;
};
const record = (item: Shape, key: (k: string) => boolean = isId): Shape => (v, at, strict) => {
  if (!isObj(v)) return `${at} must be an object`;
  for (const k of Object.keys(v)) {
    if (!key(k)) return `${join(at, k)}: "${k}" cannot be used as a name here`;
    const e = item(v[k], join(at, k), under(strict, k));
    if (e) return e;
  }
  return null;
};
/** Exactly one of these keys says which shape it is. */
const either = (cases: Record<string, Shape>): Shape => (v, at, strict) => {
  if (!isObj(v)) return `${at} must be an object`;
  const found = Object.keys(cases).filter(k => Object.hasOwn(v, k));
  return found.length === 1 ? cases[found[0]!]!(v, at, strict) : `${at} must have one of: ${Object.keys(cases).join(', ')}`;
};
const pinName = (k: string) => k !== '' && !badName(k);

const condLine = obj({ channel: id, op: oneOf('is', 'not', 'above', 'below'), value: any, 'who?': oneOf('this', 'other', 'any', 'every') });
export const cond: Shape = either({ all: obj({ all: list(condLine) }), any: obj({ any: list(condLine) }) });
export const when: Shape = either({
  word: obj({ word: name }), after: obj({ after: num }), block: obj({ block: oneOf('finished') }),
  states: obj({ states: oneOf('finished') }), value: obj({ value: cond, 'already?': yes }),
});
const arrowFields = obj({ id, from: id, to: id, when, 'if?': cond, 'fade?': num });
export const arrow: Shape = (v, at, strict) => arrowFields(v, at, strict)
  ?? (Object.hasOwn((v as { when: object }).when, 'value') && Object.hasOwn(v as object, 'if') ? `${join(at, 'if')}: an arrow on a value has no "only if"` : null);
const channelSet = either({ to: obj({ channel: id, to: any }), add: obj({ channel: id, add: num }) });
export const state: Shape = (v, at, strict) => obj({ name: str, at: at2, 'end?': yes, 'play?': id, 'inside?': machine, 'sets?': list(channelSet) })(v, at, strict);
// `first` may be '' in a machine with no state yet.
export const machine: Shape = (v, at, strict) => obj({ first: str, states: record(state), arrows: list(arrow) })(v, at, strict);

/** Each state once, and at least one: a list of none would never be on, and nobody would see why. */
const stateRefs: Shape = (v, at, strict) => list(obj({ 'graph?': must(g => typeof g === 'string' && (g === 'root' || (/^(block|puck):/.test(g) && isId(splitUse(g)[1]))), "'root', 'block:…' or 'puck:…'"), node: id, 'inside?': list(id), state: id }))(v, at, strict)
  ?? (!(v as unknown[]).length ? `${at} names no state` : (v as unknown[]).length > MAX_STATE_REFS ? `${at}: ${MAX_STATE_REFS} at most` : null);
const inputValue = either({ states: obj({ states: stateRefs }), value: obj({ value: any }), channel: obj({ channel: id, 'puck?': oneOf(...PUCKS) }) });
const use = must(v => {
  if (typeof v !== 'string' || v === '') return false;
  const [kind, part] = splitUse(v);
  return (kind !== 'block' && kind !== 'puck') || isId(part);
}, 'what the node is');
export const node: Shape = obj({
  use, at: at2, 'name?': str, 'puck?': oneOf(...PUCKS), 'during?': id, 'states?': stateRefs, 'set?': record(any, pinName), 'in?': record(inputValue, pinName), 'machine?': machine,
});
export const graph: Shape = obj({ nodes: record(node), wires: list(obj({ from: pinRef, to: pinRef })) });

export const KINDS = ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list', 'content', 'picture', 'transform'] as const;
// What is drawn travels on wires only: a channel would keep the name of a thing whose block has ended.
const words = (most: number) => must(v => typeof v === 'string' && v.length <= most, `a text of ${most} letters at most`);
/** Each only once. */
const few = (item: Shape, most: number): Shape => (v, at, strict) => list(item)(v, at, strict) ?? ((v as unknown[]).length > most ? `${at}: ${most} at most` : new Set(v as unknown[]).size < (v as unknown[]).length ? `${at}: the same one is there twice` : null);
const pinList = list(obj({ name, kind: oneOf(...KINDS, ...REF_KINDS, 'event'), 'value?': any, 'min?': num, 'max?': num, 'unit?': words(20), 'choices?': few(words(200), 100), 'about?': words(400), 'more?': yes, 'edge?': oneOf('split', 'carry'), 'group?': must(v => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_GROUP_NAME, `the name of a group, ${MAX_GROUP_NAME} letters at most`) }));
/** A first value is a constant that a person reads: a long list or a whole book belongs into a file. */
const MAX_VALUE = 20_000;
/** What a pin says about itself must hold together, or *Details* would show a slider that cannot stand where its value is. */
function saysWrong(p: Pin, side: 'in' | 'out'): string | null {
  const given = (k: keyof Pin) => p[k] !== undefined, extra = (['value', 'min', 'max', 'unit', 'choices', 'more'] as const).filter(given);
  if (side === 'out') return extra.length ? `an output has no "${extra[0]}"` : null;
  if ((given('min') || given('max') || given('unit')) && p.kind !== 'number') return `limits and a unit are for a number, and this is a ${p.kind}`;
  if (p.min !== undefined && p.max !== undefined && p.min > p.max) return 'the lowest value is above the highest';
  if (p.choices) { if (p.kind !== 'text' && p.kind !== 'choice') return `choices are for a text, and this is a ${p.kind}`; if (!p.choices.length) return 'the choices are an empty list; leave it out'; }
  if (p.value === undefined) return null;
  if (p.kind === 'content' || p.kind === 'picture' || p.kind === 'event' || (REF_KINDS as string[]).includes(p.kind)) return `an input of the kind ${p.kind} has no first value: it comes from outside`;
  if (!fits(p.value, p.kind)) return `its first value is not of the kind ${p.kind}`;
  if (JSON.stringify(p.value).length > MAX_VALUE) return 'its first value is too long';
  if (typeof p.value === 'number' && (p.value < (p.min ?? -Infinity) || p.value > (p.max ?? Infinity))) return 'its first value is outside its limits';
  return p.choices && !p.choices.includes(p.value as string) ? 'its first value is not one of its choices' : null;
}
/** `start` and `State` belong to *In* and *Automata*; `finished` is only the event that ends a block. */
export const pins = (side: 'in' | 'out'): Shape => (v, at, strict) => {
  const e = pinList(v, at, strict);
  if (e) return e;
  const seen = new Set<string>();
  for (const pin of v as Pin[]) {
    if (seen.has(pin.name)) return `${at}: two pins are named "${pin.name}"`;
    seen.add(pin.name);
    if (pin.name === 'start' || pin.name === 'State' || (pin.name === 'finished' && (side === 'in' || pin.kind !== 'event'))) return `${at}: "${pin.name}" is a reserved name`;
    const wrong = saysWrong(pin, side);
    if (wrong) return `${at}, "${pin.name}": ${wrong}`;
  }
  return null;
};
export const region: Shape = obj({ kind: oneOf('each', 'repeat'), size: must(v => Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(x) && x >= 0 && x <= REGION_MOST), `two numbers from 0 to ${REGION_MOST}`) });
const partId = must(v => isId(v) && !isDeviceName(v), 'an id that can be a file name');
export const part: Shape = obj({ format: whole(1), id: partId, name: str, inputs: pins('in'), outputs: pins('out'), graph, 'sheet?': (v, at, strict) => sheet(v, at, strict), 'from?': (v, at, strict) => origin(v, at, strict), 'region?': region });

export const sheet: Shape = obj({ 'about?': words(400), 'tags?': few(words(40), 30), 'shelf?': oneOf(...BLOCK_SHELVES, PATCH_SHELF), 'needs?': few(oneOf(...NEEDS), NEEDS.length) });
/** Never a path: that of this PC would travel with the project. */
export const libraryId = must(v => typeof v === 'string' && /^[A-Za-z0-9][\w-]{0,99}$/.test(v) && !badName(v), 'the id of a library (letters, digits, - or _)');
export const origin: Shape = obj({ library: libraryId, block: id, version: whole(1), print: must(v => typeof v === 'string' && /^[\w-]{1,100}$/.test(v), 'a print'), 'kept?': must(v => typeof v === 'string' && /^[\w-]{1,100}$/.test(v), 'a print'),
  'parts?': record(partId), 'channels?': record(obj({ as: id, start: any })) });
/** `block.json`. */
export const card: Shape = obj({ format: whole(1), id: partId, name: must(v => typeof v === 'string' && v !== '' && v.length <= 200, 'a name'), version: whole(1), sheet, 'by?': words(200), 'licence?': words(200),
  main: obj({ as: oneOf('block', 'puck'), id: partId }), 'example?': record(any, pinName), 'channels?': (v, at, strict) => record(channel)(v, at, strict) });

export const channel: Shape = obj({
  name, kind: oneOf(...KINDS), start: any, 'min?': num, 'max?': num, 'unit?': str, 'choices?': list(str),
  of: oneOf('table', 'puck'), write: must(v => v === 'all' || v === 'logic', 'one of all (nodes, puck widgets and states write it) or logic (only states of an Automata write it, no node)'), 'keep?': yes,
});
const some = (least: number, most: number) => must(v => Number.isFinite(v) && (v as number) >= least && (v as number) <= most, `a number from ${least} to ${most}`);
const three = (least: number, most: number) => must(v => Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= least && x <= most), `three numbers from ${least} to ${most}`);
const net = must(v => Array.isArray(v) && v.length === 16 && v.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)), '16 places');
const warp = obj({ points: net });
// Also what ArtLux Show writes: `warp` is null there when the picture has only corners.
const bent: Shape = (v, at, strict) => (v === null ? null : warp(v, at, strict)), soft = obj({ left: some(0, 1), right: some(0, 1), top: some(0, 1), bottom: some(0, 1), gamma: some(0.1, 10) }), mask = obj({ polys: list(list(at2)), 'keep?': yes });
const mapping: Shape = obj({
  cornerPin: obj({ tl: at2, tr: at2, br: at2, bl: at2 }), 'warp?': bent,
  'softEdge?': soft,
  'gamma?': some(0.1, 10), 'colorGain?': three(0, 10), 'blackLift?': three(0, 1), 'projMask?': mask,
});
// What an object of its own has; gamma, gain and lift are those of the machine.
const called: Shape = (v, at) => { const bad = badPieceName(v); return bad && `${at}: ${bad}`; };
// A hair over the edge is somebody's adding: the engine takes that too (pieces.rs).
const HAIR = 1e-6, THIN = 1e-3;
const partOf = must(v => Array.isArray(v) && v.length === 4 && v.every(Number.isFinite) && v[0] >= -HAIR && v[1] >= -HAIR && v[2] >= THIN - HAIR && v[3] >= THIN - HAIR && v[0] + v[2] <= 1 + HAIR && v[1] + v[3] <= 1 + HAIR, `x, y, width and height inside the picture, 0 to 1, each side at least ${THIN}`);
const piece = obj({ name: called, 'input?': called, 'part?': partOf, 'hidden?': yes, cornerPin: obj({ tl: at2, tr: at2, br: at2, bl: at2 }), 'warp?': bent, 'softEdge?': soft, 'projMask?': mask });
const pieces: Shape = (v, at, strict) => {
  const bad = list(piece)(v, at, strict); if (bad) return bad;
  const names = (v as { name: string }[]).map(p => p.name), twice = names.find((n, i) => names.indexOf(n) !== i);
  return !names.length ? `${at}: an empty list; leave it out` : names.length > MAX_PIECES ? `${at}: ${names.length} objects on one projector; it can light ${MAX_PIECES}` : twice !== undefined ? `${at}: two objects are named "${twice}"` : null;
};
const lineFile = must(v => typeof v === 'string' && v.length <= 400 && /^assets\/.+\.mpcdi$/i.test(v) && !/[\\:\0]|(^|\/)\.{0,2}(\/|$)/.test(v), 'a calibration file in the project (assets/….mpcdi)');
const line = obj({ file: lineFile, region: must(v => typeof v === 'string' && v !== '' && v.length <= 400, 'the name of a projector in the file') });
/** `true`: of an older project. */
const calibrated: Shape = (v, at, strict) => (v === true ? null : line(v, at, strict));
const byte = must(v => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 255, 'a whole number from 0 to 255'), said = must(v => typeof v === 'string' && v.length <= 200, 'a text of 200 letters at most');
const most = (n: number, of: Shape): Shape => (v, at, strict) => (Array.isArray(v) && v.length > n ? `${at} has more than ${n} entries` : list(of)(v, at, strict));
const slot: Shape = (v, at, strict) => (v === null ? null : obj({ channelKey: said, byte: must(b => b === 0 || b === 1 || b === 2, '0, 1 or 2') })(v, at, strict));
const lampMode: Shape = (v, at, strict) => obj({ key: said, name: said, footprint: num, slots: most(512, slot) })(v, at, strict) ?? ((v as { slots: unknown[]; footprint: number }).slots.length !== (v as { footprint: number }).footprint ? `${at}: footprint is not the number of its slots` : (v as { slots: unknown[] }).slots.length ? null : `${at} has no channel`);
/** The copy of a profile of the library (contracts, light.ts). */
const profile: Shape = obj({ id: said, manufacturer: said, model: said, 'categories?': list(said), 'verified?': any, 'source?': any,
  channels: most(512, obj({ key: said, label: said, role: said, resolution: must(v => v === 1 || v === 2 || v === 3, '1, 2 or 3'), default: some(0, 1), 'invert?': any, 'min?': num, 'max?': num, 'unit?': said, 'ranges?': most(256, obj({ from: byte, to: byte, label: said, 'color?': said })), 'aim?': must(v => Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number' && x >= 0 && x <= 1) && v[0] < v[1], 'two numbers from 0 to 1') })), modes: most(100, lampMode) });
export const output: Shape = (v, at, strict) => {
  const kind = isObj(v) ? v.kind : undefined, common = { name: str, kind: str };
  if (kind === 'table') return obj({ ...common, widthMm: positive, heightMm: positive })(v, at, strict);
  if (kind === 'screen') return obj({ ...common, width: positive, height: positive, 'mapping?': mapping, 'pieces?': pieces, 'picture?': obj({ width: pixels, height: pixels }), 'calibrated?': calibrated, 'ndi?': yes })(v, at, strict);
  // Where a strip lands (count, channel, universe, overlaps) is for checkProject: the author must be able to open and repair it.
  if (kind === 'strip') return obj({ ...common, count: num, host: str, universe: whole(0), channel: whole(0), order: oneOf('rgb', 'rbg', 'grb', 'gbr', 'brg', 'bgr'), protocol: oneOf('artnet', 'sacn') })(v, at, strict);
  if (kind === 'light') return obj({ ...common, profile, mode: str, 'count?': num, 'step?': num, host: str, universe: whole(0), channel: whole(0), protocol: oneOf('artnet', 'sacn', 'enttec') })(v, at, strict);
  if (kind === 'sender') return obj({ ...common, by: oneOf('ndi', 'spout'), width: sendable, height: sendable })(v, at, strict);
  return `${at || 'it'}: the kind must be table, screen, sender, strip or light`;
};

/** A port that is taken twice, or an address that is none, is for checkProject: the author must be able to open and repair it. */
export const device: Shape = (v, at, strict) => {
  const kind = isObj(v) ? v.kind : undefined, common = { kind: str, name: words(100) };
  if (kind === 'osc') return obj({ ...common, 'host?': words(300), 'port?': num, 'listen?': num })(v, at, strict);
  if (kind === 'websocket') return isObj(v) && v.way === 'out' ? obj({ ...common, way: str, url: words(500) })(v, at, strict) : obj({ ...common, way: oneOf('in', 'out'), port: num })(v, at, strict);
  return `${at || 'it'}: the kind must be osc or websocket`;
};

/** Its size is for checkProject, as a wrong address is. */
export const thing: Shape = obj({ name: words(100), width: num, depth: num });

const four = (item: Shape): Shape => (v, at, strict) => (Array.isArray(v) && v.length === 4 ? list(item)(v, at, strict) : `${at} must be four places`);
const marked = obj({ by: oneOf('marks'), floor: four(at2), picture: four(at2) }), measured = obj({ by: oneOf('numbers'), width: num, height: num, x: num, y: num, turn: oneOf(0, 90, 180, 270), mirror: must(v => typeof v === 'boolean', 'true or false') });
/** How large and how near is for checkProject, as a wrong address is. */
export const area: Shape = obj({ name: words(100), from: words(200), kind: oneOf('people', 'touch'), screens: few(id, 64), place: (v, at, strict) => (isObj(v) && v.by === 'marks' ? marked : measured)(v, at, strict), 'join?': num, 'smooth?': num, 'ahead?': num, 'edgeIn?': num, 'edgeOut?': num });

export const projectFile: Shape = obj({ format: whole(1), name: str, root: graph });
export const channelsFile: Shape = obj({ format: whole(1), channels: record(channel) });
/** `mapped` is only a sign, so nothing about it can stop a project. */
export const roomFile: Shape = obj({ format: whole(1), outputs: record(output), 'devices?': (v, at, strict) => record(device)(v, at, strict), 'objects?': (v, at, strict) => record(thing)(v, at, strict), 'areas?': (v, at, strict) => record(area)(v, at, strict), 'mapped?': any });
export const onScreens: Shape = record(id);
export const savedMapping: Shape = obj({ format: whole(1), id: partId, name: must(v => typeof v === 'string' && v.trim() !== '' && v.length <= 80, 'a name of 80 letters at most'), at: must(v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]{5,12}Z$/.test(v), 'a date'),
  screens: (v, at, strict) => record(obj({ name: str, width: positive, height: positive, 'mapping?': mapping, 'pieces?': pieces, 'picture?': obj({ width: pixels, height: pixels }), 'calibrated?': calibrated }))(v, at, strict) ?? (Object.keys(v as object).length ? null : `${at}: it holds no screen`), 'areas?': (v, at, strict) => record(area)(v, at, strict) });
