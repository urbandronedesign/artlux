// Who does what to whom, written as a table, and asked for one of them. It holds for any subject: animals, machines, people in a story.
// Pure: the same table and the same question give the same lists in the same order, or a stream to partner 2 would go to somebody else.
import type { NodeDef, Value } from '@artlux/ix-contracts';

/** Said instead of slowly read at every frame. */
export const MAX_RELATIONS = 2000;
interface Row { who: string; does: string; /** The same action as the other one calls it. */ back: string; whom: string; kind: string; when: string[]; /** As it is written. */ said: string }
interface Relations { rows: Row[]; /** By key, as the table writes them, in the order in which they come. */ names: Map<string, string>; actions: Map<string, string>; wrong: string[] }

/** Large and small letters and the spaces around do not count. */
export const key = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const words = (v: Value | undefined): string[] => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]).map(x => (typeof x === 'string' || typeof x === 'number' ? String(x) : ''));
/** Undefined: nothing was asked, so all count. An empty list is an answer: none. */
const asked = (v: Value | undefined, split = false): Set<string> | undefined => (typeof v === 'string' && !v.trim() || v === null || v === undefined ? undefined : new Set(words(v).flatMap(s => (split ? s.split(/[,\n]/) : [s])).map(key).filter(Boolean)));

function read(text: string): Relations {
  const rows: Row[] = [], names = new Map<string, string>(), actions = new Map<string, string>(), wrong: string[] = [];
  const first = (m: Map<string, string>, s: string): string => { const k = key(s); if (!m.has(k)) m.set(k, s); return k; };
  const lines = text.split(/\r?\n/);
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!;
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const by = ['|', '\t', ';'].find(c => line.includes(c)), f = by === undefined ? [] : line.trim().replace(by === '|' ? /^\|\s*|\s*\|$/g : /(?!)/g, '').split(by).map(s => s.trim()), [who = '', does = '', whom = '', kind = '', when = ''] = f;
    if (key(who) === 'who' && key(whom) === 'whom' || f.length > 1 && f.every(s => /^:?-+:?$/.test(s))) continue;   // the names of the columns, and the line under them
    const bad = (why: string) => wrong.push(`line ${at + 1} ${why}`);
    if (by === undefined) { bad('has no | in it: write who | action | whom'); continue; }
    if (who && !does && !whom) { first(names, who); continue; }
    if (!who || !does || !whom) { bad(`has no ${!who ? 'who' : !does ? 'action' : 'whom'}: write who | action | whom`); continue; }
    if (f.length > 5) { bad('has more than 5 parts: who | action | whom | class | when'); continue; }
    const [a = '', b = a, ...more] = does.split('/').map(s => s.trim());
    if (!a || !b || more.length) { bad(`has an action that cannot be read, "${does.slice(0, 60)}": write one name, or two with one / between them, one for each side, such as eats / is eaten by`); continue; }
    if (rows.length === MAX_RELATIONS) { bad(`and all after it are left out: ${MAX_RELATIONS} are the most`); break; }
    rows.push({ who: first(names, who), does: first(actions, a), back: first(actions, b), whom: first(names, whom), kind, when: when.split(',').map(key).filter(Boolean), said: when });
  }
  return { rows, names, actions, wrong };
}
/** A table is read once and asked many times. A few, for a project may have more than one. */
const KEPT = new Map<string, Relations>();
function relations(text: string): Relations {
  let r = KEPT.get(text);
  if (!r) { if (KEPT.size >= 8) KEPT.delete(KEPT.keys().next().value!); KEPT.set(text, r = read(text)); }
  return r;
}

export const some = (l: string[]): string => l.slice(0, 3).join('; ') + (l.length > 3 ? `; and ${l.length - 3} more` : '');

export const RELATIONS_CODE: Record<string, Pick<NodeDef, 'update'>> = {
  'artlux/relations@1': { update: (ctx, i) => {
    const t = relations(words(i.Table).join('\n')), me = key(words(i.Who)[0] ?? ''), actions = asked(i.Action), when = asked(i.When, true), there = asked(i.There, true), only = asked(i.Only, true), stay = ctx.set['Not Now'] === 'Keep the place', side = ctx.set.Side;
    const wrong = [...t.wrong], not = (what: string, l: Iterable<string>, known: Map<string, string>) => { for (const k of l) if (!known.has(k)) wrong.push(`${what} "${k}" is not in the table`); };
    if (t.names.size) { if (me) not('Who', [me], t.names); not('Action', actions ?? [], t.actions); not('There', there ?? [], t.names); not('Only', only ?? [], t.names); }
    const isThere = (k: string) => !there || there.has(k), here = !!me && isThere(me);
    // One place for each partner, action and way: two lines that differ only in when are one relation.
    const got = new Map<string, { row: Row; other: string; way: 1 | -1; does: string; now: boolean }>(), can = new Set<string>(), could = new Set<string>();
    if (me) for (const row of t.rows) for (const way of [1, -1] as const) {
      if ((way === 1 ? row.who : row.whom) !== me || way === -1 && (row.who === me || side === 'Who does it') || way === 1 && side === 'Done to Who') continue;
      const other = way === 1 ? row.whom : row.who, does = way === 1 ? row.does : row.back, now = here && isThere(other) && (!when || !row.when.length || row.when.some(w => when.has(w)));
      if (now) can.add(does); else if (here && isThere(other)) could.add(does);
      if (actions && !actions.has(does) || !now && !stay) continue;
      const at = `${way}|${does}|${other}`, had = got.get(at);
      if (!had || now && !had.now) got.set(at, { row, other, way, does, now });
    }
    const l = [...got.values()], name = (k: string) => t.names.get(k)!;
    return {
      out: {
        Partners: l.map(p => name(p.other)), Way: l.map(p => p.way), From: l.map(p => name(p.row.who)), To: l.map(p => name(p.row.whom)), Does: l.map(p => t.actions.get(p.does)!), Class: l.map(p => p.row.kind), Now: l.map(p => +p.now), 'Only When': l.map(p => p.row.said),
        Count: l.filter(p => p.now).length, Actions: [...t.actions].filter(([k]) => can.has(k)).map(([, v]) => v), Later: [...t.actions].filter(([k]) => could.has(k) && !can.has(k)).map(([, v]) => v), Things: (only ? [...only].filter(k => t.names.has(k)) : [...t.names.keys()]).filter(isThere).map(name),
      },
      ...(wrong.length && { problem: some(wrong) }),
    };
  } },
};
