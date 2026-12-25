// The widgets of a puck UI that have something to compute (contracts/widgets.ts). Their drawing and the finger are the app's; turning the puck
// is here, so a replay, the real table and Claude's simulated visit all get the same steps.
import { itemAt, itemsOf, itemValue } from '@artlux/ix-contracts';
import type { NodeCtx, NodeDef, NodeOut, Value } from '@artlux/ix-contracts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const text = (v: Value | undefined): string => (typeof v === 'string' ? v : ''), num = (v: Value | undefined, or = 0): number => (typeof v === 'number' ? v : or);
const read = (ctx: NodeCtx): Value => (text(ctx.set.Channel) ? ctx.channel(ctx.set.Channel as string, ctx.puck) : null);

/** How far the puck turns from one catch to the next. The angle counts from the last catch, so to go back one turns the whole way back: at a border nothing flickers. */
const CATCH = 30;
/** One whole turn of the puck takes a dial from its lowest value to its highest. */
const WHOLE = 360;
interface Turned { /** Where the puck was at the last catch. Null: this is not seen now, so turning means something else. */ from: number | null; /** Without a channel: which one is in front. */ at: number }
/** `steps`: how many catches went by, clockwise; `between`: how far to the next one. A puck that the table has lost for a moment waits. */
function turning(ctx: NodeCtx, input: Record<string, Value>, from: number | null, size: number): { steps: number; between: number; from: number | null } {
  const pose = ctx.pucks.find(p => p.puck === ctx.puck), on = text(ctx.set['On Page']);
  if (!pose || ctx.page === undefined || on && on !== ctx.page || input.Show === false || input.Enabled === false) return { steps: 0, between: 0, from: null };
  if (from === null) return { steps: 0, between: 0, from: pose.turned };
  const by = pose.state === 'lost' ? 0 : (pose.turned - from) / size, steps = Math.trunc(by) + 0;
  return { steps, between: by - steps, from: from + steps * size };
}
const code = <M>(c: Code<M>): Code<M> => c;
const choose = code({ live: true, update: ctx => ({ out: { Chosen: itemAt(itemsOf(ctx.set.Items).items, read(ctx)) } }) });

export const WIDGET_CODE: Record<string, Code<any>> = {
  'artlux/radial-menu@1': choose,
  'artlux/button-ring@1': choose,
  'artlux/carousel@1': code<Turned>({
    live: true, create: () => ({ from: null, at: 0 }),
    update: (ctx, i, m): NodeOut<Turned> => {
      const { items } = itemsOf(ctx.set.Items), n = items.length, channel = text(ctx.set.Channel), now = read(ctx), known = channel ? items.indexOf(itemAt(items, now)) : m.at;
      const at = Math.min(Math.max(0, known), Math.max(0, n - 1)), t = turning(ctx, i, m.from, CATCH);
      // The cards are like fixed to the puck: turned to the left, the one on the right comes. Two cards have an end, more go round.
      const want = at - t.steps, to = n < 3 ? Math.min(Math.max(0, want), Math.max(0, n - 1)) : ((want % n) + n) % n;
      // Turned on at an end, it holds there: the way back starts at once, and not after all that was turned for nothing.
      const pose = ctx.pucks.find(p => p.puck === ctx.puck), stop = n < 3 && t.from !== null && pose !== undefined && (to === n - 1 && t.between < 0 || to === 0 && t.between > 0);
      const kind = typeof now === 'number' ? 'number' : 'text';
      return { out: { Chosen: items[to] ?? '', Between: stop ? 0 : -t.between + 0 }, memory: { from: stop ? pose.turned : t.from, at: to }, ...(channel && to !== at && { write: [{ channel, value: itemValue(items, items[to]!, kind) }] }) };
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
