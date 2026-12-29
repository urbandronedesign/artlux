// What an assistant proposes, on the side of the window: one at a time, beside the document. It is in the document only after the author has accepted it. No React here.
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Graph, Id, Machine, PlayOut, Problem, Project, Visit } from '@artlux/ix-contracts';
import type { Mark } from '@artlux/ix-canvas';
import { originOf, roleOf } from '@artlux/ix-content/fit';
import type { Role } from '@artlux/ix-content/fit';
import { sameFile, usesOf } from '@artlux/ix-content/uses';
import { called, codesOf, plain, reordered, sending, unplugged } from '@artlux/ix-mcp/border';
import { applyEdits, checkProject, graphs, nodeName } from '@artlux/ix-project';
import { SAYS } from '../preload/chat-says.ts';
import type { Says, Tongue } from '../preload/chat-says.ts';
import type { AssistantAnswers, AssistantAsk, AssistantSaid, Decided } from '../preload/assistant.ts';

export interface OpenDoc { session: number; path: string | null; project: Project; running: { readonly play: { visit: Visit }; readonly out: Pick<PlayOut, 'values'> } }
export interface Side {
  /** The document as it is now, not as it was drawn. */
  doc: () => OpenDoc | null;
  /** One step of the author. `p` was made from `from`. False: that is not what is open any more, and nothing was done. */
  accept: (session: number, from: Project, p: Project) => boolean;
  /** What the author has typed and not left yet goes into the document first. */
  takeText: () => void;
  tell: (m: AssistantSaid) => void;
  /** Makes the light one of a file, beside it. */
  fit?: (session: number, one: LightOne, o: { signal: AbortSignal; progress: (done: number, total: number, what: string) => void }) => Promise<{ ok: true; file: string } | { ok: false; reason: string }>;
  /** Copies files that were given in the chat into the project. `names`: what each is called there. An empty `reason`: it was stopped. */
  bring?: (session: number, files: string[], o: { signal: AbortSignal; progress: (done: number, total: number, what: string) => void }) => Promise<{ ok: true; names: Record<string, string> } | { ok: false; reason: string }>;
}
/** `from`: its original. */
export interface LightOne { from: string; to: string; size: number; role: Role }
export interface Proposal { session: number; name: string; why: string; /** What the program calls itself. */ who: string | null; /** Its `id` in main. */ by: string | null; edits: Edit[]; missing: string[]; /** Copied into the project before it is accepted. */ given: string[]; /** Light ones of files, made before it is accepted. */ fits?: string[]; /** Another one stood here, and nobody had answered it. */ instead: boolean }
export interface Look { project: Project; marks: Mark[]; problems: Problem[]; /** Everything it does, in a few words, such as "4 new, 1 changed, 2 wires cut". */ what: string; /** The parts of it that must not hide: code, what is cut, the room. In the language of the chat. */ first: Record<Tongue, string[]>; /** Errors that are not there now. */ errors: Problem[] }

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** What is new or other in `is`. A place on the canvas alone is no change, unless it changes an order that counts. `gone` cannot be drawn, so it is counted; a wire that goes can, between two nodes that stay. */
export function difference(was: Project, is: Project): { marks: Mark[]; fresh: number; changed: number; gone: number; /** Wires, each one, also those that come or go with their nodes. */ wired: number; cut: number; /** Where only the order on the canvas is another one, and that order counts. */ turned: string[] } {
  const marks: Mark[] = [];
  let fresh = 0, changed = 0, gone = 0, wired = 0, cut = 0;
  const each = <T extends object>(a: Record<Id, T>, b: Record<Id, T>, differs: (x: T, y: T, id: Id) => boolean, mark: (id: Id) => Mark) => {
    for (const [id, y] of Object.entries(b)) { const x = Object.hasOwn(a, id) ? a[id]! : null; if (x === y) continue; if (!x) { fresh++; marks.push(mark(id)); } else if (differs(x, y, id)) { changed++; marks.push(mark(id)); } }
    for (const id of Object.keys(a)) if (!Object.hasOwn(b, id)) gone++;
  };
  /** Each state and arrow for itself: a whole Automata that is marked says nothing. True: something in it is other. */
  const machine = (a: Machine | undefined, b: Machine, at: Mark): boolean => {
    const n = marks.length, g = gone;
    each(a?.states ?? {}, b.states, (x, y) => { const { at: _a, inside: i, ...p } = x, { at: _b, inside: j, ...q } = y; const deep = j ? machine(i, j, at) : !!i; return deep || !same(p, q); }, state => ({ ...at, state }));
    const arrows = (m: Machine | undefined) => Object.fromEntries((m?.arrows ?? []).map(x => [x.id, x]));
    each(arrows(a), arrows(b), (x, y) => !same(x, y), arrow => ({ ...at, arrow }));
    return marks.length > n || gone > g || a?.first !== b.first || !same(a?.arrows.map(x => x.id), b.arrows.map(x => x.id));
  };
  const graph = (a: Graph | undefined, b: Graph, part: Mark) => {
    each(a?.nodes ?? {}, b.nodes, (x, y, node) => { const { at: _a, machine: m, ...p } = x, { at: _b, machine: n, ...q } = y; const deep = n ? machine(m, n, { ...part, node }) : !!m; return deep || !same(p, q); }, node => ({ ...part, node }));
    const key = (w: Graph['wires'][number]) => JSON.stringify([w.from, w.to]), old = new Set(a?.wires.map(key)), now = new Set(b.wires.map(key));
    for (const w of b.wires) if (!old.has(key(w))) { wired++; marks.push({ ...part, wire: { from: w.from, to: w.to } }); }
    for (const w of a?.wires ?? []) if (!now.has(key(w))) { cut++; marks.push({ ...part, wire: { from: w.from, to: w.to }, gone: true }); }
  };
  graph(was.root, is.root, {});
  for (const [kind, a, b] of [['block', was.blocks, is.blocks], ['puck', was.pucks, is.pucks]] as const) {
    for (const [id, y] of Object.entries(b)) { const x = Object.hasOwn(a, id) ? a[id] : undefined; if (x !== y) { if (!x) fresh++; else { const { graph: _a, ...p } = x, { graph: _b, ...q } = y; if (!same(p, q)) changed++; } graph(x?.graph, y.graph, { part: `${kind}:${id}` }); } }
    for (const [id, x] of Object.entries(a)) if (!Object.hasOwn(b, id)) { gone += 1 + Object.keys(x.graph.nodes).length; cut += x.graph.wires.length; }
  }
  each(was.channels, is.channels, (x, y) => !same(x, y), channel => ({ channel }));
  each(was.room.outputs, is.room.outputs, (x, y) => !same(x, y), output => ({ output }));
  // The node that gets the list is marked, not the one that was moved: there it is that something else happens.
  const turned = reordered(was, is).map(({ path, nodes, pin, name, pages }) => {
    const part = path === 'root' ? {} : { part: path };
    for (const node of nodes) if (!marks.some(m => 'node' in m && m.node === node && m.part === part.part && !('state' in m) && !('arrow' in m))) marks.push({ ...part, node });
    return `order ${pages ? 'of the pages of' : pin === null ? 'on the page of' : 'into'} ${called(name)} changes`;
  });
  return { marks, fresh, changed, gone, wired, cut, turned };
}
/** What becomes of the room: that is outside of the canvas, and must not hide in a number. */
function roomLine(was: Project, is: Project, t: Says['card']): string[] {
  const a = was.room.outputs, b = is.room.outputs, q = called;
  /** Which output each node shows on. */
  const shows = (p: Project) => new Map(graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([id, n]) => (typeof n.set?.Output === 'string' && n.set.Output ? [[`${path}/${id}`, { on: n.set.Output, name: nodeName(p, n, id) }] as const] : []))));
  const before = shows(was), nameOf = (id: string) => q(Object.hasOwn(b, id) ? b[id]!.name : id);
  return [...[...shows(is)].flatMap(([k, n]) => (before.get(k)?.on === n.on ? [] : [t.shows(q(n.name), nameOf(n.on))])), ...Object.entries(b).flatMap(([id, o]) => { const x = Object.hasOwn(a, id) ? a[id]! : null; return !x ? [`${t.fresh(o.kind === 'sender' ? `${o.by === 'ndi' ? 'NDI' : 'Spout'} ${t.kind.sender}` : t.kind[o.kind], q(o.name))}${o.kind === 'strip' || o.kind === 'light' ? t.sentTo(plain(o.host, 60)) : o.kind === 'screen' ? t.noDisplay : ''}`] : x.kind === 'strip' && o.kind === 'strip' && x.count !== o.count ? [t.lights(q(o.name), x.count, o.count)] : x !== o && !same(x, o) ? [t.outChanged(q(o.name))] : []; }),
    ...Object.entries(a).flatMap(([id, o]) => (Object.hasOwn(b, id) ? [] : [t.outGone(q(o.name))])),
    ...Object.entries(is.room.devices ?? {}).flatMap(([id, d]) => (Object.hasOwn(was.room.devices ?? {}, id) ? [] : [t.device(q(d.name))]))];
}
/** Code runs in the app: it is said by itself, whatever the assistant writes about its change. */
function codeLine(was: Project, is: Project, says: Says): string[] {
  const t = says.card;
  const a = codesOf(was), b = codesOf(is), there = new Set(graphs(is).flatMap(({ path, graph }) => Object.keys(graph.nodes).map(id => `${path}/${id}`))), some = (l: string[]) => `${l.slice(0, 6).join(', ')}${l.length > 6 ? ` ${says.more(l.length - 6)}` : ''}`;
  const fresh: string[] = [], other: string[] = [], gone = [...a].filter(([k]) => !b.has(k) && there.has(k)).map(([, c]) => called(c.name));
  for (const [k, c] of b) { const x = a.get(k); if (!x) fresh.push(called(c.name)); else if (x.code !== c.code || x.use !== c.use) other.push(`${called(x.name)}${x.name === c.name ? '' : t.was(called(c.name))}`); }
  return [...(other.length ? [t.replaced(some(other))] : []), ...(fresh.length ? [t.code(some(fresh))] : []), ...(gone.length ? [t.codeGone(some(gone))] : [])];
}
/** What stops working is named, not only counted. */
function plugLine(was: Project, is: Project, says: Says): string[] {
  const t = says.card;
  // First what nobody may have thought of.
  const first = { pin: 0, kind: 1, cut: 2 }, all = unplugged(was, is).sort((a, b) => first[a.why] - first[b.why]).map(w => {
    const end = t.end(w.into, called(w.pin), called(w.name)), n = w.wires ?? 1;
    return w.why === 'kind' ? t.unfit(n > 1, end) : t.cuts(n, w.channel === undefined ? null : called(was.channels[w.channel]?.name ?? w.channel), end);
  });
  return all.length > 3 ? [...all.slice(0, 3), says.more(all.length - 3)] : all;
}
const wires = (n: number) => `${n} ${n === 1 ? 'wire' : 'wires'}`;

/** Other names for files, in everything that edits write: also in lists that stand as JSON in a text. A text: why it cannot be done. */
export function renamed(edits: Edit[], names: Record<string, string>): Edit[] | string {
  const l = Object.entries(names).filter(([a, b]) => a !== b).map(([a, b]) => ({ from: a.normalize('NFC').toLowerCase(), to: b, len: a.normalize('NFC').length }));
  if (!l.length) return edits;
  let lost: string | null = null;
  const go = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(go);
    if (typeof x === 'object' && x !== null) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, go(v)]));
    if (typeof x !== 'string') return x;
    const n = x.normalize('NFC'), low = n.toLowerCase();
    for (const { from, to, len } of l) if (low === from || low.startsWith(`${from}/`)) return to + n.slice(len);
    if (/^\s*[[{]/.test(x)) try { return JSON.stringify(go(JSON.parse(x))); } catch { /* Words or code that begin so. */ }
    // In the middle of code one cannot tell what it is.
    for (const { from, to } of l) if (low.includes(from)) lost = `some code names "${from}", and the project has it as "${to}" now. Say so in the chat, and it is written again`;
    return x;
  };
  const e = go(edits) as Edit[];
  return lost ?? e;
}
/** `rest`: for so long after something else is drawn, a click is still meant for what stood there before. */
export function createDesk(side: Side, rest = 1000) {
  let since = -Infinity;
  let copy: { name: string; stop: AbortController; done: number; total: number; what: string } | null = null, /** Why its files were not copied: it still waits. */ trouble: { name: string; text: string } | null = null;
  const asleep = () => copy !== null || performance.now() - since < rest;
  let waiting: Proposal | null = null, showing = false, /** Why the last one could not be accepted. */ note: string | null = null, version = 0;
  const watchers = new Set<() => void>(), changed = () => { version++; for (const f of [...watchers]) f(); };
  // Each project has its number for as long as it lives: undo goes back to the same project, and so to the same number.
  const numbers = new WeakMap<Project, number>();
  let count = 0;
  const numberOf = (p: Project) => { let n = numbers.get(p); if (n === undefined) numbers.set(p, n = ++count); return n; };
  const end = (is: Decided) => { copy?.stop.abort(); if (waiting) side.tell({ name: waiting.name, is }); waiting = null; showing = false; };

  function answer(q: AssistantAsk): AssistantAnswers[keyof AssistantAnswers] {
    if (q.ask === 'drop') { if (waiting?.name === q.name) { end({ unanswered: 'its talk has ended' }); changed(); } return null; }
    const d = side.doc();
    if (!d) return null;
    if (q.ask === 'project') { const n = numberOf(d.project); return { session: d.session, path: d.path, n, waiting: of(d.session)?.name ?? null, ...((q.session !== d.session || q.have !== n) && { project: d.project }) }; }
    if (q.session !== d.session) return null;
    if (q.ask === 'now') return { visit: d.running.play.visit, values: d.running.out.values };
    if (q.on !== numberOf(d.project)) return { ok: false, changed: true, reason: 'the piece was changed since' };
    // Main asks this too, but it may not have heard yet that one waits.
    const other = of(d.session);
    if (other && (q.by === null || q.by !== other.by)) return { ok: false, reason: `${other.who === null ? 'another program' : `another program, ${called(other.who)},`} has a proposal that waits for the author` };
    const r = applyEdits(d.project, q.edits, libraryPins);
    if (!r.ok) return { ok: false, reason: r.reason };
    const instead = waiting?.session === d.session;
    end({ unanswered: 'your newer proposal took its place' });
    waiting = { session: d.session, name: q.name, why: plain(q.why), who: q.who === null ? null : plain(q.who, 40), by: q.by, edits: q.edits, missing: q.missing, given: q.given ?? [], fits: q.fits, instead }; note = null; trouble = null;
    // Who chats looks at the piece while they read: they see it there at once.
    showing = q.by === 'chat';
    since = performance.now(); setTimeout(changed, rest + 20);
    changed();
    return { ok: true };
  }
  let last: { p: Project; of: Proposal; look: Look | { reason: string } } | null = null;
  /** The piece as it would be, made again from the piece as it is. */
  function look(p: Project, of: Proposal): Look | { reason: string } {
    if (last?.p === p && last.of === of) return last.look;
    // Asked again here: since the assistant read the piece, the author may have given an address to an output of this name.
    const r = applyEdits(p, of.edits, libraryPins), no = r.ok ? sending(p, r.project) : null;
    let l: Look | { reason: string };
    if (!r.ok) l = { reason: r.reason }; else if (no) l = { reason: no }; else {
      const { marks, fresh, changed, gone, wired, cut, turned } = difference(p, r.project), there = (f: string) => !of.missing.includes(f), had = new Set(checkProject(p, libraryPins, there).map(x => JSON.stringify(x))), problems = checkProject(r.project, libraryPins, there);
      const code = (t: Says) => [...codeLine(p, r.project, t), ...plugLine(p, r.project, t)], room = (t: Says) => roomLine(p, r.project, t.card), first = (t: Says) => [...code(t), ...room(t)];
      l = { project: r.project, marks, problems, first: { en: first(SAYS.en), fr: first(SAYS.fr) }, what: [...code(SAYS.en), fresh && `${fresh} new`, changed && `${changed} changed`, gone && `${gone} gone`, wired && `${wires(wired)} new`, cut && `${wires(cut)} cut`, ...turned, ...room(SAYS.en)].filter(Boolean).join(', ') || 'only places on the canvas', errors: problems.filter(x => x.level === 'error' && !had.has(JSON.stringify(x))) };
    }
    last = { p, of, look: l };
    return l;
  }
  const of = (session: number) => (waiting?.session === session ? waiting : null);
  /**
   * `names`: what became of the files that came with it. Only what the proposal writes is changed, for the piece may have a file of that name itself; and all names at once, or one that
   * became `tide-2` would be taken for the other one of that name.
   */
  function take(name: string, names: Record<string, string>): void {
    const d = side.doc(), p = d && of(d.session);
    if (!d || p?.name !== name) return;
    const l = look(d.project, p), no = 'reason' in l ? l.reason : (() => { const e = renamed(p.edits, names); if (typeof e === 'string') return e; const r = e === p.edits ? { ok: true as const, project: l.project } : applyEdits(d.project, e, libraryPins); return !r.ok ? r.reason : side.accept(d.session, d.project, r.project) ? null : 'the piece was changed at this moment'; })();
    end(no === null ? 'accepted' : { refused: `the author accepted it, but it does not fit the piece as it is now: ${no}` });
    note = no === null ? null : `"${p.why}" does not fit the piece any more, so nothing was changed: ${no}`;
    changed();
  }
  /** Everything it needs lies in the project before the piece names it. What goes wrong here changes nothing. */
  async function bringFirst(p: Proposal): Promise<void> {
    const mine = copy = { name: p.name, stop: new AbortController(), done: 0, total: 0, what: '' };
    trouble = null; changed();
    const o = { signal: mine.stop.signal, progress: (done: number, total: number, what: string) => { if (copy === mine) { Object.assign(mine, { done, total, ...(what && { what }) }); changed(); } } }, no = (reason: string) => ({ ok: false as const, reason });
    const all = async (): Promise<{ ok: true; names: Record<string, string> } | { ok: false; reason: string }> => {
      const got = !p.given.length ? { ok: true as const, names: {} } : side.bring ? await side.bring(p.session, p.given, o) : no('Files cannot be copied here.'); if (!got.ok) return got;
      const names: Record<string, string> = { ...got.names }, d = side.doc(), l = d && look(d.project, p); const fits = p.fits ?? []; if (fits.length && (!l || 'reason' in l)) return no('It does not fit the project any more.');
      for (const to of fits) {
        const from = originOf(to), role = roleOf((l as Look).project, usesOf((l as Look).project).filter(u => sameFile(u.file) === sameFile(to))); if (!from) continue;
        mine.what = to.slice(to.lastIndexOf('/') + 1); mine.done = mine.total = 0; changed();
        const r = side.fit ? await side.fit(p.session, { from: from.file, to, size: from.size, role }, o) : no('Pictures cannot be made smaller here.'); if (!r.ok) return r; if (mine.stop.signal.aborted) return no('');
        names[to] = r.file;
      }
      return { ok: true, names };
    };
    const r = await all().catch((e: unknown) => no(e instanceof Error ? e.message : String(e)));
    copy = null;
    // Meanwhile it may have gone, with its talk or its project.
    if (waiting === p) { if (!r.ok || mine.stop.signal.aborted) trouble = { name: p.name, text: (!r.ok && r.reason) || 'The copy was stopped. Nothing was changed.' }; else { side.takeText(); take(p.name, r.names); } }
    changed();
  }
  return {
    subscribe(f: () => void) { watchers.add(f); return () => { watchers.delete(f); }; },
    version: () => version,
    hear(q: AssistantAsk) { let m: AssistantSaid; try { m = { id: q.id, answer: answer(q) }; } catch (e) { m = { id: q.id, fault: e instanceof Error ? e.message : String(e) }; } side.tell(m); },
    /** Another project is open: what waited belongs to the one before, and main has refused it by itself. */
    of, look, asleep, get showing() { return showing; }, get note() { return note; },
    show(on: boolean) { showing = on; changed(); },
    /** `name`: of the proposal that was on the screen. Any other one is not what the author has read. */
    accept(name: string): void | Promise<void> {
      if (waiting?.name !== name || asleep()) return;
      side.takeText();
      return waiting.given.length || waiting.fits?.length ? bringFirst(waiting) : take(name, {});
    },
    /** Its files are on the way into the project. */
    get copying() { return copy && { name: copy.name, done: copy.done, total: copy.total, what: copy.what }; },
    stopCopy() { copy?.stop.abort(); },
    /** Why this one could not be taken just now. It still waits. */
    trouble: (name: string) => (trouble?.name === name ? trouble.text : null),
    refuse(name: string) { if (waiting?.name !== name || asleep()) return; end({ refused: '' }); note = null; changed(); },
    /** Read, or switched off: a proposal nobody can hear about any more goes too. */
    clear() { end({ unanswered: 'the assistant was switched off in the app' }); note = null; changed(); },
    /** The door is closed. What the chat of the app proposes does not come through it, and stays. */
    closed() { if (waiting && waiting.by !== 'chat') end({ unanswered: 'the assistant was switched off in the app' }); changed(); },
  };
}
export type Desk = ReturnType<typeof createDesk>;
