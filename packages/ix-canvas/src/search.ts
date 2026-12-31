// What can be added here, found by name, by kind, or by a plain word: "smooth" finds Damper. Pure.
import { answer, begunInFrench, exact, inEnglish, knows, LIBRARY, libraryPins, moreWords, REGION_NAMES, REGION_SAYS, PLACES, scoreWord, SHELVES, WHOLE, wordsOf } from '@artlux/ix-contracts';
import type { PinKind, Project } from '@artlux/ix-contracts';
import { frameAround, graphs, notInRegion } from '@artlux/ix-project';
import { about, bracket, category, kindName, namesFile, splitUse } from './model.ts';
import type { Library } from './model.ts';

/** What becomes a node. */
export type Thing = { use: string } | { make: 'block' | 'puck' | 'each' | 'repeat' };
export type What = Thing | { make: 'channel' };
export interface Found { key: string; what: What; name: string; /** The word behind the name, where two have the same name. */ bracket: string; category: string; shelf: string; about: string; /** It exists but cannot stand here: why. */ not?: string }
/** The end of a wire that waits for a node: only what can take it is offered. */
export interface Waiting { side: 'in' | 'out'; kind: PinKind }

type Entry = Found & { tags: string[] };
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
  const root = path === 'root', puck = splitUse(path)[0] === 'puck', list: Entry[] = [], frame = frameAround(p, path);
  /** Why it cannot run many times: the part of the sentence behind the name. */
  const many = (use: string, name: string): Partial<Found> => { const no = frame && notInRegion(p, { use, at: [0, 0] }, name, frame, libraryPins); return no ? { not: `it does not run in ${REGION_NAMES[frame.region!.kind]}${no.slice(no.indexOf(REGION_NAMES[frame.region!.kind]) + REGION_NAMES[frame.region!.kind].length)}` } : {}; };
  const named = (use: string, tags: string[], more: Partial<Found> = {}) => list.push({ key: use, what: { use }, name: kindName(use, lib), bracket: bracket(use, lib), category: category(use, lib), about: about(use, lib), tags, shelf: PLACES.get(use)?.shelf ?? MORE, ...more });
  named('automata', ['states', 'state machine', 'logic', 'when', 'if', ...moreWords('automata')], many('automata', 'Automata'));
  const blocks = puck ? { not: 'it stands in the project or in a block' } : {}, pucks = root ? {} : { not: 'it stands in the project' };
  list.push({ key: 'new block', what: { make: 'block' }, name: 'New block', bracket: '', category: 'Blocks', shelf: 'Patch', about: 'An empty block. Double-click it, and put nodes in its patch.', tags: ['block', 'patch', 'group', 'scene'], ...blocks });
  for (const make of ['each', 'repeat'] as const) list.push({ key: `new ${REGION_NAMES[make].toLowerCase()}`, what: { make }, name: REGION_NAMES[make], bracket: '', category: 'Lists', shelf: 'Numbers', about: `${REGION_SAYS[make]}. With several nodes chosen it goes around them.`, tags: ['region', ...moreWords(`new ${REGION_NAMES[make].toLowerCase()}`)], ...blocks });
  const inner = innerOf(p, path);
  if (!puck) for (const id of Object.keys(p.blocks).sort()) if (`block:${id}` !== path && !inner.has(id) && !p.blocks[id]!.region) named(`block:${id}`, ['block', 'again', 'copy'], { name: p.blocks[id]!.name, shelf: 'Patch', about: 'This block once more, with other content.', ...many(`block:${id}`, p.blocks[id]!.name) });
  list.push({ key: 'new puck', what: { make: 'puck' }, name: 'New puck UI', bracket: '', category: 'Controls', shelf: 'Patch', about: 'What is drawn around a puck.', tags: ['puck', 'object', 'menu', 'page'], ...pucks });
  if (root) for (const id of Object.keys(p.pucks).sort()) named(`puck:${id}`, ['puck', 'object'], { name: p.pucks[id]!.name, shelf: 'Patch' });
  list.push({ key: 'new channel', what: { make: 'channel' }, name: 'New channel', bracket: '', category: 'Channels', shelf: 'Patch', about: 'A value with a name, that anything can read. It opens in the list of channels.', tags: ['channel', 'variable', 'value', 'send', 'receive', ...moreWords('new channel')] });
  for (const use of Object.keys(lib).sort()) {
    // A block gets its files from outside, so it can be used again with others.
    const l = lib[use]!, not = l.place === 'root' && !root ? 'it stands in the project' : l.place === 'puck' && !puck ? 'it stands in a puck UI' : !root && !l.place && namesFile(use, lib) ? 'content stays outside: give the block an input' : undefined;
    named(use, l.tags, not === undefined ? many(use, l.name) : { not });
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
  const own = (kind: string) => [...all.keys()].filter(k => k.startsWith(kind)), /* What the project has stands behind the thing that makes one. */ placed = (uses: readonly string[]) => uses.flatMap(u => (u === 'new block' ? [u, ...own('block:')] : u === 'new puck' ? [u, ...own('puck:')] : [u]));
  const best = of(firstOf(kind)).filter(f => !f.not);
  return [{ name: BEST, about: '', groups: [{ items: best.length > 1 ? best : [] }] }, { name: LAST, about: '', groups: [{ items: of(recent).filter(f => !f.not) }] }, ...SHELVES.map(s => ({ name: s.name, about: s.about, groups: s.groups.map(g => ({ ...(g.name !== undefined && { name: g.name }), items: of(placed(g.uses)).sort((a, b) => Number(!!a.not) - Number(!!b.not)) })) })), { name: MORE, about: '', groups: [{ items: [...all.values()].filter(f => f.shelf === MORE) }] }]
    .map((s): ShelfView => { const groups = s.groups.filter(g => g.items.length), items = groups.flatMap(g => g.items), not = items[0]?.not; return { ...s, groups, ...(not !== undefined && items.every(f => f.not === not) && { not }) }; }).filter(s => s.groups.length);
}
export const LAST = 'Last used', BEST = 'Fits best';
/** A category as one list: what `keep` lets through, and the name of a group on the first of it. No names where only one group has something. */
export function headed(groups: ShelfView['groups'], keep: (f: Found) => boolean): { f: Found; head?: string }[] {
  const kept = groups.map(g => ({ name: g.name, items: g.items.filter(keep) })).filter(g => g.items.length);
  return kept.flatMap(g => g.items.map((f, i) => ({ f, ...(i === 0 && kept.length > 1 && g.name !== undefined && { head: g.name }) })));
}
/** From group to group by the keys. `groups`: how many in each can be chosen; `at`: the chosen one, counted through all of them, or -1. Gives the group and
 *  the first of it, and stays at the ends. Null: there is none. */
export function jump(groups: readonly number[], at: number, by: 1 | -1): { group: number; at: number } | null {
  const l = groups.reduce<{ group: number; at: number; to: number }[]>((l, n, group) => { const from = l.at(-1)?.to ?? 0; return n ? [...l, { group, at: from, to: from + n }] : l; }, []);
  const here = l.findIndex(g => at >= g.at && at < g.to), g = l[here < 0 ? 0 : Math.min(l.length - 1, Math.max(0, here + by))];
  return g ? { group: g.group, at: g.at } : null;
}
/** What a wire that waits mostly goes to: a thing in 3D is to be seen, moved with others, or touched. */
const FIRST: Partial<Record<PinKind, string[]>> = { content: ['timeline'], entity: ['renderer-3d', 'group-3d', 'touch-3d', 'copy-to-points', 'scatter'], points: ['copy-to-points', 'move-points', 'box', 'sphere'], layer: ['renderer-2d', 'group-2d', 'touch-2d'], camera: ['renderer-3d'], effects: ['renderer-3d'], paint: ['rectangle', 'circle', 'text-2d'], material: ['box', 'sphere', 'plane'] };
const firstOf = (kind: PinKind | undefined): string[] => (kind && FIRST[kind] || []).map(n => `artlux/${n}@1`);
/** Its shelf is open then. */
export const leads = (kind: PinKind | undefined): boolean => !!kind && kind in FIRST;

const KNOWN = new WeakMap<Library, (w: string) => boolean>();
const knownIn = (lib: Library) => { let k = KNOWN.get(lib); if (!k) KNOWN.set(lib, k = knows(Object.values(lib))); return k; };
/** What to say when `findNodes` finds nothing. */
export const nothing = (text: string, lib: Library = LIBRARY): string => answer(text) ?? answer(inEnglish(text, knownIn(lib)).text) ?? 'Nothing by that name. Try a plain word: slow, light, touch.';

/** `kind`: what the waiting wire carries. A film is mostly for a Timeline. */
export function findNodes(p: Project, path: string, lib: Library, text: string, accepts?: (what: What) => boolean, kind?: PinKind): Found[] {
  const find = (t: string) => findWords(p, path, lib, t, accepts, kind), as = inEnglish(text, knownIn(lib)), first = find(text);
  // In French, too. A block that the author named so comes first; and while they still type, what the word may become.
  const more = as.read.length ? find(as.text) : first.length || answer(text) !== null ? [] : begunInFrench(text).flatMap(find);
  if (!more.length) return first;
  // A whole French word is meant as one. What may still become an English word keeps its first places: "form" on the way to FormatNumber.
  const own = as.read.length && as.sure ? first.filter(f => /^(block|puck):/.test(f.key)) : first, has = new Set<string>();
  return [...own, ...more].filter(f => !has.has(f.key) && has.add(f.key));
}
/** A block or a puck UI of the project is found by the words of the thing that makes one. */
const wordsKey = (key: string): string => (key.startsWith('block:') ? 'new block' : key.startsWith('puck:') ? 'new puck' : key);
function findWords(p: Project, path: string, lib: Library, text: string, accepts?: (what: What) => boolean, kind?: PinKind): Found[] {
  const first = firstOf(kind), list = everything(p, path, lib).filter(f => !accepts || f.key !== 'new channel'), words = wordsOf(text);
  const seen = (f: Entry) => ({ key: f.key, name: f.name, /* Not *Numbers* for a frame: what one makes comes first, and would do so for every word about a number. */ where: `${'make' in f.what && (f.what.make === 'each' || f.what.make === 'repeat') ? '' : f.shelf} ${PLACES.get(wordsKey(f.key))?.words ?? ''} ${f.category}`, tags: f.tags, about: f.about });
  const least = words.length && answer(text) !== null ? WHOLE : 1;
  return list.filter(f => !accepts || (!f.not && accepts(f.what)))
    // What cannot stand here is only shown to someone who asks for it by name: otherwise they would think it does not exist.
    .filter(f => !f.not || words.length)
    // A new one before those that are there. A film before what plays films.
    .map((f, i) => ({ f, i, more: 'make' in f.what ? 31 : first.includes(f.key) ? 1 - first.indexOf(f.key) / 10 : f.key === 'artlux/video-file@1' ? 12 : 0, s: !words.length ? [1] : words.map(w => Math.max(scoreWord(w, seen(f)), exact(text, seen(f)))) }))
    // For what nobody has built there is an answer (`nothing`), and not the node whose text happens to begin like it.
    .filter(x => x.s.every(s => s >= least) && (!x.f.not || x.s.some(s => s >= 50)))
    .sort((a, b) => Number(!!a.f.not) - Number(!!b.f.not) || (words.length ? b.s.reduce((x, y) => x + y, b.more) - a.s.reduce((x, y) => x + y, a.more) : (b.more <= 1 ? b.more : 0) - (a.more <= 1 ? a.more : 0)) || a.i - b.i)
    .map(({ f: { tags: _t, ...f } }) => f);
}
