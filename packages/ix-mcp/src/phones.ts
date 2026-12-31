// Made-up phones of a tried visit (plans/artlux-interactive/phone.md, step P5): acts become the `PhoneFacts` of each image, as real phones would send them.
// The counting is the room of ix-play, the one of the server. Nothing by chance and no clock: the same acts give the same end.
import { MAX_PHONE_WORDS, MAX_PHONES, PHONE, share } from '@artlux/ix-contracts';
import type { Ms, PhoneFacts, PhoneShown, PlayOut, Project, Value } from '@artlux/ix-contracts';
import { createPhoneRoom } from '@artlux/ix-play';
import type { PhoneSays } from '@artlux/ix-play';
import { graphs } from '@artlux/ix-project';
import { line, quote, some, value } from './text.ts';

/** A plain address without a real key: nothing opens it. */
export const PHONE_ADDRESS = 'http://phones.example/#try';
export const PHONE_VERBS = ['join', 'leave', 'back', 'phone', 'vote'] as const;
export type PhoneVerb = (typeof PHONE_VERBS)[number];
export const isPhoneVerb = (v: string): v is PhoneVerb => (PHONE_VERBS as readonly string[]).includes(v);
/** A Phone in a block counts too. */
export const phoneNodes = (p: Project) => graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use === PHONE).map(([node]) => ({ path, node, at: `${path}/${node}` })));

const whole = (v: unknown, from: number, to: number): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;
const FULL = `${MAX_PHONES} phones at once are the most`;
/** What is wrong with a move for phones, before anything is played. Null: nothing. */
export function wrongPhoneMove(verb: PhoneVerb, m: { join?: number; leave?: number; back?: number; phone?: number; vote?: number[]; to?: unknown; hold?: number }): string | null {
  if (m.hold !== undefined && !(m.hold >= 0 && m.hold <= 60)) return '"hold" is in seconds, from 0 to 60.';
  if (verb === 'join') return whole(m.join, 1, MAX_PHONES) ? null : `"join" is how many phones come in, as {"join": 5}: ${FULL}.`;
  if (verb === 'vote') {
    const l = m.vote, sum = Array.isArray(l) && l.length <= MAX_PHONE_WORDS && l.every(n => whole(n, 0, Infinity)) ? l.reduce((a, b) => a + b, 0) : 0;
    return sum > MAX_PHONES ? `"vote" asks for ${sum} phones: ${FULL}.` : sum ? null : '"vote" says how many phones take the first word, the second and so on, as {"vote": [12, 5]}.';
  }
  if (!whole(m[verb], 1, Infinity)) return `"${verb}" is the number of a phone: 1 is the first that joined.`;
  return verb === 'phone' && m.to === undefined ? `say what phone ${m.phone} does, as {"phone": ${m.phone}, "to": "Yes"}: a word of the page, a number for a slider, {"x": 0.5, "y": 0.5} for a pad.` : null;
}

interface Hold { until: Ms; on: PhoneShown; off: PhoneSays }
/** What an act came to. `no`: why it could not be done. `lift`: who still has a finger down, to be lifted after a moment. */
export interface PhoneAct { no?: string; said?: string; lift?: number[] }

export function createPhoneVisit() {
  let room = createPhoneRoom(), page: PhoneShown | null = null, visit: number | undefined;
  /** Who is in, and who of them is silent: it left, or its screen went dark. */
  const joined: number[] = [], silent = new Set<number>(), holds = new Map<number, Hold>();
  /** `Count` of this image. */
  let count = 0;
  const live = () => joined.filter(id => !silent.has(id));
  const same = (a: PhoneShown, b: PhoneShown | null) => !!b && a.key === b.key && a.round === b.round;
  /** The finger goes up, where the same page is still shown. A silent one says nothing: it is let go by itself. */
  const lift = (id: number, t: Ms): boolean => {
    const h = holds.get(id);
    if (!h) return false;
    holds.delete(id);
    if (!silent.has(id) && same(h.on, page)) room.says(id, h.on, h.off, t);
    return true;
  };
  const words = () => page!.words.map(w => quote(w, 60)).join(', ');
  /** "Yes", 1 for the first one, or nothing. */
  const which = (to: unknown): number => {
    const flat = (s: string) => s.trim().toLowerCase(), said = typeof to === 'string' || typeof to === 'number' ? String(to) : '';
    const exact = page!.words.indexOf(said), near = exact < 0 ? page!.words.findIndex(w => flat(w) === flat(said)) : exact, n = /^\d+$/.test(flat(said)) ? Number(said) : 0;
    return near >= 0 ? near : whole(n, 1, page!.words.length) ? n - 1 : -1;
  };
  /** One phone does one thing on the page that is shown. A text: why it cannot. `at`: the place of the word, where it is known: the words may be numbers too. */
  const does = (id: number, to: unknown, hold: number | undefined, t: Ms, at = -1): { no: string } | { said: string; lift: boolean } => {
    const on = page!, until = hold ? t + hold * 1000 : Infinity;
    if (on.page === 'Slider') {
      const s = share(typeof to === 'string' && to.trim() ? Number(to) : to);
      if (s === undefined || Number(to) !== s) return { no: `the page is a Slider: "to" is a number from 0 to 1, as {"phone": ${id}, "to": 0.8}.` };
      room.says(id, on, { slider: s }, t);
      return { said: `moves the slider to ${value(s)}`, lift: false };
    }
    if (on.page === 'Pad') {
      const at = typeof to === 'object' && to !== null ? to as { x?: unknown; y?: unknown } : {}, x = share(at.x), y = share(at.y);
      if (x === undefined || y === undefined || x !== at.x || y !== at.y) return { no: `the page is a Pad: "to" is a place with x and y from 0 to 1, as {"phone": ${id}, "to": {"x": 0.2, "y": 0.9}}. 0, 0 is the top left.` };
      room.says(id, on, { pad: { x, y, down: true } }, t);
      holds.set(id, { until, on, off: { pad: { x, y, down: false } } });
      return { said: `puts a finger on the field at ${value(x)}, ${value(y)}${hold ? ` and stays ${hold} s` : ''}`, lift: !hold };
    }
    const k = at >= 0 ? at : which(to);
    if (k < 0) return { no: on.words.length ? `the page has no ${quote(String(to), 60)}. Its words are ${words()} (or their number, 1 is the first).` : 'the page has no words: give the Phone its "Words".' };
    if (on.page === 'Choices') { room.says(id, on, { choice: k, press: k }, t); return { said: `chooses ${quote(on.words[k], 60)}`, lift: false }; }
    room.says(id, on, { held: k, press: k }, t);
    holds.set(id, { until, on, off: { held: undefined } });
    return { said: `${hold ? 'holds' : 'taps'} ${quote(on.words[k], 60)}${hold ? ` for ${hold} s` : ''}`, lift: !hold };
  };
  const NONE = 'no page is shown: the phones read "Look at the wall", and nothing they do counts. Is a Phone running and Enabled?';
  const unknown = (id: number) => `no phone ${id} has joined. First {"join": ${Math.min(id, MAX_PHONES)}}.`;
  const nowShown = () => (page ? `${page.page}${page.title ? ` ${quote(page.title, 100)}` : ''}: ${page.page === 'Pad' ? 'a field' : page.words.length ? words() : 'no words'}` : '"Look at the wall"');
  let changes = 0;

  return {
    /** For each image. `lifted`: whose hold is over. */
    facts(t: Ms, at?: number): { phones: PhoneFacts; lifted: number[]; began?: true } {
      // The code ends with the visit: the phones of the old one are gone, and the numbers begin at 1.
      const anew = visit !== undefined && at !== undefined && visit !== at, began = anew && joined.length > 0;
      if (anew) { room = createPhoneRoom(); page = null; joined.length = 0; silent.clear(); holds.clear(); }
      visit = at ?? visit;
      const lifted = [...holds].filter(([, h]) => t >= h.until).map(([id]) => id);
      for (const id of lifted) lift(id, t);
      for (const id of live()) room.heard(id, t);
      const facts = room.facts(t);
      count = facts.here.length;
      return { phones: { running: true, address: PHONE_ADDRESS, ...facts }, lifted, ...(began && { began: true as const }) };
    },
    /** The page of the last picture. A line when the phones see another one, else null. */
    shows(now: PhoneShown | null): string | null {
      if (JSON.stringify(now) === JSON.stringify(page)) return null;
      const reset = !!now && !!page && now.key === page.key && now.round !== page.round;
      page = now;
      // A title that counts down would fill the answer.
      return ++changes > 12 ? changes === 13 ? 'the phones: their page goes on changing' : null : `the phones ${reset ? 'lose their votes, and see' : 'see'} ${nowShown()}`;
    },
    lift,
    join(n: number, t: Ms): PhoneAct {
      const got: number[] = [];
      for (let i = 0; i < n; i++) { const id = room.join(t); if (id === null) break; joined.push(id); got.push(id); }
      return got.length < n ? { no: `${FULL}: ${got.length} of ${n} came in, the others read "It is full".` } : { said: n === 1 ? `phone ${got[0]} joins` : `${n} phones join: ${got[0]} to ${got.at(-1)}` };
    },
    /** It says no more: a screen that went dark, or a tab that was closed. */
    leave(id: number): PhoneAct {
      if (!joined.includes(id)) return { no: unknown(id) };
      if (silent.has(id)) return { no: `phone ${id} is silent already.` };
      silent.add(id); holds.delete(id);
      return { said: `phone ${id} goes silent: after 5 s what it holds is let go, after 60 s it leaves Count. Its vote stays` };
    },
    back(id: number, t: Ms): PhoneAct {
      if (!joined.includes(id)) return { no: unknown(id) };
      if (!silent.has(id)) return { no: `phone ${id} is not silent: {"leave": ${id}} comes first.` };
      if (!room.heard(id, t)) return { no: `${FULL}: phone ${id} cannot come back now.` };
      silent.delete(id);
      return { said: `phone ${id} is back, with its number` };
    },
    one(id: number, to: unknown, hold: number | undefined, t: Ms): PhoneAct {
      if (!joined.includes(id)) return { no: unknown(id) };
      if (silent.has(id)) return { no: `phone ${id} is silent: first {"back": ${id}}.` };
      if (!page) return { no: NONE };
      // "to": false lifts the finger.
      if (to === false) return { said: lift(id, t) ? `phone ${id} lets go` : `phone ${id} holds nothing` };
      const r = does(id, to, hold, t);
      return 'no' in r ? r : { said: `phone ${id} ${r.said}`, ...(r.lift && { lift: [id] }) };
    },
    /** Many at once: the first so many take the first word, the next the second. Who is missing joins. */
    vote(counts: number[], hold: number | undefined, t: Ms): PhoneAct {
      if (!page) return { no: NONE };
      if (page.page !== 'Buttons' && page.page !== 'Choices') return { no: `"vote" is for Buttons and Choices; this page is a ${page.page}.` };
      if (counts.slice(page.words.length).some(n => n > 0)) return { no: `the page has ${page.words.length ? `${page.words.length} words, ${words()}` : 'no words'}: "vote" gives one number for each, in this order.` };
      const sum = counts.reduce((a, b) => a + b, 0), missing = sum - live().length;
      let came: string | undefined;
      if (missing > 0) { const r = this.join(missing, t); if (r.no) return r; came = r.said; }
      const voters = live(), lifts: number[] = [];
      let i = 0;
      for (const [k, n] of counts.entries()) for (let j = 0; j < n; j++) { const id = voters[i++]!; holds.delete(id); const r = does(id, null, hold, t, k); if ('lift' in r && r.lift) lifts.push(id); }
      return { said: `${came ? `${came}; ` : ''}${sum} phones vote at once: ${counts.flatMap((n, k) => (page!.words[k] === undefined ? [] : [`${n} for ${quote(page!.words[k], 60)}`])).join(', ')}${hold ? `, and hold ${hold} s` : ''}`, ...(lifts.length && { lift: lifts }) };
    },
    /** What a person wants to know, in a line or two. */
    told(out: PlayOut): string {
      const gone = joined.filter(id => silent.has(id)), values = (page && out.values[page.key]) || {};
      const quiet = gone.length ? ` (silent: phone ${some(gone.map(String), 8)})` : '';
      if (!page) return `phones: Count ${count}${quiet} · they read "Look at the wall"`;
      const list = <T>(v: Value | undefined) => (Array.isArray(v) ? v as T[] : []), votes = list<number>(values.Votes), ids = list<number>(values.Ids), each = list<number>(values.Value);
      let more = '';
      if (page.page === 'Buttons' || page.page === 'Choices') more = ` · Votes ${page.words.map((w, k) => `${quote(w, 60)} ${votes[k] ?? 0}`).join(', ') || 'none'}`;
      else if (page.page === 'Slider' && ids.length) more = ids.length <= 6 ? ` · slider: ${ids.map((id, i) => `phone ${id} ${value(each[i]!)}`).join(', ')}` : ` · slider from ${value(Math.min(...each))} to ${value(Math.max(...each))}, ${value(each.reduce((a, b) => a + b, 0) / each.length)} on average`;
      else if (ids.length) { const at = list<{ x: number; y: number }>(values.Points); more = ` · points: ${some(ids.map((id, i) => `phone ${id} at ${Math.round(at[i]?.x ?? 0)}, ${Math.round(at[i]?.y ?? 0)}`), 6)}; fingers down: ${each.filter(v => v === 1).length}`; }
      return line(`phones: Count ${count}${quiet} · they see ${nowShown()}${more}`, 800);
    },
  };
}
