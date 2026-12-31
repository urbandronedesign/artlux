// The phones of one visit, as whoever lets them in counts them: the server for visitors (step P2), and a tried visit with made-up phones.
// Pure: the time comes in. Who is here, what they hold and what was tapped since the last image (plans/artlux-interactive/phone.md, rules 8 and 9).
import { MAX_PHONES, MAX_VOTERS } from '@artlux/ix-contracts';
import type { Ms, PhonePress, PhoneShown, PhoneState } from '@artlux/ix-contracts';

/** So long without a word, and what a phone holds is let go; so long, and it leaves the lists. */
export const PHONE_SILENT = 5000, PHONE_GONE = 60_000;
/** What a phone says of the page that it shows. A field that is named and undefined is gone. `press`: a tap on a button or a choice. */
export type PhoneSays = Partial<Pick<PhoneState, 'held' | 'choice' | 'slider' | 'pad'>> & { press?: number };
export type PhoneRoom = ReturnType<typeof createPhoneRoom>;

/** `first`: the next free number. After a restart the app goes on from `Play.phones`. A new visit takes a new room. */
export function createPhoneRoom(first = 1) {
  // In the order of the numbers: a phone is put in when it gets one.
  const all = new Map<number, { seen: Ms; state: PhoneState }>(), presses: PhonePress[] = [];
  let next = first;
  const listed = (t: Ms) => [...all.values()].filter(p => t - p.seen < PHONE_GONE);
  const letGo = (s: PhoneState) => { delete s.held; if (s.pad) s.pad = { ...s.pad, down: false }; };
  /** Anything from a phone, also a sign of life. False: it is not let in (never joined, or it comes back to a full house). */
  const heard = (id: number, t: Ms): boolean => {
    const p = all.get(id);
    if (!p || t - p.seen >= PHONE_GONE && listed(t).length >= MAX_PHONES) return false;
    // Also on a new connection: the word that the finger went up may be lost.
    if (t - p.seen >= PHONE_SILENT) letGo(p.state);
    p.seen = t;
    return true;
  };
  return {
    get next() { return next; },
    /** A new phone: its number. Null: it is full. */
    join(t: Ms): number | null {
      if (listed(t).length >= MAX_PHONES) return null;
      // Its number is never given again; of one that is long gone, what it showed is forgotten first.
      if (all.size >= MAX_VOTERS) for (const [id, p] of all) if (t - p.seen >= PHONE_GONE) { all.delete(id); break; }
      all.set(next, { seen: t, state: { id: next } });
      return next++;
    },
    heard,
    /** `on`: the page that the phone shows, so a late tap never lands on the next question. What it had on another page is gone. */
    says(id: number, on: Pick<PhoneShown, 'key' | 'round'>, { press, ...more }: PhoneSays, t: Ms): boolean {
      if (!heard(id, t)) return false;
      const p = all.get(id)!;
      if (p.state.key !== on.key || p.state.round !== on.round) p.state = { id, key: on.key, round: on.round };
      Object.assign(p.state, more);
      for (const k of Object.keys(more) as (keyof typeof more)[]) if (more[k] === undefined) delete p.state[k];
      if (press !== undefined) presses.push({ id, which: press, key: on.key, round: on.round });
      return true;
    },
    /** For one image: copies, and the taps only once. */
    facts(t: Ms): { here: PhoneState[]; presses?: PhonePress[] } {
      const here = listed(t).map(p => { if (t - p.seen >= PHONE_SILENT) letGo(p.state); return { ...p.state, ...(p.state.pad && { pad: { ...p.state.pad } }) }; });
      return { here, ...(presses.length && { presses: presses.splice(0) }) };
    },
  };
}
