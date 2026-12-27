// The designer: a second view of the patch of a puck UI. It shows a project and hands out edits; the document, the undo and the inspector belong to the host.
import { memo, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { hasItems, itemsOf, LIBRARY, PUCKS_AT_ONCE } from '@artlux/ix-contracts';
import type { Colour, Edit, Id, Part, Point, Project, PuckId } from '@artlux/ix-contracts';
import { shownPage } from '@artlux/ix-play';
import { addGroup, addPage, addPuckUI, automatic, CLIP, copy, leadingTo, locks, move, pagesOf, paste, pathOf, regroup, removePage, renameItem, renamePage, resize, snap, within } from './design.ts';
import type { Guide } from './design.ts';
import { Disc, Sign } from './disc.tsx';
import { Hierarchy } from './hierarchy.tsx';
import { angleOf, arrange, BAND_MM, doubts, facesOn, isRing, KINDS, nearestSide, pageAngle, pageColour, pageGlass, pageNode, pageStyle, polar, PUCK_MM, reach, sidesFor, thingsOf, turned } from './layout.ts';
import type { Table, Thing } from './layout.ts';
import { Page } from './page.tsx';
import type { Url } from './page.tsx';
import { PuckPages } from './pages.tsx';
import type { Feed } from './shown.ts';
import type { Untimed } from './grips.ts';
import { create, DRAG } from './new.ts';
import type { Sim } from './sim.ts';
import { laid, together } from './pair.ts';
import { forDrawing, previewOf } from './preview.ts';
import type { Preview } from './preview.ts';
import { MiniTable } from './stand.tsx';
import { Shelf } from './shelf.tsx';
import { LIFE } from './table.tsx';
import type { Kept } from './widgets/add.ts';
import { pageNow, trailOf, viewOf } from './view.ts';
import type { DesignView, Trail } from './view.ts';
import { Turner } from './turner.tsx';
import { Words } from './words.tsx';

/** `CanvasApi` of the canvas fits as it is. Between `hold` and `release`, `send` replaces what it showed before, and `project` is the project with it: a drag is one step to undo. */
export interface DesignEdits { send: (edits: Edit[], merge?: string) => boolean; hold: () => void; release: (keep: boolean) => void }
export interface PuckDesignerProps {
  project: Project; edits: DesignEdits; feed: Feed;
  /** What the host puts at the left of the first bar. */
  lead?: React.ReactNode;
  /** What is selected on the canvas, when it is nodes. The same selection, so the same inspector. `path`: `puck:<id>`. */
  selection: { path: string; ids: readonly Id[] } | null;
  onSelect: (path: string, ids: Id[]) => void;
  /** *Show in the patch*. */
  onShow: (path: string, node: Id | null) => void;
  onHand: (h: Untimed) => void;
  /** To put a puck down in *Try*. Absent with the real table. */
  sim?: Sim | undefined; url?: Url | undefined; readOnly?: boolean | undefined;
  /** As it was kept: what is missing in an older one is as on the first day. */
  view: Partial<DesignView> | null | undefined; onView: (v: DesignView) => void;
  /** The table of this PC, in mm. */
  table?: Table | undefined;
  /** *My widgets*: the host keeps them on this PC, for every project. Without `onKeep` the palette does not offer it. */
  kept?: readonly Kept[] | undefined; onKeep?: ((k: Kept) => void) | undefined; onForget?: ((k: Kept) => void) | undefined;
}
const NO_STATES: Record<Id, { name: string }> = {}, NONE: readonly Id[] = [], LOCKED = 'Locked: it stays as it is', never = () => () => {};
/** Which text is being written: the name of a thing, or one item of a menu. */
interface Writes { node: Id; item?: string | undefined }
/** So far from the others, a thing leaves its row or its ring. */
const OUT_MM = 42;
const START_PX = 3, RINGS = [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240], pageName = (p: string) => p || 'Every page', clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** The page of a run of this puck UI, now: where visitors are. */
function useRunning(project: Project, feed: Feed, part: Id | null): { page: string; machine: string | null; puck: PuckId } | null {
  const read = () => { const f = feed.now, run = f && part !== null ? Object.values(f.visit.runs).find(r => r.part === pathOf(part) && r.puck !== undefined) : undefined, page = run ? shownPage(project, f!.visit, f!.values, run) : null; return run && page !== null ? JSON.stringify([page, run.id, run.puck]) : ''; };
  const [now, set] = useState(read), latest = useRef(read);
  latest.current = read;
  useEffect(() => { set(latest.current()); return feed.subscribe(() => set(latest.current())); }, [feed, project, part]);
  return useMemo(() => { if (!now || part === null) return null; const [page, run, puck] = JSON.parse(now) as [string, number, PuckId], m = project.pucks[part] && pagesOf(project.pucks[part]!.graph).machine; return { page, puck, machine: m ? `${run}/${m.node}` : null }; }, [now, part, project]);
}

export const PuckDesigner = memo(function PuckDesigner(props: PuckDesignerProps) {
  const { project, edits, feed, selection, onSelect, onShow, sim, url, onView } = props, view = useMemo(() => viewOf(props.view), [props.view]), readOnly = !!props.readOnly || (!!view.stand && !view.try);
  const parts = Object.values(project.pucks).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)), part = (view.part !== null && project.pucks[view.part]) || parts[0] || null;
  const pages = useMemo(() => (part ? pagesOf(part.graph) : null), [part]), running = useRunning(project, feed, part?.id ?? null);
  const trail = useRef<Trail>({ part: null, state: null, before: [] }), states = pages?.machine?.machine.states ?? NO_STATES, before = trail.current.part === part?.id ? trail.current : { part: null, state: null, before: [] };
  // `view.page` null: another puck UI, or its first page.
  const page = !pages ? '' : view.try && running ? running.page : view.page === null ? pages.names[0]! : pageNow(view.page, pages.names, states, before);
  useEffect(() => { trail.current = trailOf(trail.current, part?.id ?? null, page, Object.entries(states).find(([, s]) => s.name === page)?.[0] ?? null); });
  const go = (v: Partial<DesignView>) => onView({ ...view, ...v });
  /** What the table would show at the beginning. The same object as long as it is the same; and while something is dragged it waits: no place changes a value. */
  const drags = useRef(false), was = useRef<{ key: string; now: Preview }>({ key: '', now: {} }), preview = useMemo(() => { if (part && !view.try && !(drags.current && was.current.key)) { const now = previewOf(project, part.id, page), key = JSON.stringify([part.id, now]); if (key !== was.current.key) was.current = { key, now }; } return was.current.now; }, [project, part, page, view.try]);
  const held = useMemo((): DesignEdits => ({ send: edits.send, hold: () => { drags.current = true; edits.hold(); }, release: keep => { drags.current = false; edits.release(keep); } }), [edits]);
  const bare = useMemo(() => (part ? thingsOf(project, part.graph, page, forDrawing(preview)) : []), [project, part, page, preview]), stand = view.try ? null : view.stand, table = props.table ?? sim?.table ?? TABLE;
  /** Where visitors stand: a page never faces a side with nobody there. */
  const sides = useSyncExternalStore(sim?.subscribe ?? never, () => sim?.sides);
  /** As on the table: it faces the nearest side, and makes room there. */
  const turnedAt = (at: Point) => { const faces = part ? facesOn(part.graph) : 'Nearest side'; return pageAngle(faces, { angle: 0, turned: 0 }, nearestSide(at, table, sidesFor(faces, sides))); };
  // The same function as on the real table. This puck was there first.
  const [spot, other] = useMemo(() => { if (!stand) return [null, null]; const l = [stand.at, ...(stand.other ? [stand.other] : [])].map(at => ({ bare, at, angle: turnedAt(at) })), r = together(l, table); return [{ ...r[0]!, angle: l[0]!.angle }, r[1] ? { ...r[1], angle: l[1]!.angle } : null]; }, [stand, bare, table.w, table.h, sides]), things = useMemo(() => laid(bare), [bare]);
  const chosen = part && selection?.path === pathOf(part.id) ? selection.ids : NONE, picked = things.filter(t => chosen.includes(t.node));
  /** What one sees on the page. A hidden thing is not there, but for the moment in which it is chosen. */
  const drawn = useMemo(() => spot?.things ?? things.filter(t => !t.hidden || chosen.includes(t.node)), [things, spot, chosen]);
  const wrong = useMemo(() => doubts(drawn), [drawn]);
  const locked = useMemo(() => (part ? view.locked.filter(l => l.startsWith(`${part.id}/`)).map(l => l.slice(part.id.length + 1)) : []), [view.locked, part?.id]), { still, stays } = useMemo(() => locks(things, locked), [things, locked]);
  /** What a key may change: not what is locked. */
  const free = useMemo(() => chosen.filter(id => !still.includes(id)), [chosen, still]);
  // One line in the foot that says why nothing happened. It goes by itself.
  const [note, setNote] = useState<string | null>(null), says = useRef(false), say = (text: string) => { says.current = true; setNote(text); };
  useEffect(() => { if (note === null) return; const t = setTimeout(() => setNote(null), 5000); return () => clearTimeout(t); }, [note]);
  // What was said just now may be about the page that goes: only an old one ends with it.
  useEffect(() => { if (!says.current) setNote(null); }, [part?.id, page, view.stand, view.try, selection]);
  useEffect(() => { says.current = false; });
  const select = (ids: Id[]) => { if (part) onSelect(pathOf(part.id), ids); };
  const root = useRef<HTMLElement>(null), nudge = useRef({ at: 0, n: 0 }), [writes, setWrites] = useState<Writes | null>(null), [renames, setRenames] = useState<string | null>(null), focus = () => root.current?.focus({ preventScroll: true });

  // Somebody chose a thing on the canvas or in the tree: this view goes there.
  const followed = useRef<unknown>(null);
  useEffect(() => {
    if (followed.current === selection || !selection?.path.startsWith('puck:')) return;
    followed.current = selection;
    const p = project.pucks[selection.path.slice(5)], node = selection.ids.map(id => p?.graph.nodes[id]).find(n => n && KINDS[n.use]);
    if (!p || !node) return;
    const on = node.set?.['On Page'];
    if (p.id !== part?.id || (typeof on === 'string' && on !== '' && on !== page)) go({ part: p.id, page: typeof on === 'string' && on !== '' ? on : view.page });
  }, [selection]);

  const send = (l: Edit[], merge?: string) => l.length > 0 && !readOnly && edits.send(l, merge);
  const goes = chosen.filter(id => !stays.includes(id));
  const remove = () => {
    if (!part || !picked.length) return;
    if (goes.length < chosen.length) say(LOCKED);
    // What stands in a group goes with it.
    const all = new Set<Id>(goes);
    for (let n = 0; n !== all.size;) { n = all.size; for (const t of things) if (t.in !== undefined && all.has(t.in)) all.add(t.node); }
    if (send([...all].map(id => ({ do: 'removeNode', graph: pathOf(part.id), id })))) {
      select(chosen.filter(id => !all.has(id)));
      // Its row in the tree goes, and with it the keyboard: the next paste would reach nobody.
      focus();
    }
  };
  const put = (clip: unknown) => {
    if (!part) return;
    if (view.stand) return say('Click Done first, then paste');
    if (readOnly) return say('Nothing can be changed now');
    const r = paste(part, page, clip, things);
    if (!r.ids.length) return say(clip && typeof clip === 'object' && 'nodes' in clip ? 'These nodes have no place on a page: paste them in Graph' : 'Nothing to paste here: first copy something from a page');
    if (send(r.edits)) { setNote(null); select(r.ids); } else say('This could not be pasted');
  };
  const group = () => {
    if (!part || !picked.length) return;
    if (!free.length) return say(LOCKED);
    const l = picked.filter(t => free.includes(t.node));
    // Beside each other = a row, above each other = a stack; what has no place yet goes around the puck.
    const wide = (k: 'x' | 'y') => Math.max(...l.map(t => t[k])) - Math.min(...l.map(t => t[k])), r = addGroup(part, page, l.some(t => t.placed) ? (wide('x') >= wide('y') ? 'Row' : 'Stack') : 'Ring', things, free);
    if (send(r.edits)) select([r.id]);
  };
  const one = picked.length === 1 ? picked[0]! : null, into = one ? (one.group ? one.node : one.in ?? null) : null;
  const drop = (word: string, at: Point) => { if (!part) return; const r = create(project, part, page, word, { things, chosen: NONE, into: null, at }); if (r && send(r.edits)) { select([r.id]); if (r.note) say(r.note); } focus(); };
  const key = (e: React.KeyboardEvent) => {
    if (view.try || !part || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as Element).tagName)) return;
    // A button that has the keyboard is pressed by these two.
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).closest('button')) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], ctrl = e.ctrlKey || e.metaKey;
    if (way && picked.length && !ctrl) {
      if (!free.length) say(LOCKED);
      // Quick presses are one step to undo.
      const now = performance.now(), by = e.shiftKey ? 5 : 1; if (now - nudge.current.at > 700) nudge.current.n++; nudge.current.at = now;
      if (free.length) send(move(part.id, things, free, way[0]! * by, way[1]! * by), `nudge ${nudge.current.n} ${free.join(' ')}`);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && picked.length) remove();
    else if (ctrl && e.key.toLowerCase() === 'a') select(drawn.map(t => t.node).filter(id => !still.includes(id)));
    else if (ctrl && e.key.toLowerCase() === 'd' && picked.length) put(copy(part.graph, chosen));
    else if (ctrl && e.key.toLowerCase() === 'g' && picked.length) group();
    else if (e.key === 'Escape' && chosen.length) select([]);
    else if ((e.key === 'Enter' || e.key === 'F2') && one && one.kind !== 'picture' && !one.group) { if (still.includes(one.node)) say(LOCKED); else if (!readOnly) setWrites({ node: one.node, item: itemsIn(part, one.node)[0] }); }
    else return;
    // The canvas has the same keys, and would do it a second time.
    e.preventDefault(); e.stopPropagation();
  };
  const clip = (e: React.ClipboardEvent) => {
    if ((e.target as Element).tagName === 'INPUT' || view.try || !part) return;
    e.stopPropagation();
    if (e.type === 'paste') { let c: unknown; try { c = JSON.parse(e.clipboardData.getData(CLIP) || e.clipboardData.getData('text/plain')); } catch { c = null; } e.preventDefault(); put(c); return; }
    if (!picked.length) return;
    // Cut takes only what it can take away.
    const ids = e.type === 'cut' ? goes : chosen;
    if (!ids.length) { e.preventDefault(); return say(LOCKED); }
    e.preventDefault(); const t = JSON.stringify(copy(part.graph, ids)); e.clipboardData.setData(CLIP, t); e.clipboardData.setData('text/plain', t);
    if (e.type === 'cut') remove();
  };
  /** The text of a thing is the name of its node; a label may have it written on *Text*. */
  const write = ({ node: id, item }: Writes, text: string, next?: boolean) => {
    setWrites(null); focus();
    if (!part) return;
    if (item !== undefined) {
      const all = itemsIn(part, id), r = renameItem(project, part, id, item, text);
      if (typeof r === 'string') say(r); else send(r);
      // The next one as it is called now: only the one before has another name.
      if (next && all.length > 1) setWrites({ node: id, item: all[(all.indexOf(item) + 1) % all.length] });
      return;
    }
    if (!text.trim()) return;
    const n = part.graph.nodes[id], graph = pathOf(part.id), on = n?.in?.Text, /* Of a Card. */ head = n?.in?.Title;
    if (n && text !== things.find(t => t.node === id)?.text) send(on && 'value' in on && on.value !== '' ? [{ do: 'setInput', graph, id, name: 'Text', input: { value: text.trim() } }] : head && 'value' in head && head.value !== '' ? [{ do: 'setInput', graph, id, name: 'Title', input: { value: text.trim() } }] : [{ do: 'renameNode', graph, id, name: text.trim() }]);
  };
  const about = useMemo(() => within(id => things.find(t => t.node === id)?.in, things.map(t => t.node), chosen), [things, chosen]), said = [...new Set(wrong.filter(w => about.includes(w.node)).map(w => (chosen.includes(w.node) ? w.text : `${things.find(t => t.node === w.node)?.text}: ${w.text}`)))], doubtful = [...new Set(wrong.map(w => w.node))];
  const newPuck = () => { const r = addPuckUI(project); if (send(r.edits)) { go({ part: r.part, page: null }); onSelect(pathOf(r.part), []); } };
  const newPage = () => { if (!part) return; const r = addPage(part); if (send(r.edits)) { go({ page: r.page }); select([]); } };
  /** In *Try* one goes to a page as a visitor would, only without the button. */
  const open = (n: string) => {
    if (!view.try) { if (n !== page) { go({ page: n }); select([]); } return; }
    const s = pages?.machine && Object.entries(pages.machine.machine.states).find(([, s]) => s.name === n)?.[0];
    if (running?.machine && s !== undefined) props.onHand({ kind: 'go', machine: running.machine, state: s });
  };
  // One tries the page one was working on. Only with the simulated puck: on the real table a visitor may be somewhere else.
  const tries = useRef<string | null>(null);
  useEffect(() => { if (!view.try) tries.current = null; else if (running && tries.current !== null) { const n = tries.current; tries.current = null; if (n !== running.page) open(n); } }, [view.try, running]);
  const named = (n: string, t: string | null) => { setRenames(null); focus(); const to = t?.trim(); if (!part || !pages || !to || to === n) return; if (pages.names.includes(to)) return say(`There is a page "${to}" already`); if (send(renamePage(part, n, to))) go({ page: to }); };
  /** What led there leads nowhere now. Nobody sees that on the pages that stay, so it is said. */
  const drops = (n: string) => { const l = leadingTo(part!.graph, n); if (send(removePage(part!, n))) { go({ page: null }); if (l.length) say(`${l.slice(0, 3).join(', ')}${l.length > 3 ? '…' : ''}: ${l.length > 1 ? 'go' : 'goes'} to no page now`); } };
  const zoom = (by: number) => root.current!.dispatchEvent(new CustomEvent('ixp-zoom', { detail: by }));
  const lock = (id: Id) => { const l = `${part!.id}/${id}`; go({ locked: view.locked.includes(l) ? view.locked.filter(x => x !== l) : [...view.locked, l] }); };

  return <section ref={root} tabIndex={-1} className="ixp ixp-design" aria-label="Puck UI designer" onKeyDown={key} onCopy={clip} onCut={clip} onPaste={clip}>
    <div className="bar top">
      {props.lead}
      {part && <select aria-label="Puck UI" title="Which puck UI" value={part.id} onChange={e => { if (e.target.value === '+') return newPuck(); go({ part: e.target.value, page: null }); onSelect(pathOf(e.target.value), []); }}>{parts.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}{!readOnly && <option value="+">+ Puck UI</option>}</select>}
      {pages && <div className="tabs" role="tablist" aria-label="Pages">
        {pages.names.map(n => <span key={n} className={`tab ${n === page ? 'on' : ''}`} data-tab={n}>
          {renames === n ? <Words text={n} label="Name of the page" done={t => named(n, t)} />
            : <button role="tab" aria-selected={n === page} title={readOnly || !n ? undefined : 'Double-click: rename'} onClick={() => open(n)} onDoubleClick={() => { if (!readOnly && n && !view.try) setRenames(n); }}>{running?.page === n && <i className="here" title="A puck shows this page now" />}{pageName(n)}</button>}
          {!readOnly && !view.try && n === page && n !== '' && pages.names.length > 1 && renames !== n && <button className="x" aria-label={`Remove page ${n}`} title="Remove the page and what stands on it" onClick={() => drops(n)}>×</button>}
        </span>)}
        {!readOnly && !view.try && <button className="plus" aria-label="Add a page" title="Add a page" onClick={newPage}>+</button>}</div>}
      <span className="sp" />
      {part && <><span className="seg" role="group" aria-label="View"><button className="on" aria-pressed>Designer</button><button aria-pressed={false} title="The same things, as nodes" onClick={() => onShow(pathOf(part.id), one?.node ?? null)}>Graph</button></span>
        <button className={`bt try ${view.try ? 'on' : ''}`} aria-pressed={view.try} title={view.try ? 'Back to the design' : 'The piece runs: a tap is a real tap'} onClick={() => { tries.current = !view.try && sim ? page : null; go({ try: !view.try, page }); }}><Sign of={view.try ? 'stop' : 'replay'} />{view.try ? 'Stop' : 'Try'}</button></>}
    </div>
    {part ? <div className="mid">
      {!view.try && <aside className="left"><h4>Palette</h4>{stand && <p className="mute first-say">Done to go on</p>}<div className="palette scrolls"><Shelf {...{ project, part, page, things, chosen: free, into, send, select }} disabled={readOnly} kept={props.kept} onKeep={props.onKeep} onForget={props.onForget} /></div>
        <h4>Hierarchy</h4><Hierarchy {...{ part, page, things, chosen, locked, still, readOnly, send, select, lock }} /></aside>}
      <div className="work">
        <Stage key={part.id} {...{ project, part: part.id, page, things: drawn, chosen, locked: still, wrong, edits: held, preview, feed, url, readOnly, view, onView, select, root, writes, write, setWrites, sim, running: running?.puck ?? null, onHand: props.onHand, table, spot, other, drop }} />
        <div className="bar foot">
          {note !== null ? <span className="doubt" role="status"><i className="warn">!</i>{note}</span> : view.try ? <span className="mute">{running ? sim ? 'The piece runs: tap; drag the puck to turn it' : 'The piece runs: tap, turn the puck' : ''}</span> : stand ? (other?.waits ? <span className="doubt"><i className="warn">!</i>No room for both: the page of the puck that came last waits</span> : <span className="mute">As it will be at this place</span>) : !picked.length ? (doubtful.length ? <button className="doubt" onClick={() => select(doubtful)}><i className="warn">!</i>{doubtful.length} to look at</button> : <span className="mute">{things.length ? 'Drag to place. Alt: free' : 'Add a first thing from the palette'}</span>) : <>
            {said.length > 0 && <span className="doubt" title={said.join('\n')}><i className="warn">!</i>{said[0]}{said.length > 1 ? ` (+${said.length - 1})` : ''}</span>}</>}
          <span className="sp" />
          {drawn.length > 0 && <span className="mute" title="The size of this page on the table">{extent(drawn)} mm</span>}
          <span className="seg" role="group" aria-label="Zoom"><button aria-label="Smaller" title="Smaller (wheel)" onClick={() => zoom(1 / 1.25)}>−</button><button className={view.zoom === LIFE ? 'on' : ''} onClick={() => go({ zoom: LIFE })}>100 %</button><button className={view.zoom === null ? 'on' : ''} title="The whole page" onClick={() => { root.current!.dispatchEvent(new CustomEvent('ixp-fit')); go({ zoom: null }); }}>Fit</button><button aria-label="Larger" title="Larger (wheel)" onClick={() => zoom(1.25)}>+</button></span>
        </div>
      </div>
    </div> : <div className="stage none"><p>No puck UI yet</p>{!readOnly && <button className="bt" onClick={newPuck}>Make the first one</button>}</div>}
  </section>;
});

interface StageProps { project: Project; part: Id; page: string; things: Thing[]; chosen: readonly Id[]; locked: readonly Id[]; wrong: ReturnType<typeof doubts>; edits: DesignEdits; preview: Preview; feed: Feed; url: Url | undefined; readOnly: boolean; view: DesignView; onView: (v: DesignView) => void; select: (ids: Id[]) => void; root: React.RefObject<HTMLElement | null>; writes: Writes | null; setWrites: (w: Writes | null) => void; write: (w: Writes, text: string, next?: boolean) => void; sim: Sim | undefined; running: PuckId | null; onHand: (h: Untimed) => void; table: Table; spot: Spot | null; other: Spot | null; drop: (word: string, at: Point) => void }
type Spot = { angle: number; things: Thing[] };
type Box = { x: number; y: number; w: number; h: number };
function Stage(p: StageProps) {
  const { project, part, things, chosen, locked, view, readOnly } = p, latest = useRef(p), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [pan, setPan] = useState({ x: 0, y: 0 }), [guides, setGuides] = useState<Guide[]>([]), [frame, setFrame] = useState<Box | null>(null), [over, setOver] = useState<Id | null>(null), [drags, setDrags] = useState(false), [, again] = useReducer((n: number) => n + 1, 0);
  latest.current = p;
  useLayoutEffect(() => { const e = box.current!, W = e.ownerDocument.defaultView as Window & typeof globalThis, read = () => setSize({ w: e.clientWidth, h: e.clientHeight }), o = new W.ResizeObserver(read); read(); o.observe(e); return () => o.disconnect(); }, []);
  const colour: Colour = pageColour(project.pucks[part]!.graph);
  // In steps of 20 mm, and not during a drag: the page must not change its size under the hand.
  const held = useRef<{ move: (e: PointerEvent) => void; end: (keep: boolean, e?: PointerEvent) => void; id: number } | null>(null), kept = useRef(0), apart = p.other && view.stand?.other ? Math.hypot(view.stand.other.x - view.stand.at.x, view.stand.other.y - view.stand.at.y) : Infinity,
    // Close together, one wants to see both pages.
    far = Math.max(100, Math.ceil((Math.max(reach(things), apart < 260 ? apart + reach(p.other!.things) : 0) + 6) / 20) * 20);
  // It grows as soon as something would not be seen, and gets smaller only for much: from page to page and from thing to thing the picture stands still. *Fit* fits exactly.
  if (!held.current && (far > kept.current || far <= kept.current - 60)) kept.current = far;
  const exact = useRef(far); exact.current = far;
  const fit = Math.max(0.3, Math.min(size.w, size.h) / 2 / (kept.current + 4)), scale = view.zoom ?? fit, cx = size.w / 2 + (view.zoom === null ? 0 : pan.x), cy = size.h / 2 + (view.zoom === null ? 0 : pan.y);
  const now = useRef({ scale, cx, cy, size }); now.current = { scale, cx, cy, size };
  useEffect(() => { if (view.zoom === null) setPan({ x: 0, y: 0 }); }, [view.zoom]);
  const mm = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(), n = now.current; return { x: (e.clientX - r.left - n.cx) / n.scale, y: (e.clientY - r.top - n.cy) / n.scale }; };

  useEffect(() => {
    const e = box.current!, w = e.ownerDocument.defaultView!, r = p.root.current!;
    const zoom = (by: number, at?: { x: number; y: number }) => { const { scale, cx, cy, size } = now.current, s = clamp(scale * by, 0.8, 16), q = at ?? { x: cx, y: cy }; setPan({ x: q.x - (q.x - cx) * s / scale - size.w / 2, y: q.y - (q.y - cy) * s / scale - size.h / 2 }); latest.current.onView({ ...latest.current.view, zoom: s }); };
    const wheel = (ev: WheelEvent) => { ev.preventDefault(); if (held.current) return; const b = e.getBoundingClientRect(); zoom(Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : ev.ctrlKey ? 0.01 : 0.0018)), { x: ev.clientX - b.left, y: ev.clientY - b.top }); };
    const button = (ev: Event) => zoom((ev as CustomEvent<number>).detail);
    const finish = (keep: boolean, ev?: PointerEvent) => { const h = held.current; held.current = null; h?.end(keep, ev); if (h) again(); };
    const moved = (ev: PointerEvent) => { if (held.current?.id === ev.pointerId) held.current.move(ev); }, up = (ev: PointerEvent) => { if (held.current?.id === ev.pointerId) finish(ev.type === 'pointerup', ev); }, away = () => finish(false);
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && held.current) { ev.stopPropagation(); ev.preventDefault(); finish(false); } };
    e.addEventListener('wheel', wheel, { passive: false }); r.addEventListener('ixp-zoom', button); const fits = () => { kept.current = exact.current; again(); }; r.addEventListener('ixp-fit', fits);
    w.addEventListener('pointermove', moved); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up); w.addEventListener('blur', away); w.addEventListener('keydown', esc, true);
    return () => { finish(false); e.removeEventListener('wheel', wheel); r.removeEventListener('ixp-zoom', button); r.removeEventListener('ixp-fit', fits); w.removeEventListener('pointermove', moved); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); w.removeEventListener('blur', away); w.removeEventListener('keydown', esc, true); };
  }, []);

  /** One gesture on the document: what it changes is always counted from its beginning, and it is one step to undo. */
  const gesture = (e: React.PointerEvent, change: (from: { x: number; y: number }, to: { x: number; y: number }, ev: PointerEvent) => Edit[], tap?: () => void) => {
    const from = mm(e), x0 = e.clientX, y0 = e.clientY, { edits } = p;
    let began = false;
    held.current = { id: e.pointerId, move(ev) {
      if (!began && (readOnly || Math.hypot(ev.clientX - x0, ev.clientY - y0) < START_PX)) return;
      if (!began) { began = true; setDrags(true); edits.hold(); }
      edits.send(change(from, mm(ev), ev));
    }, end(keep) { setGuides([]); setDrags(false); if (began) edits.release(keep); else if (keep) tap?.(); } };
  };
  const take = (t: Thing) => (e: React.PointerEvent) => {
    // Locked, it is as the ground: a frame can begin on it.
    if (e.button !== 0 || locked.includes(t.node)) return;
    e.stopPropagation(); p.root.current!.focus({ preventScroll: true });
    const was = chosen.includes(t.node), more = e.shiftKey || e.ctrlKey || e.metaKey, next = more ? (was ? chosen.filter(i => i !== t.node) : [...chosen, t.node]) : was ? [...chosen] : [t.node], ids = next.filter(i => !locked.includes(i));
    if (more || !was) p.select([...next]);
    if (more && was) return;
    const all = things, patch = project.pucks[part]!, path = pathOf(part), tap = () => { if (!more && was && chosen.length > 1) p.select([t.node]); };
    if (circular(t)) return gesture(e, (a, b, ev) => {
      // Taken by its line, the whole ring turns with the hand.
      const turn = t.group!.angle + angleOf(b) - angleOf(a), v = ev.altKey ? turn : Math.round(turn / 15) * 15, to = Math.round((((v % 360) + 540) % 360 - 180) * 10) / 10;
      return [{ do: 'setSetting', graph: path, id: t.node, name: 'Angle', value: to }];
    }, tap);
    const parent = all.find(g => g.node === t.in);
    if (!isRing(t) && parent && parent.group!.layout !== 'Free') {
      // In a row or a ring it changes its place with its neighbours; pulled well away, it leaves.
      const family = all.filter(o => o.in === t.in && !isRing(o)), mine = family.indexOf(t);
      return gesture(e, (a, b) => {
        const x = t.x + b.x - a.x, y = t.y + b.y - a.y, d = family.map(o => Math.hypot(o.x - x, o.y - y)), i = d.indexOf(Math.min(...d));
        if (d[i]! > OUT_MM) return [...regroup(patch, all, [t.node], null, null).filter(l => l.do !== 'setSetting' || l.name !== 'Place'), { do: 'setSetting', graph: path, id: t.node, name: 'Place', value: { x: Math.round(x * 10) / 10 || 0.1, y: Math.round(y * 10) / 10 } }];
        return i === mine ? [] : regroup(patch, all, [t.node], parent.node, (i < mine ? family[i] : family[i + 1])?.node ?? null);
      }, tap);
    }
    if (isRing(t)) return ring(t, LIBRARY[t.use]?.set?.some(s => s.name === 'Distance') ? 'Distance' : 'Size', e, tap);
    const others = all.filter(o => !ids.includes(o.node));
    gesture(e, (a, b, ev) => {
      const x = t.x + b.x - a.x, y = t.y + b.y - a.y, s = ev.altKey ? { x, y, guides: [] } : snap(t, x, y, others);
      setGuides(s.guides); return move(part, all, ids, s.x - t.x, s.y - t.y);
    }, tap);
  };
  /** `Distance`: it goes away from the puck and stays as thick as it is. `Size`: what that means for this widget. */
  const ring = (t: Thing, what: 'Distance' | 'Size', e: React.PointerEvent, tap?: () => void) => {
    const first = project;
    if (what === 'Distance') return gesture(e, (a, b, ev) => { const r = t.w / 2 - t.band! + Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y), to = Math.min(300, Math.max(BAND_MM + 1, ev.altKey ? Math.round(r * 10) / 10 : Math.round(r / 5) * 5)); setGuides([{ ring: to }]); return [{ do: 'setSetting', graph: pathOf(part), id: t.node, name: 'Distance', value: to }]; }, tap);
    gesture(e, (a, b, ev) => {
      // A ring stands around the puck: pulled, it gets wider. Alt: any width.
      const r = t.w / 2 + t.band! + Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y), to = Math.max(PUCK_MM + 2 * t.band! + 1, ev.altKey ? r : Math.round(r / 5) * 5);
      setGuides([{ ring: to }]); return resize(part, first, t, { x: to, y: 0 });
    }, tap);
  };
  /** A larger distance, once it has one: before that, the things stand as near as they can. */
  const widen = (t: Thing) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    gesture(e, (a, b, ev) => { const r = t.w / 2 + Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y), to = Math.max(BAND_MM, ev.altKey ? Math.round(r * 10) / 10 : Math.round(r / 5) * 5); setGuides([{ ring: to }]); return [{ do: 'setSetting', graph: pathOf(part), id: t.node, name: 'Distance', value: to }]; });
  };
  const pull = (t: Thing) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation(); const first = project, all = things;
    // Its middle stays, also when it had no place of its own yet.
    // From where it was taken: its corner goes as far as the hand does.
    const out = (b: number, a: number) => (b - a) * (a < 0 ? -1 : 1), pin = t.placed ? [] : move(part, all, [], 0, 0);
    gesture(e, (a, b) => [...pin, ...resize(part, first, t, { x: t.w / 2 + out(b.x - t.x, a.x - t.x), y: t.h / 2 + out(b.y - t.y, a.y - t.y) })]);
  };
  const ground = (e: React.PointerEvent) => {
    p.root.current!.focus({ preventScroll: true });
    if (e.button === 1) { e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, was = { x: now.current.cx - size.w / 2, y: now.current.cy - size.h / 2 }; if (view.zoom === null) p.onView({ ...view, zoom: scale }); held.current = { id: e.pointerId, move: ev => setPan({ x: was.x + ev.clientX - x0, y: was.y + ev.clientY - y0 }), end: () => {} }; return; }
    if (e.button !== 0 || view.try) return;
    const a = mm(e), keep = e.shiftKey ? [...chosen] : [];
    let b = a;
    const rect = (): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    held.current = { id: e.pointerId, move: ev => { b = mm(ev); setFrame(rect()); }, end: ok => {
      setFrame(null); if (!ok) return;
      const f = rect(), hit = Math.max(f.w, f.h) * now.current.scale < START_PX ? [] : things.filter(t => !locked.includes(t.node) && (isRing(t) || t.group ? f.x <= t.x - t.w / 2 && f.x + f.w >= t.x + t.w / 2 && f.y <= t.y - t.h / 2 && f.y + f.h >= t.y + t.h / 2 : t.x - t.w / 2 < f.x + f.w && t.x + t.w / 2 > f.x && t.y - t.h / 2 < f.y + f.h && t.y + t.h / 2 > f.y)).map(t => t.node);
      p.select([...new Set([...keep, ...hit])]);
    } };
  };
  const lines = Math.ceil((reach(things) + 8) / 20) * 20, away = p.spot && p.other && view.stand?.other ? turned({ x: view.stand.other.x - view.stand.at.x, y: view.stand.other.y - view.stand.at.y }, -p.spot.angle) : null;
  const welcome = (e: React.DragEvent) => { if (!readOnly && !view.try && e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } };
  // The item one writes on is lit, and of a carousel it is the card in front.
  const { writes } = p, values = useMemo(() => (t: Thing) => (writes?.item !== undefined && writes.node === t.node ? { ...p.preview[t.node], Chosen: writes.item } : p.preview[t.node]), [p.preview, writes]);
  /** The parts of a thing as they are drawn. What cannot be seen, as a card at the back, is none. */
  const partsOf = (node: Id) => [...box.current!.querySelectorAll<SVGGElement>(`.at:not(.beside) [data-node="${node}"] [data-part]`)].flatMap(g => { const hit = g.querySelector<SVGGeometryElement>('.hit'); return hit && hit.getBoundingClientRect().width ? [{ item: g.dataset.part!, hit, front: g.classList.contains('front') }] : []; }).sort((a, b) => Number(b.front) - Number(a.front));
  const itemAt = (t: Thing, e: { clientX: number; clientY: number }) => (hasItems(t.use) ? partsOf(t.node).find(({ hit }) => hit.isPointInFill(new DOMPoint(e.clientX, e.clientY).matrixTransform(hit.getScreenCTM()!.inverse())))?.item : undefined);
  const [spotOf, setSpotOf] = useState<Point | null>(null);
  // Where the text of that item stands: known when it is drawn.
  useLayoutEffect(() => { const r = writes?.item === undefined ? undefined : partsOf(writes.node).find(x => x.item === writes.item)?.hit.getBoundingClientRect(); setSpotOf(r ? mm({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }) : null); }, [writes, things]);
  const px = 1 / scale, view4 = `${-cx * px} ${-cy * px} ${size.w * px} ${size.h * px}`, wrong = new Map(p.wrong.map(w => [w.node, p.wrong.filter(x => x.node === w.node).map(x => x.text)])), written = things.find(t => t.node === writes?.node);
  // Large ones first, so a thing inside a ring can be caught.
  const rank = (t: Thing) => (t.group ? (t.in ? 1 : 0) : isRing(t) ? 2 : 3), order = [...things].sort((a, b) => rank(a) - rank(b));
  const lay = (t: Thing) => (isRing(t) && t.arc ? <path d={line(t)} /> : isRing(t) || circular(t) ? <circle r={t.w / 2} /> : t.shape === 'Pill' && t.kind === 'button' ? <rect x={t.x - t.w / 2} y={t.y - t.h / 2} width={t.w} height={t.h} rx={t.h / 2} /> : t.shape === 'Round' ? <circle cx={t.x} cy={t.y} r={t.w / 2} /> : <rect x={t.x - t.w / 2} y={t.y - t.h / 2} width={t.w} height={t.h} rx={2} />);
  return <div ref={box} className={`stage ${view.try ? 'tries' : ''} ${drags ? 'drags' : ''}`} onDragEnter={welcome} onDragOver={welcome} onDrop={e => { const word = e.dataTransfer.getData(DRAG); if (word && !readOnly && !view.try) { e.preventDefault(); p.drop(word, mm(e)); } }} onPointerDown={ground} onMouseDown={e => { if (e.button === 1) e.preventDefault(); }} onContextMenu={e => e.preventDefault()}>
    <svg className="floor" viewBox={view4} aria-hidden>
      {!view.try && <>{(drags || p.wrong.some(w => w.hand)) && <circle className="band" r={(PUCK_MM + BAND_MM) / 2} strokeWidth={BAND_MM - PUCK_MM} />}
        <g className="ruler">{RINGS.filter(r => r <= lines).map(r => <circle key={r} r={r} />)}<path d={`M0 ${-BAND_MM}V${-lines}M0 ${BAND_MM}V${lines}M${-BAND_MM} 0H${-lines}M${BAND_MM} 0H${lines}`} /></g>
        {RINGS.filter(r => r > BAND_MM && r % 40 === 0 && r <= lines).map(r => { const q = polar(r, 135); return <text key={r} className="mm" x={q.x} y={q.y} fontSize={11 * px} textAnchor="middle" dominantBaseline="middle">{r}</text>; })}</>}
      {p.spot && view.stand && <g transform={`rotate(${-p.spot.angle}) translate(${-view.stand.at.x} ${-view.stand.at.y})`}><path className="off" fillRule="evenodd" d={`M-3000-3000H${p.table.w + 3000}V${p.table.h + 3000}H-3000ZM0 0V${p.table.h}H${p.table.w}V0Z`} /><rect className="end" width={p.table.w} height={p.table.h} />{view.stand.other && p.other && <g transform={`translate(${view.stand.other.x} ${view.stand.other.y}) rotate(${p.other.angle})`}><Disc /></g>}</g>}
      {!(view.try && p.running !== null) && <Disc />}
    </svg>
    {view.try ? <PuckPages project={project} feed={p.feed} table={BOUNDLESS} scale={scale} url={p.url} onHand={p.onHand} alone={{ part, x: cx, y: cy }} /> : <>
      {away && <div className="at beside" style={{ transform: `translate(${cx + away.x * scale}px, ${cy + away.y * scale}px) rotate(${p.other!.angle - p.spot!.angle}deg)` }}><Page things={p.other!.things} colour={colour} scale={scale} url={p.url} style={pageStyle(project.pucks[part]!.graph)} values={values} /></div>}
      <div className="at" style={{ transform: `translate(${cx}px, ${cy}px)` }}><Page things={things} colour={colour} scale={scale} url={p.url} style={pageStyle(project.pucks[part]!.graph)} glass={pageGlass(project.pucks[part]!.graph)} still={held.current !== null} values={values} /></div>
      <svg className="over" viewBox={view4}>
        {guides.map((g, i) => (g.ring !== undefined ? <circle key={i} className="guide" r={g.ring} /> : g.ray !== undefined ? (() => { const a = polar(BAND_MM - 15, g.ray), b = polar(260, g.ray); return <path key={i} className="guide" d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />; })() : <path key={i} className="guide" d={g.x !== undefined ? `M${g.x} -400V400` : `M-400 ${g.y}H400`} />))}
        {things.filter(t => t.group && !chosen.includes(t.node)).map(t => <g key={t.node} className="box">{circular(t) ? <circle r={t.w / 2} /> : <rect x={t.x - t.w / 2 - 3} y={t.y - t.h / 2 - 3} width={t.w + 6} height={t.h + 6} rx={3} />}</g>)}
        {order.map(t => <g key={t.node} data-thing={t.node} role="button" aria-label={t.text} className={`hold ${isRing(t) || circular(t) ? 'ring' : ''} ${locked.includes(t.node) ? 'shut' : ''} ${chosen.includes(t.node) ? 'sel' : ''} ${over === t.node ? 'over' : ''}`} style={{ strokeWidth: isRing(t) ? t.band! * 2 : circular(t) ? 8 : undefined }} onPointerEnter={() => setOver(t.node)} onPointerLeave={() => setOver(null)} onPointerDown={take(t)} onDoubleClick={e => { if (!readOnly && t.kind !== 'picture' && !t.group && !locked.includes(t.node)) p.setWrites({ node: t.node, item: itemAt(t, e) }); }}>{lay(t)}</g>)}
        {things.filter(t => chosen.includes(t.node) || over === t.node).map(t => <g key={t.node} className={`line ${chosen.includes(t.node) ? 'sel' : ''}`}>{circular(t) ? <circle r={t.w / 2} /> : t.arc && isRing(t) ? <path d={around(t)} /> : isRing(t) ? <><circle r={t.w / 2 - t.band!} /><circle r={t.w / 2 + t.band!} /></> : <rect x={t.x - t.w / 2 - 2 * px} y={t.y - t.h / 2 - 2 * px} width={t.w + 4 * px} height={t.h + 4 * px} />}</g>)}
        {!readOnly && things.filter(t => chosen.length === 1 && t.node === chosen[0] && !locked.includes(t.node) && (!t.group || circular(t))).flatMap(t => (isRing(t) || circular(t) ? (t.arc && t.arc.span < 300 ? [t.arc.mid - t.arc.span * 0.35, t.arc.mid + t.arc.span * 0.35] : [45, 135, 225, 315]).map(a => { const q = polar(t.w / 2 + (t.band ?? 0), a); return <rect key={a} className="corner" data-corner={a} x={q.x - 4 * px} y={q.y - 4 * px} width={8 * px} height={8 * px} onPointerDown={circular(t) ? widen(t) : e => { if (e.button !== 0) return; e.stopPropagation(); ring(t, 'Size', e); }} />; }) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => <rect key={`${i}${j}`} className={`corner ${i === j ? 'nw' : 'ne'}`} data-corner={`${i}${j}`} x={t.x + i! * (t.w / 2 + 2 * px) - 4 * px} y={t.y + j! * (t.h / 2 + 2 * px) - 4 * px} width={8 * px} height={8 * px} onPointerDown={pull(t)} />)))}
        {things.filter(t => wrong.has(t.node)).map(t => { const q = isRing(t) ? polar(t.w / 2, 45) : { x: t.x + t.w / 2 - 1, y: t.y - t.h / 2 + 1 }; return <g key={t.node} className="warning" transform={`translate(${q.x} ${q.y}) scale(${px})`} onPointerDown={take(t)}><title>{wrong.get(t.node)!.join('\n')}</title><circle r={8} /><text textAnchor="middle" y={4} fontSize={12}>!</text></g>; })}
        {frame && <rect className="marquee" x={frame.x} y={frame.y} width={frame.w} height={frame.h} />}
      </svg>
      {written && writes && <Words key={`${written.node}/${writes.item ?? ''}`} text={writes.item ?? written.text} label="Text" next={writes.item !== undefined} done={(t, next) => (t === null ? p.setWrites(null) : p.write(writes, t, next))} style={{ left: cx + (spotOf ? spotOf.x : isRing(written) ? 0 : written.x) * scale, top: cy + (spotOf ? spotOf.y : isRing(written) ? written.w / 2 : written.y) * scale, width: writes.item !== undefined ? 130 : Math.max(110, Math.min(260, written.w * scale)) }} />}
    </>}
    {view.try && p.running !== null && <Turner project={project} part={part} puck={p.running} feed={p.feed} sim={p.sim} at={{ x: cx, y: cy }} scale={scale} />}
    {!view.try && <MiniTable table={p.table} stand={view.stand} onStand={stand => p.onView({ ...latest.current.view, stand })} />}
    {view.try && p.running === null && <div className="nobody">{p.sim ? <><p>No puck shows this now</p><button className="bt" onClick={() => { const s = p.sim!, free = s.known.filter(k => !s.pucks[k].on), own = Object.values(project.root.nodes).filter(n => n.use === `puck:${part}`).map(n => n.puck); const k = free.find(k => own.includes(k)) ?? free[0]; if (k === undefined) return; /* The one that shows this, in place of another. */ const on = s.known.filter(q => s.pucks[q].on); if (on.length >= PUCKS_AT_ONCE) s.put(on.find(q => !own.includes(q)) ?? on[0]!, false); s.put(k); }} disabled={p.sim.known.every(k => p.sim!.pucks[k].on)}>Put the puck on the table</button></> : <p>Put the puck on the table</p>}</div>}
  </div>;
}
const itemsIn = (part: Part, id: Id): string[] => { const n = part.graph.nodes[id]; return n && hasItems(n.use) ? itemsOf(n.set?.Items).items : []; };
/** Width × height of all that stands there, with the puck. */
const extent = (l: readonly Thing[]) => (['x', 'y'] as const).map(k => { const half = (t: Thing) => (k === 'x' ? t.w : t.h) / 2; return Math.round(Math.max(PUCK_MM, ...l.map(t => t[k] + half(t))) - Math.min(-PUCK_MM, ...l.map(t => t[k] - half(t)))); }).join(' × ');
/** The middle line of a part of a ring: it is caught along this, and not in the open part. */
const line = (t: Thing) => { const { mid, span } = t.arc!, r = t.w / 2, s = Math.min(span, 359.9), a = polar(r, mid - s / 2), b = polar(r, mid + s / 2); return `M${a.x} ${a.y}A${r} ${r} 0 ${s > 180 ? 1 : 0} 1 ${b.x} ${b.y}`; };
/** The edge of a part of a ring. */
const around = (t: Thing) => { const { mid, span } = t.arc!, r = t.w / 2, a = r + t.band!, b = r - t.band!, s = Math.min(span, 359.9), p = (q: number, e: number) => { const v = polar(q, mid + e * s / 2); return `${v.x} ${v.y}`; }, big = s > 180 ? 1 : 0; return `M${p(a, -1)}A${a} ${a} 0 ${big} 1 ${p(a, 1)}L${p(b, 1)}A${b} ${b} 0 ${big} 0 ${p(b, -1)}Z`; };
const circular = (t: Thing) => t.group?.layout === 'Ring' || t.group?.layout === 'Arc';
/** A table of 75 inches, until somebody says which one it is. */
const TABLE: Table = { w: 1660, h: 930 };
const BOUNDLESS = { w: 1e6, h: 1e6 };
