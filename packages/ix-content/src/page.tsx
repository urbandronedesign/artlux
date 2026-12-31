// The Content page. The folder `assets` is the library, so nothing is kept here: the list comes from the host, the uses from the document. A move is asked of the host, which changes the document with it.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent as Key, ReactNode } from 'react';
import { FIRST_COLUMNS } from '@artlux/ix-contracts';
import type { ContentItem, ContentKind, ContentSide, Done, Edit, GraphPath, Id, LiveItem, PcFace, Project, Weight, Work } from '@artlux/ix-contracts';
import { Find, Fit, Sure } from './asks.tsx';
import { describeUse, Details } from './details.tsx';
import type { Act } from './details.tsx';
import { fitPlan, madeFrom, noFit, suggest } from './fit.ts';
import { base, dir, errorText, guess, MAC, SHOW, Sign, TRASH } from './parts.tsx';
import type { SignName } from './parts.tsx';
import { SketchBar } from './sketches.tsx';
import { createPictures, PicturesContext } from './pictures.tsx';
import { Name, Tile } from './tile.tsx';
import type { Entry } from './tile.tsx';
import { DRAG, missing, pcFonts, renameValue, sameFile, useFontFile, useInstead, usesByFile, usesFor as usesAt, usesOf } from './uses.ts';
import type { PcFontUse, Thing, Use } from './uses.ts';

/** `scene`: all that is 3D, scenes and models. */
export type Only = 'all' | Exclude<ContentKind, 'model' | 'drawing' | 'sky'> | 'live';
export type Look = 'small' | 'middle' | 'large' | 'list';
export type Sort = 'name' | 'new' | 'size' | 'unused';
/** How one looks at it. Plain JSON: the host may keep it. */
export interface ContentView { /** `assets`: everything. */ folder: string; look: Look; sort: Sort; only: Only; /** Folders that are folded. */ shut: string[] }
export interface ContentPageProps {
  side: ContentSide; project: Project; readOnly?: boolean;
  /** What the canvas has for it: a refused edit is said here. */
  onEdit(edits: Edit[]): void | { reason: string };
  onGo(graph: GraphPath, node: Id): void;
  /** On the canvas that is open, without a mouse. Absent: only by dragging. */
  onPlace?(things: Thing[]): void;
  view?: Partial<ContentView>; onView?(v: ContentView): void;
}
const ALL = 'assets', FOLDER = 'application/artlux-ix-folder', LIVE_MS = 3000, PAD = 8, GAP = 8, ROW = 30, TEXT = { small: 40, middle: 42, large: 42 }, WIDE = { small: 84, middle: 116, large: 200 };
const LOOKS: Look[] = ['small', 'middle', 'large', 'list'], ONLY: [Only, string][] = [['all', 'All'], ['film', 'Films'], ['image', 'Images'], ['sound', 'Sounds'], ['scene', '3D'], ['font', 'Fonts'], ['table', 'Tables'], ['live', 'Live']], SORTS: [Sort, string][] = [['name', 'Name'], ['new', 'Newest'], ['size', 'Largest'], ['unused', 'Not used first']];
const LOOK_NAMES: Record<Look, string> = { small: 'Small', middle: 'Medium', large: 'Large', list: 'List' }, PLAIN = { shiftKey: false, ctrlKey: false, metaKey: false };
const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare, NONE: readonly Use[] = [], EMPTY = { items: [] as ContentItem[], folders: [] as string[] };
const isIn = (file: string, folder: string) => folder === ALL || file.startsWith(`${folder}/`);
const isSame = (file: string, at: string) => sameFile(file) === sameFile(at) || sameFile(file).startsWith(`${sameFile(at)}/`);
const pathsOf = (l: readonly Entry[]) => l.flatMap(e => (e.is === 'file' ? [e.item.file] : e.is === 'folder' ? [e.folder] : []));
const thingsOf = (l: readonly Entry[]): Thing[] => l.flatMap((e): Thing[] => (e.is === 'file' ? [{ file: e.item.file, kind: e.item.kind, ...(e.item.table && { columns: e.item.table.columns.slice(0, FIRST_COLUMNS).join('\n') }) }] : e.is === 'live' ? [e.live] : []));
/** What was kept may be of another version. */
const start = (v: Partial<ContentView> | undefined): ContentView => ({ folder: typeof v?.folder === 'string' ? v.folder : ALL, look: LOOKS.find(l => l === v?.look) ?? 'middle', sort: SORTS.find(s => s[0] === v?.sort)?.[0] ?? 'name', only: ONLY.find(o => o[0] === v?.only)?.[0] ?? 'all', shut: Array.isArray(v?.shut) ? v.shut.filter(s => typeof s === 'string') : [] });

/** Asked again when the host says so, never twice at once. */
function useList(side: ContentSide) {
  const [list, setList] = useState<{ items: ContentItem[]; folders: string[] } | null>(null), [wrong, setWrong] = useState(''), ask = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    let on = true, busy: Promise<void> | null = null, again = false;
    const go = (): Promise<void> => {
      if (busy) { again = true; return busy; }
      return busy = (async () => {
        do { again = false; try { const l = await side.list(); if (on) { setList(l); setWrong(''); } } catch (e) { if (on) { setWrong(errorText(e)); setList(x => x ?? EMPTY); } } } while (again && on);
      })().finally(() => { busy = null; });
    };
    ask.current = go; void go();
    const off = side.onChange(() => void go());
    return () => { on = false; off(); };
  }, [side]);
  return { list, wrong, ask };
}
function useLive(side: ContentSide, on: boolean): LiveItem[] {
  const [live, setLive] = useState<LiveItem[]>([]);
  useEffect(() => {
    if (!side.live || !on) return;
    let here = true, due: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => { if (!document.hidden) { const l = await side.live!().catch(() => []); if (here) setLive(was => (JSON.stringify(was) === JSON.stringify(l) ? was : l)); } if (here) due = setTimeout(ask, LIVE_MS); };
    void ask();
    return () => { here = false; clearTimeout(due); };
  }, [side, on]);
  return on ? live : [];
}

export function ContentPage({ side, project, readOnly = false, onEdit, onGo, onPlace, view: first, onView }: ContentPageProps) {
  const [view, setView] = useState(() => start(first)), { list, wrong, ask } = useList(side), [find, setFind] = useState(''), pictures = useMemo(() => createPictures(side), [side]);
  const live = useLive(side, (view.only === 'all' && view.folder === ALL) || view.only === 'live');
  /** `here`: where the keyboard stands. */
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [here, setHere] = useState<string | null>(null), from = useRef<string | null>(null), [naming, setNaming] = useState<{ key: string; tree?: true } | null>(null), [newFolder, setNewFolder] = useState(false);
  const [says, setSays] = useState<{ text: string; bad: boolean } | null>(null), [work, setWork] = useState<{ what: string; done: number; total: number; stop: AbortController } | null>(null), [drop, setDrop] = useState<string | null>(null), [asked, setAsked] = useState<'remove' | { find: string } | { fit: string } | null>(null), [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const busy = useRef(false), box = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null), told = useRef(onView), seen = useRef(view), tell = useRef(onEdit);
  tell.current = onEdit;
  told.current = onView;
  const look = (c: Partial<ContentView>) => setView(v => ({ ...v, ...c }));
  useEffect(() => { if (seen.current !== view) { seen.current = view; told.current?.(view); } }, [view]);

  const { items, folders } = list ?? EMPTY, slow = useDeferredValue(project), uses = useMemo(() => usesOf(slow), [slow]), byFile = useMemo(() => usesByFile(uses), [uses]), usesFor = useCallback((file: string) => usesAt(byFile, file), [byFile]);
  // While the list cannot be had, nobody knows what is missing.
  const gone = useMemo(() => (list && !wrong ? missing(uses, items) : []), [uses, items, list, wrong]);
  // The folder was renamed or removed, here or in the Explorer.
  const folder = view.folder === ALL || !list || folders.includes(view.folder) ? view.folder : ALL;
  const pc = useMemo(() => pcFonts(slow), [slow]);
  const counts = useMemo(() => { const n = new Map<string, number>(); for (const i of items) for (let d = dir(i.file); d; d = dir(d)) n.set(d, (n.get(d) ?? 0) + 1); return n; }, [items]);

  const entries = useMemo((): Entry[] => {
    const q = find.trim().toLowerCase(), fits = (name: string, kind: ContentKind | 'live') => (view.only === 'all' || view.only === (kind === 'model' || kind === 'sky' ? 'scene' : kind === 'drawing' ? 'image' : kind)) && (!q || name.toLowerCase().includes(q)), out: Entry[] = [], stands = (file: string) => (q || folder === ALL ? isIn(file, folder) : dir(file) === folder);
    for (const file of gone) { const kind = guess(file); if (stands(file) && fits(file, kind)) out.push({ key: `gone:${file}`, is: 'gone', file, kind, uses: usesFor(file).length }); }
    if (folder !== ALL && !q && view.only === 'all') for (const f of folders) if (dir(f) === folder) out.push({ key: `folder:${f}`, is: 'folder', folder: f, count: counts.get(f) ?? 0 });
    const files = items.filter(i => fits(i.file.slice(ALL.length + 1), i.kind) && stands(i.file)).map(item => ({ key: `file:${item.file}`, is: 'file' as const, item, uses: usesFor(item.file).length }));
    const names = (a: (typeof files)[number], b: (typeof files)[number]) => byName(base(a.item.file), base(b.item.file)) || byName(a.item.file, b.item.file);
    files.sort(view.sort === 'new' ? (a, b) => b.item.modified - a.item.modified || names(a, b) : view.sort === 'size' ? (a, b) => b.item.size - a.item.size || names(a, b) : view.sort === 'unused' ? (a, b) => a.uses - b.uses || names(a, b) : names);
    out.push(...files);
    if (folder === ALL || view.only === 'live') for (const l of live) if (fits(l.source, 'live')) out.push({ key: `live:${l.from}:${l.source}`, is: 'live', live: l });
    return out;
  }, [gone, items, folders, live, folder, find, view.only, view.sort, usesFor, counts]);
  const at = useMemo(() => new Map(entries.map((e, i) => [e.key, i])), [entries]), picked = useMemo(() => entries.filter(e => chosen.has(e.key)), [entries, chosen]);
  /** For what runs a while: it goes on with what is there then. */
  const now = useRef({ entries, folder, folders, project }); now.current = { entries, folder, folders, project };

  // ── what one does ─────────────────────────────────────────────────
  const say = (text: string, bad = false) => setSays(text ? { text, bad } : null);
  useEffect(() => { if (!says || says.bad) return; const h = setTimeout(() => setSays(null), 6000); return () => clearTimeout(h); }, [says]);
  /** One after the other: two moves at once could want the same name. */
  const alone = async (f: () => Promise<void>) => { if (busy.current) { say('One after the other: something is still running.', true); return; } busy.current = true; try { await f(); } catch (e) { say(errorText(e), true); } finally { busy.current = false; } };
  const choose = (files: readonly string[]) => { setChosen(new Set(files.map(f => `file:${f}`))); setHere(files[0] ? `file:${files[0]}` : null); from.current = null; };
  const working = async <T extends object>(what: string, f: (w: Work) => Promise<Done<T>>): Promise<Done<T>> => {
    const stop = new AbortController(); say(''); setWork({ what, done: 0, total: 0, stop });
    try { return await f({ signal: stop.signal, progress: (done, total, name) => { if (!stop.signal.aborted) setWork({ what: name ? `${what} ${name}` : what, done, total, stop }); } }); } catch (e) { return { ok: false, reason: errorText(e) }; } finally { setWork(null); }
  };
  const bring = (files: File[] | null, to: string) => void alone(async () => {
    const r = await working('Copying', w => side.bring(to, files, w));
    await ask.current();
    if (!r.ok) { say(r.reason, true); return; }
    if (r.files.length) choose(r.files);
    const said = (r as { said?: string }).said;
    if (said) say(said, true); else if (r.files.length) say(`${r.files.length} ${r.files.length === 1 ? 'file is' : 'files are'} in the project.`);
  });
  /** What the code of a node names stays as it was written: that is said, with the nodes that need a hand. */
  const inCode = (file: string): string => { const n = [...new Set(uses.filter(u => u.code && isSame(u.file, file)).map(u => describeUse(now.current.project, u).name))]; return n.length ? `The code of ${n.slice(0, 3).join(', ')}${n.length > 3 ? ` and ${n.length - 3} more` : ''} still has the old name: change it there.` : ''; };
  const moveAll = (list: readonly [from: string, to: string][]) => void alone(async () => {
    const bad: string[] = [], code = new Set<string>();
    for (const [a, b] of list) {
      if (a === b) continue;
      const r = await side.move(a, b);
      if (!r.ok) { if (r.reason) bad.push(r.reason); continue; }
      const c = inCode(a); if (c) code.add(c);
      // It is still the same thing: what is chosen, and where one is, go along with it.
      const same = (k: string) => { const i = k.indexOf(':'); return k.slice(0, i + 1) + renameValue(k.slice(i + 1), a, b); };
      setChosen(s => new Set([...s].map(same))); setHere(k => k && same(k)); setView(v => ({ ...v, folder: renameValue(v.folder, a, b), shut: renameValue(v.shut, a, b) }));
    }
    await ask.current();
    bad.push(...code);
    say(bad.slice(0, 2).join(' ') + (bad.length > 2 ? ` And ${bad.length - 2} more.` : ''), true);
  });
  const moves = useRef(moveAll); moves.current = moveAll;
  const focus = () => box.current?.focus({ preventScroll: true });
  // While a question is open nothing behind it can take the focus: the keys come back to the files once it is gone.
  const hadAsked = useRef(false);
  useEffect(() => { if (hadAsked.current && !asked) box.current?.focus({ preventScroll: true }); hadAsked.current = !!asked; }, [asked]);
  const named = useCallback((key: string, name: string | null) => { setNaming(null); box.current?.focus({ preventScroll: true }); if (!name) return; const f = key.slice(key.indexOf(':') + 1); moves.current([[f, `${dir(f)}/${name}`]]); }, []);
  const make = (name: string | null) => { setNewFolder(false); focus(); if (name) void alone(async () => { const f = `${now.current.folder}/${name}`, r = await side.makeFolder(f); await ask.current(); if (r.ok) { look({ folder: f, only: 'all' }); setFind(''); setChosen(new Set()); } else say(r.reason, true); }); };
  const remove = (sure: boolean) => {
    const files = pathsOf(picked);
    if (!files.length || readOnly) return;
    if (!sure && (picked.length > 1 || picked.some(e => e.is === 'folder' || (e.is === 'file' && e.uses)))) { setAsked('remove'); return; }
    setAsked(null); focus();
    const next = entries.slice(Math.max(...picked.map(e => at.get(e.key)!)) + 1).find(e => e.is !== 'live')?.key ?? null;
    void alone(async () => { const r = await side.remove(files); await ask.current(); if (!r.ok) { say(r.reason, true); return; } setChosen(new Set(next ? [next] : [])); setHere(next); say(files.length === 1 ? `${base(files[0]!)} is in the ${TRASH}.` : `${files.length} are in the ${TRASH}.`); });
  };
  const replace = (file: string) => void alone(async () => { const r = await working(`Replacing ${base(file)}`, w => side.replace(file, null, w)); await ask.current(); if (r.ok) { const c = sameFile(r.file) === sameFile(file) ? '' : inCode(file); choose([r.file]); say([`Replaced. The old one is in the ${TRASH}.`, c].filter(Boolean).join(' '), !!c); } else say(r.reason, true); });
  /** One click for all of them: each comes into the project, and what used it takes the file. */
  const bringFonts = () => void alone(async () => {
    const bad: string[] = [], got: [PcFontUse, PcFace][] = [];
    for (const f of pcFonts(now.current.project)) {
      const r = await working('Copying', () => side.font!(f.name, f.bold, f.italic));
      if (r.ok) got.push([f, r]); else if (r.reason) bad.push(r.reason);
    }
    await ask.current();
    // One step to undo.
    const edits = got.flatMap(([f, r]) => useFontFile(now.current.project, f, r)), no = edits.length ? tell.current(edits) : undefined, n = got.length;
    if (no) bad.push(no.reason);
    if (bad.length) say([...new Set(bad)].join(' '), true); else if (n) say(`${n} ${n === 1 ? 'font is' : 'fonts are'} in the project.`);
  });
  const findIt = useCallback((key: string) => { setChosen(new Set([key])); setHere(key); setAsked({ find: key.slice('gone:'.length) }); }, []);
  const taken = (file: string, by: string) => { setAsked(null); focus(); const edits = useInstead(now.current.project, file, by), r = edits.length ? onEdit(edits) : undefined; if (r) { say(r.reason, true); return; } choose([by]); say(`${base(by)} takes its place.`); };
  const bringFor = (file: string) => { setAsked(null); focus(); void alone(async () => {
    const home = dir(file), r = await working('Copying', w => side.bring(now.current.folders.includes(home) ? home : ALL, null, w));
    await ask.current();
    if (!r.ok) { say(r.reason, true); return; }
    const by = r.files.find(f => guess(f) === guess(file));
    if (by) taken(file, by); else say('This is another kind of file. It is in the project now, and nothing uses it.', true);
  }); };
  // ── a light one of a file that is too large ───────────────────────
  const single = picked.length === 1 && picked[0]!.is === 'file' ? picked[0]!.item : null, heavy = single && side.fit && (single.kind === 'image' || single.kind === 'model' || single.kind === 'sky') ? single : null;
  const has = useCallback((file: string) => items.some(i => sameFile(i.file) === sameFile(file)), [items]), origin = heavy && madeFrom(heavy.file, has), source = heavy && (origin?.file ?? heavy.file), stamp = heavy && `${source} ${items.find(i => i.file === source)?.modified}`;
  const [weighed, setWeighed] = useState<{ stamp: string; is: Weight } | null>(null);
  useEffect(() => { if (!source || !stamp || !side.weigh) return; let on = true; void side.weigh(source).then(is => { if (on) setWeighed(is && { stamp, is }); }, () => {}); return () => { on = false; }; }, [side, source, stamp]);
  const weight = weighed && weighed.stamp === stamp ? weighed.is : null, fits = useMemo(() => (heavy && weight ? suggest(slow, weight, usesFor(heavy.file).filter(u => !u.code && !u.folder)) : null), [heavy, weight, slow, usesFor]);
  const fitNote = !heavy ? '' : origin ? `A light one of ${base(origin.file)}: its pictures are at most ${origin.size}.` : fits && noFit(heavy.file) || '';
  const makeFit = (file: string, size: number) => { setAsked(null); focus(); void alone(async () => {
    const plan = fitPlan(now.current.project, file, size, has), r = await working(`Making ${base(plan.from)} fit`, w => side.fit!(plan.from, plan.to, { size, role: plan.role }, w));
    await ask.current();
    if (!r.ok) { say(r.reason, true); return; }
    // The piece may have been changed meanwhile: it is asked again which nodes use it.
    const edits = useInstead(now.current.project, file, r.file), no = edits.length ? tell.current(edits) : undefined;
    if (no) { say(no.reason, true); return; }
    const code = usesOf(now.current.project).filter(u => u.code && sameFile(u.file) === sameFile(file)).length > 0;
    choose([r.file]); say(`${base(r.file)} takes its place. The original stays here.${code ? ` ${codeKeeps(file)}` : ''}`, code);
  }); };
  const codeKeeps = (file: string): string => { const n = [...new Set(uses.filter(u => u.code && sameFile(u.file) === sameFile(file)).map(u => describeUse(now.current.project, u).name))]; return n.length ? `The code of ${n.slice(0, 3).join(', ')}${n.length > 3 ? ` and ${n.length - 3} more` : ''} still names ${base(file)}: change it there.` : ''; };
  const placeThem = () => { const l = thingsOf(picked); if (l.length && !readOnly) onPlace?.(l); };
  const open = (f: string) => { look({ folder: f }); setChosen(new Set()); setHere(null); };

  const acts = ((): Act[] => {
    const one = picked.length === 1 ? picked[0]! : null, out: Act[] = [], file = one?.is === 'file' ? one.item.file : null, paths = pathsOf(picked);
    if (one?.is === 'gone') return readOnly ? [] : [{ name: 'Find it…', key: 'Enter', do: () => findIt(one.key) }];
    if (one?.is === 'folder') out.push({ name: 'Open', key: 'Enter', do: () => open(one.folder) });
    if (onPlace && !readOnly && thingsOf(picked).length) out.push({ name: 'Put on the canvas', key: 'Enter', do: placeThem });
    if (!readOnly && one && paths.length) out.push({ name: 'Rename', key: 'F2', do: () => setNaming({ key: one.key }) });
    if (!readOnly && file) out.push({ name: 'Replace…', do: () => replace(file) });
    if (!readOnly && file && fits && !noFit(file) && !usesFor(file).some(u => u.folder)) out.push({ name: origin ? 'Another size…' : 'Make it fit…', do: () => setAsked({ fit: file }) });
    if (!readOnly && file && origin && usesFor(file).some(u => !u.code && !u.folder)) out.push({ name: 'Use the original', do: () => taken(file, origin.file) });
    if (one && paths.length) out.push({ name: SHOW, do: () => side.reveal(paths[0]!) });
    if (!readOnly && paths.length) out.push({ name: 'Delete', key: 'Delete', do: () => remove(false) });
    return out;
  })();

  // ── the list: only what is in sight is drawn ──────────────────────
  const [room, setRoom] = useState({ w: 0, h: 0, top: 0 });
  useLayoutEffect(() => {
    const e = box.current!;
    // In steps, so that not each pixel of a scroll draws again.
    const see = () => setRoom(r => { const n = { w: e.clientWidth, h: e.clientHeight, top: Math.floor(e.scrollTop / 20) * 20 }; return n.w === r.w && n.h === r.h && n.top === r.top ? r : n; }), o = new ResizeObserver(see);
    see(); o.observe(e); e.addEventListener('scroll', see, { passive: true });
    return () => { o.disconnect(); e.removeEventListener('scroll', see); };
  }, []);
  const rows = view.look === 'list', kept = view.look === 'list' ? 'small' : view.look, inner = Math.max(0, room.w - 2 * PAD), cols = rows ? 1 : Math.max(1, Math.floor((inner + GAP) / (WIDE[kept] + GAP))), wide = rows ? inner : Math.floor((inner - (cols - 1) * GAP) / cols), pic = Math.round(wide * 9 / 16), step = rows ? ROW : pic + TEXT[kept] + GAP;
  const total = Math.ceil(entries.length / cols) * step + 2 * PAD, a = Math.max(0, Math.floor((room.top - PAD) / step) - 1) * cols, b = Math.min(entries.length, (Math.ceil((room.top + room.h) / step) + 2) * cols), shown = room.w ? entries.slice(a, b) : [];
  // The one whose name is being written stays, however far one scrolls: a field that goes takes the text with it. In its order, so that no other one moves in the page.
  const writing = naming && !naming.tree ? at.get(naming.key) : undefined, tiles = shown.map((_, n) => a + n);
  if (writing !== undefined && room.w) { if (writing < a) tiles.unshift(writing); else if (writing >= b) tiles.push(writing); }
  useEffect(() => { box.current!.scrollTop = 0; }, [folder, view.only, view.sort, find]);
  // Also what was just brought or renamed, which may stand far below.
  const stand = here === null ? undefined : at.get(here);
  useEffect(() => { if (stand === undefined) return; const e = box.current!, y = PAD + Math.floor(stand / cols) * step; if (y < e.scrollTop) e.scrollTop = y - PAD; else if (y + step > e.scrollTop + e.clientHeight) e.scrollTop = y + step - e.clientHeight; }, [stand, cols, step]);

  const pick = (key: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    setHere(key);
    if (e.shiftKey && from.current && at.has(from.current)) { const p = at.get(from.current)!, q = at.get(key)!; setChosen(new Set(entries.slice(Math.min(p, q), Math.max(p, q) + 1).map(x => x.key))); return; }
    from.current = key;
    if (e.ctrlKey || e.metaKey) setChosen(s => { const n = new Set(s); if (!n.delete(key)) n.add(key); return n; }); else setChosen(new Set([key]));
  };
  const enter = (e: Entry) => { if (e.is === 'folder') open(e.folder); else if (e.is === 'gone') { if (!readOnly) findIt(e.key); } else placeThem(); };
  const key = (e: Key) => {
    if (e.target !== box.current) return;
    const i = stand ?? -1, last = entries.length - 1, page = Math.max(1, Math.floor(room.h / step)) * cols, ctrl = e.ctrlKey || e.metaKey;
    // Down from a row that has less below it: the last one, as in the Explorer.
    const down = i + cols > last && Math.floor(i / cols) < Math.floor(last / cols) ? last : i + cols;
    const to = ({ ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: down, ArrowUp: i - cols, Home: 0, End: last, PageDown: Math.min(last, i + page), PageUp: Math.max(0, i - page) } as Record<string, number>)[e.key];
    if (to !== undefined && !ctrl && !e.altKey) { const n = entries[i < 0 ? (e.key === 'End' ? last : 0) : to < 0 || to > last ? i : to]; if (n) pick(n.key, { ...PLAIN, shiftKey: e.shiftKey }); }
    else if (e.key === 'Enter') { if (picked.length === 1) enter(picked[0]!); else placeThem(); }
    else if (e.key === 'F2') { if (!readOnly && picked.length === 1 && pathsOf(picked).length) setNaming({ key: picked[0]!.key }); }
    // The key that a Mac calls "delete". With nothing chosen it leads up, as on the others.
    else if (e.key === 'Delete' || (MAC && e.key === 'Backspace' && picked.length)) remove(false);
    else if (ctrl && e.key.toLowerCase() === 'a') setChosen(new Set(entries.map(x => x.key)));
    else if (e.key === 'Escape') { if (chosen.size) setChosen(new Set()); else if (find) setFind(''); else return; }
    else if (e.key === 'Backspace') { if (folder === ALL) return; open(dir(folder)); }
    else if (e.key.length === 1 && e.key !== ' ' && !ctrl && !e.altKey) { const c = e.key; search.current!.focus(); setFind(f => f + c); }
    else return;
    e.preventDefault(); e.stopPropagation();
  };

  // ── the mouse ─────────────────────────────────────────────────────
  const keyAt = (t: EventTarget) => (t as Element).closest<HTMLElement>('[data-key]')?.dataset.key;
  const drag = (e: DragEvent) => {
    const k = keyAt(e.target);
    if (!k || !at.has(k)) return;
    const l = chosen.has(k) ? picked : [entries[at.get(k)!]!], t = thingsOf(l), paths = pathsOf(l);
    if (!chosen.has(k)) pick(k, PLAIN);
    if (!t.length && !paths.length) { e.preventDefault(); return; }
    if (t.length) e.dataTransfer.setData(DRAG, JSON.stringify({ items: t }));
    if (paths.length && !readOnly) e.dataTransfer.setData(FOLDER, JSON.stringify(paths));
    e.dataTransfer.effectAllowed = 'copyMove';
  };
  /** Files of this PC go into the folder under the mouse, or into the one that is open; our own only into a folder. */
  const over = (e: DragEvent) => {
    const own = e.dataTransfer.types.includes(FOLDER), pc = !own && e.dataTransfer.types.includes('Files');
    if (!own && !pc) return;
    // Always ours: otherwise the window would open a file that is dropped beside the list.
    e.preventDefault(); e.stopPropagation();
    const to = readOnly || (pc && work) ? null : (e.target as Element).closest<HTMLElement>('[data-folder]')?.dataset.folder ?? (pc ? folder : null);
    e.dataTransfer.dropEffect = !to ? 'none' : pc ? 'copy' : 'move'; setDrop(to);
  };
  const dropped = (e: DragEvent) => {
    const to = drop, own = e.dataTransfer.getData(FOLDER), files = [...e.dataTransfer.files];
    setDrop(null);
    if (!own && !files.length) return;
    e.preventDefault(); e.stopPropagation();
    if (!to || readOnly) return;
    if (own) moveAll((JSON.parse(own) as string[]).filter(f => dir(f) !== to && !isIn(`${to}/`, f)).map(f => [f, `${to}/${base(f)}`])); else bring(files, to);
  };
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => { if (!(e.target as Element).closest?.('.f-menu')) setMenu(null); }, esc = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); setMenu(null); };
    addEventListener('pointerdown', away, true); addEventListener('wheel', away, true); addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('wheel', away, true); removeEventListener('keydown', esc, true); };
  }, [menu]);

  const line = (f: string): ReactNode => {
    const own = folders.filter(x => dir(x) === f).sort(byName), shut = view.shut.includes(f), k = `folder:${f}`;
    return <div key={f}><div className={`f-line${folder === f ? ' f-on' : ''}${drop === f ? ' f-drop' : ''}`} data-folder={f} style={{ paddingLeft: 4 + (f.split('/').length - 1) * 12 }} draggable={!readOnly && f !== ALL && naming?.key !== k} onDragStart={e => { e.dataTransfer.setData(FOLDER, JSON.stringify([f])); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrop(null)}>
      {f !== ALL && own.length ? <button type="button" className="f-fold" aria-label={`${shut ? 'Open' : 'Fold'} ${base(f)}`} aria-expanded={!shut} onClick={() => look({ shut: shut ? view.shut.filter(x => x !== f) : [...view.shut, f] })}><Sign of={shut ? 'shut' : 'open'} /></button> : <span className="f-fold" />}
      {naming?.tree && naming.key === k ? <Name name={base(f)} end="" onDone={n => named(k, n)} /> : <button type="button" className="f-go" aria-current={folder === f} title={f === ALL ? 'Everything in the project' : `${base(f)} (F2: another name)`} onClick={() => open(f)} onKeyDown={e => { if (e.key !== 'F2' || f === ALL || readOnly) return; e.preventDefault(); e.stopPropagation(); setNaming({ key: k, tree: true }); }}><span>{f === ALL ? 'All content' : base(f)}</span>{f === ALL && gone.length > 0 && <em title={`${gone.length} not found`}>!</em>}<i>{counts.get(f) ?? 0}</i></button>}
    </div>{!shut && own.map(line)}</div>;
  };
  const doomed = asked === 'remove' ? pathsOf(picked) : [], hurt = doomed.length ? uses.filter(u => doomed.some(d => isSame(u.file, d))) : [];
  const lost = asked !== null && asked !== 'remove' && 'find' in asked ? asked.find : null, fitting = asked !== null && asked !== 'remove' && 'fit' in asked ? asked.fit : null, bare = !!list && !items.length && !gone.length && !find && view.only !== 'live' && entries.every(e => e.is === 'live'), percent = work?.total ? Math.round(100 * work.done / work.total) : null;

  return <PicturesContext.Provider value={pictures}><section className="ixf" aria-label="Content" onDragOver={over} onDrop={dropped} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null); }}>
    <div className="f-bar">
      {!readOnly && <><button type="button" className="f-bt f-import" disabled={!!work} title="Copy films, images, 3D models, 3D scenes and fonts into the project" onClick={() => bring(null, folder)}><Sign of="bring" /><span>Import…</span></button><button type="button" className="f-ic f-new" title="New folder" aria-label="New folder" onClick={() => setNewFolder(true)}><Sign of="add" /></button></>}
      <select className="f-where" aria-label="Folder" value={folder} onChange={e => open(e.target.value)}>{[ALL, ...folders].map(f => <option key={f} value={f}>{f === ALL ? 'All content' : f.slice(ALL.length + 1).replaceAll('/', ' / ')}</option>)}</select>
      <label className="f-search"><Sign of="find" /><input ref={search} type="search" value={find} placeholder="Find" aria-label="Find" spellCheck={false} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'Enter') { const x = entries[0]; focus(); if (x) pick(x.key, PLAIN); } else if (e.key === 'Escape') { setFind(''); focus(); } else return; e.preventDefault(); e.stopPropagation(); }} /></label>
      <div className="f-only" role="group" aria-label="Show">{ONLY.filter(o => o[0] !== 'live' || side.live).map(([o, name]) => <button key={o} type="button" aria-pressed={view.only === o} onClick={() => look({ only: o })}>{name}</button>)}</div>
      <select className="f-sort" aria-label="Order" value={view.sort} onChange={e => look({ sort: e.target.value as Sort })}>{SORTS.map(([s, name]) => <option key={s} value={s}>{name}</option>)}</select>
      <div className="f-looks" role="group" aria-label="Size">{LOOKS.map(l => <button key={l} type="button" aria-pressed={view.look === l} title={LOOK_NAMES[l]} aria-label={LOOK_NAMES[l]} onClick={() => look({ look: l })}><Sign of={l satisfies SignName} /></button>)}</div>
    </div>
    <div className="f-body">
      <nav className="f-tree" aria-label="Folders">{line(ALL)}</nav>
      <div className="f-middle">
        {newFolder && <div className="f-say"><span>New folder</span><Name name="" end="" onDone={make} /></div>}
        {work && <div className="f-say f-work" role="progressbar" aria-label={work.what} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}><i style={{ width: `${percent ?? 0}%` }} /><span>{work.what}</span><b>{percent === null ? '…' : `${percent} %`}</b><button type="button" className="f-bt" onClick={() => work.stop.abort()}>Cancel</button></div>}
        {(says || wrong) && <div className={`f-say${says?.bad || wrong ? ' f-bad' : ''}`} role={says?.bad || wrong ? 'alert' : 'status'}><span>{says?.text ?? wrong}</span>{says && <button type="button" className="f-ic" aria-label="Close" onClick={() => setSays(null)}><Sign of="close" /></button>}</div>}
        {pc.length > 0 && !work && !says && (view.only === 'all' || view.only === 'font') && folder === ALL && <div className="f-say f-pc" role="status"><span>Only on this PC: {[...new Set(pc.map(f => f.name))].join(', ')}. On another PC the text looks different.</span>{!readOnly && side.font && <button type="button" className="f-bt" onClick={bringFonts}>Copy into the project</button>}</div>}
        <div ref={box} className={`f-list${drop === folder ? ' f-drop' : ''}`} role="listbox" aria-multiselectable aria-label="Files" tabIndex={0} aria-activedescendant={stand === undefined ? undefined : `f-${stand}`} onKeyDown={key} onDragStart={drag} onDragEnd={() => setDrop(null)}
          onClick={e => { if ((e.target as Element).closest('[data-find]')) return; const k = keyAt(e.target); if (k) pick(k, e); else setChosen(new Set()); }} onDoubleClick={e => { const k = keyAt(e.target), x = k === undefined ? undefined : entries[at.get(k)!]; if (x && !(e.target as Element).closest('[data-find]')) enter(x); }}
          onContextMenu={e => { e.preventDefault(); const k = keyAt(e.target); if (!k) return; if (!chosen.has(k)) pick(k, PLAIN); setMenu({ x: e.clientX, y: e.clientY }); }}>
          <div className="f-all" role="none" style={{ height: entries.length ? total : 0 }}>{tiles.map(i => { const e = entries[i]!; return <Tile key={e.key} e={e} id={`f-${i}`} look={rows ? 'row' : 'tile'} on={chosen.has(e.key)} here={here === e.key} naming={naming?.key === e.key && !naming.tree} drop={e.is === 'folder' && drop === e.folder} high={pic} left={PAD + (i % cols) * (wide + GAP)} top={PAD + Math.floor(i / cols) * step} width={wide} height={step - (rows ? 0 : GAP)} onName={named} onFind={findIt} />; })}</div>
          {/* Live pictures of the network are there before the first file: the invitation stands under them. */}
          {list && (!entries.length || bare) && <div className="f-none" style={entries.length ? { top: total, bottom: 'auto' } : undefined}>{bare ? <><Sign of="bring" /><p>Drop films, images, 3D or fonts here</p>{!readOnly && <button type="button" className="f-bt f-main" disabled={!!work} onClick={() => bring(null, folder)}>Import…</button>}</> : <p>{find ? `Nothing here is called "${find}"` : view.only === 'live' ? 'Nobody sends a live picture now' : folder !== ALL && view.only === 'all' ? 'This folder is empty. Drop files here' : 'Nothing of this kind here'}</p>}</div>}
        </div>
        {side.sketches && <SketchBar of={side.sketches} readOnly={!!readOnly} busy={!!work} run={(what, f) => void alone(async () => { const r = await working(what, f); if (!r.ok) say(r.reason, true); else if ((r as { said?: string }).said) say((r as { said?: string }).said!, true); })} />}
      </div>
      <Details side={side} project={project} chosen={picked} usesOf={usesFor} acts={acts} note={fitNote} onGo={onGo} />
    </div>
    {menu && acts.length > 0 && <div className="f-menu" role="menu" ref={e => { if (!e) return; const r = e.getBoundingClientRect(); e.style.left = `${Math.max(4, Math.min(menu.x, innerWidth - r.width - 4))}px`; e.style.top = `${Math.max(4, Math.min(menu.y, innerHeight - r.height - 4))}px`; }}>{acts.map(x => <button key={x.name} type="button" role="menuitem" onClick={() => { setMenu(null); x.do(); }}><span>{x.name}</span><i>{x.key}</i></button>)}</div>}
    {asked === 'remove' && <Sure title={doomed.length === 1 ? `Delete ${base(doomed[0]!)}?` : `Delete ${doomed.length} things?`} yes={`To the ${TRASH}`} onYes={() => remove(true)} onAway={() => { setAsked(null); focus(); }}>
      {hurt.length ? <><p>Used here. Nothing would be seen there:</p><ul>{hurt.slice(0, 5).map((u, i) => { const n = describeUse(project, u); return <li key={i}><b>{n.name}</b> {n.where}</li>; })}{hurt.length > 5 && <li>and {hurt.length - 5} more</li>}</ul></> : <p>Nothing uses {doomed.length === 1 ? 'it' : 'them'}.</p>}</Sure>}
    {fitting !== null && weight && fits && <Fit file={origin?.file ?? fitting} weight={weight} first={fits.to} seen={fits.px} now={origin?.size ?? null} uses={usesFor(fitting).filter(u => !u.code).length} code={codeKeeps(fitting)} onYes={n => makeFit(fitting, n)} onAway={() => { setAsked(null); focus(); }} />}
    {lost !== null && <Find file={lost} kind={guess(lost)} items={items} uses={usesFor(lost).length} onTake={by => taken(lost, by)} onBring={() => bringFor(lost)} onAway={() => { setAsked(null); focus(); }} />}
  </section></PicturesContext.Provider>;
}
