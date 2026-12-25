// The way to a machine that answers, found by itself: a LlmOnLan says on the network that it is there, and the chat connects to the right one without a question.
// Its NAME is what one knows it by, never its address: that one is heard again each time. Whoever is in the network can say any name, so little is believed: farmOf looks at the
// words, the address must be of this network and the port the usual one, and the machine must give the models it has announced. Connecting sends nothing but that question.
import { createHash } from 'node:crypto';
import type { Farm } from '@artlux/ix-chat';

/** Taken without a choice when it is there. Capitals, spaces and dashes do not count, and what stands around it neither. */
export const PREFERRED = 'A6000 PRO';
export const plainName = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const sameName = (a: string, b: string) => plainName(a) === plainName(b), preferred = (name: string) => plainName(name).includes(plainName(PREFERRED));

/** Which machine it is. Another address, another name, or a password that comes or goes: that is another one, until the person says OK. */
export const markOf = (f: { url: string; name: string; locked: boolean }) => createHash('sha256').update(JSON.stringify([f.url, plainName(f.name), f.locked])).digest('hex').slice(0, 32);

export interface Link { is: 'closed' | 'looking' | /** Others are there: the person chooses one. */ 'choose' | 'on' | /** It was there, and does not answer now. */ 'away'; name: string | null }
export interface LinkOptions {
  /** Tells every farm it hears, again and again, until it is stopped. */
  listen: (heard: (f: Farm) => void) => () => void;
  /** Does it answer, and is it what it says? */
  check: (f: Farm) => Promise<boolean>;
  /** The name that the person has chosen on this PC. */
  hand: () => string | null;
  /** False: it has the name, and lacks what the one of that name had. Only a click of the person goes there. */
  trusted?: (f: Farm) => boolean;
  /** False: something else was chosen, such as Claude. Then it only listens. */
  wants: () => boolean;
  /** Nothing is said yet, so another machine takes nobody's place. */
  free: () => boolean;
  changed: () => void;
  times?: Partial<typeof TIMES>;
}
/** `grace`: so long the chosen one may be silent before the preferred one is taken. `silent`: then it is asked if it is still there. `again`: before one that did not answer is asked once more. */
const TIMES = { grace: 7000, silent: 20_000, again: 5000, tick: 1000 }, MOST = 20;

export function createLink(o: LinkOptions) {
  const t = { ...TIMES, ...o.times }, heard = new Map<string, { farm: Farm; at: number; bad: number }>(), now = () => performance.now();
  let stop: (() => void) | null = null, beat: ReturnType<typeof setInterval> | undefined, since = 0, on: { farm: Farm; away: boolean; asked: number } | null = null, busy = false, turn = 0, last = '';
  const fresh = () => [...heard.values()].filter(h => now() - h.at < t.silent * 1.5);
  const farms = (): Farm[] => fresh().map(h => h.farm).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.url < b.url ? -1 : 1));
  /** Few are kept, for anybody can send names. The silent ones make place, and then those that nobody waits for. */
  const place = (f: Farm): boolean => {
    for (const [k, h] of heard) if (heard.size >= MOST && now() - h.at >= t.silent * 1.5) heard.delete(k);
    if (heard.size < MOST) return true;
    const hand = o.hand(), rank = (n: string) => (hand !== null && sameName(n, hand) ? 2 : preferred(n) ? 1 : 0), k = [...heard].filter(([u, h]) => u !== on?.farm.url && rank(h.farm.name) < rank(f.name)).sort((a, b) => rank(a[1].farm.name) - rank(b[1].farm.name))[0]?.[0];
    return k !== undefined && heard.delete(k);
  };
  const link = (): Link => (on ? { is: on.away ? 'away' : 'on', name: on.farm.name } : !stop ? { is: 'closed', name: null } : { is: farms().length && now() - since > t.grace ? 'choose' : 'looking', name: null });
  const tell = () => { const s = JSON.stringify([link(), farms()]); if (s !== last) { last = s; o.changed(); } };
  /** Which one to go to now, if any. */
  function wanted(): Farm | null {
    if (!o.wants()) return null;
    const l = fresh().filter(h => now() - h.bad > t.again && (o.trusted?.(h.farm) ?? true)).map(h => h.farm), hand = o.hand(), of = (name: string) => l.find(f => f.url === on?.farm.url && sameName(f.name, name)) ?? l.find(f => sameName(f.name, name)), mine = hand === null ? undefined : of(hand);
    if (on && !on.away) return o.free() && mine && !sameName(on.farm.name, mine.name) ? mine : null;
    // In the middle of a talk only the same one comes back.
    if (on && !o.free()) return of(on.farm.name) ?? null;
    if (mine) return mine;
    if (hand !== null && now() - since < t.grace) return null;
    // Two of them, or one that is heard at two addresses: whichever is heard first will do, and the panel says its name.
    return l.find(f => preferred(f.name) && !f.locked) ?? (on ? of(on.farm.name) ?? null : null);
  }
  async function go(): Promise<void> {
    if (busy || !stop) return;
    const f = wanted(), silent = on && !on.away && now() - Math.max(heard.get(on.farm.url)?.at ?? 0, on.asked) > t.silent ? on : null;
    if (!f && !silent) return tell();
    busy = true;
    const mine = turn, ok = await o.check(f ?? silent!.farm).catch(() => false);
    if (mine !== turn) return;
    busy = false;
    // The person may have begun to talk to the one that is there while the other was asked.
    if (f) { if (!ok) { const h = heard.get(f.url); if (h) h.bad = now(); } else if (!on || on.away || o.free()) on = { farm: f, away: false, asked: now() }; }
    // Not heard for a while is not gone: some networks lose these calls. Not answering is.
    else if (ok) silent!.asked = now(); else silent!.away = true;
    tell();
  }
  return {
    get on(): Farm | null { return on && !on.away ? on.farm : null; }, get last(): Farm | null { return on?.farm ?? null; }, link, farms,
    open(): void {
      if (stop) return;
      since = now(); turn++; busy = false;
      stop = o.listen(f => { const h = heard.get(f.url); if (!h && !place(f)) return; /* Somebody else lives at this address now. */ if (on && !on.away && f.url === on.farm.url && markOf(f) !== markOf(on.farm)) on.away = true; if (f.healthy) heard.set(f.url, { farm: f, at: now(), bad: h?.bad ?? -1e9 }); else heard.delete(f.url); void go(); });
      beat = setInterval(() => void go(), t.tick); beat.unref?.(); tell();
    },
    /** It stays connected, and hears nobody. */
    close(): void { stop?.(); stop = null; clearInterval(beat); heard.clear(); turn++; busy = false; tell(); },
    /** Nobody is connected any more. */
    leave(): void { turn++; busy = false; on = null; since = now(); tell(); },
    /** The person has pointed at this one, and it has answered. */
    take(farm: Farm): void { turn++; busy = false; on = { farm, away: false, asked: now() }; tell(); },
    /** A wish did not get through. */
    lost(): void { if (!on || on.away) return; on.away = true; const h = heard.get(on.farm.url); if (h) h.bad = now(); tell(); },
  };
}
