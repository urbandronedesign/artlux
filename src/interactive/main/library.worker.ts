// The libraries of building blocks, in a process of their own (main/libraries.ts starts it). A folder of a team may lie on a network that does not answer: Windows then holds each call
// for a minute, and here it holds nobody who saves a project. Reading and checking some hundred blocks takes time too, and the visit of the piece must not feel it.
import { join } from 'node:path';
import type { Id, LibraryBlock, LibraryKind, LibraryView } from '@artlux/ix-contracts';
import { newLibrary, oldVersions, readLibrary, readOldBlock, removeBlock, why, writeBlock } from '@artlux/ix-files';
import { openBlock, openLibrary, saveBlock } from '@artlux/ix-project';

/** `last`: as it was known, for a folder that is away. */
export interface Source { kind: LibraryKind; dir: string; last?: { id: string; name: string } }
export type LibraryAsk =
  | { do: 'list'; sources: Source[] }
  | { do: 'keep'; library: string; block: LibraryBlock; was: number | null }
  | { do: 'remove'; library: string; block: string }
  | { do: 'old'; library: string; block: string; version: number }
  /** A damaged block: an older version of it takes its place, as a new version. */
  | { do: 'back'; library: string; block: string; version: number }
  | { do: 'make'; dir: string; id: string; name: string }
  /** What is it? For a folder that was just chosen. */
  | { do: 'try'; dir: string };
export interface Listed { views: LibraryView[]; /** `<kind>/<folder>` → the moving picture on the disk. */ looks: [string, string][]; /** `<library> <block>` → its folder. */ folders: [string, string][] }
export type LibrarySay = { n: number; is: unknown } | { n: number; wrong: string };

/** `is`: what was read, as one text; '' when something has to be asked once more. `damaged`: blocks with older versions that are whole. `version`: what the damaged one is, or must have been. */
interface Held { source: Source; is: string; view: LibraryView; folders: Record<string, string>; damaged: Record<Id, { folder: string; version: number }>; looks: [string, string][] }
const keyOf = (s: Source) => `${s.kind} ${s.dir}`, held = new Map<string, Held>();
/** The libraries that are asked for, in their order. `told`: what the window knows. */
let order: string[] = [], told: Held[] = [];
const all = (): Held[] => order.flatMap(k => held.get(k) ?? []);
/** What is read of a slow folder is shown so soon, and it goes on. */
const SOON = 1000, wait = <T, L>(p: Promise<T>, ms: number, late: L): Promise<T | L> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<L>(r => { t = setTimeout(() => r(late), ms); })]).finally(() => clearTimeout(t)); };

/** The older versions of a block that cannot be read: those that can. */
async function versionsOf(dir: string, folder: string): Promise<{ block: Id; name: string; versions: number[] } | null> {
  let is: { block: Id; name: string } | null = null; const versions: number[] = [];
  for (const v of await oldVersions(dir, folder)) { const b = await readOldBlock(dir, folder, v).catch(() => null), r = b && openBlock(b.files); if (!r?.ok || (is && r.block.card.id !== is.block)) continue; is ??= { block: r.block.card.id, name: r.block.card.name }; versions.push(v); }
  return is && { ...is, versions };
}
async function read(source: Source, was?: Held): Promise<Held> {
  const disk = await readLibrary(source.dir, 5000, SOON), looks: [string, string][] = [], text = JSON.stringify([disk.id, disk.name, disk.away, disk.reading, disk.broken, disk.blocks.map(b => [b.folder, b.seen])]);
  if (was && was.is === text) return was;
  const { view, folders } = openLibrary(disk, { kind: source.kind, canWrite: source.kind !== 'artlux', ...(source.last && { last: source.last }), look(folder, file) {
    const key = `${source.kind}/${folder}`; looks.push([key, join(source.dir, folder, file)]);
    // Another picture under the same name must have another address.
    return `app://library/${key.split('/').map(encodeURIComponent).join('/')}?v=${disk.blocks.find(b => b.folder === folder)?.seen ?? ''}`;
  } });
  const damaged: Held['damaged'] = {}; let late = false;
  // One that is only a copy of another one is whole itself.
  if (disk.away === undefined) for (const b of view.broken) {
    const texts = disk.blocks.find(x => x.folder === b.folder)?.files;
    if (texts && openBlock(texts).ok) continue;
    const old = late ? 'late' as const : await wait(versionsOf(source.dir, b.folder).catch(() => null), 2000, 'late' as const);
    if (old === 'late') { late = true; continue; }
    if (!old || own(folders, old.block) !== undefined || own(damaged, old.block)) continue;
    let is: unknown; try { is = (JSON.parse(texts!['block.json']!.replace(/^\uFEFF/, '')) as { version?: unknown }).version; } catch { /* Then it is the one after the newest old one. */ }
    damaged[old.block] = { folder: b.folder, version: Math.max(old.versions[0]! + 1, Number.isSafeInteger(is) && (is as number) < 1e9 ? is as number : 0) }; b.back = old;
  }
  return { source, is: late ? '' : text, view, folders, damaged, looks };
}
const reads = new Map<string, Promise<unknown>>();
/** One after the other for one library, so that the last one that is read is the newest. Never long: `readLibrary` answers with what it has. The same object when nothing is new. */
function refresh(s: Source): Promise<Held> {
  const k = keyOf(s), p = (reads.get(k) ?? Promise.resolve()).then(async () => {
    const was = held.get(k);
    if (was && s.kind === 'artlux' && !was.view.reading && was.view.away === undefined) return was;
    const is = await read(s, was), text = (h: Held) => JSON.stringify([h.view, h.folders, h.damaged, h.looks]);
    if (was && (is === was || text(is) === text(was))) { was.is = is.is; return was; }
    held.set(k, is); return is;
  });
  reads.set(k, p.catch(() => {})); return p;
}
/** Null: nothing is new since the last time. */
async function list(sources: Source[]): Promise<Listed | null> {
  order = sources.map(keyOf); for (const k of [...held.keys()]) if (!order.includes(k)) held.delete(k);
  await Promise.all(sources.map(refresh));
  const is = all(); return is.length === told.length && is.every((h, i) => h === told[i]) ? null : now();
}
const now = (): Listed => { told = all(); return { views: told.map(h => h.view), looks: told.flatMap(h => h.looks), folders: told.flatMap(h => [...Object.entries(h.folders), ...Object.entries(h.damaged).map(([b, d]): [string, string] => [b, d.folder])].map(([b, f]): [string, string] => [`${h.view.id} ${b}`, join(h.source.dir, f)])) }; };
const find = (library: string): Held => { const h = all().find(x => x.view.id === library && x.view.id !== ''); if (!h) throw new Error('this library is not open any more'); return h; };
const own = <T>(r: Record<string, T>, k: string) => (Object.hasOwn(r, k) ? r[k] : undefined);
const sentence = (w: string) => `${w[0]!.toUpperCase()}${w.slice(1)}${/[.!?]$/.test(w) ? '' : '.'}`, said = (w: string) => ({ ok: false as const, why: sentence(w) });

const OLD_MS = 8000, /** Less than main waits: it would end this process, and all the other libraries with it. A write may wait 20 s for another writer. */ WRITE_MS = 45_000, SILENT = 'the folder of this library does not answer';
interface Line { last: Promise<unknown>; stuck: boolean }
const lines = new Map<string, Line>();
/** One after the other in one library, and no library waits for another one. A folder that is dead holds one call of ours, not one more for each time somebody asks. */
async function inLine<T>(library: string, ms: number, late: string, f: () => Promise<T>): Promise<T | ReturnType<typeof said>> {
  const k = keyOf(find(library).source), l = lines.get(k) ?? { last: Promise.resolve(), stuck: false };
  lines.set(k, l);
  if (l.stuck) return said(SILENT);
  let began = false, left = false;
  const run = l.last.then(async (): Promise<T | ReturnType<typeof said>> => { if (left) return said(SILENT); began = true; return f(); });
  l.last = run.then(() => { l.stuck = false; }, () => { l.stuck = false; });
  const r = await wait(run, ms, null);
  if (r !== null) return r;
  left = true; if (began) l.stuck = true;
  return said(began ? late : 'something else is still being done in this library. Try again in a moment');
}
const shut = (h: Held) => (h.view.canWrite ? null : said(h.view.away ?? 'nothing can be written into this library'));
async function write(h: Held, f: () => Promise<{ ok: true } | { ok: false; why: string }>) {
  const r = shut(h) ?? await f().catch(e => ({ ok: false as const, why: why(e) }));
  await refresh(h.source);
  return { ...(r.ok ? r : said(r.why)), now: now() };
}
function answer(q: LibraryAsk): Promise<unknown> {
  if (q.do === 'list') return list(q.sources);
  if (q.do === 'make' || q.do === 'try') return other(q);
  return q.do === 'old' ? inLine(q.library, OLD_MS, SILENT, () => inside(q)) : inLine(q.library, WRITE_MS, `${SILENT}. Look later whether this was done`, () => inside(q));
}
async function other(q: LibraryAsk & { do: 'make' | 'try' }): Promise<unknown> {
  if (q.do === 'make') { if (await wait(newLibrary(q.dir, q.id, q.name), WRITE_MS, 'late' as const) === 'late') throw new Error(SILENT); return null; }
  const l = await readLibrary(q.dir);
  return { id: l.away === undefined ? l.id : null, name: l.name, away: l.away === undefined ? null : sentence(l.away) };
}
async function inside(q: LibraryAsk & { do: 'keep' | 'remove' | 'old' | 'back' }): Promise<unknown> {
  if (q.do === 'keep') {
    let h = find(q.library); const files = saveBlock(q.block), good = openBlock(files);
    // It comes from the window: never put on the disk what nobody could take.
    if (!good.ok) return said(good.reason);
    if (!Number.isSafeInteger(q.block.card.version) || q.block.card.version !== (q.was ?? 0) + 1) return said('this is not the next version of the block. Look at it again');
    // Its folder may have another name, and may not be read yet: a second one with the same id would hide the first.
    for (const end = performance.now() + 15_000; h.view.reading && own(h.folders, q.block.card.id) === undefined;) { if (performance.now() > end) return said('this library is slow, and is still being read. Try again in a moment'); h = await refresh(h.source); }
    const folder = own(h.folders, q.block.card.id) ?? q.block.card.id;
    if (h.view.broken.some(b => b.folder === folder)) return said(`the folder "${folder}" in this library is damaged. Take back an older version, or remove the folder by hand`);
    return write(h, () => writeBlock(h.source.dir, folder, { files }, q.was));
  }
  if (q.do === 'remove') { const h = find(q.library), folder = own(h.folders, q.block) ?? own(h.damaged, q.block)?.folder; return folder === undefined ? said('this block is not in the library any more') : write(h, () => removeBlock(h.source.dir, folder)); }
  if (q.do === 'old') {
    const h = find(q.library), folder = own(h.folders, q.block) ?? own(h.damaged, q.block)?.folder, gone = said(`version ${q.version} is not kept in the library any more`), is = h.view.blocks.find(b => b.card.id === q.block);
    if (folder === undefined) return gone;
    if (is?.card.version === q.version) { const { look: _, ...block } = is; return { ok: true, block }; }
    if (h.view.away !== undefined) return said(h.view.away);
    const b = await readOldBlock(h.source.dir, folder, q.version), r = b && openBlock(b.files);
    return r ? (r.ok ? r : said(r.reason)) : gone;
  }
  const h = find(q.library), d = own(h.damaged, q.block);
  if (!d) return shut(h) ?? said('this block is not damaged any more. Look at it again');
  const b = await readOldBlock(h.source.dir, d.folder, q.version), r = b && openBlock(b.files), at = join(h.source.dir, d.folder, 'old', String(q.version));
  if (!b || !r?.ok) return said(`version ${q.version} is not whole any more`);
  // A new number: who has the damaged version in a project is then offered this one.
  const files = saveBlock({ ...r.block, card: { ...r.block.card, version: d.version + 1 } });
  return write(h, () => writeBlock(h.source.dir, d.folder, { files, look: b.look === undefined ? null : { name: b.look as 'look.webp' | 'look.png', data: { from: join(at, b.look) } }, examples: Object.fromEntries(b.examples.map(e => [e, { from: join(at, 'examples', ...e.split('/')) }])) },
    { version: d.version, is: files => files === null || !openBlock(files).ok }));
}
const port = (process as unknown as { parentPort: { on(e: 'message', f: (m: { data: LibraryAsk & { n: number } }) => void): void; postMessage(m: LibrarySay): void } }).parentPort;
port.on('message', ({ data: { n, ...q } }) => { void (async () => { try { port.postMessage({ n, is: await answer(q as LibraryAsk) }); } catch (e) { port.postMessage({ n, wrong: sentence(why(e)) }); } })(); });
