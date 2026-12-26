// The nodes of chance. They draw only when they begin and at an event, never in every image: so 30 and 60 images a second give the same piece, and a save goes on the same.
// Random and Randomizer and Wanderer keep one number, and everything else is made from it: no long list stands in a save.
import type { Ms, NodeCtx, NodeDef, Point, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';
import { amount, chance, GET_SLICE, most } from './lists.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const code = <M>(c: Code<M>): Code<M> => c, num = (v: Value | undefined): number => v as number;
/** Widths of 1e308 end in Infinity, and a save cannot hold it. */
const fine = (v: number, or = 0): number => (Number.isFinite(v) ? v + 0 : or);
const seedOf = (ctx: NodeCtx): number => Math.floor(ctx.random() * 0x100000000);
/** Made once for what is remembered. */
function kept<K extends object, V>(): (m: K, sig: string, make: () => V) => V { const had = new WeakMap<K, { sig: string; v: V }>(); return (m, sig, make) => { let h = had.get(m); if (h?.sig !== sig) had.set(m, h = { sig, v: make() }); return h.v; }; }

interface Rolled { seed: number; /** The last whole number of the roll before, as a share from 0 to 1. */ last?: number }
/** The shares of one roll: not the numbers, so they move along when From or To changes. */
function shares(m: Rolled, n: number, size: number, twice: boolean): number[] {
  const l: number[] = []; let before = m.last === undefined ? -1 : Math.min(size - 1, Math.floor(m.last * size));
  for (let k = 0; k < n; k++) {
    const u = chance(m.seed, k);
    if (twice || !size || size < 2) { l.push(u); continue; }
    let i = before < 0 ? Math.floor(u * size) : Math.floor(u * (size - 1)); if (before >= 0 && i >= before) i++;
    before = i; l.push((i + 0.5) / size);
  }
  return l;
}
const rolls = kept<Rolled, Value[]>();

interface Taken { at: number; /** Of Each once: one bit for each place that has come. */ seen: number[] }
const has = (l: number[], k: number) => ((l[k >>> 5] ?? 0) >>> (k & 31) & 1) === 1, put = (l: number[], k: number): number[] => { const o = l.slice(); for (let i = o.length; i <= k >>> 5; i++) o.push(0); o[k >>> 5] = (o[k >>> 5]! | 1 << (k & 31)) >>> 0; return o; };
const open = (l: number[], n: number): number[] => { const o: number[] = []; for (let k = 0; k < n; k++) if (!has(l, k)) o.push(k); return o; };
function take(m: Taken, n: number, u: number, order: Value | undefined): Taken {
  const of = (l: number) => Math.min(l - 1, Math.floor(u * l)), not = m.at >= 0 && m.at < n && n > 1 ? m.at : -1;
  if (order === 'Free') return { at: of(n), seen: [] };
  if (order !== 'Each once') { const k = of(not < 0 ? n : n - 1); return { at: not >= 0 && k >= not ? k + 1 : k, seen: [] }; }
  let seen = m.seen, left = open(seen, n);
  // A new round. What came last does not come first now.
  if (!left.length) { seen = []; left = open(seen, n).filter(k => k !== not); }
  const at = left[of(left.length)]!;
  return { at, seen: put(seen, at) };
}

interface Mixed { seed: number; turn: number }
const orders = kept<Mixed, number[]>();
/** Of a node with Fixed: the seed that is written, and how often it was asked for another one. */
const fixed = (seed: Value | undefined, turn: number): number => (Math.floor(num(seed)) + Math.imul(turn, 7919)) | 0;

interface Way { seed: number; turn: number; /** How far it has gone, in steps. */ u: number }
/** Between fixed numbers, softly, and never outside of them: 0 to 1. */
function way(seed: number, u: number): number {
  const i = Math.floor(u), f = u - i, at = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * chance(seed, k));   // pushed to the ends, or it would nearly always stay in the middle
  return (at(i) * (1 - f) * (1 - f) + at(i + 1) * (1 + 2 * f - 2 * f * f) + at(i + 2) * f * f) / 2;
}

export const CHANCE_CODE: Record<string, Code<any>> = {
  'artlux/random@1': code<Rolled>({ live: true, create: ctx => ({ seed: seedOf(ctx) }), update: (ctx, i, m) => {
    const a = Math.min(num(i.From), num(i.To)), b = Math.max(num(i.From), num(i.To)), whole = ctx.set.Whole === true, lo = !whole ? a : Math.ceil(a) > b ? Math.round(a) : Math.ceil(a), /* More than 2^40 is no dice, and Infinity cannot be counted with. */ size = whole ? Math.min(2 ** 40, Math.max(1, Math.floor(b) - lo + 1)) : 0, n = amount(i.Count), twice = ctx.set['Allow Duplicates'] !== false;
    const now = (r: Rolled) => shares(r, Math.max(1, n), size, twice), fire: { pin: string; t: Ms }[] = [];
    let r = m; for (const e of ctx.events) { const l = now(r); r = { seed: seedOf(ctx), last: l[l.length - 1]! }; fire.push({ pin: 'Rolled', t: e.t }); }
    const l = rolls(r, `${lo} ${b} ${size} ${n} ${twice}`, () => made(now(r).slice(0, n).map(u => (whole ? lo + Math.min(size - 1, Math.floor(u * size)) : fine(a + (b - a) * u))), 'number'));
    return { out: { Value: Math.round(num(i.Count)) === 1 ? l[0]! : l }, memory: r, fire, ...most(num(i.Count)) };
  } }),
  'artlux/random-item@1': code<Taken>({ live: true, create: () => ({ at: -1, seen: [] }), update: (ctx, i, m) => {
    const l = i.List as Value[], n = l.length, order = ctx.set.Order, fire: { pin: string; t: Ms }[] = [];
    // Places that are gone are forgotten: when the list gets longer again they are new.
    let r = order === 'Each once' && m.seen.length && m.seen.length * 32 > n ? { ...m, seen: m.seen.slice(0, (n + 31) >>> 5).map((w, k) => (k === n >>> 5 ? (w & (1 << (n & 31)) - 1) >>> 0 : w)) } : m;
    const go = (t: Ms) => { r = take(r, n, ctx.random(), order); if (order === 'Each once' && !open(r.seen, n).length) fire.push({ pin: 'All Seen', t }); };
    if (!n) r = r.at < 0 && !r.seen.length ? r : { at: -1, seen: [] }; else if (r.at < 0 || r.at >= n) go(ctx.t);
    else if (order === 'Each once' && !has(r.seen, r.at)) r = { ...r, seen: put(r.seen, r.at) };
    for (const e of ctx.events) if (n) { if (e.pin === 'Reset') r = { at: r.at, seen: put([], r.at) }; else go(e.t); }
    const got = GET_SLICE.update(ctx, { List: l, Index: Math.max(0, r.at) });
    return { out: { Value: got.out.Value!, Index: r.at, Left: order === 'Each once' ? open(r.seen, n).length : 0 }, memory: r, fire, ...(got.problem !== undefined && { problem: got.problem }) };
  } }),
  'artlux/randomizer@1': code<Mixed>({ live: true, create: ctx => ({ seed: seedOf(ctx), turn: 0 }), update: (ctx, i, m) => {
    const l = i.List as Value[], n = l.length; let r = m; for (const _ of ctx.events) r = { seed: seedOf(ctx), turn: r.turn + 1 };
    const seed = ctx.set.Fixed === true ? fixed(i.Seed, r.turn) : r.seed;
    const order = orders(r, `${seed} ${n}`, () => { const o = Array.from({ length: n }, (_, k) => k); for (let k = n - 1; k > 0; k--) { const j = Math.floor(chance(seed, k) * (k + 1)); [o[k], o[j]] = [o[j]!, o[k]!]; } return made(o, 'number'); });
    return { out: { List: order.map(k => l[k]!), Index: order }, memory: r };
  } }),
  'artlux/wanderer@1': code<Way>({ live: true, create: ctx => ({ seed: seedOf(ctx), turn: 0, u: 0 }), update: (ctx, i, m) => {
    let r: Way = { ...m, u: fine(m.u + (num(i.Speed) * ctx.dt) / 1000, m.u) }; for (const _ of ctx.events) r = { seed: seedOf(ctx), turn: r.turn + 1, u: r.u };
    const seed = ctx.set.Fixed === true ? fixed(i.Seed, r.turn) : r.seed, n = amount(i.Count), c = num(i.Centre), w = num(i.Width);
    const at = (k: number, side: number) => { const s = Math.floor(chance(seed, 2 * k + side) * 0x100000000); return fine(c + (way(s, r.u + chance(s, -7)) - 0.5) * w); };
    const X = made(Array.from({ length: n }, (_, k) => at(k, 0)), 'number'), Points = made(X.map((x, k): Point => ({ x, y: at(k, 1) })), 'point');
    return { out: { Value: Math.round(num(i.Count)) === 1 ? X[0]! : X, Points }, memory: r, ...most(num(i.Count)) };
  } }),
};
