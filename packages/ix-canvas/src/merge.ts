// Some edits replace a whole thing: an output, a channel, the lines of a state. Between the moment one was made and the moment it arrives,
// somebody else may have changed another part of the same thing. Here only what the hand changed goes on. Pure.
import type { Edit, Project } from '@artlux/ix-contracts';
import { graphAt, machineAt, own } from './model.ts';

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => !!v && typeof v === 'object' && !Array.isArray(v);
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b) || (a ?? null) === (b ?? null)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return isBag(a) && isBag(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => same(own(a, k), own(b, k)));
}
/** What a thing is one of: a time or a word, all or any. Two of them never mix. */
const KINDS = ['word', 'after', 'block', 'states', 'all', 'any', 'add', 'to'], kindOf = (v: Bag) => KINDS.find(k => own(v, k) !== undefined);

/** `mine` was made from `base`; what stands there now is `now`. */
export function merged(base: unknown, mine: unknown, now: unknown): unknown {
  if (same(base, now) || same(mine, now)) return mine;
  if (same(base, mine)) return now;
  if (Array.isArray(base) && Array.isArray(mine) && Array.isArray(now)) return list(base, mine, now);
  if (!isBag(base) || !isBag(mine) || !isBag(now)) return mine;
  if (kindOf(base) !== kindOf(mine)) return mine;
  if (kindOf(base) !== kindOf(now)) return now;
  const out: Bag = {};
  for (const k of new Set([...Object.keys(now), ...Object.keys(mine)])) { const v = merged(own(base, k), own(mine, k), own(now, k)); if (v !== undefined) out[k] = v; }
  return out;
}
function list(base: unknown[], mine: unknown[], now: unknown[]): unknown[] {
  const out = [...now], find = (x: unknown) => out.findIndex(y => same(x, y));
  if (mine.length === base.length) {
    // Lines were changed. One that is gone now stays gone.
    mine.forEach((m, i) => { if (same(m, base[i])) return; const at = find(base[i]); if (at >= 0) out[at] = m; else if (now.length === base.length) out[i] = merged(base[i], m, now[i]); });
    return out;
  }
  for (const b of base) if (!mine.some(m => same(m, b))) { const at = find(b); if (at >= 0) out.splice(at, 1); }
  return [...out, ...mine.filter(m => !base.some(b => same(m, b)))];
}

/** The same edits on the project as it is now. What was removed meanwhile stays removed. */
export function rebased(from: Project, edits: Edit[], now: Project): Edit[] {
  if (from === now) return edits;
  /** `at` finds the thing that is replaced whole. */
  const fresh = <T,>(at: (p: Project) => T | undefined, mine: T): T | undefined => { const was = at(from), is = at(now); return was === undefined ? (is === undefined ? mine : (merged(undefined, mine, is) as T)) : is === undefined ? undefined : (merged(was, mine, is) as T); };
  const fields = <T extends object>(at: (p: Project) => object | undefined, change: T): T => {
    const was = at(from), is = at(now);
    return was && is ? (Object.fromEntries(Object.entries(change).map(([k, v]) => [k, merged(own(was as Bag, k), v, own(is as Bag, k)) ?? null])) as T) : change;
  };
  return edits.flatMap((e): Edit[] => {
    switch (e.do) {
      case 'setOutput': { const output = fresh(p => own(p.room.outputs, e.id), e.output); return output ? [{ ...e, output }] : []; }
      case 'setObject': { const object = fresh(p => own(p.room.objects ?? {}, e.id), e.object); return object ? [{ ...e, object }] : []; }
      case 'setDevice': { const device = fresh(p => own(p.room.devices ?? {}, e.id), e.device); return device ? [{ ...e, device }] : []; }
      case 'setArea': { const area = fresh(p => own(p.room.areas ?? {}, e.id), e.area); return area ? [{ ...e, area }] : []; }
      case 'setChannel': { const channel = fresh(p => own(p.channels, e.id), e.channel); return channel ? [{ ...e, channel }] : []; }
      case 'setSetting': return [{ ...e, value: merged(own(own(graphAt(from, e.graph)?.nodes, e.id)?.set, e.name), e.value, own(own(graphAt(now, e.graph)?.nodes, e.id)?.set, e.name)) as typeof e.value }];
      case 'changeState': return [{ ...e, change: fields(p => own(machineAt(p, e.machine)?.states, e.id), e.change) }];
      case 'changeArrow': return [{ ...e, change: fields(p => machineAt(p, e.machine)?.arrows.find(a => a.id === e.id), e.change) }];
      case 'setPins': { const { do: d, as, id, ...pins } = e; return [{ do: d, as, id, ...fields(p => own(e.as === 'block' ? p.blocks : p.pucks, e.id), pins) }]; }
      default: return [e];
    }
  });
}
