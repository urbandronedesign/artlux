// What Claude may never do, whoever the host is, and what is shown of its words. Without any import that needs Node: the window asks the same questions again before *Accept*.
import type { Id, Output, Project } from '@artlux/ix-contracts';

export const HERE = '127.0.0.1';
/** The same whatever the order of the fields. */
const print = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
/** Where the light of a projector falls. The name of an object, and if it is shown, are not that. */
const fitted = (s: Extract<Output, { kind: 'screen' }>) => print([s.mapping, s.pieces?.map(({ name: _n, hidden: _h, ...place }) => place)]);
const own = (o: Record<Id, Output>, id: Id) => (Object.hasOwn(o, id) ? o[id] : undefined);

/**
 * Where something is sent belongs to the person in the room: a wrong address reaches the lamps of somebody else. Looked at in the result, not in the edits: removed and made again under
 * the same id is a change too. Null: nothing of it is touched.
 */
export function sending(was: Project, is: Project): string | null {
  for (const [id, b] of Object.entries(is.room.outputs)) {
    const a = own(was.room.outputs, id), q = `The output "${id}"`, yours = 'Only the author changes that, in the app: tell them what you would change';
    if (a === b) continue;
    if (!a) { if (b.kind === 'strip' && b.host !== HERE) return `${q} is new: its host must be "${HERE}", so that nothing is sent anywhere yet. The author sets the address of the lamps`; continue; }
    if (a.kind !== b.kind) return `${q} is a ${a.kind}, and stays one. Make another output with another id`;
    if (a.kind === 'strip' && b.kind === 'strip') {
      const other = (['host', 'protocol', 'universe', 'channel'] as const).filter(k => a[k] !== b[k]);
      if (other.length) return `${q} would be sent somewhere else (${other.join(', ')}). ${yours}`;
      // Each light more writes three channels more, and other lamps may listen there.
      if (b.count > a.count && a.host !== HERE) return `${q} with ${b.count} lights would write channels it does not write now, which may belong to other lamps. ${yours}`;
    }
    if (a.kind === 'screen' && b.kind === 'screen' && fitted(a) !== fitted(b)) return `${q} would lose or change its "mapping" or "pieces", which were fitted to the real wall. Send it as it is. ${yours}`;
  }
  return null;
}

/** One line for a person to read: nothing invisible, nothing that turns the direction of what stands beside it. */
export function plain(s: string, max = 160): string {
  const t = s.replace(/[\s\p{Cc}\p{Zl}\p{Zp}\p{Zs}]+/gu, ' ').replace(/[\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, '').replace(/ {2,}/g, ' ').trim(), all = [...t];
  return all.length > max ? `${all.slice(0, max - 1).join('')}…` : t;
}
