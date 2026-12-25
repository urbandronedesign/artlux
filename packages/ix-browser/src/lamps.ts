// The lamps: the bytes of each universe, the same as the native engine sends (pack.rs, wire.rs). They are made in the main process, so a page that hangs or dies does not stop them.
// A lamp that reads a picture gets it from the page, some ms later than the colour of the same moment: colour and picture of ONE frame are always laid over each other, never of two.
import { encodeFrame } from './show.js';
import type { Target } from './show.js';

export interface LampsHost {
  /** Null: the addon is not there. */
  push: ((frame: Uint8Array) => void) | null;
  now(): number;
  after(ms: number, f: () => void): () => void;
}
interface Fixture { id: string; to: Target; universe: number; start: number; order: readonly number[]; /** It reads a picture. */ reads: boolean; /** What was last laid over each other for it. */ last: number[] | null }
interface Lit { lights: Record<string, number[]>; over: Record<string, number> }
type Json = Record<string, unknown>;

/** So long the lamps keep what they have, when a strip begins to read a picture and nothing has come yet. Then they show its colour. */
const HOLD = 500, KEPT = 8;
/** A page that draws answers within some ms. */
const SOON = 50;
const ORDERS: Record<string, readonly number[]> = { RGB: [0, 1, 2], RBG: [0, 2, 1], GRB: [1, 0, 2], GBR: [1, 2, 0], BRG: [2, 0, 1], BGR: [2, 1, 0] };
export const table = (gamma: number): Uint8Array => Uint8Array.from({ length: 256 }, (_, i) => Math.floor((i / 255) ** (gamma > 0 ? gamma : 1) * 255 + 0.5));

/** The picture over the colour of the hand, after the table; the fourth byte says how much picture there is, and the colour carries it already (pack.rs `lay_over`). */
export function layOver(own: readonly number[], px: ArrayLike<number>, order: readonly number[], lut: ArrayLike<number>, over: number): number[] {
  const most = Math.min(over, 1);
  return own.map((v, i) => {
    const at = Math.floor(i / 3) * 4;
    if (at + 3 >= px.length) return v;
    const seen = px[at + 3]!, raw = px[at + order[i % 3]!]!;
    if (seen === 0) return v;
    const p = seen === 255 ? raw : Math.min(255, Math.floor((raw * 255 + Math.floor(seen / 2)) / seen)), a = seen === 255 ? most : most * seen / 255;
    return Math.floor(v * (1 - a) + lut[p]! * a + 0.5);
  });
}
/** From this channel on; what does not fit into a universe goes on in the next one. */
function write(to: Target, universe: number, channel: number, bytes: readonly number[]): void {
  for (const b of bytes) {
    if (channel >= 512) { universe++; channel = 0; }
    const u = (to.universes[universe] ??= new Uint8Array(512)) as Uint8Array;
    if (channel >= 0) u[channel] = b;
    channel++;
  }
}

export function createLamps(o: LampsHost) {
  let fixtures: Fixture[] = [], targets: Target[] = [], lut = table(2.2), rev = -1, since = 0, newest: Lit | null = null, wait: (() => void) | null = null, /** This frame goes out when its picture comes. */ owed: (() => void) | null = null, /** The frame that has gone out. */ gone: Lit | null = null;
  const frames = new Map<number, Lit>();
  const send = () => {
    owed?.(); owed = null;
    if (!newest || !o.push || !fixtures.length) return;
    const missing = fixtures.some(f => f.reads && !f.last && (newest!.over[f.id] ?? 0) > 0);
    // One frame carries all universes of a box, so all of them wait.
    if (missing && o.now() - since < HOLD) { wait ??= o.after(HOLD, () => { wait = null; send(); }); return; }
    for (const t of targets) t.universes = {};
    for (const f of fixtures) write(f.to, f.universe, f.start - 1, f.reads && f.last && (newest.over[f.id] ?? 0) > 0 ? f.last : newest.lights[f.id] ?? []);
    gone = newest; o.push(new Uint8Array(encodeFrame(targets)));
  };
  return {
    /** The fixtures of a document. All of them are lights: their bytes come with each tick. */
    doc(d: Json): void {
      const before = new Map(fixtures.map(f => [f.id, f])), boxes = new Map((d.controllers as Json[] ?? []).map(c => [c.id as string, c])), def = d.defaults as Json, found = new Map<string, Target>();
      lut = table(d.gamma as number); rev = d.rev as number; since = o.now(); frames.clear();
      fixtures = (d.fixtures as Json[] ?? []).map((f): Fixture => {
        const c = boxes.get(f.controllerId as string) ?? {}, protocol = String(c.protocol || def.protocol), ip = String(c.ip || def.ip), broadcast = !!(c.broadcast ?? def.broadcast), key = `${protocol}|${ip}|${broadcast}`;
        let to = found.get(key);
        if (!to) found.set(key, to = { ip, port: d.port as number, protocol, broadcast, sparse: false, priority: 100, universes: {} });
        const id = f.id as string, reads = typeof f.surfaceId === 'string', was = before.get(id);
        return { id, to, universe: f.universe as number, start: f.startAddress as number, order: ORDERS[f.colorOrder as string] ?? ORDERS.RGB!, reads, last: reads && was?.reads ? was.last : null };
      });
      targets = [...found.values()];
    },
    /** `n`: the number of this frame for the page; null: the page does not get it. */
    tick(n: number | null, lights: Record<string, number[]>, over: Record<string, number>): void {
      newest = { lights, over };
      if (n !== null) { frames.set(n, newest); for (const k of frames.keys()) if (k <= n - KEPT) frames.delete(k); }
      // Once for each frame: the box of the lamps gets a packet for every push. So a frame whose picture is on its way waits for it, and goes without it when the next one is there first.
      if (n !== null && !owed && fixtures.some(f => f.reads && f.last && (over[f.id] ?? 0) > 0)) owed = o.after(SOON, () => { owed = null; send(); }); else send();
    },
    /** What the page has read for frame `n`. */
    leds(of: number, n: number, leds: Record<string, ArrayLike<number>>): void {
      const f = of === rev ? frames.get(n) : undefined;
      if (!f) return;
      for (const x of fixtures) if (x.reads && leds[x.id]) x.last = layOver(f.lights[x.id] ?? [], leds[x.id]!, x.order, lut, f.over[x.id] ?? 0);
      // The newest frame is out already, because this picture came late: it goes with the next one.
      if (gone !== newest) send();
    },
    get any() { return fixtures.length > 0; },
    end(): void { wait?.(); wait = null; owed?.(); owed = null; fixtures = []; targets = []; newest = null; frames.clear(); },
  };
}
