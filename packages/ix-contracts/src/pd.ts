// A sound of one's own, made in Pure Data: the patch is a text and stands in the node, so it goes along with the project. Its inputs become pins.
// Here is what the app reads in such a text. The sound itself is made by a program of its own (native/pd-sound), which no patch can take down.
//   [r strength]                                           an input. Any [r …] that the patch does not send to itself is one
//   comment: pin strength 0.5 0 1 How strong it is         its value at the beginning, its limits, and what one reads about it
//   comment: event slap One wave against the hull          a bang and not a number
//   comment: angle angle Of the rotor                      degrees, as many turns as one likes, also backwards: the patch gets 0 to 360, or -1 while nothing is given
// A word instead of a text is one of our own patches: Wind, Water, Turbine.
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import { PD_READY } from './pd-ready.ts';
import type { Value } from './values.ts';

export const PD_SOUND = 'artlux/pd-sound@1', MAX_PATCH = 200_000, MAX_PD_PINS = 24;
/** What such a node remembers, and the window hands on. */
export interface Patching {
  is: 'patch'; /** Another number: it begins from the start again. */ n: number; code: string; channels: 1 | 2; on: boolean; /** 0 to 1. */ fade: number; /** Ms, for when its block ends. */ fadeOut: number;
  volume: number; pan: number; /** Degrees: 0 is in front, 90 right, 180 behind. Null: Pan counts. */ around: number | null; /** By the name in the patch. */ pins: Record<string, number>; /** How often each event came. */ hits: Record<string, number>;
}
/** All that a patch may be made of. The others read and write files, talk to the network, start programs or reach into Pure Data itself, and a project may come from somebody else. */
const MAY = new Set(('bang b float f symbol int i send s receive r select sel route pack unpack trigger t spigot moses until print makefilename change swap value v list array '
  + '+ - * / pow == != > < >= <= & && | || % << >> mod div sin cos tan atan atan2 sqrt log exp abs random max min clip wrap mtof ftom rmstodb dbtorms powtodb dbtopow '
  + 'delay del metro line timer cputime realtime pipe table tabread tabread4 tabwrite tabplay~ tabwrite~ tabread~ tabread4~ tabosc4~ tabsend~ tabreceive~ '
  + '+~ -~ *~ /~ max~ min~ clip~ sqrt~ rsqrt~ q8_sqrt~ q8_rsqrt~ wrap~ pow~ exp~ log~ abs~ mtof~ ftom~ rmstodb~ dbtorms~ dbtopow~ powtodb~ expr expr~ fexpr~ fft~ ifft~ rfft~ rifft~ framp~ '
  + 'phasor~ cos~ osc~ noise~ vcf~ hip~ lop~ bp~ biquad~ rpole~ rzero~ rzero_rev~ cpole~ czero~ czero_rev~ slop~ samphold~ snapshot~ sig~ line~ vline~ threshold~ bang~ env~ print~ '
  + 'delwrite~ delread~ delread4~ vd~ throw~ catch~ send~ s~ receive~ r~ block~ switch~ samplerate~ dac~ inlet outlet inlet~ outlet~ loadbang bng tgl nbx hsl vsl hradio vradio vu cnv hdl vdl pd').split(' '));
/** `array define` and all of `text` write files when a message says so. */
const TWO: Record<string, RegExp> = { array: /^(size|sum|get|set|quantile|random|max|min)$/, list: /^(append|prepend|split|trim|length|store|fromsymbol|tosymbol)$/ };
const own = new Set(['Volume', 'Pan', 'Around', 'Fade In', 'Fade Out', 'Enabled', 'Playing']);
const number = (t: string | undefined): number | undefined => (t !== undefined && /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(t) ? Number(t) : undefined);

export type ReadySound = keyof typeof PD_READY;
export const READY_SOUNDS = Object.keys(PD_READY) as ReadySound[];
const isReady = (code: unknown): code is ReadySound => typeof code === 'string' && Object.hasOwn(PD_READY, code);
/** What stands in the setting: nothing said is the wind. */
export const patchOf = (set: unknown): string => (typeof set === 'string' ? set : 'Wind');
/** The text for Pure Data. */
export const patchText = (code: string): string => (isReady(code) ? PD_READY[code] : code);

export interface PatchRead { pins: { pin: PinSpec; /** Its name in the patch. */ to: string; angle?: true }[]; channels: 1 | 2; /** Why it cannot be played, in words. */ wrong: string | null }
let last: [string, PatchRead] | null = null; const known = new Map<string, PatchRead>();
export function readPatch(code: unknown): PatchRead {
  const text = typeof code === 'string' ? code : ''; if (last?.[0] === text) return last[1];
  let r = known.get(text); if (!r) { r = read(patchText(text)); if (known.size > 64) known.clear(); known.set(text, r); } last = [text, r]; return r;
}
function read(text: string): PatchRead {
  const bad = (wrong: string): PatchRead => ({ pins: [], channels: 1, wrong });
  if (!text.trim()) return bad('it is empty'); if (text.length > MAX_PATCH) return bad('it is too long'); if (!/^\s*#N canvas\b/.test(text)) return bad('it is no Pure Data patch: a patch begins with "#N canvas"');
  const into: string[] = [], from = new Set<string>(), tables = new Set<string>(), said = new Map<string, { event: boolean; angle?: true; value?: number; min?: number; max?: number; about: string }>(); let loud = false, channels: 1 | 2 = 1;
  const sends = new Set<string>(), send = (to: string): string | null => (/^pd(-|$)/.test(to) ? `it sends to "${to}", which is Pure Data itself` : /\$(?!0-)/.test(to) ? `it sends to "${to}", a name that is only known later` : (sends.add(to), null));
  for (const [line] of text.matchAll(/(?:\\[\s\S]|[^;\\])*;/g)) {
    const t = line.slice(0, -1).trim().split(/\s+/), kind = `${t[0]} ${t[1]}`;
    if (kind === '#X msg') { if (t.slice(4).some(w => w.includes('\\;'))) return bad('a message in it begins with ";" and goes to a name: use [s name] for that'); continue; }
    if (kind === '#X array' && t[2]) tables.add(t[2]);
    if (kind === '#X declare' || kind === '#N struct' || kind === '#N template') return bad(`it uses ${t[1]}, which is not possible here`);
    if (kind === '#X text') {
      const w = t.slice(4).map(x => x.replace(/\\(.)/g, '$1')), stop = w.findIndex((x, i) => i > 0 && x === ',' && w[i + 1] === 'f'), l = stop < 0 ? w : w.slice(0, stop);
      if (l[0] === 'pin' && l[1]) { const n = [number(l[2]), number(l[3]), number(l[4])], count = n.findIndex(x => x === undefined), take = count < 0 ? 3 : count === 2 ? 1 : count; said.set(l[1], { event: false, ...(take > 0 && { value: n[0]! }), ...(take === 3 && { min: Math.min(n[1]!, n[2]!), max: Math.max(n[1]!, n[2]!) }), about: l.slice(2 + take).join(' ').replace(/ ([,.;:])/g, '$1') }); }
      else if (l[0] === 'event' && l[1]) said.set(l[1], { event: true, about: l.slice(2).join(' ').replace(/ ([,.;:])/g, '$1') });
      else if (l[0] === 'angle' && l[1]) said.set(l[1], { event: false, angle: true, about: l.slice(2).join(' ').replace(/ ([,.;:])/g, '$1') });
      continue;
    }
    if (kind === '#X floatatom' || kind === '#X symbolatom' || kind === '#X listbox') { const l = t.filter(x => x !== ','); const [r0, s0] = [l[9], l[10]]; if (r0 && r0 !== '-' && r0 !== '#0') into.push(r0); if (s0 && s0 !== '-' && s0 !== '#0') { const e = send(s0.replace(/,$/, '')); if (e) return bad(e); } continue; }
    if (kind !== '#X obj' || t.length < 5) continue;
    const name = t[4]!.replace(/,$/, '').replace(/\\(.)/g, '$1'), a = t.slice(5).map(x => x.replace(/,$/, ''));
    if (number(name) !== undefined) continue;
    if (!MAY.has(name)) return bad(`it uses [${name}], which is not possible here: only objects that Pure Data brings along, and none that opens files or the network`);
    if (TWO[name] && a[0] && !TWO[name]!.test(a[0])) return bad(`it uses [${name} ${a[0]}], which is not possible here`);
    if (name === 'table' && a[0]) tables.add(a[0]);
    if (name === 'r' || name === 'receive') { if (a[0]) into.push(a[0]); }
    else if (name === 's' || name === 'send') { if (!a[0]) return bad('a [send] in it has no name'); const e = send(a[0]); if (e) return bad(e); from.add(a[0]); }
    else if (name === 'dac~') { loud = true; if (!a.length || a.some(x => Number(x) === 2)) channels = 2; if (a.some(x => Number(x) > 2)) return bad('its [dac~] has more than two outputs'); }
    // Sliders and buttons have names to send to and to hear.
    else if (/^(bng|tgl|nbx|hsl|vsl|hradio|vradio)$/.test(name)) for (const w of a) if (number(w) === undefined && !/^(empty|-|#.*|\\?\$0-.*_rcv)$/.test(w)) { const e = send(w); if (e) return bad(e); }
  }
  // A table writes a file when it is told to.
  const told = [...sends].find(x => tables.has(x)); if (told) return bad(`it sends messages to its table "${told}": use [tabwrite] for that`);
  if (!loud) return bad('it has no [dac~], so nothing would be heard');
  const pins: PatchRead['pins'] = [];
  for (const to of [...new Set([...said.keys()].filter(k => into.includes(k)).concat(into))]) {
    if (from.has(to) || /^[$\\#]/.test(to) || to === 'pd' || to.length > 47 || to in Object.prototype) continue;
    const s = said.get(to), base = to.replaceAll('_', ' '), upper = base[0]!.toUpperCase() + base.slice(1), name = own.has(upper) ? `${upper} 2` : upper; if (pins.some(p => p.pin.name === name)) continue;
    if (pins.length >= MAX_PD_PINS) return bad(`it has more than ${MAX_PD_PINS} inputs`);
    pins.push(s?.angle ? { to, angle: true, pin: { name, kind: 'number', value: null, about: s.about || 'An angle.', unit: 'degrees', optional: true } } : { to, pin: s?.event ? { name, kind: 'event', about: s.about || 'A bang in the patch.' } : { name, kind: 'number', value: s?.value ?? 0, about: s?.about || `[r ${to}] in the patch.`, ...(s?.min !== undefined && { min: s.min, max: s.max! }) } });
  }
  return { pins, channels, wrong: null };
}

type More = Partial<PinSpec>;
const n = (name: string, value: number, about: string, more: More = {}): PinSpec => ({ name, kind: 'number', value, about, ...more }), seldom = { optional: true } as const, s = { min: 0, max: 60, unit: 's', ...seldom };
export const PD_NODES: Record<string, LibraryPins> = {
  [PD_SOUND]: {
    name: 'PdSound', category: 'Sound', tags: 'pure data, puredata, pd, libpd, patch, sound patch, synthesis, synthesizer, synth, dsp, procedural sound, generative sound, own sound, custom sound, sound design, max, sound effect, sfx, spatial sound'.split(', '),
    about: 'A wind, water or a wind turbine, ready to use, or a sound that you patch yourself in Pure Data. Each [r name] in the patch is a pin here, so a puck, a state or the picture can play it.',
    in: [n('Volume', 1, 'How loud it is: 0 is silent.', { min: 0, max: 1 }), n('Pan', 0, 'Left or right: -1 is left, 0 the middle, 1 right.', { min: -1, max: 1, ...seldom }), { name: 'Around', kind: 'number', value: null, about: 'Where it comes from, in degrees, for headphones: 0 is in front, 90 right, 180 behind. With a value here Pan does not count.', unit: 'degrees', optional: true },
      n('Fade In', 1, 'How long it takes to become as loud as Volume.', s), n('Fade Out', 1, 'How long it takes to fall silent, when it is switched off and at the end of its block.', s), { name: 'Enabled', kind: 'switch', value: true, about: 'Off: it fades out, and on again it begins anew.', optional: true }],
    out: [{ name: 'Playing', kind: 'switch', value: false, about: 'On while it plays.' }],
    set: [{ name: 'Patch', kind: 'text', value: 'Wind', about: 'Wind, Water or Turbine: ready sounds, each with its own pins. Or the text of a .pd file of your own.' }],
  },
};
export const pdPins = (set: Record<string, Value>): Pins => { const own = PD_NODES[PD_SOUND]!; return { ...own, in: [...readPatch(patchOf(set.Patch)).pins.map(p => p.pin), ...own.in] }; };
