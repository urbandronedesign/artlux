// What can be added here, found by name, by kind, or by a plain word: "smooth" finds Damper. Pure.
import { SHELVES } from '@artlux/ix-contracts';
import type { PinKind, Project } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { about, bracket, category, kindName, namesFile, splitUse } from './model.ts';
import type { Library } from './model.ts';

/** What becomes a node. */
export type Thing = { use: string } | { make: 'block' | 'puck' };
export type What = Thing | { make: 'channel' };
export interface Found { key: string; what: What; name: string; /** The word behind the name, where two have the same name. */ bracket: string; category: string; shelf: string; about: string; /** It exists but cannot stand here: why. */ not?: string }
/** The end of a wire that waits for a node: only what can take it is offered. */
export interface Waiting { side: 'in' | 'out'; kind: PinKind }

export const simple = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** 0: no. Higher is better: the name itself before a tag, a tag before the sentence. */
export function score(word: string, name: string, cat: string, tags: string[], text: string, use: string): number {
  const n = simple(name);
  if (n === word) return 100;
  if (n.startsWith(word)) return 80;
  // What is written * is still called multiply: before a filter that can also do that.
  if (use === `artlux/${word}@1`) return 75;
  if (tags.some(t => simple(t) === word)) return 70;
  if (n.includes(word)) return 60;
  if (tags.some(t => simple(t).split(' ').some(x => x.startsWith(word)))) return 50;
  if (simple(cat).split(' ').some(x => x.startsWith(word))) return 40;
  return simple(text).split(/[^\p{L}\p{N}]+/u).some(x => x.startsWith(word)) ? 20 : 0;
}

type Entry = Found & { tags: string[] };
const SHELF = new Map(SHELVES.flatMap(s => s.groups.flatMap(g => g.uses.map(u => [u, s.name] as const))));
/** For a node that has no shelf yet: it must be found all the same. */
const MORE = 'More';
/** Patches that came inside a block of the Library and are used nowhere else. Six blocks bring seventy: they would hide what the author made. Inside the block that has them they are there. */
export function innerOf(p: Project, path: string): Set<string> {
  const by = new Map<string, Set<string>>();
  for (const { path: at, graph } of graphs(p)) for (const n of Object.values(graph.nodes)) if (n.use.startsWith('block:')) { const id = n.use.slice(6); by.set(id, (by.get(id) ?? new Set()).add(at)); }
  const out = new Set<string>(), brought = (at: string) => { const [kind, id] = splitUse(at), part = kind === 'block' ? p.blocks[id] : kind === 'puck' ? p.pucks[id] : undefined; return !!part?.from || (kind === 'block' && out.has(id)); };
  // From the outside in, until nothing is added.
  for (let n = -1; n !== out.size;) { n = out.size; for (const [id, users] of by) if (!p.blocks[id]?.from && [...users].every(brought)) out.add(id); }
  for (const [id, users] of by) if (users.has(path)) out.delete(id);
  return out;
}
/** All there is, and why some of it cannot stand here. Not in an order. */
function everything(p: Project, path: string, lib: Library): Entry[] {
  const root = path === 'root', puck = splitUse(path)[0] === 'puck', list: Entry[] = [];
  const named = (use: string, tags: string[], more: Partial<Found> = {}) => list.push({ key: use, what: { use }, name: kindName(use, lib), bracket: bracket(use, lib), category: category(use, lib), about: about(use, lib), tags, shelf: SHELF.get(use) ?? MORE, ...more });
  named('automata', ['states', 'state machine', 'logic', 'when', 'if']);
  const blocks = puck ? { not: 'it stands in the project or in a block' } : {}, pucks = root ? {} : { not: 'it stands in the project' };
  list.push({ key: 'new block', what: { make: 'block' }, name: 'New block', bracket: '', category: 'Blocks', shelf: 'Blocks', about: 'An empty block. Double-click it, and put nodes in its patch.', tags: ['block', 'patch', 'group', 'scene'], ...blocks });
  const inner = innerOf(p, path);
  if (!puck) for (const id of Object.keys(p.blocks).sort()) if (`block:${id}` !== path && !inner.has(id)) named(`block:${id}`, ['block', 'again', 'copy'], { name: p.blocks[id]!.name, shelf: 'Blocks', about: 'This block once more, with other content.' });
  list.push({ key: 'new puck', what: { make: 'puck' }, name: 'New puck UI', bracket: '', category: 'Controls', shelf: 'Controls', about: 'What is drawn around a puck.', tags: ['puck', 'object', 'menu', 'page'], ...pucks });
  if (root) for (const id of Object.keys(p.pucks).sort()) named(`puck:${id}`, ['puck', 'object'], { name: p.pucks[id]!.name, shelf: 'Controls' });
  list.push({ key: 'new channel', what: { make: 'channel' }, name: 'New channel', bracket: '', category: 'Channels', shelf: 'Channels', about: 'A value with a name, that anything can read. It opens in the list of channels.', tags: ['channel', 'variable', 'value', 'send', 'receive'] });
  for (const use of Object.keys(lib).sort()) {
    // A block gets its files from outside, so it can be used again with others.
    const l = lib[use]!, not = l.place === 'root' && !root ? 'it stands in the project' : l.place === 'puck' && !puck ? 'it stands in a puck UI' : !root && !l.place && namesFile(use, lib) ? 'content stays outside: give the block an input' : undefined;
    named(use, l.tags, not === undefined ? {} : { not });
  }
  return list;
}

const NONE: Project = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } };
/** What the browser says of a thing by the key of its help: `block` is its *New block*. */
export const saysOf = (key: string, lib: Library): string => everything(NONE, 'root', lib).find(f => f.key === key || f.key === `new ${key}`)?.about ?? '';

export interface ShelfView { name: string; about: string; groups: { name?: string; items: Found[] }[]; /** Nothing of it can stand here, and all for the same reason. */ not?: string }
/** Everything by shelf, in the one order. With `accepts` only what fits. `recent`: keys, for a shelf of its own on top. */
export function shelves(p: Project, path: string, lib: Library, recent: readonly string[] = [], accepts?: (what: What) => boolean, kind?: PinKind): ShelfView[] {
  const all = new Map(everything(p, path, lib).filter(f => !accepts || (!f.not && accepts(f.what))).map(({ tags: _t, ...f }) => [f.key, f as Found])), of = (keys: readonly string[]) => keys.flatMap(k => all.get(k) ?? []);
  const own = (kind: string) => [...all.keys()].filter(k => k.startsWith(kind)), placed = (s: string, uses: readonly string[]) => (s === 'Blocks' ? [...uses, ...own('block:')] : s === 'Controls' ? uses.flatMap(u => (u === 'new puck' ? [u, ...own('puck:')] : [u])) : uses);
  const best = of(firstOf(kind)).filter(f => !f.not);
  return [{ name: BEST, about: '', groups: [{ items: best.length > 1 ? best : [] }] }, { name: LAST, about: '', groups: [{ items: of(recent).filter(f => !f.not) }] }, ...SHELVES.map(s => ({ name: s.name, about: s.about, groups: s.groups.map(g => ({ ...(g.name !== undefined && { name: g.name }), items: of(placed(s.name, g.uses)).sort((a, b) => Number(!!a.not) - Number(!!b.not)) })) })), { name: MORE, about: '', groups: [{ items: [...all.values()].filter(f => f.shelf === MORE) }] }]
    .map((s): ShelfView => { const groups = s.groups.filter(g => g.items.length), items = groups.flatMap(g => g.items), not = items[0]?.not; return { ...s, groups, ...(not !== undefined && items.every(f => f.not === not) && { not }) }; }).filter(s => s.groups.length);
}
export const LAST = 'Last used', BEST = 'Fits best';
/** What a wire that waits mostly goes to: a thing in 3D is to be seen, moved with others, or touched. */
const FIRST: Partial<Record<PinKind, string[]>> = { content: ['timeline'], entity: ['renderer-3d', 'group-3d', 'touch-3d'], layer: ['renderer-2d', 'group-2d', 'touch-2d'], camera: ['renderer-3d'], effects: ['renderer-3d'], paint: ['rectangle', 'circle', 'text-2d'], material: ['box', 'sphere', 'plane'] };
const firstOf = (kind: PinKind | undefined): string[] => (kind && FIRST[kind] || []).map(n => `artlux/${n}@1`);
/** Its shelf is open then. */
export const leads = (kind: PinKind | undefined): boolean => !!kind && kind in FIRST;

/** `kind`: what the waiting wire carries. A film is mostly for a Timeline. */
export function findNodes(p: Project, path: string, lib: Library, text: string, accepts?: (what: What) => boolean, kind?: PinKind): Found[] {
  const first = firstOf(kind), list = everything(p, path, lib).filter(f => !accepts || f.key !== 'new channel'), words = simple(text).split(/\s+/).filter(Boolean);
  return list.filter(f => !accepts || (!f.not && accepts(f.what)))
    // What cannot stand here is only shown to someone who asks for it by name: otherwise they would think it does not exist.
    .filter(f => !f.not || words.length)
    // A new one before those that are there. A film before what plays films.
    .map((f, i) => ({ f, i, more: 'make' in f.what ? 31 : first.includes(f.key) ? 1 - first.indexOf(f.key) / 10 : f.key === 'artlux/video-file@1' ? 12 : 0, s: words.length ? words.map(w => score(w, f.name, `${f.shelf} ${f.category}`, f.tags, f.about, f.key)) : [1] }))
    .filter(x => x.s.every(Boolean) && (!x.f.not || x.s.some(s => s >= 50)))
    .sort((a, b) => Number(!!a.f.not) - Number(!!b.f.not) || (words.length ? b.s.reduce((x, y) => x + y, b.more) - a.s.reduce((x, y) => x + y, a.more) : (b.more <= 1 ? b.more : 0) - (a.more <= 1 ? a.more : 0)) || a.i - b.i)
    .map(({ f: { tags: _t, ...f } }) => f);
}
