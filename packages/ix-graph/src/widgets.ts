// The widgets of a puck UI that have something to compute (contracts/widgets.ts). Their drawing and the finger are the app's; turning the puck
// is here, so a replay, the real table and Claude's simulated visit all get the same steps.
import { itemAt, itemFor, itemsOf, itemValue, laterOf, marksOf, mayOf, thingsIn } from '@artlux/ix-contracts';
import type { Mark, NodeCtx, NodeDef, NodeOut, Value } from '@artlux/ix-contracts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const text = (v: Value | undefined): string => (typeof v === 'string' ? v : ''), num = (v: Value | undefined, or = 0): number => (typeof v === 'number' ? v : or);
const read = (ctx: NodeCtx): Value => (text(ctx.set.Channel) ? ctx.channel(ctx.set.Channel as string, ctx.puck) : null);

/** How far the puck turns from one catch to the next. The angle counts from the last catch, so to go back one turns the whole way back: at a border nothing flickers. */
const CATCH = 30;
/** One whole turn of the puck takes a dial from its lowest value to its highest. */
const WHOLE = 360;
interface Turned { /** Where the puck was at the last catch. Null: this is not seen now, so turning means something else. */ from: number | null; /** Which one is in front. */ at: number; /** Its name: the list may change. Absent: nothing was there yet, or a save from before. */ name?: string; /** What stood on *Choose*. */ asked?: string }
/** `steps`: how many catches went by, clockwise; `between`: how far to the next one. A puck that the table has lost for a moment waits. */
function turning(ctx: NodeCtx, input: Record<string, Value>, from: number | null, size: number): { steps: number; between: number; from: number | null } {
  const pose = ctx.pucks.find(p => p.puck === ctx.puck), on = text(ctx.set['On Page']);
  if (!pose || ctx.page === undefined || on && on !== ctx.page || input.Show === false || input.Enabled === false) return { steps: 0, between: 0, from: null };
  if (from === null) return { steps: 0, between: 0, from: pose.turned };
  const by = pose.state === 'lost' ? 0 : (pose.turned - from) / size, steps = Math.trunc(by) + 0;
  return { steps, between: by - steps, from: from + steps * size };
}
const code = <M>(c: Code<M>): Code<M> => c;
/** `at`: the chosen one of the last image, null in the first. Without a channel it is the only memory of the choice. `asked`: what stood on *Choose*. */
interface Choice { at: string | null; asked: string }
const choose = code<Choice>({
  live: true, create: () => ({ at: null, asked: '' }),
  update: (ctx, i, m): NodeOut<Choice> => {
    const things = thingsIn('artlux/button-ring@1', i.Things), items = things ?? itemsOf(ctx.set.Items).items, channel = text(ctx.set.Channel), now = read(ctx), asked = JSON.stringify(i.Choose ?? ''), may = mayOf(items, i), can = (s: string) => !may || !s || may.has(s);
    let at = channel ? itemAt(items, now) : itemFor(items, m.at);
    // A finger, by way of the page. With a channel it has written there, and nothing is kept twice.
    if (!channel && typeof ctx.gave?.Chosen === 'string' && can(ctx.gave.Chosen)) at = itemAt(items, ctx.gave.Chosen);
    const was = at;
    // It counts when it changes, so a finger may choose another one afterwards.
    if (asked !== m.asked && !(channel && m.at === null)) { const to = itemFor(items, i.Choose); if (can(to)) at = to; }
    if (ctx.events.some(e => e.pin === 'Let Go')) at = '';
    // It was possible when it was chosen, and is not any more.
    if (!can(at)) at = '';
    const out: Record<string, Value> = { Chosen: at };
    if (things || !items.includes('Chosen Number')) out['Chosen Number'] = items.indexOf(at) + 1;
    return { out, memory: { at, asked }, ...(channel && at !== was && { write: [{ channel, value: at ? itemValue(items, at, typeof now === 'number' ? 'number' : 'text') : typeof now === 'number' ? 0 : '' }] }),
      ...(m.at !== null && at !== m.at && { fire: ['Changed', ...(laterOf(items, i).includes(at) ? ['Later Chosen'] : [])].filter(pin => things || !items.includes(pin)).map(pin => ({ pin })) }) };
  },
});

/** So far, in degrees, may a puck tremble while its time line runs: more is a hand that turns it. */
const TAKES = 4;
/** Below this it waits: feet that tremble would move the time on a table where nobody touches anything. Nothing is lost, it counts with the next part of the turn. */
const STILL = 0.4;
/** An end gives way so far, and comes back this fast. */
const PAST = 30, BACK_MS = 150;
/** Held at a mark and let go again without a jump: near it the way stands still, and in the next part it goes twice as fast. */
function held(v: number, marks: readonly Mark[], reach: number): number {
  let k = 0; marks.forEach((m, i) => { if (Math.abs(v - m.at) < Math.abs(v - marks[k]!.at)) k = i; });
  const m = marks[k]; if (!m) return v;
  // Two marks close together share the way between them.
  const d = v - m.at, next = marks[k + (d < 0 ? -1 : 1)], c = Math.min(reach, next ? Math.abs(next.at - m.at) / 2 : reach);
  return c <= 0 || Math.abs(d) >= c ? v : Math.abs(d) <= c / 2 ? m.at : m.at + Math.sign(d) * (2 * Math.abs(d) - c);
}
/** `way`: where the hand has turned it to, before a mark holds it. `value`: as it was written. `over`: degrees past an end. `laid`: it has been seen since the puck was put down. */
interface Line { from: number | null; way: number; value: number | null; over: number; playing: boolean; laid: boolean }
const timeRing = code<Line>({
  live: true, create: () => ({ from: null, way: 0, value: null, over: 0, playing: false, laid: false }),
  update: (ctx, i, m): NodeOut<Line> => {
    const [min, max] = limits(ctx), channel = text(ctx.set.Channel), now = Math.min(max, Math.max(min, channel ? num(read(ctx), min) : m.value ?? min)), marks = marksOf(i.Marks, min, max), size = WHOLE * Math.max(0.25, num(ctx.set.Turns, 1)), plays = ctx.set.Plays;
    const other = m.value === null || Math.abs(now - m.value) > 1e-9 * (max - min), t = turning(ctx, i, m.from, size); let { over } = m, laid = m.laid && ctx.pucks.some(p => p.puck === ctx.puck), way = other ? now : m.way, playing = m.playing && !other && t.from !== null, by = (t.steps + t.between) * size, from = t.from === null ? null : t.from + t.between * size;
    if (playing && Math.abs(by) > TAKES) playing = false; else if (playing || Math.abs(by) < STILL) { by = 0; from = t.from === null ? null : m.from ?? from; }
    const start = () => { playing = true; if (way >= max) way = min; from = ctx.pucks.find(p => p.puck === ctx.puck)?.turned ?? from; by = 0; };
    if (t.from !== null && ctx.gave?.Chosen === 'Play' && plays !== 'Never') { if (playing) playing = false; else start(); }
    if (t.from !== null && !laid) { laid = true; if (plays === 'When it is put down' && !ctx.resumed) start(); }
    let to = now;
    if (playing) { way = Math.min(max, way + (max - min) * ctx.dt / 1000 / Math.max(1, num(ctx.set.Seconds, 20))); to = way; if (way >= max) playing = false; }
    else if (by) {
      const want = way + by / size * (max - min); way = Math.min(max, Math.max(min, want)); const past = (want - way) / (max - min) * size;
      // Turned back at an end, it goes back at once and not after all that was turned for nothing.
      over = past ? Math.min(PAST, Math.max(-PAST, (Math.sign(over) === Math.sign(past) ? over : 0) + past)) : 0;
      to = held(way, marks, num(ctx.set.Magnet, 12) / size * (max - min));
    }
    over = Math.abs(over) < 0.05 ? 0 : over * Math.exp(-ctx.dt / BACK_MS);
    const last = (v: number) => marks.reduce((k, x, j) => (x.at <= v + 1e-9 * (max - min) ? j : k), -1), at = last(to), was = m.value === null ? at : last(m.value);
    // Backwards the mark is reached when it stands on it, or has gone past it.
    const back = m.value !== null && to < m.value ? marks.findIndex(x => x.at >= to - 1e-9 * (max - min) && x.at < m.value! - 1e-9 * (max - min)) : -1, met = back >= 0 ? back : at > was ? at : -1;
    return { out: { Value: to, Mark: marks[at]?.word ?? '', 'Mark Number': at + 1, Playing: playing, Between: over / PAST }, memory: { from, way, value: to, over, playing, laid }, ...(channel && to !== now && { write: [{ channel, value: to, ...((playing || by === 0) && { yields: true as const }) }] }), ...(met >= 0 && { fire: [{ pin: 'Reached', data: marks[met]!.word }] }) };
  },
});

export const WIDGET_CODE: Record<string, Code<any>> = {
  'artlux/radial-menu@1': choose,
  'artlux/button-ring@1': choose,
  'artlux/carousel@1': code<Turned>({
    live: true, create: () => ({ from: null, at: 0 }),
    update: (ctx, i, m): NodeOut<Turned> => {
      const things = thingsIn('artlux/carousel@1', i.Things), items = things ?? itemsOf(ctx.set.Items).items, n = items.length, channel = text(ctx.set.Channel), now = read(ctx), last = Math.max(0, n - 1), asked = i.Choose === undefined || i.Choose === '' ? undefined : String(i.Choose);
      // A list may change while the puck stands: the thing that was in front stays there, wherever it is in the list now; gone, its neighbour comes.
      const place = m.name === undefined || items[m.at] === m.name ? m.at : items.includes(m.name) ? items.indexOf(m.name) : m.at;
      // The channel says what this node put in front: then the thing counts, for its number may be another one now.
      const mine = things !== null && m.name !== undefined && now === (typeof now === 'number' ? m.at + 1 : m.name), stands = channel ? items.indexOf(itemAt(items, now)) : place;
      let known = things && (mine || stands < 0) ? place : stands; const start = Math.min(Math.max(0, known), last);
      if (!channel && typeof ctx.gave?.Chosen === 'string' && items.includes(ctx.gave.Chosen)) known = items.indexOf(ctx.gave.Chosen);
      if (asked !== undefined && asked !== m.asked && !(channel && m.name === undefined) && itemFor(items, i.Choose)) known = items.indexOf(itemFor(items, i.Choose));
      const at = Math.min(Math.max(0, known), last), t = turning(ctx, i, m.from, CATCH);
      // The cards are like fixed to the puck: turned to the left, the one on the right comes. Two cards have an end, more go round.
      const want = at - t.steps, to = n < 3 ? Math.min(Math.max(0, want), last) : ((want % n) + n) % n, front = items[to] ?? '';
      // Turned on at an end, it holds there: the way back starts at once, and not after all that was turned for nothing.
      const pose = ctx.pucks.find(p => p.puck === ctx.puck), stop = n < 3 && t.from !== null && pose !== undefined && (to === n - 1 && t.between < 0 || to === 0 && t.between > 0);
      // What stands in the channel at the beginning is left alone, also when it is none of the items. What this node put in front is written there.
      const value = itemValue(items, front, typeof now === 'number' ? 'number' : 'text'), write = channel && n > 0 && (to !== start || mine && value !== now);
      const own = (k: string) => things !== null || !items.includes(k);
      return { out: { Chosen: front, Between: stop || !n ? 0 : -t.between + 0, ...(own('Chosen Number') && { 'Chosen Number': n ? to + 1 : 0 }) }, memory: { from: stop ? pose.turned : t.from, at: n ? to : m.at, ...(n ? { name: front } : m.name !== undefined && { name: m.name }), ...(asked !== undefined && { asked }) },
        ...(write && { write: [{ channel, value }] }), ...(n > 0 && m.name !== undefined && front !== m.name && own('Changed') && { fire: [{ pin: 'Changed' }] }) };
    },
  }),
  'artlux/step-ring@1': code<{ from: number | null }>({
    live: true, create: () => ({ from: null }),
    update: (ctx, i, m): NodeOut<{ from: number | null }> => {
      const channel = text(ctx.set.Channel), now = num(read(ctx)), last = Math.round(num(ctx.set.Steps, 5)) - 1, [min, max] = limits(ctx);
      const at = Math.min(last, Math.max(0, Math.round((now - min) / (max - min) * last))), t = turning(ctx, i, m.from, CATCH), to = Math.min(last, Math.max(0, at + t.steps));
      const pose = ctx.pucks.find(p => p.puck === ctx.puck), stop = t.from !== null && pose !== undefined && (to === last && t.between > 0 || to === 0 && t.between < 0);
      return { out: { Value: to === at ? now : min + to / last * (max - min), Between: stop ? 0 : t.between }, memory: { from: stop ? pose.turned : t.from }, ...(channel && to !== at && { write: [{ channel, value: min + to / last * (max - min) }] }) };
    },
  }),
  'artlux/time-ring@1': timeRing,
  // Turned by the puck, only the DIFFERENCE since the last image counts: nothing jumps when something else writes the channel, or past 360
  // degrees, and at a limit the way back starts at once. Lifted for longer than the table keeps a puck (about a second), it goes on from where it
  // was. Within that time a turn counts, as for the rings above: the table also loses a puck for a moment while somebody turns it. A project from before has no choice there: a finger turns it.
  'artlux/dial@1': code<{ from: number | null }>({
    live: true, create: () => ({ from: null }),
    update: (ctx, i, m): NodeOut<{ from: number | null }> => {
      const channel = text(ctx.set.Channel), now = num(read(ctx));
      if (ctx.set['Turned By'] !== 'The puck') return { out: { Value: now } };
      const t = turning(ctx, i, m.from, WHOLE), by = t.steps + t.between, [min, max] = limits(ctx), to = by ? Math.min(max, Math.max(min, now + by * (max - min))) : now, from = t.from === null ? null : t.from + t.between * WHOLE;
      return { out: { Value: to }, memory: { from }, ...(channel && to !== now && { write: [{ channel, value: to }] }) };
    },
  }),
  'artlux/arc-slider@1': code({ live: true, update: ctx => ({ out: { Value: num(read(ctx)) } }) }),
  'artlux/toggle@1': code({ live: true, update: ctx => ({ out: { On: read(ctx) === true } }) }),
  'artlux/xy-pad@1': code({ live: true, update: ctx => { const v = read(ctx), p = typeof v === 'object' && v !== null && 'x' in v ? v : { x: 0, y: 0 }; return { out: { X: p.x, Y: p.y } }; } }),
  ...Object.fromEntries(['gauge', 'countdown', 'badges', 'card', 'arc-label'].map(k => [`artlux/${k}@1`, code({ live: true, update: () => ({ out: {} }) })])),
};
/** Min and Max both 0: those of the channel. */
function limits(ctx: NodeCtx): [number, number] {
  const a = num(ctx.set.Min), b = num(ctx.set.Max), c = ctx.limits(text(ctx.set.Channel));
  const min = a || b ? Math.min(a, b) : c?.min ?? 0, max = a || b ? Math.max(a, b) : c?.max ?? min + 1;
  return [min, max > min ? max : min + 1];
}
