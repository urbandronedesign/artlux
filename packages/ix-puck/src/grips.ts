// Hands on dials. A dial turns by DIFFERENCE: the hand adds to the value and never says where it must be, so nothing jumps
// when a puck lands turned, when two pucks turn the same channel, or when the piece itself moves the value under the hand.
import type { Hand, Id, PuckId } from '@artlux/ix-contracts';

export type Untimed = Hand extends infer H ? (H extends unknown ? Omit<H, 't'> : never) : never;
export interface Grip { /** In parts of the whole range. */ turn: (by: number) => void; drop: () => void; /** As `drop`, when its page has gone: whatever has written there since is not written over. */ leave: () => void }
interface Held { channel: Id; puck: PuckId; value: number; hands: number; sent: number[] }
/** What was sent comes back one or two images later. */
const REMEMBERS = 8;

/** `read`: the value of the channel in the last image. */
export function createGrips(send: (h: Untimed) => void, read: (channel: Id, puck: PuckId) => number | null) {
  const held = new Map<string, Held>();
  const known = (h: Held, v: number) => h.sent.some(s => Math.abs(s - v) <= 1e-9 * Math.max(1, Math.abs(s)));
  return {
    /** `own`: a channel of which each puck has its own value. */
    take(channel: Id, puck: PuckId, own: boolean, min: number, max: number): Grip {
      const key = own ? `${channel}/${puck}` : channel, first = read(channel, puck) ?? min;
      const h = held.get(key) ?? { channel, puck, value: first, hands: 0, sent: [first] };
      held.set(key, h); h.hands++;
      let mine = true;
      return {
        turn(by) { if (mine && Number.isFinite(by)) h.value = Math.min(max, Math.max(min, h.value + by * (max - min))); },
        leave() { if (!mine) return; mine = false; if (--h.hands === 0) held.delete(key); },
        drop() { if (!mine) return; mine = false; if (--h.hands === 0) { send({ kind: 'turn', channel, puck, value: h.value }); held.delete(key); } },
      };
    },
    /** After each image. A held dial writes in every one, also when it stands still: the hand wins over the nodes (build.md §5). */
    image() {
      for (const h of held.values()) {
        const v = read(h.channel, h.puck);
        // Not one of ours: a state, a limit or somebody else put it there. The hand goes on from that.
        // What is still on its way stays known, or the hand would follow its own old value and swing between the two.
        if (v !== null && !known(h, v)) h.value = v;
        h.sent.push(h.value);
        if (h.sent.length > REMEMBERS) h.sent.shift();
        send({ kind: 'turn', channel: h.channel, puck: h.puck, value: h.value });
      }
    },
  };
}
