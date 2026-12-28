// The four nodes that speak with devices. No socket here: a receiver reads what the app was told since the last image, and a sender says what should go out.
import { MAX_VALUES, MAX_TEXT, oscAddress, OSC_IN, OSC_OUT, PLAIN_NAME, WS_IN, WS_OUT } from '@artlux/ix-contracts';
import type { DeviceFact, NodeCtx, NodeDef, NodeOut, TalkValue, Value } from '@artlux/ix-contracts';
import { alike } from './alike.ts';
import { BAD, own } from './convert.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
/** So many events of one node in one image: a board that floods must not stand the piece still. */
export const MAX_HEARD = 100;
const YES = /^(true|on|yes|1)$/i, NO = /^(false|off|no|0|)$/i;
/** What came, as the setting Kind wants it. `undefined`: a message without a value. BAD: it is none of that kind. */
export function asKind(v: TalkValue, kind: string): Value | undefined | typeof BAD {
  if (kind === 'List') return Array.isArray(v) ? v : [v];
  if (Array.isArray(v)) return v.length ? kind === 'Text' && v.length > 1 ? v.join(' ').slice(0, MAX_TEXT) : asKind(v[0]!, kind) : undefined;
  if (kind === 'Text') return typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v);
  if (kind === 'Switch') return typeof v === 'boolean' ? v : typeof v === 'number' ? v >= 0.5 : YES.test(v.trim()) ? true : NO.test(v.trim()) ? false : BAD;
  const n = typeof v === 'string' && !v.trim() ? NaN : Number(v);
  return Number.isFinite(n) ? n : BAD;
}
/** What the inputs may give, as it goes over the wire. A point and a colour are numbers in a row. */
export function asSaid(v: Value | undefined): TalkValue {
  const one = (x: Value | undefined): (number | string | boolean)[] => {
    if (typeof x === 'number' || typeof x === 'boolean') return [x];
    if (typeof x === 'string') return [x.slice(0, MAX_TEXT)];
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return [];
    if ('x' in x && 'y' in x) return [x.x, x.y] as number[];
    return 'r' in x ? [x.r, x.g, x.b] as number[] : [];
  };
  if (!Array.isArray(v)) { const l = one(v); return l.length === 1 ? l[0]! : l; }
  const out: (number | string | boolean)[] = []; let letters = 0;
  for (const x of v as Value[]) for (const y of one(x)) { letters += typeof y === 'string' ? y.length : 0; if (out.length >= MAX_VALUES || letters > MAX_TEXT) return out; out.push(y); }
  return out;
}

/** The device of this node, and what the author must know of it. */
function deviceOf(ctx: NodeCtx, kind: DeviceFact['kind'], sends: boolean): { id: string; fact?: DeviceFact; problem?: string } {
  const id = typeof ctx.set.Device === 'string' ? ctx.set.Device : '', fact = id ? own(ctx.talk, id) : undefined;
  if (!fact || fact.kind !== kind) return { id };   // the check of the project says that it is missing, or of the other kind
  // Who only hears an OSC device needs no word for that.
  const problem = fact.wrong ?? (fact.asks && (sends || kind === 'websocket') ? 'Not allowed on this PC yet: Outputs, Devices' : undefined);
  return { id, fact, ...(problem && { problem }) };
}
const NOTHING: Record<string, NonNullable<Value>> = { Text: '', Switch: false, List: [] };
const hears = (kind: DeviceFact['kind']): Code<{ value: Value } | undefined> => ({
  update(ctx, i, m) {
    const { fact, problem } = deviceOf(ctx, kind, false), on = i.Enabled !== false, want = String(ctx.set.Kind ?? 'Number'), osc = kind === 'osc';
    const name = osc ? oscAddress(String(ctx.set.Address ?? '/value')) : String(ctx.set.Name ?? PLAIN_NAME).trim() || PLAIN_NAME, event = want === 'Event';
    let value: Value = m?.value ?? NOTHING[want] ?? 0, wrong: string | undefined;
    const last = on && !event ? own(fact?.now as Record<string, TalkValue> | undefined, name) : undefined;
    if (last !== undefined) { const v = asKind(last, want); if (v === BAD) wrong = `"${name}" came as "${String(last).slice(0, 30)}", and that is no ${want === 'Switch' ? 'switch' : 'number'}: choose another Kind`; else if (v !== undefined) value = v; }
    // Of an event only what is not off counts: a board often says true when a button goes down, and false when it goes up.
    const came = on ? (fact?.heard ?? []).filter(h => h.name === name && (!event || (Array.isArray(h.value) ? true : asKind(h.value, 'Switch') !== false || h.value === ''))) : [];
    const say = problem ?? wrong;
    return { out: { ...(!event && { Value: value }), ...(!osc && { Connected: on && fact?.there === true }) }, memory: { value }, fire: came.slice(-MAX_HEARD).map(() => ({ pin: 'Received' })), ...(say && { problem: say }) };
  },
});

interface Sending { /** The last one that was looked at. */ value: TalkValue; /** It still has to go. */ due: boolean; /** Not before this time. */ next: number; open: boolean; links: number }
const says = (kind: DeviceFact['kind']): Code<Sending | undefined> => ({
  live: true,
  update(ctx, i, m): NodeOut<Sending | undefined> {
    const { id, fact, problem } = deviceOf(ctx, kind, true), osc = kind === 'osc', value = asSaid(i.Value), wired = ctx.wired('Send'), open = !!id && (ctx.talk ? fact?.open === true : true), links = fact?.links ?? 0;
    const word = String((osc ? ctx.set.Address : ctx.set.Name) ?? (osc ? '/value' : PLAIN_NAME)), name = osc ? oscAddress(word) : word.trim();
    // By itself: the first value, each new one, and the one of now when the device comes back. By an event: only while the way is open, for a press of a minute ago would frighten.
    let due = open && ((m?.due ?? false) || (wired ? ctx.events.some(e => e.pin === 'Send') : !m || !m.open || m.links !== links || !alike(value, m.value))), next = m?.next ?? ctx.t;
    const every = 1000 / Number(ctx.set['Most Per Second'] ?? 30), go = due && ctx.t >= next - 1;
    if (go) { next = Math.max(next, ctx.t - every) + every; due = false; }
    return { out: osc ? {} : { Connected: fact?.there === true }, memory: { value, due, next, open, links }, ...(go && (!osc || name) && { said: { device: id, name, value } }), ...(problem && { problem }) };
  },
});
export const TALK_CODE: Record<string, Code<any>> = { [OSC_IN]: hears('osc'), [OSC_OUT]: says('osc'), [WS_IN]: hears('websocket'), [WS_OUT]: says('websocket') };
