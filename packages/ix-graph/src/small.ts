// The small nodes that join the others (ix-contracts/small.ts): decide, keep and count, round and mix, words. Those of chance are in chance.ts, the zones in zone.ts.
import { CHANNEL_NODE, IO_BOX, kindOf, MAX_COPIES, SWITCH, writtenIn } from '@artlux/ix-contracts';
import type { Colour, Ms, NodeCtx, NodeDef, Point, Value } from '@artlux/ix-contracts';
import { alike } from './alike.ts';
import { CHANCE_CODE } from './chance.ts';
import { made } from './convert.ts';
import { each } from './lists.ts';
import { ZONE_CODE } from './zone.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const code = <M>(c: Code<M>): Code<M> => c, num = (v: Value | undefined): number => v as number;
/** Sums of 0.1 leave a dust of 0.00000000000000004: nobody wrote that. */
const tidy = (v: number): number => (Number.isFinite(v) ? Number(v.toPrecision(12)) + 0 : 0);
/** Exact at both ends, and it goes on beyond them. */
const between = (a: number, b: number, u: number): number => (u < 0.5 ? a + (b - a) * u : b - (b - a) * (1 - u));
const up = (v: number): number => Math.min(1, Math.max(0, v));

/** Equal but for the dust of a calculation. A number and a text are never the same. */
function same(a: Value, b: Value, margin: number): boolean { return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= Math.max(margin, 0) + 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : a === b; }

function rounded(v: number, step: number, mode: Value | undefined): number {
  if (!(step > 0)) return v;
  const q = v / step, whole = Math.round(q);
  // 0.3 / 0.1 is a little less than 3: Down must not make 0.2 of it.
  const k = Math.abs(q - whole) <= 1e-9 * Math.max(1, Math.abs(q)) ? whole : mode === 'Down' ? Math.floor(q) : mode === 'Up' ? Math.ceil(q) : Math.floor(q + 0.5);
  return tidy(k * step);
}

const written = (v: Value | undefined): string => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'string' ? v : '');

/** A long list is remembered as a number only: the save must stay small. The same object is looked at once. */
const prints = new WeakMap<object, string>(), LONG = 64;
function print(l: Value[]): string {
  let p = prints.get(l); if (p !== undefined) return p;
  let a = 0x811c9dc5, b = 0x9e3779b1; const s = JSON.stringify(l);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ b >>> 13; }
  prints.set(l, p = `${s.length} ${a >>> 0} ${b >>> 0}`); return p;
}
interface Seen { v?: Value; print?: string }
const seen = (v: Value, margin: number): Seen => (Array.isArray(v) && v.length > LONG && !margin ? { print: print(v) } : { v });
const close = (a: Value, b: Value, margin: number): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= margin : margin && Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => close(x, b[i]!, margin)) : alike(a, b));

interface Count { v: number; /** Of Mirror: which way it goes. */ d: 1 | -1 }
function count(m: Count, net: number, lo: number, hi: number, step: number, mode: Value | undefined): Count {
  let { v, d } = m;
  if (mode === 'Endless') return { v: tidy(v + net * step), d };
  v = Math.min(hi, Math.max(lo, v));
  if (mode !== 'Wrap' && mode !== 'Mirror') return { v: tidy(Math.min(hi, Math.max(lo, v + net * step))), d };
  const last = step > 0 ? tidy(lo + Math.floor((hi - lo) / step + 1e-9) * step) : lo, over = (x: number) => x > hi + 1e-9, under = (x: number) => x < lo - 1e-9;
  for (let k = Math.abs(net), s = Math.sign(net); k > 0; k--) {
    if (mode === 'Wrap') { const x = v + s * step; v = tidy(over(x) ? lo : under(x) ? last : x); continue; }
    let x = v + s * d * step; if (over(x) || under(x)) { d = -d as 1 | -1; x = v + s * d * step; }
    v = tidy(over(x) || under(x) ? v : x);
  }
  return { v, d };
}

/** The list that somebody wrote in one line. */
const lists = new Map<string, Value[]>();
function listOf(text: string): Value[] {
  let l = lists.get(text);
  if (!l) {
    const all = text.split(/[,\n;]/).map(x => x.trim()).filter(Boolean).slice(0, MAX_COPIES).map((x): Value => (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(x) ? Number(x) + 0 : x));
    l = all.every(x => typeof x === 'number') ? made(all, 'number') : all;
    if (lists.size > 50) lists.clear();
    lists.set(text, l);
  }
  return l;
}

/** What the node Channel looks at. Its output is known before its input: so a wire may go round through it, one image later (evaluate.ts). */
export const channelNow = (ctx: Pick<NodeCtx, 'set' | 'channel' | 'puck'>): Value => { const id = ctx.set.Channel, v = typeof id === 'string' && id ? ctx.channel(id, ctx.puck) : null; return typeof v === 'number' ? (Number.isFinite(v) ? v + 0 : 0) : v; };   // A damaged file may hold anything, and JSON writes no NaN and no -0.
interface Told { /** What the channel held in the last image. */ was: Value; /** What this node wrote last. */ sent?: Value }

const LOGIC: Record<string, Code<any>> = {
  [SWITCH]: code({ update: (ctx, i) => {
    let last = 0; for (let k = 1; k <= 8; k++) if (ctx.given(`Input ${k}`)) last = k;
    const k = Math.floor(num(i.Which)), n = Math.max(1, last);
    return { out: { Output: i[`Input ${((k % n) + n) % n + 1}`] ?? null } };
  } }),
  'artlux/equal@1': code({ update: (_, i) => ({ out: { Result: each({ A: i.A!, B: i.B! }, r => same(r.A!, r.B!, num(i.Margin))) } }) }),
  'artlux/and@1': code({ update: (_, i) => ({ out: { Output: Array.isArray(i.Input) ? i.Input.length > 0 && i.Input.every(x => x === true) : i.Input === true } }) }),
  'artlux/or@1': code({ update: (_, i) => ({ out: { Output: Array.isArray(i.Input) ? i.Input.some(x => x === true) : i.Input === true } }) }),
  'artlux/not@1': code({ update: (_, i) => ({ out: { Output: each({ Input: i.Input! }, r => r.Input !== true) } }) }),
  'artlux/changed@1': code<Seen>({ live: true, update: (_, i, m) => {
    const v = i.Input!, margin = num(i.Margin), now = seen(v, margin);
    if (!m) return { out: {}, memory: now };
    if (now.print !== undefined ? now.print === m.print : m.v !== undefined && close(v, m.v, margin)) return { out: {} };
    // The margin was moved, and not the list: it is kept in another way now, and that is no change.
    if (m.print !== undefined && Array.isArray(v) && print(v) === m.print) return { out: {}, memory: now };
    return { out: {}, memory: now, fire: [{ pin: 'Changed' }] };
  } }),
  'artlux/sample-hold@1': code<{ v: Value }>({ update: (ctx, i, m) => { const now = m && !ctx.events.length ? m : { v: i.Input! }; return { out: { Output: now.v }, memory: now }; } }),
  'artlux/counter@1': code<Count>({ live: true, update: (ctx, i, m) => {
    const lo = num(i.Min), wrong = num(i.Max) < lo, hi = wrong ? lo : num(i.Max), step = num(i.Step), mode = ctx.set.Mode;
    let at = m ?? { v: tidy(lo), d: 1 as const }, net = 0;
    // Up and Down in one image take each other away; a Reset forgets what came before it.
    for (const e of ctx.events) if (e.pin === 'Reset') { at = { v: tidy(lo), d: 1 }; net = 0; } else net += e.pin === 'Up' ? 1 : -1;
    const now = count(at, net, lo, hi, step, mode);
    return { out: { Value: now.v, 'At Max': now.v >= hi - 1e-9 }, memory: now, ...(m && m.v !== now.v && { fire: [{ pin: 'Changed' }] }), ...(wrong && { problem: 'Max is lower than Min, so it stays at Min' }) };
  } }),
  'artlux/mono-flop@1': code<{ from: Ms | null }>({ live: true, create: () => ({ from: null }), update: (ctx, i, m) => {
    const long = num(i.Seconds) * 1000, fire: { pin: string; t: Ms }[] = []; let { from } = m;
    const until = (t: Ms) => { if (from !== null && from + long <= t) { fire.push({ pin: 'Ended', t: from + long }); from = null; } };
    for (const e of ctx.events) {
      until(e.t);
      if (e.pin === 'Reset') from = null; else if (from === null || ctx.set.Again !== 'Ignore') from = e.t;
      if (!long) until(e.t);
    }
    until(ctx.t);
    return { out: { On: from !== null, 'Time Left': from === null ? 0 : (from + long - ctx.t) / 1000 }, memory: from === m.from ? m : { from }, fire };
  } }),
  [CHANNEL_NODE]: code<Told>({ live: true, update: (ctx, i, m) => {
    const now = channelNow(ctx), id = ctx.set.Channel, v = i.Value ?? null, by = ctx.given('Value'), arrives = by === 'wire' || by === 'channel', out = { Value: now };
    const fire = m && !alike(m.was, now) ? [{ pin: 'Changed' }] : [];
    if (typeof id !== 'string' || !id) return { out, memory: { was: null } };
    const c = ctx.limits(id), asks = ctx.wired('Write') ? ctx.events.length > 0 : arrives && !(m && Object.hasOwn(m, 'sent') && alike(m.sent, v));
    // Nothing arrives, or something that is not of this kind: what is in the channel is better than nothing.
    if (!asks || v === null) return { out, memory: { was: now, ...(m && Object.hasOwn(m, 'sent') && { sent: m.sent! }) }, fire };
    if (c.locked) return { out, memory: { was: now }, fire, problem: 'only the logic may change this channel, so nothing is written' };
    if (c.puck && ctx.puck === undefined) return { out, memory: { was: now }, fire, problem: 'each puck has its own value in this channel: put this node into the puck UI' };
    const w = typeof v === 'number' ? Math.min(c.max ?? Infinity, Math.max(c.min ?? -Infinity, v)) : v;
    return { out, memory: { was: now, sent: v }, fire, write: [{ channel: id, value: w }], ...(w !== v && { problem: `${written(v)} is outside the limits of the channel: it writes ${written(w)}` }) };
  } }),
};

const VALUES: Record<string, Code<any>> = {
  'artlux/lerp@1': code({ update: (ctx, i) => {
    const kind = kindOf(ctx.set, 'number'), rows = { A: i.A!, B: i.B!, Amount: i.Amount! };
    return { out: { Result: each(rows, r => {
      const u = num(r.Amount);
      if (kind === 'colour') { const a = r.A as unknown as Colour, b = r.B as unknown as Colour; return { r: up(between(a.r, b.r, u)), g: up(between(a.g, b.g, u)), b: up(between(a.b, b.b, u)) }; }
      if (kind === 'point') { const a = r.A as unknown as Point, b = r.B as unknown as Point; const x = between(a.x, b.x, u) + 0, y = between(a.y, b.y, u) + 0; return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 }; }
      return between(num(r.A), num(r.B), u);
    }) } };
  } }),
  'artlux/round@1': code({ update: (ctx, i) => ({ out: { Output: each({ Input: i.Input!, Step: i.Step! }, r => rounded(num(r.Input), num(r.Step), ctx.set.Mode)) } }) }),
  'artlux/distance@1': code({ update: (_, i) => {
    const rows = { From: i.From!, To: i.To! }, by = (f: (x: number, y: number) => number) => each(rows, r => { const a = r.From as unknown as Point, b = r.To as unknown as Point; return f(b.x - a.x, b.y - a.y); });
    return { out: { Distance: by(Math.hypot), Angle: by((x, y) => { if (!x && !y) return 0; const d = (Math.atan2(x, -y) * 180) / Math.PI; const a = d < 0 ? d + 360 : d; return a >= 360 ? 0 : a; }) } };
  } }),
  'artlux/format-text@1': code({ update: (_, i) => ({ out: { Result: each({ Text: i.Text!, A: i.A!, B: i.B!, C: i.C!, D: i.D! }, r => written(r.Text).replace(/\{([ABCD])\}/g, (_all, x: string) => written(r[x]))) } }) }),
  [IO_BOX]: code({ live: true, update: (ctx, i) => {
    if (ctx.given('Input')) return { out: { Output: i.Input ?? null } };
    const p = writtenIn(ctx.set), v = ctx.set[p.name] ?? p.value ?? null;
    return { out: { Output: ctx.set.Kind === 'List' ? listOf(String(v ?? '')) : typeof v === 'number' ? Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, v)) : v } };
  } }),
};

export const SMALL_CODE: Record<string, Code<any>> = { ...LOGIC, ...VALUES, ...CHANCE_CODE, ...ZONE_CODE };
/** Those that look at nothing but their inputs and settings. Not Switch and IOBox: they also look at which inputs somebody uses. */
export const SMALL_STEADY = ['equal', 'and', 'or', 'not', 'lerp', 'round', 'distance', 'format-text'].map(n => `artlux/${n}@1`);
