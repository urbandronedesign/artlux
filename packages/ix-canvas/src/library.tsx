// The Library, at the left of the canvas: building blocks from ArtLux, from this PC and from the team, and the nodes of the browser. One takes a thing with the hand, or with Enter.
import { createContext, Fragment, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { BLOCK_SHELVES, PATCH_SHELF } from '@artlux/ix-contracts';
import type { LibraryKind, LibraryView, Need, Project, Value } from '@artlux/ix-contracts';
import { PuckTable } from '@artlux/ix-puck';
import { short } from './add.tsx';
import { gesture, useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import type { At } from './gesture.ts';
import { Act, Ask, Bt } from './fields.tsx';
import { HelpContext, HelpMark } from './helper.tsx';
import { FamilyMark } from './icons.tsx';
import type { BlocksSide, TryRun } from './library-host.ts';
import { write } from './live.ts';
import { family, machineAt } from './model.ts';
import { place, placeAlone, spotAt } from './placing.ts';
import type { Item } from './placing.ts';
import { scoreWord, wordsOf } from '@artlux/ix-contracts';
import { BEST, findNodes, headed, LAST, nothing, shelves } from './search.ts';
import type { Found } from './search.ts';
import { tryBlock } from './try-block.ts';
import { textOf } from './values.ts';

export const BlocksContext = createContext<BlocksSide | undefined>(undefined);
const NONE: readonly LibraryView[] = [], never = () => () => {};
/** The libraries as they are now. */
export function useViews(): readonly LibraryView[] {
  const side = useContext(BlocksContext);
  return useSyncExternalStore(useCallback((f: () => void) => side?.onChange(f) ?? never(), [side]), () => side?.views ?? NONE);
}
export const NEEDED: Record<Need, string> = { film: 'a film', picture: 'a picture', model: 'a model', puck: 'a puck', table: 'a table', light: 'a light', touch: 'touch', sound: 'a sound', camera: 'a camera', microphone: 'a microphone', people: 'people on a floor' };
const NAMES: Record<LibraryKind, string> = { artlux: 'ArtLux', mine: 'Mine', team: 'Team' }, KINDS: LibraryKind[] = ['artlux', 'mine', 'team'];
const HERE = 'In this project', MOST = 60;

type Block = LibraryView['blocks'][number];
type Line = { key: string; name: string; about: string; item: Item; from?: LibraryView; block?: Block; node?: Found; /** The name of its group, on the first of the group. */ head?: string };
interface Shelf { name: string; lines: Line[]; /** Folded at first. */ shut?: true }
const lineOf = (v: LibraryView, b: Block): Line => ({ key: `${v.id}/${b.card.id}`, name: b.card.name, about: b.card.sheet.about ?? '', item: { library: v.id, block: b }, from: v, block: b });
const nodeLine = (f: Found): Line => ({ key: f.key, name: f.name, about: short(f.about), item: { found: f }, node: f });
const ofShelf = (v: LibraryView | undefined, name: string) => (v?.blocks ?? []).filter(b => (b.card.sheet.shelf ?? (b.card.main.as === 'puck' ? 'Controls' : 'Tell')) === name).map(b => lineOf(v!, b));

/** What stands in the list. In the first page building blocks come first, inside a block the patches and the nodes. */
function shelvesOf(project: Project, path: string, lib: Parameters<typeof shelves>[2], recent: readonly string[], views: readonly LibraryView[], from: LibraryKind): Shelf[] {
  const view = views.find(v => v.kind === from), root = path === 'root', blocks = BLOCK_SHELVES.map((name): Shelf => ({ name, lines: ofShelf(view, name) })), patches: Shelf = { name: PATCH_SHELF, lines: ofShelf(view, PATCH_SHELF) };
  if (from !== 'artlux') return [...(root ? [...blocks, patches] : [patches, ...blocks])].filter(s => s.lines.length);
  const own = (k: string) => k.startsWith('block:') || k.startsWith('puck:'), all = shelves(project, path, lib, recent).filter(s => s.name !== BEST && s.name !== LAST).map(s => ({ name: s.name, groups: s.groups.map(g => ({ ...g, items: g.items.filter(f => f.key !== 'new channel') })) }));
  const here: Shelf = { name: HERE, lines: all.flatMap(s => s.groups.flatMap(g => g.items).filter(f => own(f.key) && !f.not)).map(nodeLine) }, nodes = all.map((s): Shelf => ({ name: s.name, lines: headed(s.groups, f => !own(f.key) && !f.not).map(x => ({ ...nodeLine(x.f), ...(x.head !== undefined && { head: x.head }) })), shut: true }));
  // Two shelves of blocks and of nodes may have one name: the nodes say what they are.
  const named = nodes.map(s => (blocks.some(b => b.name === s.name) ? { ...s, name: `${s.name}: nodes` } : s));
  return (root ? [...blocks, here, { ...patches, shut: true as const }, ...named] : [patches, here, ...named, ...blocks.map(b => ({ ...b, shut: true as const }))]).filter(s => s.lines.length);
}
function found(project: Project, path: string, lib: Parameters<typeof shelves>[2], views: readonly LibraryView[], text: string): Shelf[] {
  const words = wordsOf(text), all = views.flatMap((v, i) => v.blocks.map(b => { const s = b.card.sheet, points = words.map(w => scoreWord(w, { key: b.card.id, name: b.card.name, where: s.shelf ?? '', tags: s.tags ?? [], about: s.about ?? '' })); return { line: lineOf(v, b), patch: s.shelf === PATCH_SHELF, i, n: points.every(Boolean) ? points.reduce((x, y) => x + y, 0) : 0 }; })).filter(x => x.n).sort((a, b) => b.n - a.n || a.i - b.i);
  const blocks: Shelf = { name: 'Blocks', lines: all.filter(x => !x.patch).map(x => x.line) }, patches: Shelf = { name: PATCH_SHELF, lines: all.filter(x => x.patch).map(x => x.line) }, nodes: Shelf = { name: 'Nodes', lines: findNodes(project, path, lib, text).filter(f => f.key !== 'new channel').slice(0, MOST).map(nodeLine) };
  return (path === 'root' ? [blocks, patches, nodes] : [patches, nodes, blocks]).filter(s => s.lines.length);
}

const keyOf = (l: Line | undefined) => l?.key;
/** Does what was just put, the state and the block it plays, lie outside of what one sees? */
function unseen(api: CanvasApi): boolean {
  const s = api.now.get().sel, v = api.view.get(), cv = document.querySelectorAll('.ixc:not([inert]) .pane')[v.active]?.querySelector('.cv');
  if (!cv || !s || (s.is !== 'state' && s.is !== 'nodes')) return false;
  const play = s.is === 'state' ? machineAt(api.project, s.at)?.states[s.id]?.play : undefined, r = cv.getBoundingClientRect();
  return (s.is === 'nodes' ? s.ids.map(id => `[data-n="${id}"]`) : [`[data-state="${s.id}"]`, ...(play !== undefined ? [`[data-n="${play}"]`] : [])]).some(q => {
    const b = cv.querySelector(q)?.getBoundingClientRect();
    return !!b && (b.left < r.left || b.top < r.top || b.right > r.right || b.bottom > r.bottom);
  });
}
export const LibraryPanel = memo(function LibraryPanel({ project, path, close, begun }: { project: Project; /** The graph one looks at. */ path: string; close: () => void; /** Something was put where one does not see it, or in an empty piece: all of it is to be seen. */ begun: () => void }) {
  const api = useApi(), side = useContext(BlocksContext)!, views = useViews(), help = useContext(HelpContext), from = useStore(api.view, v => v.lib?.from ?? 'artlux'), recent = useStore(api.view, v => v.recent), me = useId(), list = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(''), [at, setAt] = useState<string | undefined>(), [folds, setFolds] = useState<Record<string, boolean>>({}), [held, setHeld] = useState<{ item: Item; name: string } | null>(null);
  // While a value is dragged the project changes in every image, and the list does not: only its parts and their names count.
  const parts = JSON.stringify([project.blocks, project.pucks].map(r => Object.keys(r).map(k => [k, r[k]!.name])));
  const shown = useMemo(() => (text.trim() ? found(project, path, api.lib, views, text) : shelvesOf(project, path, api.lib, recent ?? [], views, from)), [parts, path, views, text, from, recent, api]);
  const fold = (s: Shelf) => `${path === 'root' ? '' : 'in '}${from} ${s.name}`, open = (s: Shelf) => !!text.trim() || (folds[fold(s)] ?? !s.shut), lines = shown.flatMap(s => (open(s) ? s.lines : [])), chosen = shown.flatMap(s => s.lines).find(l => l.key === at), view = views.find(v => v.kind === from);
  const pick = (l: Line | undefined) => { setAt(keyOf(l)); requestAnimationFrame(() => list.current?.querySelector('.card.on')?.scrollIntoView({ block: 'nearest' })); };
  const put = (l: Line) => { if (l.node?.not) return api.say(`Not here: ${l.node.not}`); const bare = !Object.keys(api.project.root.nodes).length; setAt(l.key); if (placeAlone(api, l.item)) setTimeout(() => { if (bare || unseen(api)) begun(); }, 60); };
  /** `begun`: taken with a click, and put down with the next one. */
  const take = (l: Line, e: At, inHand = false) => {
    if (l.node?.not || api.readOnly) return;
    const light = (e: HTMLElement | null) => { for (const x of document.querySelectorAll('.drop')) if (x !== e) x.classList.remove('drop'); e?.classList.add('drop'); }, end = () => { light(null); setHeld(null); };
    gesture(e, {
      move: ev => {
        setHeld(was => was ?? { item: l.item, name: l.name });
        const s = spotAt(api, ev.clientX, ev.clientY, l.item), g = ghost.current;
        light(s && !s.no && !s.e.matches('.cv') ? s.e : null);
        if (g) { g.style.translate = `${Math.min(ev.clientX + 10, innerWidth - 260)}px ${ev.clientY + 12}px`; g.classList.toggle('no', !s?.spot); write(g.firstElementChild as HTMLElement, s?.says ?? l.name); }
      },
      up: (ev, moved) => { end(); if (!moved && !inHand) return; const s = spotAt(api, ev.clientX, ev.clientY, l.item); if (s?.spot) place(api, l.item, s.spot); else if (s) api.say(s.says); },
      cancel: end,
    }, undefined, inHand);
  };
  const key = (e: React.KeyboardEvent) => {
    const field = (e.target as Element).matches('input'), by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, i = lines.findIndex(l => l.key === at), stop = () => { e.preventDefault(); e.stopPropagation(); };
    if ((e.target as Element).closest('button, [role=alertdialog]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (by) { stop(); pick(lines[Math.min(lines.length - 1, Math.max(0, i + by))]); }
    else if (e.key === 'Enter') { stop(); const l = chosen ?? (field ? lines[0] : undefined); if (l) put(l); }
    else if (e.key === '/' && !field) { stop(); list.current!.parentElement!.querySelector('input')!.focus(); }
    else if (e.key === 'F1' && help) { stop(); help.open(chosen?.node && help.has(chosen.node.key) ? chosen.node.key : 'block'); }
    else if (e.key === 'Escape') { if (field && text) { stop(); setText(''); } else { stop(); e.currentTarget.closest<HTMLElement>('.ixc')?.focus({ preventScroll: true }); } }
    else if (e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
  };
  const id = (k: string) => `${me}-${k.replace(/[^\w-]/g, '_')}`, team = from === 'team' && !view, foot = !text.trim() && from !== 'artlux' && view;
  const choose = async () => { const r = await side.chooseTeam!(); if (!r.ok && r.why) api.say(r.why); };
  const takeBack = async (block: string, name: string, version: number) => { const r = await side.back!(view!.id, block, version); if (r.ok) api.say(`${name} is back, as it was in version ${version}`); else if (r.why) api.say(r.why); };
  return <section className="lib" aria-label="Library" onKeyDown={key}>
    <header><input value={text} role="combobox" aria-expanded aria-autocomplete="list" aria-controls={`${me}-list`} aria-activedescendant={chosen && lines.includes(chosen) ? id(chosen.key) : undefined} placeholder="Search blocks and nodes" aria-label="Search the Library" spellCheck={false} onChange={e => { setText(e.currentTarget.value); setAt(undefined); }} /><button className="x" title="Close (B)" aria-label="Close the Library" onClick={close}>✕</button></header>
    {!text.trim() && <div className="tabs" role="tablist" aria-label="Where from">{KINDS.map(k => <button key={k} role="tab" aria-selected={k === from} className={k === from ? 'on' : ''} onClick={() => { setAt(undefined); api.view.set({ lib: { on: true, from: k } }); }}>{NAMES[k]}</button>)}</div>}
    <div ref={list} className="cards-of" role="listbox" id={`${me}-list`} tabIndex={0} aria-label="Blocks and nodes" aria-activedescendant={chosen && lines.includes(chosen) ? id(chosen.key) : undefined}>
      {view?.away && !text.trim() && <p className="says">{view.away}</p>}
      {view?.reading && !text.trim() && <p className="says" role="status">{view.reading.all ? `Reading: ${view.reading.done} of ${view.reading.all}` : 'Reading'}</p>}
      {shown.map(s => <div key={s.name} role="group" aria-label={s.name}>
        <h4>{text.trim() ? s.name : <button tabIndex={-1} aria-expanded={open(s)} onClick={() => { const f = fold(s), was = open(s); setFolds(x => ({ ...x, [f]: !was })); }}><i>{open(s) ? '▾' : '▸'}</i>{s.name}</button>}</h4>
        {open(s) && s.lines.map(l => <Fragment key={l.key}>{l.head && <p className="group">{l.head}</p>}<Card line={l} on={l.key === at} id={id(l.key)} where={!!text.trim() && !!l.from && l.from.kind !== 'artlux' ? NAMES[l.from.kind] : undefined} onTake={e => { setAt(l.key); if (!e.button) take(l, e); }} onPut={() => put(l)} /></Fragment>)}</div>)}
      {!shown.length && (text.trim() ? <p className="says">{views.some(v => v.reading) ? 'Nothing by that name so far: a library is still being read.' : nothing(text)}</p>
        : team ? <><p className="says">A folder that all of you reach, for the blocks of the team.</p>{side.chooseTeam && <p className="buttons"><Bt onClick={() => void choose()}>Choose the folder…</Bt></p>}</>
        : !view?.away && !view?.reading && !view?.broken.length && <p className="says">Nothing is kept here yet. Choose a block on the canvas, then <b>Keep in the Library</b> at the right.</p>)}
      {!text.trim() && !!view?.broken.length && <details className="bad"><summary>{view.broken.length === 1 ? 'One block cannot be read' : `${view.broken.length} blocks cannot be read`}</summary>{view.broken.map(b => <div key={b.folder}><p><b>{b.back ? `${b.back.name} is damaged.` : b.folder}</b> {b.why}</p>{b.back?.versions.length && view.canWrite && side.back ? <p className="buttons"><Bt onClick={() => void takeBack(b.back!.block, b.back!.name, b.back!.versions[0]!)}>Take back version {b.back.versions[0]}</Bt></p> : null}</div>)}</details>}
      {foot && <p className="where-it-is">{side.openFolder && <button onClick={() => side.openFolder!(view.id)}>Open the folder</button>}{from === 'team' && side.forgetTeam && <button onClick={() => side.forgetTeam!()}>Forget this folder</button>}</p>}
    </div>
    {chosen && <Foot key={chosen.key} line={chosen} onHand={e => take(chosen, e, true)} />}
    {held && <div ref={ghost} className="ghost-node"><b>{held.name}</b></div>}
  </section>;
});

/** What a block looks like: its picture when there is one. Never a moving one here. */
const Face = ({ line }: { line: Line }) => {
  const api = useApi(), what = line.node?.what, [gone, setGone] = useState<string>();
  // The folder of the team may be away, and its pictures with it.
  return line.block?.look && line.block.look !== gone ? <img className="face" src={line.block.look} alt="" draggable={false} loading="lazy" onError={() => setGone(line.block!.look)} /> : <span className={`face ${line.block ? 'blank' : 'small'}`}><FamilyMark of={line.block ? (line.block.card.main.as === 'puck' ? 'puck' : 'block') : what && 'use' in what ? family(what.use, api.lib) : what?.make === 'puck' ? 'puck' : 'block'} /></span>;
};
function Card({ line, on, id, where, onTake, onPut }: { line: Line; on: boolean; id: string; where: string | undefined; onTake: (e: React.PointerEvent) => void; onPut: () => void }) {
  return <div id={id} role="option" aria-selected={on} aria-disabled={!!line.node?.not} className={`card ${on ? 'on' : ''} ${line.block ? '' : 'node'}`} data-key={line.key} title={line.node?.not ? `Not here: ${line.node.not}` : line.about} onPointerDown={onTake} onDoubleClick={onPut}>
    <Face line={line} /><span><b>{line.name}{line.node?.bracket && <i className="kd"> [{line.node.bracket}]</i>}{where && <i className="kd"> {where}</i>}</b>{line.block && <small>{line.about}</small>}</span></div>;
}

/** The chosen one, larger: what it is, what it needs, and how it looks when it plays. */
function Foot({ line, onHand }: { line: Line; onHand: (e: At) => void }) {
  const api = useApi(), side = useContext(BlocksContext)!, [playing, setPlaying] = useState(false), [sure, setSure] = useState(false), { block, from } = line, card = block?.card, needs = card?.sheet.needs ?? [];
  const remove = async () => { setSure(false); const r = await side.remove(from!.id, card!.id); api.say(r.ok ? `${card!.name} is out of the Library. Your pieces keep their copies.` : r.why); };
  return <div className="chosen" aria-label={line.name} role="group">
    {playing && block ? <TryView key={`${line.key} ${card!.version}`} block={block} library={from!.id} /> : block?.look && <Face line={line} />}
    <p className="nm"><b>{line.name}</b>{card && <span className="kd">{NAMES[from!.kind]}, version {card.version}</span>}{line.node && <HelpMark use={line.node.key} />}</p>
    <p className="mute">{line.node ? line.node.about : line.about || 'Nobody has written what one sees.'}</p>
    {needs.length > 0 && <p className="mute">Needs {needs.map(n => NEEDED[n]).join(', ')}.</p>}
    {block?.code && <p className="code">It brings code of its own{from!.kind === 'artlux' ? '.' : card!.by ? `, from ${card!.by}.` : '. Take it from people you know.'}</p>}
    {card && (card.by || card.licence) && from!.kind !== 'artlux' && <p className="mute">{[card.by && `By ${card.by}`, card.licence].filter(Boolean).join('. ')}</p>}
    {/* The cost in ms (B3b) stands here, beside the needs. */}
    <p className="buttons">{block && side.play && <Bt on={playing} title="It plays here, with its example. Your piece stays as it is." onClick={() => setPlaying(!playing)}>{playing ? 'Stop' : 'Try'}</Bt>}<Act title="Click, then click where it goes. Or drag it; or Enter." off={!!line.node?.not} onClick={() => { const e = window.event as PointerEvent; onHand({ clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId }); }}>Place</Act>
      {from?.canWrite && <Act onClick={() => setSure(true)}>Remove…</Act>}</p>
    {sure && <Ask label="Remove it?" className="sure" yes="Remove" onYes={() => void remove()} onNo={() => setSure(false)}><p>Take <b>{line.name}</b> out of the Library{from!.kind === 'team' ? ', for everybody' : ''}? Pieces that use it keep their copy.</p></Ask>}
  </div>;
}

/** It plays until one stops it, or chooses something else. A library that is read again gives the same block as a new object: that is no reason to begin again. */
function TryView({ block, library }: { block: Block; library: string }) {
  const api = useApi(), side = useContext(BlocksContext)!, made = useMemo(() => tryBlock(block, library, api.pins), [block.card.id, block.card.version, library, api]), [run, setRun] = useState<TryRun | null>(null), [wrong, setWrong] = useState('');
  const project = 'reason' in made ? null : made.project;
  useEffect(() => {
    if (!project) return;
    let r: TryRun;
    try { r = side.play!(project, { library, block: block.card.id }); } catch { setWrong('It cannot be played here'); return; }
    if ('see' in made && made.see === 'puck') r.puck.sim?.move(1, r.puck.sim.table.w / 2, r.puck.sim.table.h / 2);
    // A block for a floor shows nothing on an empty one.
    if (block.card.sheet.needs?.includes('people')) r.puck.sim?.floor.setAbout(3);
    setRun(r); const ask = setInterval(() => setWrong(r.problems?.find(x => !x.quiet)?.text ?? ''), 400);
    return () => { clearInterval(ask); r.stop(); };
  }, [project]);
  if ('reason' in made) return <p className="says">{made.reason}</p>;
  const picture: ReactNode = !run ? null : made.see === 'puck' ? run.puck.sim && <PuckTable project={made.project} sim={run.puck.sim} feed={run.puck.feed} url={run.puck.url} picture={run.puck.picture} framed="bare" look="follow" /> : made.see === 'wall' ? run.outputs?.preview?.('wall') ?? <p className="says">No picture here</p> : null;
  return <div className="trying">{made.see !== 'values' ? <div className={`stage ${made.see}`}>{picture}</div> : run && (made.reads.length ? made.reads.map(r => <Reading key={r.pin.name} run={run} at={`0/${r.node}`} name={r.pin.name} />) : <p className="says">There is nothing to see of it alone: it works inside other blocks.</p>)}
    {made.press.length > 0 && <p className="buttons" aria-label="Its events">{made.press.map(p => <Bt key={p.pin} onClick={() => run?.hand({ kind: 'press', run: 0, node: p.node, pin: p.pin })}>{p.pin}</Bt>)}</p>}
    {wrong && <p className="mute">{wrong}</p>}</div>;
}
/** A value that is only a number: ten times a second is enough to read it. */
function Reading({ run, at, name }: { run: TryRun; at: string; name: string }) {
  const e = useRef<HTMLElement>(null);
  useEffect(() => { let last = 0; return run.live.subscribe(f => { const t = performance.now(); if (t - last < 100) return; last = t; write(e.current, textOf((f?.values[at]?.[name] ?? null) as Value)); }); }, [run, at, name]);
  return <p className="reading"><span className="k">{name}</span><b ref={e} /></p>;
}
