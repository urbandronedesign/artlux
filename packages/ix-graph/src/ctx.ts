// What a node is given. One class for all of them, and what is the same for the whole image comes from the image: with ten functions made for each node, a thousand runs of a ForEach took twice as long.
import type { FrameIn, NodeCtx, PuckId, Value } from '@artlux/ix-contracts';
import { own } from './convert.ts';
import type { NodeIx } from './graphs.ts';

/** What the image knows. `L`: the run that the node stands in. */
export interface CtxHost<L> {
  t: number; frame: FrameIn; table?: { width: number; height: number }; things?: NonNullable<NodeCtx['things']>; ups: number[]; placed: PuckId[]; resumed: boolean; phone?: string | undefined;
  channel(id: string, puck: PuckId | undefined, l: L, n: NodeIx): Value;
  limits(id: string): ReturnType<NodeCtx['limits']>;
  page(l: L): string | undefined;
  pageNamed(l: L, name: string): string | undefined;
  chance(run: number, node: string, count: number): number;
}
export class Ctx<L extends { run: { id: number; since: number }; puck?: PuckId }> implements NodeCtx {
  readonly t: number; readonly dt: number; readonly since: number; readonly run: number; readonly node: string; readonly set: NodeCtx['set']; readonly events: NodeCtx['events'];
  declare head?: NonNullable<NodeCtx['head']>; declare gave?: Record<string, Value>; declare puck?: PuckId;
  /** How many random numbers it has drawn. */
  drawn: number;
  readonly #h: CtxHost<L>; readonly #l: L; readonly #n: NodeIx;
  constructor(h: CtxHost<L>, l: L, n: NodeIx, dt: number, set: NodeCtx['set'], events: NodeCtx['events'], drawn: number) {
    this.#h = h; this.#l = l; this.#n = n; this.t = h.t; this.dt = dt; this.since = l.run.since; this.run = l.run.id; this.node = n.id; this.set = set; this.events = events; this.drawn = drawn;
    if (l.puck !== undefined) this.puck = l.puck;
  }
  get pucks() { return this.#h.frame.pucks; }
  get touches() { return this.#h.frame.touches; }
  get screens() { return this.#h.frame.screens!; }
  get taken() { return this.#h.frame.taken!; }
  get table() { return this.#h.table!; }
  get ups() { return this.#h.ups; }
  get placed() { return this.#h.placed; }
  get waiting() { return this.#h.frame.waiting; }
  get away() { return this.#h.frame.away; }
  get resumed() { return this.#h.resumed; }
  get clock() { return this.#h.frame.clock!; }
  get films() { return this.#h.frame.films!; }
  get tables() { return this.#h.frame.tables!; }
  get folders() { return this.#h.frame.folders!; }
  get av() { return this.#h.frame.av!; }
  get talk() { return this.#h.frame.talk!; }
  get objects() { return this.#h.frame.objects!; }
  get people() { return this.#h.frame.people!; }
  get keys() { return this.#h.frame.keys!; }
  get phones() { return this.#h.frame.phones!; }
  get phone() { return this.#h.phone!; }
  get feeds() { return this.#h.frame.feeds!; }
  get things() { return this.#h.things!; }
  get show() { return this.#h.frame.show!; }
  get page() { return this.#h.page(this.#l); }
  wired(pin: string) { return this.#n.wired.has(pin); }
  leads(pin: string) { return this.#n.leads.has(pin); }
  given(pin: string) { if (this.#n.wired.has(pin)) return 'wire' as const; const v = own(this.#n.node.in, pin); return v === undefined ? undefined : 'channel' in v ? 'channel' as const : 'value' as const; }
  channel(id: string, puck?: PuckId) { return this.#h.channel(id, puck ?? this.#l.puck, this.#l, this.#n); }
  limits(id: string) { return this.#h.limits(id); }
  pageNamed(name: string) { return this.#h.pageNamed(this.#l, name); }
  random() { return this.#h.chance(this.run, this.node, this.drawn++); }
}
