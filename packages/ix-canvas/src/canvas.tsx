// The canvas of the app: panes on a project, the tree, the inspector, the channels. It owns no document: every change is handed out, and the project comes back.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LIBRARY, libraryPins, REGION_NAMES, TIMELINE } from '@artlux/ix-contracts';
import type { ContentSide, Edit, Hand, Id, PinsOf, Problem, Project, RegionKind } from '@artlux/ix-contracts';
import { applyEdits, askForScene, copyNodes, extractBlock, isClip, keepOrder, pasteNodes, regionOf } from '@artlux/ix-project';
import { drawnIn, placeOfWay } from './region.ts';
import { frameKind, wrap } from './region-make.ts';
import { Runs } from './region.tsx';
import { NODE_SCENES, NODE_SCENES_SHORT } from '@artlux/ix-code/skills';
import { ASK, toClipboard } from './clipboard.ts';
import { Notes } from './notes.tsx';
import type { Clip } from '@artlux/ix-project';
import { startDesign } from '@artlux/ix-puck';
import { AddNode } from './add.tsx';
import { Api, createStore, endStep, gesture, startView, stepOf, useApi, useStore } from './api.ts';
import type { CanvasApi, LineHandle, Now, Selection, Store, View } from './api.ts';
import { ChannelsPage, Dock, toDock } from './channels.tsx';
import { Bt, Look } from './fields.tsx';
import { soundDesk } from './desk.ts';
import { dropThings } from './drops.ts';
import { clamp, settle } from './geometry.ts';
import { RailMark } from './icons.tsx';
import { Inspector } from './inspector.tsx';
import { wiresIn } from './cable.ts';
import { groupOwner } from './groups.ts';
import { PinMenuView } from './groups.tsx';
import { createLive, Painter, useIsoEffect } from './live.ts';
import type { Live } from './live.ts';
import { rebased } from './merge.ts';
import { freshId, freshName, graphAt, keyText, kindName, nodeName, own, PAGES, placeOf, removal, resolve, ROOT, samePath, signs as signsOf, trailTo, unplayed, up } from './model.ts';
import type { Docked, Here, Library, Mark, Page, Place, Signs } from './model.ts';
import { FeedsContext, FilesContext } from './files.tsx';
import { DevicesContext } from './sound.tsx';
import type { DevicesSide } from './sound.tsx';
import type { FeedsSide, FilesSide } from './files.tsx';
import { HelpPage } from './help.tsx';
import type { HelpAt, HelpSide, Kept } from './help.tsx';
import { HelpContext } from './helper.tsx';
import type { Helper } from './helper.tsx';
import { findHow, helpKey } from './helps.ts';
import { GraphPane, LogicPage, MachinePane } from './pane.tsx';
import type { PaneHandle } from './pane.tsx';
import { mappedBy, openMapping, usePlacesBack, useTroubles } from './outputs.tsx';
import { MappingPage } from './mapping.tsx';
import { Outputs } from './windows.tsx';
import { OutputsContext } from './picture.ts';
import { ControlsPage, useTouchWatch } from './controls.tsx';
import { Modes, PuckContext, TablePage, useOffered } from './puck.tsx';
import type { PuckSide } from './puck.tsx';
import type { OutputsSide } from './room.ts';
import { hasTable } from './room.ts';
import { ContentContext, ContentPage } from './library-page.tsx';
import { ShowContext, ShowPage } from './show-page.tsx';
import type { ShowSide } from './show.ts';
import { openCode } from './code.ts';
import { LooksContext } from './look.tsx';
import { hasCode, lookOf } from './looks.ts';
import type { LooksSide } from './looks.ts';
import type { BlocksSide } from './library-host.ts';
import { KeepDialog } from './keep.tsx';
import { Lacking } from './lacking.tsx';
import { BlocksContext, LibraryPanel } from './library.tsx';
import { CodeArea, CodeName, CoderContext, TroublesContext } from './code-page.tsx';
import type { CoderSide } from './code-page.tsx';
import { LookPane, openLook, soundViewers, Viewers } from './viewers.tsx';
import { openLine, TimelinePage } from './timeline.tsx';
import { TimesSwitch } from './times.tsx';
import { WireTip } from './tip.tsx';
import { Tree } from './tree.tsx';

export interface CanvasProps {
  project: Project;
  /** Every change, ready for `applyEdits`. `merge`: the gesture it belongs to, for `did()`: one drag is one step to undo. A reason that comes back is shown. */
  onEdit: (edits: Edit[], merge?: string) => void | { reason: string };
  /** While a number is under the hand: the project as it would be, for the running piece only. It is not a step and is not kept. Null: back to the real one. */
  onTry?: (project: Project | null) => void;
  /** The real screens and strips of this PC. Absent: the page Outputs is a preview. A new object when something in it changes, and only then. */
  outputs?: OutputsSide;
  /** What runs, for the puck UI designer and the simulated table. The same object as long as nothing in it changes. */
  puck?: PuckSide;
  /** Only to look at, such as a proposal. Nothing can be changed; `marks` says what is new in it. */
  readOnly?: boolean;
  marks?: readonly Mark[];
  history?: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
  /** Offered in the middle while the project has no node: a click sends the edits as one step. */
  starts?: { name: string; edits: Edit[] }[];
  /** Values and visit at the rate of the images. Made once with `createLive()`; the host pushes, nothing is rendered. */
  live?: Live;
  problems?: readonly Problem[];
  /** What a hand does on the running piece: press, go to a state, move a channel. Never a change of the project. */
  onHand?: (hand: DistributiveOmit<Hand, 't'>) => void;
  pins?: PinsOf;
  library?: Library;
  /** How it was looked at last time, and each change of it: kept by the host on this PC. */
  view?: Partial<View>;
  onView?: (view: View) => void;
  /** At the right of the bar, and under the inspector: the host's own things, such as a small view of the room. */
  bar?: ReactNode;
  side?: ReactNode;
  /** The files that a node can play, to choose from. Absent: their names are written by hand. The same object as long as the project is. */
  files?: FilesSide;
  /** NDI and Spout of this PC. Absent: the name of a sender is written by hand. */
  feeds?: FeedsSide;
  /** Cameras and microphones of this PC. Absent: the name of one is written by hand. */
  devices?: DevicesSide;
  /** Everything the piece can show: the page *Content*. Absent: there is no such page. The same object as long as the project is. */
  content?: ContentSide;
  /** The show of several projects: its player, its folder and its remote (`src/show.ts`). Absent: there is no tab *Show*. A new object when something in it changes, and only then. */
  show?: ShowSide;
  /** Live pictures of what nodes give: on the node, in a window, at a wire (`src/looks.ts`, README). Absent: only an empty frame. Always the same object. */
  looks?: LooksSide;
  /** What is known of shaders, for the page of a code. Absent: only the first codes, and no check while one writes. Always the same object. */
  coder?: CoderSide;
  /** The help patches and the lessons, and who plays them. Absent: no F1, no *Learn*. */
  help?: HelpSide;
  /** The libraries of building blocks (`src/library-host.ts`). Absent: no Library, no key B. Always the same object. */
  blocks?: BlocksSide;
  /** Only for the help itself: this canvas stands in its frame. */
  inside?: Inside;
}
export interface Inside {
  says: string; close: () => void; again: () => void;
  /** Over the inspector: the steps of a lesson. */ steps?: ReactNode;
  /** How the two halves share this place. */ share: (w: number, h: number) => { stack: boolean; split: number };
  /** How deep the patch was opened: Escape goes up to there, and then closes. */ depth: number;
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
const NONE: readonly Problem[] = [];
const CLIP = 'application/x-artlux-nodes';


/** What a hand made, and the project it had before it. */
interface Made { from: Project; edits: Edit[] }
/** The edits, and with them the moves that make room for what grew: one step. */
function withRoom(p: Project, edits: Edit[], pins: PinsOf, lib: Library): { ok: true; edits: Edit[]; project: Project } | { ok: false; reason: string } {
  const r = applyEdits(p, edits, pins);
  if (!r.ok || r.project === p) return r.ok ? { ok: true, edits, project: p } : { ok: false, reason: r.reason };
  const room = settle(p, r.project, pins, lib), all = room.length ? applyEdits(r.project, room, pins) : r;
  return all.ok ? { ok: true, edits: room.length ? [...edits, ...room] : edits, project: all.project } : { ok: true, edits, project: r.project };
}

export function Canvas(props: CanvasProps) {
  const { project, problems = NONE, history, pins = libraryPins, library = LIBRARY } = props, latest = useRef(props), handles = useRef<(PaneHandle | null)[]>([]);
  /** What was sent and has not come back yet: the next edit is made from it. */
  const ahead = useRef<Project | null>(null), held = useRef<{ made: Made | null } | null>(null), [trial, setTrial] = useState<Made | null>(null);
  latest.current = props; ahead.current = null;
  const [nothing] = useState(createLive), live = props.live ?? nothing;
  const [stores] = useState(() => ({ view: createStore<View>({ ...startView(), ...props.view, origin: typeof props.view?.origin === 'string' ? props.view.origin : crypto.randomUUID(), recent: (Array.isArray(props.view?.recent) ? props.view.recent : []).filter(k => typeof k === 'string'), desk: { page: soundDesk(props.view?.desk?.page), dock: soundDesk(props.view?.desk?.dock) }, viewers: soundViewers(props.view?.viewers), design: { ...startDesign(), ...props.view?.design } }), now: createStore<Now>({ sel: null, wire: null, channel: null, adding: null, begun: null, write: null, toast: null }) }));
  const { view, now } = stores, line = useRef<LineHandle | null>(null);
  const api = useMemo<CanvasApi>(() => {
    /** What was written in the page of a code: it says the reason itself. Never into what a hand is only trying. */
    const write = (edits: Edit[], merge?: string): string | null => {
      if (latest.current.readOnly) return 'This is only to look at';
      const p = me.project, r = withRoom(p, edits, pins, library);
      if (!r.ok) return r.reason;
      if (r.project === p) return null;
      const no = latest.current.onEdit(r.edits, merge);
      if (no) return no.reason;
      ahead.current = r.project;
      return null;
    };
    const put = (made: Made | { reason: string }, merge?: string): boolean => {
      if (me.readOnly) { if (!held.current || !now.get().toast) me.say('This is only to look at'); return false; }
      if ('reason' in made) { me.say(made.reason); return false; }
      // Tried here first: a refusal is said at once, and the host only gets what will be accepted.
      const p = me.project, r = withRoom(p, rebased(made.from, made.edits, p), pins, library);
      if (!r.ok) { me.say(r.reason); return false; }
      if (held.current) { held.current.made = made; setTrial(made); return true; }
      if (r.project === p) return true;
      const no = latest.current.onEdit(r.edits, merge);
      if (no) { me.say(no.reason); return false; }
      ahead.current = r.project;
      const lost = unplayed(p, r.project);
      if (lost.length) me.say(`${lost.join(', ')} ${lost.length > 1 ? 'are' : 'is'} not played by any state any more`);
      return true;
    };
    const me: CanvasApi = {
      get project() { return ahead.current ?? latest.current.project; }, get starts() { return latest.current.starts ?? []; }, get readOnly() { return !!latest.current.readOnly; }, get outputs() { return latest.current.outputs; }, get files() { return latest.current.files; }, line, looked: new Map(), small: !!latest.current.inside, pins, lib: library, painter: new Painter(live, () => me.project), view, now,
      send(edits, merge) { return put(Array.isArray(edits) ? { from: latest.current.project, edits } : edits, merge); },
      write, get history() { return latest.current.readOnly ? undefined : latest.current.history; },
      hold() { held.current = { made: null }; },
      release(keep) {
        const made = held.current?.made;
        held.current = null; setTrial(null);
        // Somebody else may have changed something beside it: only what the hand changed is sent.
        if (keep && made) put(made);
        latest.current.onTry?.(null);
      },
      put(things) {
        const i = [view.get().active, 1 - view.get().active].find(i => handles.current[i]?.drop);
        if (i !== undefined) return handles.current[i]!.drop!(things);
        // No canvas is open: below all that stands there, and one is taken to it.
        const b = Object.values(me.project.root.nodes).reduce((a, n) => ({ x: Math.min(a.x, n.at[0]), y: Math.max(a.y, n.at[1]) }), { x: Infinity, y: -Infinity }), r = dropThings(me.project, 'root', things, Number.isFinite(b.x) ? [b.x, b.y + 160] : [0, 0], null, pins);
        if ('reason' in r) return me.say(r.reason);
        if (me.send(r.edits) && me.show('root', r.ids[0]!)) me.select({ is: 'nodes', path: 'root', trail: [], ids: r.ids });
      },
      hand(h) { if (latest.current.onHand) latest.current.onHand(h); else me.say('Nothing is running'); },
      say(text) { now.set({ toast: { text, n: (now.get().toast?.n ?? 0) + 1 } }); },
      select(sel) { now.set({ sel }); },
      go(place, pane = view.get().active) { const v = view.get(), same = JSON.stringify(v.panes[pane]) === JSON.stringify(place); now.set({ wire: null, adding: null, menu: null, channel: null, ...(!same && { sel: null }) }); view.set({ panes: v.panes.map((p, i) => (i === pane ? place : p)), active: pane }); },
      leave(pane = view.get().active) {
        const p = view.get().panes[pane] ?? ROOT;
        me.go(up(p), pane);
        if (p.at !== 'graph') return;
        const h = resolve(me.project, p), m = h.machine?.at, last = m?.inside?.at(-1), out = p.trail.slice(0, -1), id = m ? m.node : h.trail.at(-1);
        me.select(m && last !== undefined ? { is: 'state', at: { ...m, inside: m.inside!.slice(0, -1) }, trail: h.trail, id: last } : id === undefined ? null : m ? { is: 'nodes', path: h.path, trail: h.trail, ids: [id] } : { is: 'nodes', path: resolve(me.project, { at: 'graph', trail: out }).path, trail: out, ids: [id] });
      },
      beside(place) { const v = view.get(); if (v.panes.length > 1) me.go(place, 1 - v.active); else view.set({ panes: [...v.panes, place], active: 1 }); },
      show(path, node, more) {
        const v = view.get(), i = v.panes.findIndex((p, k) => { if (p.at !== 'graph') return false; const h = resolve(me.project, p); return h.path === path && (!h.machine || more?.machine !== undefined) && (k === v.active || v.panes.length > 1); });
        const there = i < 0 ? null : resolve(me.project, v.panes[i] as Extract<Place, { at: 'graph' }>), trail = there?.trail ?? trailTo(me.project, path);
        if (!trail) { me.say('Nothing in the project uses this yet'); return false; }
        // From a page such as Channels, the other half goes there: the list stays.
        const pane = i >= 0 ? i : v.panes.length > 1 && v.panes[v.active]!.at !== 'graph' ? 1 - v.active : v.active, deep = more?.machine?.length ? { machine: { node: node!, inside: more.machine } } : {};
        // What stands in an open frame is shown where the frame stands, with what is around it.
        const place = there || more?.machine?.length ? trail : around(me, trail);
        me.go({ at: 'graph', trail: place, ...deep }, pane);
        if (node === null) { me.select(null); return true; }
        const at = { graph: path, node, inside: more?.machine ?? [] };
        me.select(more?.state !== undefined ? { is: 'state', at, trail, id: more.state } : more?.arrow !== undefined ? { is: 'arrow', at, trail, id: more.arrow } : { is: 'nodes', path, trail, ids: [node] });
        return true;
      },
      wire(from) { if (me.readOnly) me.send([]); else if (me.show(from.path, from.node)) now.set({ begun: from }); },
    };
    return me;
  }, [pins, library, live, view, now]);
  // The help: over the work, which is not painted meanwhile. It plays on.
  const above = useContext(HelpContext), [helpAt, setHelpAt] = useState<HelpAt | null>(null), [done, setDone] = useState<readonly string[]>(props.help?.done ?? []), kept = useRef(new Map<string, Kept>()).current, patches = props.help?.patches, covered = helpAt !== null;
  const helper = useMemo<Helper | null>(() => (patches ? { has: use => !!own(patches, helpKey(use)), find: text => findHow(patches, text), open: use => { now.set({ adding: null }); setHelpAt(was => { const from = was?.is === 'lesson' ? was.id : was?.from; return { ...(use !== null && own(patches, helpKey(use)) ? { is: 'node' as const, use: helpKey(use) } : { is: 'list' as const }), ...(from !== undefined && { from }) }; }); } } : above), [patches, above, now]);
  useEffect(() => (covered ? undefined : api.painter.start()), [api, covered]);
  usePlacesBack(project, props.outputs); useTroubles(project, props.outputs, api.say);
  // The first time too: where a copy comes from must be known next time.
  useEffect(() => { if (props.view?.origin === undefined) latest.current.onView?.(view.get()); return view.subscribe(() => latest.current.onView?.(view.get())); }, [view]);
  const shown = useMemo(() => { const r = trial && withRoom(project, rebased(trial.from, trial.edits, project), pins, library); return r?.ok ? r.project : project; }, [project, trial, pins, library]);
  useEffect(() => { if (trial) latest.current.onTry?.(shown); }, [trial, shown]);
  const marks = props.marks, signs = useMemo<Signs>(() => ({ ...signsOf(project, problems), ...(marks?.length && { proposed: { ...signsOf(project, marks.filter(m => !m.gone).map(m => ({ ...m, level: 'warning' as const, text: 'Proposed' }))), cut: (path: string) => marks.flatMap(m => (m.gone && m.wire && (m.part ?? 'root') === path ? [m.wire] : [])) } }) }), [project, problems, marks]);
  return <HelpContext value={helper}><Api value={api}><Look value={!!props.readOnly}><OutputsContext value={props.outputs}><FilesContext value={props.files}><FeedsContext value={props.feeds}><DevicesContext value={props.devices}><ContentContext value={props.content}><ShowContext value={props.show}><LooksContext value={props.looks}><CoderContext value={props.coder}><TroublesContext value={problems}><PuckContext value={props.puck}><BlocksContext value={props.blocks}><Shell project={shown} problems={problems} signs={signs} view={view} handles={handles} history={props.readOnly ? undefined : history} bar={props.bar} side={props.side} inside={props.inside} covered={covered} /></BlocksContext></PuckContext></TroublesContext></CoderContext></LooksContext></ShowContext></ContentContext></DevicesContext></FeedsContext></FilesContext></OutputsContext></Look></Api>
    {props.help && helpAt && <HelpPage coder={props.coder} side={props.help} kept={kept} at={helpAt} go={setHelpAt} done={done} onDone={l => { setDone(l); latest.current.help?.onDone?.(l); }} />}</HelpContext>;
}

/** What is written in, letter by letter. */
const TEXT = 'textarea, input:not([type=checkbox], [type=color], [type=range])';
interface ShellProps { project: Project; problems: readonly Problem[]; signs: Signs; view: Store<View>; handles: { current: (PaneHandle | null)[] }; history: CanvasProps['history']; bar: ReactNode; side: ReactNode; inside: Inside | undefined; covered: boolean }
function Shell({ project, problems, signs, view, handles, history, bar, side, inside, covered }: ShellProps) {
  useTouchWatch(useContext(PuckContext)?.feed);
  const api = useApi(), help = useContext(HelpContext), under = useRef(covered), offered = useOffered(project), pages = PAGES.filter(p => offered(p.at)), v = useStore(view, x => x), root = useRef<HTMLDivElement>(null), adding = useStore(api.now, n => n.adding), menu = useStore(api.now, n => n.menu), place = v.panes[v.active] ?? ROOT, twin = (a: string, b: string) => a === b || (a === 'table' && b === 'outputs') || (a === 'outputs' && b === 'table') || /* The table is never bent. */ (a === 'mapping' && b === 'table'), dock = v.dock && offered(v.docked) && !v.panes.some(p => twin(p.at, v.docked)) ? v.dock : null;
  // The table went, or a kept view names it in a room without one: what showed it closes.
  const noTable = !hasTable(project);
  useLayoutEffect(() => { const x = view.get(); if (noTable && (x.panes.some(p => p.at === 'table') || (x.dock && x.docked === 'table'))) view.set({ panes: x.panes.map(p => (p.at === 'table' ? ROOT : p)), ...(x.docked === 'table' && { dock: null }) }); });
  /* Without a table Outputs is the dock that is there from the start. Opening Mapping puts it away, so the picture has the room; it can be asked back. */
  const mapping = v.panes.some(p => p.at === 'mapping'), mapped = useRef(mapping);
  useLayoutEffect(() => { const x = view.get(), opened = mapping && !mapped.current; mapped.current = mapping; if (opened && noTable && x.dock && x.docked === 'outputs') view.set({ dock: null }); }, [mapping]);
  const here = () => { const p = view.get().panes[view.get().active] ?? ROOT; return p.at === 'graph' ? resolve(api.project, p) : null; }, handle = () => handles.current[view.get().active];
  /** Keys only act on what the active half shows: with two halves, or a page, the selection may be somewhere else. */
  const shown = () => { const s = api.now.get().sel, v = view.get(); return s && (s.is === 'things' ? !!api.line.current : s.is === 'channel' || s.is === 'output' ? (v.dock !== null && v.docked === `${s.is}s`) || v.panes[v.active]?.at === `${s.is}s` : visible(s, v.panes[v.active] ?? ROOT, here(), (at, trail) => drawnIn(api.project, at, trail, v.folds))) ? s : null; };
  const nodes = () => { const s = shown(); return s?.is === 'nodes' ? { ...s, graph: graphAt(api.project, s.path) } : null; };
  const added = (edits: Edit[]) => edits.flatMap(e => (e.do === 'addNode' ? [e.id] : []));
  const twice = () => { const s = nodes(); if (!s?.graph) return; const edits = pasteNodes(api.project, s.path, copyNodes(api.project, s.path, s.ids), [24, 24], api.pins); if (api.send(edits) && Array.isArray(edits)) api.select({ is: 'nodes', path: s.path, trail: s.trail, ids: added(edits) }); };
  const block = () => {
    const s = nodes(), p = api.project;
    if (!s?.graph) return api.say('Choose the nodes first: Shift and drag around them');
    const name = freshName(Object.values(p.blocks).map(b => b.name), 'NewBlock').replace(' ', ''), made = extractBlock(p, s.path, s.ids, freshId(p.blocks, name), name, api.pins), kept = Array.isArray(made) ? keepOrder(p, s.path, s.ids, made, api.pins) : null, edits = kept?.edits ?? made;
    if (!api.send(edits) || !Array.isArray(edits)) return;
    api.select({ is: 'nodes', path: s.path, trail: s.trail, ids: added(edits) });
    // Layers lie over each other from the top of the canvas down, and a patch stands at one height.
    if (kept?.turned.length) { const g = graphAt(p, s.path)!; api.say(`The order changed at "${nodeName(p, g.nodes[kept.turned[0]!]!, kept.turned[0]!)}": something else stands between these nodes. Ctrl+Z takes it back`); }
  };
  const frame = (kind: RegionKind) => { const s = nodes(); if (!s?.graph) return api.say('Choose the nodes first: Shift and drag around them'); wrap(api, s.path, s.trail, s.ids, kind); };
  const remove = () => {
    const s = shown(), p = api.project;
    if (!s) { if (api.now.get().sel) api.say('What is selected is not in this half'); return; }
    // Never a node: what lies on a Timeline is taken off there.
    if (s.is === 'things') return api.line.current!.remove();
    const edits: Edit[] = s.is === 'nodes' ? (g => (g ? removal(g, s.path, s.ids) : []))(graphAt(p, s.path)) : s.is === 'wire' ? wiresIn(graphAt(p, s.path), s.wire).map((w): Edit => ({ do: 'disconnect', graph: s.path, from: w.from, to: w.to }))
      : s.is === 'state' ? [{ do: 'removeState', machine: s.at, id: s.id }] : s.is === 'arrow' ? [{ do: 'removeArrow', machine: s.at, id: s.id }] : s.is === 'output' ? [{ do: 'removeOutput', id: s.id }] : [{ do: 'removeChannel', id: s.id }];
    if (edits.length && api.send(edits)) api.select(null);
  };
  const split = () => {
    if (v.panes.length > 1) { view.set({ panes: [v.panes[v.active]!], active: 0 }); return; }
    // What is selected opens beside, when it can be entered: that is what one splits for.
    const s = nodes(), n = s?.ids.length === 1 ? own(s.graph?.nodes, s.ids[0]!) : undefined, h = here();
    api.beside(n?.machine ? { at: 'graph', trail: s!.trail, machine: { node: s!.ids[0]!, inside: [] } } : n && graphAt(project, n.use) ? { at: 'graph', trail: [...s!.trail, s!.ids[0]!] } : h && h.trail.length ? ROOT : place.at === 'graph' ? { at: 'logic' } : ROOT);
  };
  const fit = () => (place.at === 'puck' ? view.set({ design: { ...view.get().design, zoom: null } }) : handle()?.fit());
  const toggleDock = (what: Docked) => { const x = view.get(); if (x.dock && x.docked === what) view.set({ dock: null }); else toDock(api, what); };
  /** The Library and the tree share the place at the left. */
  const blocks = useContext(BlocksContext), lib = !!blocks && !api.readOnly && (v.lib?.on ?? true) && !v.tree;
  const toggleLib = () => { if (!blocks || api.readOnly) return; view.set({ tree: false, lib: { from: v.lib?.from ?? 'artlux', on: !lib } }); if (lib) root.current?.focus({ preventScroll: true }); else requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.cards-of')?.focus({ preventScroll: true })); };
  const page = (at: Page) => api.go(place.at === at ? ROOT : { at });
  const nudge = (dx: number, dy: number) => { const s = nodes(); if (s?.graph) api.send(s.ids.filter(id => own(s.graph!.nodes, id)).map(id => ({ do: 'moveNode', graph: s.path, id, at: [s.graph!.nodes[id]!.at[0] + dx, s.graph!.nodes[id]!.at[1] + dy] })), stepOf(`nudge ${s.path} ${s.ids}`)); };

  /** Of the node under the pointer, else of the chosen one. */
  const askHelp = () => {
    const e = [...root.current?.querySelectorAll<HTMLElement>('.n:hover') ?? []].at(-1), s = shown(), level = e?.closest<HTMLElement>('[data-level]')?.dataset.level, path = level === undefined ? undefined : resolve(api.project, { at: 'graph', trail: JSON.parse(level) as Id[] }).path, id = e?.dataset.n;
    const use = path !== undefined && id !== undefined ? own(graphAt(api.project, path)?.nodes, id)?.use : s?.is === 'nodes' ? own(graphAt(api.project, s.path)?.nodes, s.ids[0] ?? '')?.use : s?.is === 'state' || s?.is === 'arrow' ? 'automata' : s?.is === 'channel' ? 'channel' : undefined;
    const loop = use !== undefined && frameKind(api.project, use);
    if (loop) { const k = REGION_NAMES[loop].toLowerCase(); return help!.open(help!.has(k) ? k : null); }
    if (use !== undefined && !help!.has(use)) api.say(`There is no help for ${kindName(use, api.lib)} yet`); else help!.open(use ?? null);
  };
  /** With something chosen in a frame that is open here, Escape goes to the frame first. */
  const outOf = (): boolean => { const s = shown(), h = here(); if (!s || !('trail' in s) || !h || h.machine || s.trail.length <= h.trail.length) return false; const trail = s.trail.slice(0, -1); api.select({ is: 'nodes', path: resolve(api.project, { at: 'graph', trail }).path, trail, ids: [s.trail.at(-1)!] }); return true; };
  const key = (e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'target' | 'preventDefault' | 'stopPropagation'>) => {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, done = () => { e.preventDefault(); e.stopPropagation(); };
    const at = e.target as Element;
    if (k === 'F1' && help) { done(); askHelp(); return; }
    // Only a text keeps everything to itself, Ctrl+Z too. A list, a tick or a colour keeps its letters, and gives the keys back with Escape.
    if (at.closest(TEXT)) return;
    // A switch or a number in focus is a field too: Delete there must not remove its node.
    if ((k === 'Delete' || k === 'Backspace') && at.closest('.sw,.num')) { done(); return; }
    if (!ctrl && at.closest('input,select')) { if (k === 'Escape') { done(); root.current?.focus({ preventScroll: true }); } return; }
    // What is chosen on a Timeline has its keys, also when the hand was in the inspector last.
    if (shown()?.is === 'things' && !at.closest('.tl,.pop') && (ctrl ? /^[ad]$/i : /^(Arrow|Delete|Backspace|Home|End|Escape| $)/).test(k) && !(k === ' ' && at.closest('button'))) { api.line.current!.key(e); return; }
    // The designer has keys of its own, also when the hand was in the inspector last.
    const design = place.at === 'puck' && !at.closest('.ixp') && (ctrl ? /^[ad]$/i : /^(Arrow|Delete|Backspace|F2)/).test(k) && root.current?.querySelectorAll('.pane')[v.active]?.querySelector('.ixp-design');
    if (design) { done(); design.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: ctrl, shiftKey: e.shiftKey, bubbles: true, cancelable: true })); return; }
    if (ctrl) {
      const c = k.toLowerCase();
      if (c === 'z') { done(); if (e.shiftKey) history?.redo(); else history?.undo(); } else if (c === 'y') { done(); history?.redo(); } else if (c === 'd') { done(); twice(); } else if (c === 'g') { done(); if (e.shiftKey) frame('each'); else block(); }
      else if (c === 'a') { done(); const h = here(), s = nodes(), inFrame = s?.graph && regionOf(api.project, s.path); if (inFrame) api.select({ is: 'nodes', path: s.path, trail: s.trail, ids: Object.keys(s.graph!.nodes).filter(id => !/^(in|out)$/.test(s.graph!.nodes[id]!.use)) }); else if (h && !h.machine) api.select({ is: 'nodes', path: h.path, trail: h.trail, ids: Object.keys(h.graph.nodes) }); }
      return;
    }
    // The simulated table has no nodes: what is left of its keys must not reach those of the canvas.
    if (at.closest('.ixp-table') && !/^[a-z]$/i.test(k)) return;
    const button = (e.target as Element).closest('button,[role=spinbutton]');
    const large = k !== 'Escape' ? undefined : at.closest('.dock') ? 'dock' as const : place.at === 'outputs' ? 'page' as const : undefined;
    if (large && v.desk?.[large]?.big !== undefined) { done(); view.set({ desk: { ...v.desk, [large]: { ...v.desk[large], big: undefined } } }); }
    else if (k === 'Escape' && place.at === 'mapping') { done(); api.go({ at: 'outputs' }, v.active); }
    else if (k === 'Escape' && inside) { done(); const g = v.panes[0]; if (api.now.get().sel) api.select(null); else if (g?.at === 'graph' && (g.machine || g.trail.length > inside.depth)) api.leave(0); else inside.close(); }
    else if (k === 'Escape' && place.at === 'graph' && outOf()) done();
    else if (k === 'Escape') { done(); if (place.at === 'graph' && !place.trail.length && !place.machine) api.select(null); else api.leave(); }
    else if (k === 'Delete' || k === 'Backspace') { done(); remove(); }
    else if (k === 'Tab' && !e.shiftKey && !button && !at.closest('.outs, .lib')) { done(); handle()?.add(); }
    else if (k === 'Enter' && !button) { const s = nodes(), n = s?.ids.length === 1 ? own(s.graph?.nodes, s.ids[0]!) : undefined; if (n?.use === TIMELINE) { done(); openLine(api, { path: s!.path, node: s!.ids[0]!, trail: s!.trail }); } else if (n && mappedBy(api.project, api.outputs, n) !== null) { done(); openMapping(api, mappedBy(api.project, api.outputs, n)!); } else if (n && hasCode(n.use)) { done(); openCode(api, { path: s!.path, node: s!.ids[0]!, trail: s!.trail }); } else if (n && lookOf(n)) { done(); openLook(api, { path: s!.path, node: s!.ids[0]!, trail: s!.trail }); } else if (n?.machine) { done(); api.go({ at: 'graph', trail: s!.trail, machine: { node: s!.ids[0]!, inside: [] } }); } else if (n && graphAt(api.project, n.use)) { done(); api.go({ at: 'graph', trail: [...s!.trail, s!.ids[0]!] }); } }
    else if (k.startsWith('Arrow') && nodes()) { done(); nudge(k === 'ArrowLeft' ? -8 : k === 'ArrowRight' ? 8 : 0, k === 'ArrowUp' ? -8 : k === 'ArrowDown' ? 8 : 0); }
    else {
      const f = ({ f: fit, ...(blocks && { b: toggleLib }), s: split, t: () => view.set({ tree: !v.tree }), ...Object.fromEntries(pages.map(p => [p.key, () => (p.dock ? toggleDock(p.at) : page(p.at))])), i: () => view.set({ inspector: !v.inspector }) } as Record<string, () => void>)[k.toLowerCase()];
      if (f && !e.altKey) { done(); f(); }
    }
  };
  const copy = (e: React.ClipboardEvent) => { const things = shown()?.is === 'things'; if ((e.target as Element).closest(TEXT) || (!things && !nodes())) return; const c = things ? api.line.current!.copy() : handle()?.copy(); if (!c) return; e.preventDefault(); const t = JSON.stringify(c); e.clipboardData.setData(CLIP, t); e.clipboardData.setData('text/plain', t); if (e.type === 'cut') remove(); };
  const paste = (e: React.ClipboardEvent) => {
    if ((e.target as Element).closest(TEXT)) return;
    e.preventDefault();
    let clip: unknown;
    const ours = e.clipboardData.getData(CLIP), text = e.clipboardData.getData('text/plain'), to = handle();
    try { clip = JSON.parse(ours || text); } catch { /* a text of something else, perhaps with a scene in it */ }
    if (clip && typeof clip === 'object' && 'timeline' in clip && !('nodes' in clip)) { if (api.line.current) api.line.current.paste(clip); else api.say('Open a Timeline first'); }
    else if (ours ? !clip || typeof clip !== 'object' || !('nodes' in clip) : !text.trim()) api.say('What was copied is not made of nodes');
    else if (!to) api.say('Nodes are pasted on the canvas');
    else if (ours || isClip(clip)) to.paste(clip as Clip); else to.scene(text);
  };
  /** For a chat: how a scene is written, the nodes of this page (the chosen ones, when there are several), and what is wrong with them. */
  const ask = async (e: React.MouseEvent) => {
    const s = nodes(), some = s && s.ids.length > 1 ? s.ids : undefined, path = here()?.path ?? 'root', wrong = problems.filter(x => (x.part ?? 'root') === path && (!some || (x.node !== undefined && some.includes(x.node)))).map(x => `${x.node !== undefined ? `"${x.node}": ` : ''}${x.text}`);
    api.say(await toClipboard(askForScene(e.shiftKey ? NODE_SCENES_SHORT : NODE_SCENES, api.project, path, some, wrong, api.pins)) ? 'Copied. Paste it into the chat, write what you want below it, and paste the answer here.' : 'This window gives no clipboard');
  };
  const keys = useRef(key);
  keys.current = key;
  useEffect(() => {
    if (inside || document.activeElement === document.body) root.current?.focus({ preventScroll: true });
    // What had the keys may go away, such as the search or a button *Remove*: the page has them then, and the next key belongs here.
    const lost = (e: KeyboardEvent) => { if (e.target !== document.body || under.current) return; root.current?.focus({ preventScroll: true }); keys.current(e); };
    addEventListener('keydown', lost);
    return () => removeEventListener('keydown', lost);
  }, []);
  under.current = covered;
  useEffect(() => { if (covered) return () => root.current?.focus({ preventScroll: true }); }, [covered]);
  /** With a button, for who does not think of the keys: the chosen nodes, or all. */
  const copyOut = () => {
    // All of it, from its first page: what stands in a puck UI comes with its puck and its table.
    const c = nodes() ? handle()?.copy() : copyNodes(api.project, 'root', Object.keys(api.project.root.nodes), view.get().origin); if (!c) return;
    const text = JSON.stringify(c), put = (e: ClipboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData?.setData(CLIP, text); e.clipboardData?.setData('text/plain', text); };
    addEventListener('copy', put, true); const ok = document.execCommand('copy'); removeEventListener('copy', put, true);
    api.say(keyText(ok ? 'Copied. Close the help, then paste: Ctrl+V' : 'Use Ctrl+C'));
  };
  // A click on an empty part of a button-less area must bring the keys back here.
  const focus = (e: React.PointerEvent) => { if (!(e.target as Element).closest('input,select,textarea,button,.ixp,.ixk,.m-light,[tabindex="0"]')) root.current?.focus({ preventScroll: true }); };
  /** What was written is kept before anything else is chosen: the field goes away with its thing. Inside the node browser nothing is kept: after a click on a category or a group the keys still go to the search field. */
  const keep = (e: React.PointerEvent) => { endStep(); const f = document.activeElement; if (f instanceof HTMLElement && f.matches(TEXT) && !(f.closest('label, .add') ?? f).contains(e.target as Element)) f.blur(); };
  const size = (e: React.PointerEvent, put: (r: DOMRect, e: PointerEvent) => Partial<View>, of: string) => { const r = root.current!.querySelector(of)!.getBoundingClientRect(), was = view.get(); e.preventDefault(); gesture(e, { move: ev => view.set(put(r, ev)), cancel: () => view.set({ split: was.split, dockSize: was.dockSize }) }); };
  // What the browser was opened for may go away under it.
  const gone = !!adding && !own(graphAt(project, adding.path)?.nodes ?? {}, adding.waiting?.node ?? '') && (!!adding.waiting || !graphAt(project, adding.path));
  useEffect(() => { if (gone) { api.now.set({ adding: null }); api.say(adding!.waiting && graphAt(project, adding!.path) ? 'The node of this wire is gone' : 'The place for this node is gone'); } }, [gone]);
  // In the help the halves share the place again whenever it changes, until the author moves the line between them.
  const halves = useRef<HTMLDivElement>(null), moved = useRef(false);
  useIsoEffect(() => {
    const e = halves.current;
    if (!inside || !e) return;
    const put = () => { if (e.clientWidth && !moved.current) view.set(inside.share(e.clientWidth, e.clientHeight)); }, o = new ResizeObserver(put);
    put(); o.observe(e); return () => o.disconnect();
  }, []);
  /** *Mapping* alone shows what is chosen itself: no second column for it, and no Library, from which nothing goes there. */
  const wide = !inside && v.inspector && v.panes.length === 1 && place.at === 'mapping', maps = v.panes.length === 1 && place.at === 'mapping';
  const s = v.dockSize, dockPx = dock === 'bottom' ? s.bottom : s.side;
  return <div ref={root} className={`ixc ${inside ? 'inside' : ''}`} tabIndex={-1} inert={covered} onKeyDown={key} onCopy={copy} onCut={copy} onPaste={paste} onPointerDownCapture={keep} onPointerDown={focus}>
    <header className="top">{inside ? <p className="says-try">{inside.says}</p> : <b className="project">{project.name}</b>}<span className="sp" />{bar}{inside && Object.keys(project.channels).length > 0 && <Bt on={dock !== null && v.docked === 'channels'} title="Channels (C)" onClick={() => toggleDock('channels')}>Channels</Bt>}{inside && <><Bt title="The chosen nodes, or all of them, to paste them into your project" onClick={copyOut}>Copy</Bt><Bt title={ASK} onClick={e => void ask(e)}>Copy for an assistant</Bt><Bt title="As it was" onClick={inside.again}>Start again</Bt></>}
      {history && <><Bt off={!history.canUndo} title={keyText('Undo (Ctrl+Z)')} onClick={history.undo}>Undo</Bt><Bt off={!history.canRedo} title={keyText('Redo (Ctrl+Y)')} onClick={history.redo}>Redo</Bt></>}
      <Bt title="Everything (F). Again: large enough to read" onClick={fit}>Fit</Bt>{!inside && <Bt on={v.panes.length > 1} title="Two halves (S)" onClick={split}>Split</Bt>}<Bt on={v.inspector} title="Inspector (I)" onClick={() => view.set({ inspector: !v.inspector })}>Inspector</Bt></header>
    <div className="body">
      {!inside && <nav className="rail">{([['canvas', 'Canvas', place.at === 'graph', () => place.at !== 'graph' && api.go(ROOT)], ...(blocks && !api.readOnly ? [['library', 'Library', lib && !maps, maps ? () => { api.go(ROOT); if (!lib) toggleLib(); } : toggleLib] as const] : []), ['tree', 'Tree', v.tree, () => view.set({ tree: !v.tree })], ...pages.filter(p => p.at !== 'code').map(p => [p.at, p.name, place.at === p.at, () => page(p.at)] as const)] as const).map(([k, t, on, go]) => <button key={k} className={on ? 'on' : ''} aria-pressed={on} onClick={go}><RailMark of={k} />{t}</button>)}{help && <button className="learn" title="Lessons, and all help. F1 on a node: its own" onClick={() => help.open(null)}><RailMark of="learn" />Learn</button>}</nav>}
      {v.tree && <Tree project={project} signs={signs} />}
      {lib && !maps && <LibraryPanel project={project} path={here()?.path ?? 'root'} close={toggleLib} begun={() => handles.current[view.get().active]?.fit()} />}
      <div className={`mid ${dock ?? ''}`}>
        <div ref={halves} className={`panes ${v.stack && v.panes.length > 1 ? 'stack' : ''}`}>{v.panes.map((p, i) => <Pane key={i} n={i} place={p} project={project} signs={signs} on={v.panes.length > 1 && i === v.active} two={v.panes.length > 1} size={i ? 1 - v.split : v.split} wide={wide} handles={handles} />)}
          {v.panes.length > 1 && <div className="divide" style={{ [v.stack ? 'top' : 'left']: `${v.split * 100}%` }} onPointerDown={e => { moved.current = true; size(e, (r, ev) => ({ split: clamp(v.stack ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width, 0.2, 0.8) }), '.panes'); }} />}<Viewers project={project} /></div>
        {dock && <><div className="divide-dock" onPointerDown={e => size(e, (r, ev) => ({ dockSize: dock === 'bottom' ? { ...s, bottom: clamp(r.bottom - ev.clientY, 96, r.height * 0.6) } : { ...s, side: clamp(dock === 'left' ? ev.clientX - r.left : r.right - ev.clientX, 220, r.width * 0.5) } }), '.mid')} /><div className="dock-box" style={{ [dock === 'bottom' ? 'height' : 'width']: dockPx }}><Dock project={project} side={dock} signs={signs} what={v.docked} /></div></>}
      </div>
      {!wide && (v.inspector || inside?.steps) && <aside className="side">{inside?.steps}{v.inspector && <div className="insp"><Inspector project={project} problems={problems} signs={signs} multi={{ copy: twice, block, frame, ask: e => void ask(e) }} /></div>}{!((dock && v.docked !== 'channels') || v.panes.some(p => p.at === 'outputs' || p.at === 'table' || p.at === 'mapping')) && side}</aside>}
    </div>
    <TimesSwitch />
    <WireTip trailOf={path => { for (const p of [place, ...v.panes]) if (p.at === 'graph') { const h = resolve(project, p); if (h.path === path) return h.trail; } return []; }} />
    {menu && groupOwner(project, menu.path, menu.node, menu.side) && <PinMenuView key={`${menu.x} ${menu.y}`} at={menu} />}
    {adding && !gone && <AddNode key={`${adding.x} ${adding.y}`} adding={adding} />}
    {blocks && !api.readOnly && <KeepDialog project={project} />}
    <Notes />
    <Toast />
  </div>;
}

function Pane({ n, place, project, signs, on, two, size, handles, wide }: { /** The page has the place of the inspector too. */ wide: boolean; n: number; place: Place; project: Project; signs: Signs; on: boolean; two: boolean; size: number; handles: { current: (PaneHandle | null)[] } }) {
  const api = useApi(), here = place.at === 'graph' ? resolve(project, place) : null, set = useMemo(() => (h: PaneHandle | null) => { handles.current[n] = h; }, [handles, n]);
  const looped = here && !here.machine ? frameKind(project, here.path) : undefined, crumbs: { name: string; to: Place }[] = [], page = PAGES.find(p => p.at === place.at);
  if (here) {
    let g = project.root;
    crumbs.push({ name: project.name, to: ROOT });
    here.trail.forEach((id, i) => { const node = g.nodes[id]!; crumbs.push({ name: nodeName(project, node, id), to: { at: 'graph', trail: here.trail.slice(0, i + 1) } }); g = graphAt(project, node.use)!; });
    if (here.machine) {
      const { node, inside = [] } = here.machine.at;
      let m = g.nodes[node]!.machine!;
      crumbs.push({ name: nodeName(project, g.nodes[node]!, node), to: { at: 'graph', trail: here.trail, machine: { node, inside: [] } } });
      inside.forEach((s, i) => { crumbs.push({ name: m.states[s]!.name, to: { at: 'graph', trail: here.trail, machine: { node, inside: inside.slice(0, i + 1) } } }); m = m.states[s]!.inside!; });
    }
  }
  // Something was undone or removed under this view: remember where one really is.
  useEffect(() => { if (here && place.at === 'graph' && JSON.stringify(placeOf(here)) !== JSON.stringify({ at: 'graph', trail: place.trail, ...(place.machine && { machine: place.machine }) })) { const v = api.view.get(); api.view.set({ panes: v.panes.map((p, i) => (i === n ? placeOf(here) : p)) }); } });
  const close = () => { const v = api.view.get(); handles.current = [null, null]; api.view.set({ panes: v.panes.filter((_, i) => i !== n), active: 0 }); };
  return <section className={`pane ${on ? 'on' : ''}`} style={{ flex: `${two ? size * 100 : 1} 1 0` }} data-path={here && !here.machine ? here.path : undefined} data-trail={JSON.stringify(here?.trail ?? [])} onPointerDownCapture={() => { if (api.view.get().active !== n) api.view.set({ active: n }); }}>
    {place.at !== 'look' && (place.at !== 'puck' || two) && <div className="crumbs">{here ? crumbs.map((c, i) => (i === crumbs.length - 1 ? <b key={i}>{c.name}</b> : <span key={i}><button onClick={() => api.go(c.to, n)}>{c.name}</button><i>›</i></span>)) : <>{place.at === 'mapping' && <><button onClick={() => api.go({ at: 'outputs' }, n)}>Outputs</button><i>›</i></>}<b>{page?.name}</b></>}
      <span className="sp" />{place.at === 'code' && <CodeName project={project} />}{looped && <Runs way={here!.trail} rounds={looped === 'repeat'} />}{here?.path.startsWith('puck:') && <Modes path={here.path} pane={n} />}{page?.dock && <button className="x to-dock" title="Beside the nodes" onClick={() => toDock(api, page.at)}>Dock in the canvas</button>}{here && crumbs.length > 1 && <button className="x" title="Back (Esc)" onClick={() => api.leave(n)}>↑ Back</button>}{two && <button className="x" title="Close this half" onClick={close}>✕</button>}</div>}
    {here ? (here.machine ? <MachinePane project={project} here={here} pane={n} signs={signs} handle={set} /> : <GraphPane project={project} here={here} pane={n} signs={signs} handle={set} />) : place.at === 'logic' ? <LogicPage project={project} signs={signs} /> : place.at === 'puck' ? <ControlsPage project={project} /> : place.at === 'table' ? <TablePage project={project} /> : place.at === 'timeline' ? <TimelinePage project={project} /> : place.at === 'show' ? <ShowPage /> : place.at === 'content' ? <ContentPage project={project} /> : place.at === 'code' ? <CodeArea project={project} /> : place.at === 'mapping' ? <MappingPage project={project} signs={signs} details={wide} /> : place.at === 'outputs' ? <Outputs project={project} signs={signs} area="page" /> : place.at === 'look' ? <LookPane project={project} pane={n} here={place} /> : <ChannelsPage project={project} signs={signs} />}
    {here && here.path === 'root' && <Lacking project={project} />}
  </section>;
}
/** Where a way is seen: without the frames at its end that are open there. */
const around = (api: CanvasApi, trail: Id[]): Id[] => placeOfWay(api.project, trail, api.view.get().folds);
/** Is this selection drawn in this place? */
function visible(s: Exclude<Selection, { is: 'channel' | 'output' | 'things' }>, place: Place, h: Here | null, drawn: (at: Id[], trail: Id[]) => boolean): boolean {
  if (s.is === 'nodes' || s.is === 'wire') return !!h && !h.machine && (h.path === s.path || drawn(h.trail, s.trail));
  if (place.at !== 'graph') return place.at === 'logic' && !s.at.inside?.length;
  return !!h && h.path === s.at.graph && (h.machine ? samePath(h.machine.at, s.at) : !s.at.inside?.length);
}
export function Toast() {
  const api = useApi(), t = useStore(api.now, n => n.toast);
  useEffect(() => { if (!t) return; const h = setTimeout(() => api.now.set({ toast: null }), Math.max(3500, t.text.length * 70)); return () => clearTimeout(h); }, [t, api]);
  return t ? <div className="toast" role="status" key={t.n} onClick={() => api.now.set({ toast: null })}>{t.text}</div> : null;
}
