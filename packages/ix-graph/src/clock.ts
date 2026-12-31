// What plays for a time, from its last start: the Timeline, and all that ends with Finished.
import type { Ms, NodeCtx, NodeOut } from '@artlux/ix-contracts';

export type Fire = NonNullable<NodeOut<unknown>['fire']>;
export interface Clock { start: Ms | null; done: boolean; length: number }
/** Something that plays for `length` ms from its last start. 0: for ever.
 * Without a wire on the pin that starts it, it goes with its run: a film that waits for an event nobody can send looks like a fault, and nothing would say why.
 * `t - dt` is the start of the run, or now if the node was added later. Only here: a wire put or removed while it plays changes nothing. */
export const clockFrom = (ctx: NodeCtx, pin: string, length: number, delay = 0): Clock => { const wait = ctx.wired(pin); return { start: wait ? null : ctx.t - ctx.dt + delay, done: wait, length }; };
/** `delay`: how long after the event it begins; a second event meanwhile begins the wait again. The event `Reset` puts it back to where it was before the first one. */
export function clock(ctx: NodeCtx, m: Clock, pin: string, length: number, delay = 0): Clock & { fire: Fire } {
  const fire: Fire = [], ends = length > 0;
  let { start, done } = m;
  // It ended before a restart, or before this frame: at its own moment, whatever the frame.
  // Made shorter than what is already played, it ends now: nothing ended at that past moment.
  if (ends && m.length !== length && start !== null && !done && start + length <= ctx.t - ctx.dt) { fire.push({ pin: 'Finished', t: ctx.t }); done = true; }
  const finish = (now: Ms) => { if (ends && start !== null && !done && start + length <= now) { fire.push({ pin: 'Finished', t: start + length }); done = true; } };
  for (const e of ctx.events) if (e.pin === pin) { finish(e.t); start = e.t + delay; done = false; } else if (e.pin === 'Reset') { finish(e.t); start = null; done = true; }
  finish(ctx.t);
  return { start, done, length, fire };
}
