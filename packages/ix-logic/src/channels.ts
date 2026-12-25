// Values of channels, and the conditions that look at them. The only place where a channel is written.
import type { Arrow, Channel, ChannelSet, Cond, CondLine, Id, PuckId, RunId, Value, Write } from '@artlux/ix-contracts';
import { byPlace, nodeName, puckOf, pucksHere, say } from './draft.ts';
import type { Draft, Place, View } from './draft.ts';
import { cmp, condLines, own } from './model.ts';

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every(x => Object.hasOwn(b, x) && same((a as Record<string, unknown>)[x], (b as Record<string, unknown>)[x]));
}

const has = (v: Value, ...keys: string[]) => v !== null && typeof v === 'object' && !Array.isArray(v) && keys.every(k => Number.isFinite((v as unknown as Record<string, unknown>)[k]));
function fits(c: Channel, v: Value | undefined): v is Value {
  if (v === undefined) return false;
  switch (c.kind) {
    case 'number': return Number.isFinite(v);
    case 'switch': return typeof v === 'boolean';
    case 'text': return typeof v === 'string';
    case 'choice': return typeof v === 'string' && (!c.choices || c.choices.includes(v));
    case 'colour': return has(v, 'r', 'g', 'b');
    case 'point': return has(v, 'x', 'y');
    case 'list': return Array.isArray(v);
    case 'content': return v === null || typeof v === 'string';
    case 'picture': case 'transform': return v === null || (typeof v === 'object' && !Array.isArray(v));
  }
  return false;
}
const show = (v: Value | undefined) => { const s = typeof v === 'string' ? v : JSON.stringify(v) ?? 'nothing'; return s.length > 40 ? `${s.slice(0, 40)}…` : s; };
const label = (c: Channel, puck?: PuckId) => `${c.name}${puck ? ` of puck ${puck}` : ''}`;

const about = (channel: Id, puck?: PuckId) => puck ? { channel, puck } : { channel };
function limit(d: Draft, id: Id, c: Channel, v: Value, puck?: PuckId): Value {
  if (typeof v !== 'number') return v;
  const n = Math.max(c.min ?? -Infinity, Math.min(c.max ?? Infinity, v)) || 0;       // `|| 0`: -0 does not survive a save
  if (n !== v) say(d, 'clamped', `${label(c, puck)}: ${v} is outside its limits, so it becomes ${n}`, about(id, puck));
  return n;
}

/** First values. `old`: what stays, which is all that still fits (`edited`) or only what is kept (a new visit). */
export function firstValues(d: Draft, of: Channel['of'], puck?: PuckId, old: Record<Id, Value> = {}, edited = false): Record<Id, Value> {
  const out: Record<Id, Value> = {};
  for (const [id, c] of d.ix.channels) if (c.of === of) {
    const was = own(old, id), stays = fits(c, was) && (edited || !!c.keep);
    if (edited && was !== undefined && !stays) say(d, 'edited', `${label(c, puck)} can no longer be ${show(was)}: back to its first value`);
    out[id] = limit(d, id, c, stays ? was : c.start ?? null, puck);
  }
  return out;
}

function put(d: Draft, id: Id, c: Channel, v: Value | undefined, who: string, puck?: PuckId): void {
  const box = puck ? d.v.pucks[puck]!.channels : d.v.channels;
  if (!fits(c, v)) { say(d, 'refused', `${label(c, puck)}: ${show(v)} from ${who} is not a value of this channel (${c.kind})`); return; }
  const n = limit(d, id, c, v, puck);
  if (same(own(box, id), n)) return;
  if (puck) d.v.pucks[puck] = { ...d.v.pucks[puck]!, channels: { ...box, [id]: n } }; else d.v.channels[id] = n;
  say(d, 'set', `${label(c, puck)} = ${show(n)} (${who})`, about(id, puck));
}

/** Nodes first (run, node, their own order), then hands as they came, then the author: the last one wins. */
export function applyWrites(d: Draft, writes: Write[]): void {
  const rank = { node: 0, hand: 1, author: 2 }, node = (w: Write) => w.author.by === 'node' ? w.author : null;
  const sorted = [...writes].sort((a, b) => { const x = node(a), y = node(b); return x && y ? x.run - y.run || cmp(x.node, y.node) : rank[a.author.by] - rank[b.author.by]; });
  for (const w of sorted) {
    const a = w.author, c = d.ix.channels.get(w.channel), who = a.by === 'node' ? nodeName(d, a.run, a.node) : a.by === 'hand' ? `a hand${a.puck ? ` on puck ${a.puck}` : ''}` : 'the author';
    if (a.by === 'node' && !d.v.runs[a.run]) { say(d, 'late', `${c?.name ?? w.channel}: written by ${a.node}, whose run ${a.run} has ended`, { run: a.run }); continue; }
    if (!c) { say(d, 'refused', `${who} writes a channel that does not exist: ${w.channel}`); continue; }
    if (c.write === 'logic' && a.by !== 'author') { say(d, 'refused', `${c.name}: only a state may write it, not ${who}`); continue; }
    if (c.of === 'table') { put(d, w.channel, c, w.value, who); continue; }
    const puck = w.puck ?? (a.by === 'hand' ? a.puck : a.by === 'node' ? puckOf(d, a.run) : undefined);
    if (!puck) say(d, 'refused', `${c.name} belongs to a puck, and ${who} does not say which one`);
    else if (!d.v.pucks[puck]?.here) say(d, 'refused', `${label(c, puck)}: this puck is not on the table (${who})`);
    else put(d, w.channel, c, w.value, who, puck);
  }
}

/** What the states entered in this round write: first those already left again, then those that stay, each from outside to inside, so the inner state has the last word. */
export function applySets(d: Draft): void {
  const sets = d.sets; d.sets = [];
  const stays = (s: Draft['sets'][number]) => d.v.machines[s.at.key] && d.entries.get(s.at.key) === s.entry ? 1 : 0;
  for (const { at, state, puck: me, set } of sets.sort((a, b) => stays(a) - stays(b) || a.at.depth - b.at.depth || byPlace(a.at, b.at))) {
    const c = d.ix.channels.get(set.channel);
    if (!c) { say(d, 'refused', `${state} writes a channel that does not exist: ${set.channel}`, { machine: at.key }); continue; }
    const pucks = c.of === 'table' ? [undefined] : me ? [me] : pucksHere(d);
    if (!pucks.length) say(d, 'refused', `${c.name}: ${state} writes it for every puck, and none is on the table`, { machine: at.key });
    for (const p of pucks) {
      const box = p ? d.v.pucks[p]?.channels : d.v.channels, now = own(box, set.channel);
      if (!box) continue;
      if (!('add' in set)) put(d, set.channel, c, set.to, state, p);
      else if (typeof now !== 'number' || typeof set.add !== 'number') say(d, 'refused', `${label(c, p)}: ${state} cannot add ${show(set.add)} to ${show(now)}`, { machine: at.key });
      else put(d, set.channel, c, now + set.add, state, p);
    }
  }
}

function holds(l: CondLine, v: Value | undefined): boolean {
  if (v === undefined) return false;
  switch (l.op) {
    case 'is': return same(v, l.value);
    case 'not': return !same(v, l.value);
    case 'above': return typeof v === 'number' && typeof l.value === 'number' && v > l.value;
    case 'below': return typeof v === 'number' && typeof l.value === 'number' && v < l.value;
  }
  return false;
}
function line(d: View, l: CondLine, me: PuckId | undefined): boolean {
  const c = l && d.ix.channels.get(l.channel);
  if (!c) return false;
  if (c.of === 'table') return holds(l, own(d.v.channels, l.channel));
  const one = (p: PuckId) => holds(l, own(d.v.pucks[p]?.channels, l.channel)), here = pucksHere(d), who = l.who ?? 'this';
  if (who === 'every') return here.length > 0 && here.every(one);
  if (me === undefined || who === 'any') return here.some(one);                     // outside a puck, *this* and *other* have no meaning: any
  return who === 'other' ? here.some(p => p !== me && one(p)) : one(me);
}
/** No line at all is no condition. */
export function truth(d: View, cond: Cond | undefined, run: RunId): boolean {
  const lines = condLines(cond);
  if (!lines.length) return true;
  const me = puckOf(d, run), f = (l: CondLine) => line(d, l, me);
  return 'any' in cond! ? lines.some(f) : lines.every(f);
}
/** For a value arrow. It should have no `if`; with one, both must be true, so its moment is never lost. */
export const opens = (d: View, a: Arrow, run: RunId): boolean => 'value' in a.when && truth(d, a.when.value, run) && truth(d, a.if, run);
