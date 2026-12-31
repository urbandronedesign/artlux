// Phone. No network here: the node reads who is here and what they did (`PhoneFacts`), and says what their page shows. The votes are its memory, by the number of the phone.
import { isPhoneId, MAX_ADDRESS, MAX_PHONE_WORDS, MAX_PHONES, MAX_TITLE, MAX_VOTERS, MAX_PHONE_WORD, PHONE, PHONE_BY_SETTINGS, PHONE_PAGES, PHONE_PINS, share } from '@artlux/ix-contracts';
import type { NodeDef, NodeOut, PhoneState, Value } from '@artlux/ix-contracts';
import { MAX_HEARD } from './talk.ts';

/** `c`: the choice; `s`: the slider; `x`, `y`: the point on the field. */
interface Phone { c?: number; s?: number; x?: number; y?: number }
/** `round`: how often it was reset. `who`, `which`: the last tap. */
interface Memory { round: number; phones: Record<string, Phone>; who: number; which: number }
const none: Phone = {};
/** Those that are here, by number, each once. */
function hereOf(list: readonly PhoneState[] | undefined): PhoneState[] {
  const by = new Map<number, PhoneState>();
  for (const p of list ?? []) if (isPhoneId(p?.id) && !by.has(p.id)) by.set(p.id, p);
  return [...by.values()].sort((a, b) => a.id - b.id).slice(0, MAX_PHONES);
}
const words = (v: Value | undefined): string[] => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]).slice(0, MAX_PHONE_WORDS).map(w => (typeof w === 'object' ? '' : String(w).slice(0, MAX_PHONE_WORD)));

export const PHONE_CODE: Record<string, Pick<NodeDef<Memory | undefined>, 'update' | 'live'>> = {
  [PHONE]: {
    // A changed Page or Width must not throw the votes away.
    live: true,
    update(ctx, i, m): NodeOut<Memory | undefined> {
      const page = PHONE_PAGES.find(p => p === ctx.set.Page) ?? 'Buttons', facts = ctx.phones, running = facts?.running === true, enabled = i.Enabled !== false;
      const key = `${ctx.run}/${ctx.node}`, w = words(i.Words), reset = ctx.events.some(e => e.pin === 'Reset');
      const round = (m?.round ?? 0) + (reset ? 1 : 0), valid = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < w.length;
      // Only what was done on this page, in this round, and only while the phones show it: a late tap must not land on the next question.
      const shown = enabled && running && ctx.phone === key, on = (p: { key?: string; round?: number }) => shown && p.key === key && p.round === round;
      const here = running ? hereOf(facts.here) : [];
      let phones = (!reset && m?.phones) || {}, mine = false, known = Object.keys(phones).length;
      const keep = (id: number, more: Phone) => {
        const had = Object.hasOwn(phones, id) ? phones[id]! : null;
        if (had ? (Object.keys(more) as (keyof Phone)[]).every(k => had[k] === more[k]) : known >= MAX_VOTERS) return;
        if (!had) known++;
        if (!mine) { phones = { ...phones }; mine = true; }
        phones[id] = { ...had, ...more };
      };
      for (const p of here) {
        if (!on(p)) continue;
        if (page === 'Choices' && valid(p.choice)) keep(p.id, { c: p.choice });
        const s = share(p.slider), x = share(p.pad?.x), y = share(p.pad?.y);
        if (page === 'Slider' && s !== undefined) keep(p.id, { s });
        if (page === 'Pad' && x !== undefined && y !== undefined) keep(p.id, { x, y });
      }
      // A tap is kept though its phone has gone in the same image.
      const taps = page === 'Buttons' || page === 'Choices' ? (facts?.presses ?? []).filter(p => isPhoneId(p?.id) && valid(p.which) && on(p)).slice(-MAX_HEARD) : [];
      const who = taps.at(-1)?.id ?? m?.who ?? 0, which = taps.at(-1)?.which ?? m?.which ?? -1;

      const of = (id: number): Phone => (Object.hasOwn(phones, id) ? phones[id]! : none);
      const value = here.map(p => {
        if (page === 'Buttons') return on(p) && valid(p.held) ? p.held : -1;
        if (page === 'Choices') { const c = of(p.id).c; return valid(c) ? c : -1; }
        // One that has not moved it stands in the middle.
        if (page === 'Slider') return of(p.id).s ?? 0.5;
        return on(p) && p.pad?.down === true ? 1 : 0;
      });
      const votes = w.map(() => 0);
      // A choice stays when its phone has gone; a button counts only while it is held. A word that is gone has no vote.
      if (page === 'Choices') for (const p of Object.values(phones)) { if (valid(p.c)) votes[p.c]!++; }
      if (page === 'Buttons') for (const v of value) if (v >= 0) votes[v]!++;
      const width = Number(ctx.set.Width ?? 1000) || 1000;
      const out: Record<string, Value> = {
        Address: running && typeof facts.address === 'string' ? facts.address.slice(0, MAX_ADDRESS) : '', Count: here.length, Ids: here.map(p => p.id), Value: value,
        ...(page === 'Pad' && { Points: here.map(p => { const at = of(p.id); return { x: ((at.x ?? 0.5) - 0.5) * width, y: ((at.y ?? 0.5) - 0.5) * 1000 }; }) }),
        Who: who, Which: which, Votes: votes, Running: running,
      };
      return {
        out, memory: { round, phones, who, which },
        // A moment apart, as for KeyIn: in their order.
        fire: taps.map((p, k) => ({ pin: 'Pressed', t: ctx.t - (taps.length - 1 - k) / 1000, data: p.which })),
        phone: enabled ? { key, round, page, title: typeof i.Title === 'string' ? i.Title.slice(0, MAX_TITLE) : '', words: w } : null,
        ...(facts?.wrong && { problem: facts.wrong, ...(facts.quiet && { quiet: true as const }) }),
      };
    },
  },
};

/** The node as the registry would have it. Not in `registry` yet: it is shown once it has its help and its page (step P4). */
export const PHONE_NODE: NodeDef<any> = { use: PHONE, ...PHONE_PINS[PHONE]!, pins: PHONE_BY_SETTINGS[PHONE]!, ...PHONE_CODE[PHONE]! };
