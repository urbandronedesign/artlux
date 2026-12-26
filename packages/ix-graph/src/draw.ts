// The nodes that draw (plans/artlux-interactive/draw.md): the graph gives names, and tells the page flat what each node of a picture has now.
import { codeScene, DRAW, givesSize, isRef, REF_KINDS } from '@artlux/ix-contracts';
import type { Drawn, Ms, NodeCtx, NodeDef, NodeOut, Picture, PinSpec, Project, Ref, RefKind, Value } from '@artlux/ix-contracts';
import { fits, own } from './convert.ts';
import { held } from './given.ts';
import type { Held } from './given.ts';
import { valuesAt } from './regions.ts';
import { sideOf } from './size.ts';

type Values = Record<string, Value>;
/** The one node that a ring of pictures may go through: it reads the image before. */
export const FEEDBACK = 'artlux/feedback-fx@1';
/** It is told how large the table is: a puck is somewhere in mm. */
export const TOUCH_PLACES = 'artlux/touch-places@1';
/** For a picture that has no size of its own, and gets none from what arrives. */
const WIDE = 1920, HIGH = 1080;

const ref = (of: RefKind, ctx: NodeCtx): Ref => ({ kind: 'ref', of, run: ctx.run, node: ctx.node });
/** The size of the first picture in it that has one: a film and an image do not say theirs. */
function sizeOf(p: Picture | null, deep = 0): { width: number; height: number } | undefined {
  if (!p || deep > 32) return undefined;
  switch (p.kind) {
    case 'scene': return p.width !== undefined && p.height !== undefined ? { width: p.width, height: p.height } : undefined;
    case 'placed': return sizeOf(p.picture, deep + 1);
    case 'mix': return sizeOf(p.a, deep + 1) ?? sizeOf(p.b, deep + 1);
    case 'stack': for (const l of p.layers) { const s = sizeOf(l.picture, deep + 1); if (s) return s; } return undefined;
    default: return undefined;
  }
}
export const unsized = (run: number, node: string): Picture => ({ kind: 'scene', run, node, width: WIDE, height: HIGH });

/** ThreeJS: a picture of its own, or things for a scene. Without code there is nothing to draw. */
export function threeOut(ctx: NodeCtx): Values {
  const s = codeScene(ctx.set), some = s.code.trim() !== '';
  return s.space === 'Table' ? { Entity: some ? ref('entity', ctx) : null } : { Picture: some ? { kind: 'scene', run: ctx.run, node: ctx.node, width: s.width, height: s.height } : null };
}

/** One code for all of them. `live`: a slider that is moved changes the thing, it does not make it again. */
export function drawCode(use: string): Pick<NodeDef<any>, 'update' | 'live'> {
  const d = DRAW[use]!, others = d.out.filter(p => p.kind !== 'event' && p.kind !== 'picture' && !REF_KINDS.includes(p.kind as RefKind) && !givesSize(use, p.name)), /* A filter or a mixer: without its picture there is none. */ changes = d.category === 'Shader' && d.in[0]?.kind === 'picture', sized = d.set?.some(s => s.name === 'Width') === true;
  const picture = (ctx: NodeCtx, i: Values): Picture | null => {
    if (i.Enabled === false || changes && !i.Picture && !i['Picture 2'] || d.set?.some(s => s.name === 'Code') && !String(ctx.set.Code ?? '').trim()) return null;
    let size = sized ? { width: Math.round(ctx.set.Width as number), height: Math.round(ctx.set.Height as number) } : undefined;
    if (!size) for (const v of Object.values(i)) if (v !== null && typeof v === 'object' && fits(v, 'picture') && (size = sizeOf(v as Picture))) break;
    return { kind: 'scene', run: ctx.run, node: ctx.node, width: size?.width ?? WIDE, height: size?.height ?? HIGH };
  };
  const named = (ctx: NodeCtx, i: Values): Values => { const out: Values = {}; for (const p of d.out) if (p.kind === 'picture') out[p.name] = picture(ctx, i); else if (REF_KINDS.includes(p.kind as RefKind)) out[p.name] = ref(p.kind as RefKind, ctx); else if (givesSize(use, p.name)) out[p.name] = sideOf(ctx.set, p.name); return out; };
  if (use === FEEDBACK) return { live: true, update: (ctx, i): NodeOut<Value> => { const out = named(ctx, i); return { out, memory: out.Picture! }; } };
  if (!others.length) return { live: true, update: (ctx, i) => ({ out: named(ctx, i) }) };
  return { live: true, update: (ctx, i, m: Held | undefined) => { const g = held(ctx, others as PinSpec[], m); return { ...g, out: { ...g.out, ...named(ctx, i) } }; } };
}

// ---- what the page is told
/** What a node had in its frame, by the object that `values` holds for it. In no save: after one, the first frame makes it again. */
const fed = new WeakMap<Values, Drawn>();
export const feed = (values: Values, d: Drawn): void => { fed.set(values, d); };

/** The names in the inputs of a node, read once for each change. */
const needs = new WeakMap<Drawn, string[]>();
function names(v: Value | undefined, into: Set<string>, deep = 0): void {
  if (typeof v !== 'object' || v === null || deep > 64) return;
  if (Array.isArray(v)) {
    // Lists of numbers, places and transforms are long and hold no name; a list of names is one all through.
    const first = v.find(x => x !== null);
    if (typeof first === 'object' && first !== null && (Array.isArray(first) || 'kind' in first && first.kind !== 'transform')) for (const x of v) names(x, into, deep + 1);
    return;
  }
  if (!('kind' in v)) return;
  if (isRef(v)) { into.add(`${v.run}/${v.node}`); return; }
  switch (v.kind) {
    case 'scene': into.add(`${v.run}/${v.node}`); break;
    case 'mix': names(v.a, into, deep + 1); names(v.b, into, deep + 1); break;
    case 'placed': names(v.picture, into, deep + 1); break;
    case 'stack': for (const l of v.layers) names(l.picture, into, deep + 1); break;
  }
}

/** `at`: of nodes whose run has ended, when they were alive for the last time. */
export interface DrawnState { all: ReadonlyMap<string, Drawn>; ended: ReadonlyMap<string, { d: Drawn; at: Ms }>; t: Ms }
export const nothingDrawn = (): DrawnState => ({ all: new Map(), ended: new Map(), t: 0 });
export interface DrawnNow { state: DrawnState; /** Every node that is needed now, by `<run>/<node>`. */ all: ReadonlyMap<string, Drawn>; /** New ones, and those with another input. */ changed: Drawn[]; /** Not needed any more. */ gone: string[] }
/** `values`: pictures, names or lists of them. `keys`: `<run>/<node>` that a window looks at. */
export interface Wanted { values?: Iterable<Value | undefined>; keys?: Iterable<string> }

/** What the room asks for: all that arrives at the nodes of the outputs. */
export function wantedByRoom(project: Project, values: Record<string, Values>): Value[] {
  const out: Value[] = [];
  for (const [id, n] of Object.entries(project.root.nodes)) if (ROOM.has(n.use)) { const v = own(values, `0/${id}`); if (v) out.push(...Object.values(v)); }
  return out;
}
const ROOM = new Set(['artlux/table@1', 'artlux/screen@1', 'artlux/led-strip@1']);

/**
 * Every node that draws and is needed for what is wanted, with its inputs as they were evaluated. What did not change is the same object as before.
 * `values` must be those that `evaluateFrame` gave, in this program: a copy knows no inputs.
 * A block that fades out is not computed any more. As long as a picture still names its nodes, they stay as they were last, and their films play on.
 */
export function drawn(values: Record<string, Values>, wanted: Wanted, before: DrawnState, t: Ms): DrawnNow {
  const all = new Map<string, Drawn>(), ended = new Map<string, { d: Drawn; at: Ms }>(), changed: Drawn[] = [], todo = new Set<string>(wanted.keys);
  for (const v of wanted.values ?? []) names(v, todo);
  // A Set gives also what is added while it is read.
  for (const key of todo) {
    const has = valuesAt(values, key), now = has && fed.get(has), was = before.all.get(key);
    let d = now;
    if (!d) {
      if (!was) continue;
      const e = before.ended.get(key) ?? { d: was, at: before.t };
      ended.set(key, e); d = later(e.d, t - e.at, was);
    }
    all.set(key, d);
    if (d !== was) changed.push(d);
    let next = needs.get(d);
    if (!next) { const s = new Set<string>(); for (const k in d.in) names(d.in[k], s); needs.set(d, next = [...s]); }
    for (const k of next) todo.add(k);
  }
  const gone: string[] = [];
  for (const k of before.all.keys()) if (!all.has(k)) gone.push(k);
  return { state: { all, ended, t }, all, changed, gone };
}

const plays = (v: Value | undefined, deep = 0): boolean => {
  if (typeof v !== 'object' || v === null || Array.isArray(v) || !('kind' in v) || deep > 32) return false;
  switch (v.kind) { case 'film': return v.playing; case 'mix': return plays(v.a, deep + 1) || plays(v.b, deep + 1); case 'placed': return plays(v.picture, deep + 1); case 'stack': return v.layers.some(l => plays(l.picture, deep + 1)); default: return false; }
};
function on(p: Picture | null, by: Ms): Picture | null {
  switch (p?.kind) {
    case 'film': return p.playing ? { ...p, time: p.time + by } : p;
    case 'mix': return { ...p, a: on(p.a, by), b: on(p.b, by) };
    case 'placed': return { ...p, picture: on(p.picture, by)! };
    case 'stack': return { ...p, layers: p.layers.map(l => ({ ...l, picture: on(l.picture, by)! })) };
    default: return p;
  }
}
function later(d: Drawn, by: Ms, was: Drawn): Drawn {
  const films = Object.entries(d.in).filter(([, v]) => plays(v));
  return films.length ? { ...d, in: { ...d.in, ...Object.fromEntries(films.map(([k, v]) => [k, on(v as Picture, by)])) } } : was;
}
