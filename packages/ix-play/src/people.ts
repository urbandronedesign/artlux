// The numbers that people have in a visit: 1, 2, 3 and so on, by who came first, never used twice in it, and the same for each node and each page that asks.
import { MOST_PEOPLE } from '@artlux/ix-contracts';
import type { Ms, NumberedPeople, PeopleFacts } from '@artlux/ix-contracts';

/** `next`: the number that nobody has had yet. `seen`: by area and by the id of whoever tells it. */
export interface Numbers { readonly visit: number; readonly next: number; readonly seen: ReadonlyMap<string, { n: number; since: Ms }> }
/** After a restart nobody is known any more, but no number may come twice. */
export const startNumbers = (visit = -1, next = 1): Numbers => ({ visit, next, seen: new Map() });

export function numbered(was: Numbers, visit: number, facts: PeopleFacts | undefined, t: Ms): { numbers: Numbers; people?: NumberedPeople } {
  const old = was.visit === visit ? was : startNumbers(visit);
  if (!facts) return { numbers: old.seen.size ? { ...old, seen: new Map() } : old };
  const seen = new Map<string, { n: number; since: Ms }>(), people: Record<string, NumberedPeople[string]> = {}; let { next } = old;
  for (const [area, a] of Object.entries(facts)) {
    const l = a.heard ? a.people.slice(0, MOST_PEOPLE).map(p => { const key = `${area}/${p.id}`, is = seen.get(key) ?? old.seen.get(key) ?? { n: next++, since: t }; seen.set(key, is); return { ...p, id: is.n, since: is.since }; }) : [];
    people[area] = { ...a, people: l.sort((x, y) => x.id - y.id) };
  }
  return { numbers: { visit, next, seen }, people };
}
