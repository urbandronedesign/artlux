// A light that is driven by DMX: a lamp with one channel, a par, a moving head. What each of its channels means is said by a profile of the fixture library of
// ArtLux Show, and what a value becomes on the wire is computed by Show's own code (show-lights.js). Here: which inputs a light has, and what they do.
import type { Output } from './document.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Colour, Value } from './values.ts';
import { colorCapability, modeChannels, packProfiled, physicalValue, realiseColor, resolveFixture, selectedRange, valueForRange, valueFromPhysical } from './show-lights.js';

/** The fields of a profile are those of `FixtureProfile` in shared/protocol.ts. The project keeps its own copy of each profile it uses, so it opens where the library has another one, or none. */
export interface LightRange { from: number; to: number; label: string; color?: string }
export interface LightChannel { key: string; label: string; role: string; resolution: number; default: number; invert?: boolean; min?: number; max?: number; unit?: string; ranges?: LightRange[]; /** Of a pan or tilt that also spins: the part of the channel, 0 to 1, that aims. */ aim?: [number, number] }
export interface LightMode { key: string; name: string; footprint: number; slots: ({ channelKey: string; byte: number } | null)[] }
export interface LightProfile { id: string; manufacturer: string; model: string; categories?: string[]; channels: LightChannel[]; modes: LightMode[]; source?: { origin: string; ref?: string; rev?: string }; verified?: boolean }
export type LightOut = Extract<Output, { kind: 'light' }>;
/** How many equal lights one output may hold. */
export const MAX_ROW = 512, PLAIN_LIGHT = 'plain/';

/** The mode it stands in. Undefined when the profile has none of that name: another mode would write into the channels of the neighbours. */
export const lightMode = (o: Pick<LightOut, 'profile' | 'mode'>): LightMode | undefined => o.profile.modes.find(m => m.key === o.mode);
/** How many equal lights, and how many channels from the first of one to the first of the next. */
export function lightRow(o: LightOut): { count: number; step: number; unit: number } {
  const unit = lightMode(o)?.slots.length ?? 0, whole = (v: unknown, least: number) => typeof v === 'number' && Number.isInteger(v) && v >= least && v <= 512 ? v : least;
  return { count: whole(o.count, 1), step: whole(o.step, unit), unit };
}

const EMITS: Record<string, string> = { red: 'Red', green: 'Green', blue: 'Blue', white: 'White', warmWhite: 'Warm White', coldWhite: 'Cold White', amber: 'Amber', uv: 'UV', lime: 'Lime', indigo: 'Indigo', cyan: 'Cyan', magenta: 'Magenta', yellow: 'Yellow' };
/** What a role is called, in the order of the pins. What is not here is called as the maker calls it, and comes after them. */
const NAMES: Record<string, string> = { dimmer: 'Dimmer', pan: 'Pan', tilt: 'Tilt', zoom: 'Zoom', focus: 'Focus', iris: 'Iris', frost: 'Frost', shutter: 'Shutter', strobe: 'Shutter', colorWheel: 'Colour Wheel', colorTemp: 'Colour Temperature', ...EMITS, goboWheel: 'Gobo', goboRotation: 'Gobo Rotation', prism: 'Prism', prismRotation: 'Prism Rotation', fog: 'Fog', panTiltSpeed: 'Move Speed', speed: 'Speed' };
const ORDER = [...Object.keys(NAMES), 'macro', 'unknown', 'maintenance'];
const DARK = /closed|^close$|blackout|(lamp|laser) off/i, MOVES = /strobe|pulse|ramp|burst|spike|flicker|lightning|jump|fade|tick|sound|auto|reset|random|wave|colou?r|program|pattern|lamp|calib|shut ?down/i, FLASH = /strobe/i;
const mid = valueForRange, isDark = (r: LightRange | null | undefined) => !!r && DARK.test(r.label), unitOf = (u?: string) => (u === 'deg' ? 'degrees' : u);
const inside = (x: number) => Math.min(1, Math.max(0, x)), isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** One dimmer channel. Some share it with a strobe: then only one part of it is brightness. `off`: no light. */
interface Dim { key: string; from: number; to: number; off: number }
function dimOf(c: LightChannel): Dim {
  const own = (c.ranges ?? []).filter(r => /intensity|dimm/i.test(r.label)).sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  if (!own || own.to - own.from < 16) return { key: c.key, from: 0, to: 1, off: 0 };
  const from = own.from / 255, to = own.to / 255, first = selectedRange(c, 0), shut = c.ranges!.find(isDark);
  return { key: c.key, from, to, off: own.from === 0 || isDark(first) || first && !/open|strobe/i.test(first.label) ? 0 : shut ? mid(shut) : from };
}
/** What stands behind an input. No `keys`: it is more than one channel by itself. */
interface Drive { pin: PinSpec; keys: LightChannel[]; /** By the name of a choice. */ bands?: Map<string, number> }
interface Plan {
  pins: PinSpec[]; drives: Map<string, Drive>; dims: Dim[]; emit: LightChannel[]; colour: boolean; subtractive: boolean;
  /** Where the shutter gives light. `null`: this light has no such place. */
  open: Map<string, number | null>; shut: Map<string, number>;
  /** It can be dark. Not so what only colours the light of another lamp. */
  lamp: boolean;
  /** The colour comes from a wheel. `clear`: its place without a filter. `rest`: where it stands when nobody asks for a colour. */
  wheel?: { key: string; clear?: number; rest: number };
  flash?: { key: string; from: number; to: number };
  /** Driving one of these wakes the light. */
  wakes: Set<string>; /** The heads that look straight ahead here, and stand at one end in ArtLux Show. */ ahead: Map<string, number>; byKey: Map<string, LightChannel>; /** How many bytes each channel has here. */ wide: Map<string, number>;
}
const plans = new WeakMap<LightMode, Plan>(), ABOUT: Record<string, string> = {
  Dimmer: 'The brightness, 0 to 1. Left alone it is full, as soon as Colour is used. Both alone: dark.', Colour: 'The colour, made with what the lamp has. Left alone it is white, as soon as Dimmer is used.',
  Pan: 'Turns the head from side to side, in degrees.', Tilt: 'Tips the head up and down, in degrees.', Strobe: 'Flashes, from slow to fast. 0: steady light.',
  Zoom: 'How wide the beam is.', Focus: 'How sharp the edge of the beam is, or its gobo.', Iris: 'How far the round shutter in the beam is open.', Frost: 'Makes the edge of the beam soft.',
  Shutter: 'What the shutter does. It opens by itself when the light is used.', 'Colour Wheel': 'A place on the colour wheel. It wins over Colour.', 'Colour Temperature': 'From one white to the other. It wins over Colour.',
  Gobo: 'The shape in the beam.', 'Gobo Rotation': 'Turns the shape in the beam.', Prism: 'Splits the beam into several.', 'Prism Rotation': 'Turns the split beam.', Fog: 'How much fog comes out. 0: none.',
  'Move Speed': 'How fast the head goes to its place. Some lamps count it the other way round.', Speed: 'The speed of what the lamp does by itself.',
};
/** What is said of the others. */
const OF_ONE = 'Only this LED of the lamp, 0 to 1, beside what Colour makes.', OF_DIM = 'Only this part of the lamp. Dimmer counts for all of them.', OF_CHANNEL = 'This channel of the device, as its maker calls it. A number from 0 to 1 is its whole range.';

/**
 * Where a head stands when nobody turns it. A default of 0 is mostly no word of the maker about the place, only an empty field, and there the head hangs at one end of its way: then it looks straight ahead.
 * ArtLux Show leaves it at 0. Only for a channel that aims in degrees: the middle of one that spins, or of a list, is anything.
 */
const aims = (c: LightChannel): boolean => (c.role === 'pan' || c.role === 'tilt') && !(c.ranges && c.ranges.length > 1) && c.min !== undefined && c.max !== undefined && c.max !== c.min;
const restOf = (c: LightChannel): number => (c.default === 0 && aims(c) ? ((c.aim?.[0] ?? 0) + (c.aim?.[1] ?? 1)) / 2 : c.default);

/** All that a mode can do, once for each. */
export function lightPlan(profile: LightProfile, mode: LightMode): Plan {
  const known = plans.get(mode);
  if (known) return known;
  const all = modeChannels(profile, mode).map(x => x.channel), of = (...roles: string[]) => all.filter(c => roles.includes(c.role)), cap = colorCapability(profile, mode), pins: PinSpec[] = [], drives = new Map<string, Drive>(), used = new Set<string>(), wakes = new Set<string>();
  const free = (label: string): string => { const plain = label.replace(/[/\s\p{Cc}]+/gu, ' ').trim().slice(0, 40) || 'Channel', base = plain in Object.prototype || plain === 'prototype' ? `${plain} 1` : plain; let n = base; for (let i = 2; used.has(n); i++) n = `${base} ${i}`; used.add(n); return n; };
  const add = (name: string, spec: Omit<PinSpec, 'name'>, keys: LightChannel[] = [], bands?: Map<string, number>): string => {
    const pin: PinSpec = { name: free(name), about: ABOUT[name] ?? OF_CHANNEL, ...spec, also: [...spec.also ?? [], 'list'] };
    pins.push(pin); drives.set(pin.name, { pin, keys, ...(bands && { bands }) }); return pin.name;
  };
  /** The value of one channel as it is, or the bands it is divided into. */
  const channel = (name: string, c: LightChannel, keys = [c], more: Partial<PinSpec> = { optional: true }) => {
    if (c.ranges && c.ranges.length > 1) {
      const bands = new Map<string, number>(), rest = selectedRange(c, c.default); let start = '';
      for (const r of c.ranges) { let label = r.label; for (let i = 2; bands.has(label); i++) label = `${r.label} ${i}`; bands.set(label, mid(r)); if (r === rest) start = label; }
      return add(name, { kind: 'choice', value: start || [...bands.keys()][0]!, choices: [...bands.keys()], also: ['number'], ...more }, keys, bands);
    }
    const real = c.min !== undefined && c.max !== undefined && c.max !== c.min, turn = c.role === 'pan' ? 540 : c.role === 'tilt' ? 270 : 0;
    const [a, b] = real ? (c.aim ?? [0, 1]).map(x => physicalValue(c, x)!) as [number, number] : [0, turn || 1];
    return add(name, { kind: 'number', value: real ? physicalValue(c, restOf(c))! : c.default * (turn || 1), min: Math.min(a, b), max: Math.max(a, b), ...(real && unitOf(c.unit) ? { unit: unitOf(c.unit) } : turn ? { unit: 'degrees' } : {}), ...more }, keys);
  };

  const dimmers = of('dimmer'), emit = cap.emitters.map(e => e.channel), shutters = of('shutter', 'strobe'), dims = dimmers.map(dimOf);
  const open = new Map<string, number | null>(), shut = new Map<string, number>();
  for (const c of shutters) {
    if (!c.ranges?.length) continue;
    const rest = selectedRange(c, c.default), good = (r: LightRange) => !isDark(r) && !MOVES.test(r.label), closed = c.ranges.find(isDark);
    const best = rest && good(rest) ? null : c.ranges.find(r => /open/i.test(r.label) && good(r)) ?? c.ranges.find(good);
    // A shutter that only knows closed and flashing stays as it rests: a light that begins to flash by itself is a danger.
    open.set(c.key, best === null ? c.default : best ? mid(best) : rest && !isDark(rest) ? c.default : null);
    if (closed) shut.set(c.key, mid(closed));
  }
  // Some have no shutter, and close with their colour wheel.
  const wheel = cap.wheel, shuts = wheel?.ranges?.find(isDark);
  if (shuts && !dims.length && !emit.length && !shut.size) shut.set(wheel!.key, mid(shuts));
  const clear = wheel?.ranges?.find(r => !r.color && /^(open|white)/i.test(r.label)), rested = wheel && selectedRange(wheel, wheel.default);
  const lamp = dims.length > 0 || emit.length > 0 || shut.size > 0;
  const colour = cap.control === 'mix' || cap.control === 'temperature' || (cap.control === 'wheel' && cap.wheel!.ranges?.some(r => /^#?[0-9a-f]{6}$/i.test(r.color ?? '')) === true);
  if (lamp) {
    wakes.add(add('Dimmer', { kind: 'number', value: 0, min: 0, max: 1, ...(!dims.length && !emit.length && { about: 'Above 0 the light is on: this one cannot be dimmed. Left alone it is on, as soon as Colour is used.' }) }, dimmers));
  }
  if (colour) wakes.add(add('Colour', { kind: 'colour', value: { r: 1, g: 1, b: 1 } }));
  // Several of them, such as two heads on one foot: one input for all, and one for each.
  const roles = (role: string) => {
    const l = of(role), main = role === 'pan' || role === 'tilt';
    if (!l.length) return;
    if (l.length === 1) { channel(NAMES[role]!, l[0]!, l, main ? {} : undefined); return; }
    const flat = l.filter(c => !(c.ranges && c.ranges.length > 1)), group = main && flat.some(aims) ? flat.filter(aims) /* not the one that spins it */ : flat.length ? flat : l.slice(0, 1);
    if (main) channel(NAMES[role]!, group[0]!, group, {});
    for (const c of l) channel(main && c.label === NAMES[role] ? `${c.label} 1` : c.label, c);
  };
  roles('pan'); roles('tilt');
  const plain = !lamp && !pins.length;   // a device that is no light, or one that nobody described: all it has is shown
  // Some have a narrow place before the real one, which does nothing or flashes at one speed.
  const flashOf = (c: LightChannel) => { const l = (c.ranges ?? []).filter(r => FLASH.test(r.label) && !/^no\b/i.test(r.label)), most = Math.max(...l.map(r => r.to - r.from)); return { c, r: l.find(r => r.to - r.from >= most / 2) }; };
  const flashing = [...shutters, ...dimmers].map(flashOf).find(x => x.r), flat = shutters.find(c => c.role === 'strobe' && !c.ranges?.length);
  const flash = flashing ? { key: flashing.c.key, from: flashing.r!.from / 255, to: flashing.r!.to / 255 } : flat && { key: flat.key, from: 0, to: 1 };
  if (flash) add('Strobe', { kind: 'number', value: 0, min: 0, max: 1, optional: true });
  const rest = (role: string) => all.filter(c => (Object.hasOwn(NAMES, c.role) ? c.role : ['macro', 'maintenance'].includes(c.role) ? c.role : 'unknown') === role);
  for (const role of ORDER) {
    if (role === 'pan' || role === 'tilt') continue;
    const l = rest(role).filter(c => c !== flat);
    if (role === 'dimmer') { if (l.length > 1) for (const c of l) wakes.add(add(c.label, { kind: 'number', value: 0, min: 0, max: 1, optional: true, about: OF_DIM }, [c])); continue; }
    for (const c of l) {
      const name = channel(l.length === 1 && Object.hasOwn(NAMES, role) ? NAMES[role]! : c.label, c, [c], plain ? {} : undefined);
      if (emit.includes(c)) { wakes.add(name); const p = drives.get(name)!.pin; p.about = OF_ONE; if (p.kind === 'number') p.value = 0; }
    }
  }
  const plan: Plan = { pins, drives, dims, emit, colour, subtractive: cap.subtractive, open, shut, lamp, ...(cap.control === 'wheel' && { wheel: { key: wheel!.key, ...(clear && { clear: mid(clear) }), rest: isDark(rested) && clear ? mid(clear) : wheel!.default } }), ...(flash && { flash }), wakes, ahead: new Map(all.flatMap(c => (restOf(c) === c.default ? [] : [[c.key, restOf(c)]]))), byKey: new Map(all.map(c => [c.key, c])), wide: new Map() };
  for (const s of mode.slots) if (s) plan.wide.set(s.channelKey, (plan.wide.get(s.channelKey) ?? 0) + 1);
  plans.set(mode, plan);
  return plan;
}

/** The node. Its inputs come from the light it stands for. */
export const LIGHT = 'artlux/dmx-light@1';
export const lightOf = (outputs: Record<string, Output>, set: Record<string, Value> | undefined): LightOut | undefined => { const id = set?.Output, o = typeof id === 'string' && Object.hasOwn(outputs, id) ? outputs[id] : undefined; return o?.kind === 'light' ? o : undefined; };
export function lightPins(plain: Pins, outputs: Record<string, Output>, set: Record<string, Value> | undefined): Pins {
  const o = lightOf(outputs, set), mode = o && lightMode(o);
  return mode ? { ...plain, in: lightPlan(o.profile, mode).pins } : plain;
}

/** Item k for the light k, and from the beginning again; one value for all. */
const nth = (v: unknown, k: number): unknown => (Array.isArray(v) ? v.length ? v[k % v.length] : null : v);
type Held = Record<string, number>;
const setDim = (d: Dim, v: number): number => (v > 0 ? d.from + (d.to - d.from) * inside(v) : d.off);
/** What a dimmer shows of itself: 0 to 1, or -1 when it stands in another part of its channel, such as a strobe. */
const readDim = (d: Dim, v: number): number => (Math.abs(v - d.off) < 1e-9 ? 0 : v < d.from - 1e-6 || v > d.to + 1e-6 ? -1 : d.to === d.from ? 1 : (v - d.from) / (d.to - d.from));
const write = (o: LightOut, mode: LightMode, dmx: Held, to: number[]): void => { packProfiled({ id: '', dmx }, o.profile, mode, b => { to.push(b); }); };
/** The bytes of one light back to a value for each of its channels: exact, since they were rounded once. */
function read(profile: LightProfile, mode: LightMode, bytes: readonly number[], at: number): Held {
  // Counted once for all: this runs for each lamp of each image.
  const { wide, byKey } = lightPlan(profile, mode), sum = new Map<string, number>(), out: Held = {};
  mode.slots.forEach((s, i) => { if (s) sum.set(s.channelKey, (sum.get(s.channelKey) ?? 0) + (bytes[at + i] ?? 0) * 256 ** (wide.get(s.channelKey)! - 1 - s.byte)); });
  for (const [k, raw] of sum) { const v = raw / (256 ** wide.get(k)! - 1); out[k] = byKey.get(k)?.invert ? 1 - v : v; }
  return out;
}

export interface LightBytes { bytes: number[]; /** Something arrived that is not what the pin takes. */ wrong: string[]; /** It should give light and cannot: its shutter knows only closed and flashing. */ closed: boolean }
/** The channels of all lights of this output, one light after the other. `driven`: the inputs that somebody uses; the others show only where the light rests. */
export function packLight(o: LightOut, input: Record<string, unknown> | undefined, driven: ReadonlySet<string>): LightBytes {
  const mode = lightMode(o), bytes: number[] = [], wrong = new Set<string>(); let closed = false;
  if (!mode) return { bytes, wrong: [], closed };
  const plan = lightPlan(o.profile, mode), awake = [...plan.wakes].some(p => driven.has(p)), has = (p: string) => driven.has(p) && plan.drives.has(p), { count } = lightRow(o);
  for (let k = 0; k < count; k++) {
    let lit = false; const dmx: Held = Object.fromEntries(plan.ahead), take = (p: string): unknown => nth(input?.[p], k);
    const amount = (p: string, none: number): number => { const v = take(p); if (isNum(v)) return inside(v); if (v !== null && v !== undefined && typeof v !== 'boolean') wrong.add(p); return v === true ? 1 : none; };
    // Dark first. Then what somebody drives, and the light itself last.
    for (const d of plan.dims) dmx[d.key] = d.off;
    for (const c of plan.emit) dmx[c.key] = 0;
    for (const [key, v] of plan.shut) if (!awake || !plan.dims.length && !plan.emit.length) dmx[key] = v;
    if (awake) {
      const c = has('Colour') ? take('Colour') : { r: 1, g: 1, b: 1 }, isColour = typeof c === 'object' && c !== null && ['r', 'g', 'b'].every(x => isNum((c as unknown as Record<string, unknown>)[x])), grey = isNum(c);
      if (!isColour && !grey && c !== null && c !== undefined) wrong.add('Colour');
      const rgb = (isColour ? [(c as Colour).r, (c as Colour).g, (c as Colour).b] : grey ? [c, c, c] : [0, 0, 0]).map(x => inside(x as number)) as [number, number, number];
      // A lamp of its own, such as White, is driven beside the colour: then the colour keeps its own brightness, and the dimmer counts for both.
      const singles = [...plan.drives].filter(([p, d]) => has(p) && plan.emit.includes(d.keys[0]!) && plan.wakes.has(p)), single = singles.length > 0, peak = has('Colour') || !single ? Math.max(...rgb) : 0, level = (has('Dimmer') ? amount('Dimmer', 0) : 1) * (single ? 1 : peak);
      const w = plan.wheel, grey3 = peak > 0 && Math.min(...rgb) / peak > 0.85;
      if (peak > 0 && w && (!has('Colour') || grey3 && w.clear !== undefined)) dmx[w.key] = has('Colour') ? w.clear! : w.rest;
      else if (!peak && !plan.lamp && plan.subtractive) for (const c of plan.byKey.values()) { if (['cyan', 'magenta', 'yellow'].includes(c.role)) dmx[c.key] = 1; }
      else if (peak > 0 && plan.colour) { const made = realiseColor(o.profile, mode, { kind: 'rgb', rgb: rgb.map(x => x / peak) as [number, number, number] }); for (const [key, x] of plan.byKey) if (Object.hasOwn(made, x.role)) dmx[key] = made[x.role]! * (single && EMITS[x.role] && !plan.subtractive ? peak : 1); }
      else if (peak > 0 && !plan.colour && !single) for (const e of plan.emit) dmx[e.key] = 1;
      for (const [p, d] of singles) { const v = take(p); dmx[d.keys[0]!.key] = typeof v === 'string' && d.bands?.has(v) ? d.bands.get(v)! : amount(p, 0); }
      if (plan.dims.length) {
        const own = (d: Dim) => (plan.dims.length > 1 ? [...plan.drives].find(([p, x]) => p !== 'Dimmer' && has(p) && x.keys[0]?.key === d.key)?.[0] : undefined), alone = !has('Dimmer') && !has('Colour') && !single && plan.dims.some(own);
        for (const d of plan.dims) { const p = own(d); dmx[d.key] = setDim(d, p ? amount(p, 0) * level : alone ? 0 : level); }
      }
      else for (const e of plan.emit) dmx[e.key] = dmx[e.key]! * level;
      lit = level > 0;
      for (const [key, v] of plan.open) if (v === null) { if (lit) closed = true; } else if (lit || plan.dims.length || plan.emit.length) dmx[key] = v;
      const f = plan.flash; if (f && plan.drives.get('Strobe')?.keys.length === 0 && has('Strobe') && lit) { const v = amount('Strobe', 0); if (v > 0) { dmx[f.key] = f.from + (f.to - f.from) * v; closed = false; } }
    }
    for (const [p, d] of plan.drives) {
      if (!has(p) || !d.keys.length || plan.wakes.has(p)) continue;
      const v = take(p);
      if (v === null || v === undefined) continue;
      for (const c of d.keys) {
        // A shutter that a hand opened while nothing lights the lamp must not light it.
        if (!lit && plan.shut.has(c.key)) continue;
        if (typeof v === 'string' && d.bands) { const at = d.bands.get(v); if (at === undefined) wrong.add(p); else { dmx[c.key] = at; if (plan.open.get(c.key) === null && at !== plan.shut.get(c.key)) closed = false; } }
        else if (isNum(v)) { const real = !d.bands && c.min !== undefined && c.max !== undefined ? Math.min(c.aim?.[1] ?? 1, Math.max(c.aim?.[0] ?? 0, valueFromPhysical(c, v)!)) : d.bands ? v : v / (d.pin.max || 1); dmx[c.key] = inside(real); if (plan.open.get(c.key) === null) closed = false; }
        else if (typeof v === 'boolean') dmx[c.key] = v ? 1 : 0;
        else wrong.add(p);
      }
    }
    write(o, mode, dmx, bytes);
  }
  return { bytes, wrong: [...wrong], closed };
}

/**
 * The same bytes with less light: 1 as they are, 0 dark, for a fade and for Blackout. Only what gives light changes: a head must not swing back while the room goes dark, nor stand
 * somewhere else when it comes back. Of a device that nobody described every channel may be light, so all of them go down.
 */
export function dimLight(o: LightOut, bytes: readonly number[], level: number): number[] {
  const mode = lightMode(o);
  if (!mode || level >= 1) return [...bytes];
  const plan = lightPlan(o.profile, mode), n = mode.slots.length, out: number[] = [], to = level > 0 ? level : 0;
  for (let at = 0; at + n <= bytes.length; at += n) {
    const dmx = read(o.profile, mode, bytes, at);
    if (plan.dims.length) for (const d of plan.dims) { const v = readDim(d, dmx[d.key]!); dmx[d.key] = v < 0 ? to ? dmx[d.key]! : d.off : setDim(d, v * to); }
    if (!plan.dims.length || !to) for (const e of plan.emit) dmx[e.key] = dmx[e.key]! * to;
    if (!to) for (const [key, v] of plan.shut) dmx[key] = v;
    for (const [key, c] of plan.byKey) {
      // A channel with settings is never turned down: on its way it would stand on others, and one of them may arm the machine.
      if (c.role === 'fog' || c.role === 'unknown' && !plan.lamp) dmx[key] = !(c.ranges && c.ranges.length > 1) ? dmx[key]! * to : to ? dmx[key]! : c.default;
      else if (!to && ['macro', 'speed', 'unknown'].includes(c.role)) dmx[key] = c.default;
    }
    write(o, mode, dmx, out);
  }
  return out;
}
/** For the test and for *Identify*: full light in this colour, and all else as it is. `only`: this one of the row; the others are dark. */
export function litLight(o: LightOut, bytes: readonly number[], c: Colour, only?: number): number[] {
  const mode = lightMode(o);
  if (!mode) return [...bytes];
  const plan = lightPlan(o.profile, mode), n = mode.slots.length, out: number[] = [], use = new Set(['Dimmer', 'Colour'].filter(p => plan.wakes.has(p)));
  const one = packLight({ ...o, count: 1 }, { Dimmer: 1, Colour: c }, use).bytes, lit = read(o.profile, mode, one, 0), light = new Set([...plan.dims.map(d => d.key), ...plan.open.keys(), ...[...plan.byKey.values()].filter(x => EMITS[x.role] || (plan.colour && ['colorTemp', 'colorWheel'].includes(x.role))).map(x => x.key)]);
  for (let at = 0, k = 0; at + n <= bytes.length; at += n, k++) {
    if (only !== undefined && k !== only) { out.push(...dimLight({ ...o, count: 1 }, bytes.slice(at, at + n), 0)); continue; }
    const dmx = read(o.profile, mode, bytes, at);
    for (const key of light) if (lit[key] !== undefined) dmx[key] = lit[key]!;
    write(o, mode, dmx, out);
  }
  return out;
}
/** What the lamp does, for a picture of it. Pan and tilt in degrees; null when it does not turn. */
export interface LightLook { colour: Colour; level: number; pan: number | null; tilt: number | null; /** How far it is turned from the middle of its range, in degrees: there the head looks straight ahead, whatever number that is. */ panTurn: number; tiltTurn: number }
const turned = (c: LightChannel | undefined, dmx: Held, plain: number): number => (c ? (dmx[c.key]! - 0.5) * (c.min !== undefined && c.max !== undefined && c.max !== c.min ? c.max - c.min : plain) : 0);
export function lightLooks(o: LightOut, bytes: readonly number[]): LightLook[] {
  const mode = lightMode(o), out: LightLook[] = [];
  if (!mode) return out;
  const plan = lightPlan(o.profile, mode), n = mode.slots.length, first = (role: string) => [...plan.byKey.values()].find(c => c.role === role), pan = first('pan'), tilt = first('tilt');
  for (let at = 0; at + n <= bytes.length; at += n) {
    const dmx = read(o.profile, mode, bytes, at), s = resolveFixture({ id: '', profileMode: mode.key, dmx }, o.profile);
    const by = plan.dims.map(d => { const v = readDim(d, dmx[d.key]!); return v < 0 ? 1 : v; }), dim = by.length ? Math.max(...by) : 1, warm = [...plan.byKey.values()].some(c => c.role === 'colorTemp'), dull = Math.max(s.r, s.g, s.b) === 0 && warm && plan.dims.length > 0, peak = dull ? 1 : Math.max(s.r, s.g, s.b), given = plan.lamp || plan.colour;
    const raw = given ? 0 : Math.max(0, ...[...plan.byKey.keys()].map(k => dmx[k]!));
    out.push({ colour: given && peak > 0 && !dull ? { r: s.r / peak, g: s.g / peak, b: s.b / peak } : { r: 1, g: 1, b: 1 }, level: given ? (shutNow(plan, dmx) ? 0 : dim * peak) : raw, pan: pan ? s.pan : null, tilt: tilt ? s.tilt : null, panTurn: turned(pan, dmx, 540), tiltTurn: turned(tilt, dmx, 270) });
  }
  return out;
}
const shutNow = (plan: Plan, dmx: Held): boolean => [...plan.shut.keys()].some(k => isDark(selectedRange(plan.byKey.get(k)!, dmx[k]!)));

/** A device that is in no library: so many channels, each with a number of its own. */
export function plainProfile(channels: number, names: readonly string[] = []): LightProfile {
  const n = Math.min(512, Math.max(1, Math.floor(channels) || 1)), list = Array.from({ length: n }, (_, i): LightChannel => ({ key: `ch${i + 1}`, label: names[i]?.trim() || `Channel ${i + 1}`, role: 'unknown', resolution: 1, default: 0 }));
  return { id: `${PLAIN_LIGHT}${n}-channels`, manufacturer: 'Generic', model: n === 1 ? '1 channel' : `${n} channels`, channels: list, modes: [{ key: 'all', name: `${n}ch`, footprint: n, slots: list.map(c => ({ channelKey: c.key, byte: 0 })) }] };
}
const easy = (id: string, model: string, roles: [string, string][]): LightProfile => ({ id: `${PLAIN_LIGHT}${id}`, manufacturer: 'Generic', model, channels: roles.map(([role, label]) => ({ key: role, label, role, resolution: 1, default: 0 })), modes: [{ key: 'all', name: `${roles.length}ch`, footprint: roles.length, slots: roles.map(([role]) => ({ channelKey: role, byte: 0 })) }] });
const RGB: [string, string][] = [['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']], DIM: [string, string] = ['dimmer', 'Dimmer'];
/** What most plain lamps are, whoever made them. */
export const PLAIN_LIGHTS: LightProfile[] = [easy('dimmer', 'Dimmer', [DIM]), easy('rgb', 'RGB', RGB), easy('dimmer-rgb', 'Dimmer + RGB', [DIM, ...RGB]), easy('rgbw', 'RGBW', [...RGB, ['white', 'White']]), easy('dimmer-rgbw', 'Dimmer + RGBW', [DIM, ...RGB, ['white', 'White']]), easy('warm-cold', 'Warm + cold white', [['warmWhite', 'Warm White'], ['coldWhite', 'Cold White']])];

/** Some profiles of the library have two modes of one name. The second could never be chosen. */
const once = (before: LightMode[], key: string): string => { const n = before.filter(m => m.key === key).length; return n ? `${key}-${n + 1}` : key; };
/** What the project keeps of a profile: what the wire and the pins need, and where it comes from. */
export function keptProfile(p: LightProfile): LightProfile {
  const pick = <T extends object>(o: T, ...keys: (keyof T)[]): T => Object.fromEntries(keys.flatMap(k => (o[k] === undefined || o[k] === null ? [] : [[k, o[k]]]))) as T;
  return { ...pick(p, 'id', 'manufacturer', 'model', 'categories', 'verified'), channels: p.channels.map(c => ({ ...pick(c, 'key', 'label', 'role', 'resolution', 'default', 'invert', 'min', 'max', 'unit'), ...(c.ranges?.length && { ranges: c.ranges.map(r => pick(r, 'from', 'to', 'label', 'color')) }), ...(c.aim && { aim: c.aim }) })), modes: p.modes.map((m, i) => ({ key: once(p.modes.slice(0, i), m.key), name: m.name, footprint: m.footprint, slots: m.slots.map(s => s && { channelKey: s.channelKey, byte: s.byte }) })), ...(p.source && { source: pick(p.source, 'origin', 'ref', 'rev') }) };
}
