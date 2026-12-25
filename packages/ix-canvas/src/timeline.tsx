// The editor of a *Timeline* node: tracks on one ruler, as in ArtLux Show (docs/TIMELINE.md). What the hand drags is only shown; letting go is one change of the project.
// The head and all live values are written past React, so the piece never waits for this page.
import { startTransition, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Edit, Id, Ms, Project, Track, Tracks } from '@artlux/ix-contracts';
import { simpleTracks } from '@artlux/ix-contracts';
import { addKey, addMark, addTrack, copyThings, endOf, moveThings, moveTrack, pasteThings, removeThings, removeTrack, setClip, setKey, setTrack, splitAt, trackOf, trackWith, trimClip } from '@artlux/ix-project';
import type { Copied } from '@artlux/ix-project';
import { gesture, stepOf, useApi, useStore } from './api.ts';
import type { CanvasApi, LineHandle } from './api.ts';
import { changeLine, ContentMenu, dropContents, infoNow, menuAt, Pop, useInfos } from './content.tsx';
import type { LineHere, MenuAt } from './content.tsx';
import { colourAt, valueAt } from './curve.ts';
import { Act, Bt, Look, Num, Pick } from './fields.tsx';
import { FilesContext } from './files.tsx';
import { hasContent, received } from './library-page.tsx';
import { clamp } from './geometry.ts';
import { busy } from './gesture.ts';
import { LANE, Lane, LaneHead, useChosen, valueOf, thingNear } from './lane.tsx';
import type { LaneActs, Shown, Window } from './lane.tsx';
import { clock, contentOf, contentTitle, endEdit, ENDS, fitScale, LEAST, lineAt, loose, MOST, nextThing, sketch, snapBy, snapPoints, spansOf, thingOf, tickStep, tickText, timelines, tracksEdit, wayToPlay } from './line.ts';
import type { Content, Line, Thing, Which } from './line.ts';
import { useIsoEffect, useLive } from './live.ts';
import { useRun } from './machine.tsx';
import { own, resolve, trailTo } from './model.ts';
import { KeyFields } from './things.tsx';
import { inputNow, outputNow } from './values.ts';

/** In the drawer at the bottom, unless a half shows it already. */
export function openLine(api: CanvasApi, line: LineHere): void {
  const v = api.view.get();
  api.view.set({ line, ...(!v.panes.some(p => p.at === 'timeline') && { dock: 'bottom', docked: 'timeline', dockSize: { ...v.dockSize, bottom: Math.max(v.dockSize.bottom, api.small ? 200 : 268) } }) });
}
const NOWHERE: Id[] = ['?'], STEP = 240, RULER = 26, NONE: Id[] = [], NO_TRACKS: Tracks = { inputs: [], tracks: [] }, NO_SHOWN: ReadonlyMap<string, Shown> = new Map();
export const TimelinePage = memo(function TimelinePage({ project }: { project: Project }) {
  const api = useApi(), at = useStore(api.view, v => v.line), all = useMemo(() => timelines(project), [project]);
  // Opened with its key: the one that is chosen on the canvas.
  useState(() => { const s = api.now.get().sel; if (s?.is === 'nodes' && s.ids.length === 1 && lineAt(project, s.path, s.ids[0]!)) queueMicrotask(() => api.view.set({ line: { path: s.path, node: s.ids[0]!, trail: s.trail } })); });
  const known = at && all.some(x => x.path === at.path && x.node === at.node), cur = known ? at : all[0], path = cur?.path ?? 'root', given = known ? at.trail : undefined;
  const trail = useMemo(() => { if (path === 'root') return []; const h = given && resolve(project, { at: 'graph', trail: given }); return h && h.path === path && h.trail.length === given!.length ? given! : trailTo(project, path) ?? NOWHERE; }, [project, path, given]);
  const key = trail.join('/'), same = useMemo(() => trail, [key]);
  if (!cur) return <div className="page"><p className="mute">No Timeline yet: add one on the canvas.</p></div>;
  return <Editor key={`${cur.path} ${cur.node}`} project={project} path={cur.path} node={cur.node} trail={same} all={all} />;
});

const FROM_WIRE = 'The end comes from Ends After';
/** Where it ends now. By a wire, that is what arrives while it plays: 0 or nothing is not known, and then the setting Length counts, as in the player. */
function useEnd(line: Line, path: string, node: Id, trail: Id[]): { length: Ms; sure: boolean } {
  const api = useApi(), run = useRun(trail), [live, setLive] = useState<Ms | null>(null);
  useLive(f => { const v = line.by === 'wire' && f ? inputNow(api.project, f, path, run(), node, { name: ENDS, kind: 'number', value: 0 }) : null; setLive(typeof v === 'number' && v > 0 && Number.isFinite(v) ? Math.round(v * 1000) : null); });
  return line.by !== 'wire' ? { length: line.length, sure: true } : { length: live ?? line.length, sure: live !== null };
}

type Tool = 'select' | 'blade';
/** Of the hand, not of the piece: it outlives the page. */
let magnet = true;
const D = { select: 'M4 2l8 6-3.6.6L10.5 13l-1.7.8-2-4.3L4 12z', blade: 'M3 3.2a1.8 1.8 0 1 0 .1 0M3 9.2a1.8 1.8 0 1 0 .1 0M4.5 6L14 11.5M4.5 10L14 4.5', snap: 'M3 3v5a5 5 0 0 0 10 0V3h-3v5a2 2 0 0 1-4 0V3zM3 5.5h3M10 5.5h3', play: 'M5 3l8 5-8 5z', pause: 'M5.5 3v10M10.5 3v10', loop: 'M3 8a4 4 0 0 1 4-4h5M10 2l2 2-2 2M13 8a4 4 0 0 1-4 4H4M6 10l-2 2 2 2' };
const Ic = ({ of }: { of: keyof typeof D }) => <svg viewBox="0 0 16 16" aria-hidden className={of}><path d={D[of]} /></svg>;
const isClip = (t: Tracks, id: Id) => thingOf(t, id)?.is === 'clip';

function Editor({ project, path, node, trail, all }: { project: Project; path: string; node: Id; trail: Id[]; all: Which[] }) {
  const api = useApi(), look = useContext(Look), side = useContext(FilesContext), here = useMemo<LineHere>(() => ({ path, node, trail }), [path, node, trail]), line = lineAt(project, path, node, api.pins)!, run = useRun(trail), { length: ends, sure } = useEnd(line, path, node, trail), wired = line.by === 'wire';
  const [draft, setDraft] = useState<Tracks | null>(null), [long, setLong] = useState<Ms | null>(null), [tool, setTool] = useState<Tool>('select'), [snaps, setSnaps] = useState(magnet), [copying, setCopying] = useState<number | null>(null), [state, setState] = useState<'runs' | 'can' | 'not'>('runs');
  const [menu, setMenu] = useState<{ at: MenuAt; time: Ms; track?: Id | undefined; clip?: Id | undefined } | null>(null), [more, setMore] = useState<MenuAt | null>(null), [keyBox, setKeyBox] = useState<{ id: Id; at: MenuAt } | null>(null);
  const tracks = draft ?? line.tracks, length = long ?? ends, end = useMemo(() => (tracks ? endOf(tracks) : 0), [tracks]);
  const root = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), headE = useRef<HTMLDivElement>(null), guideE = useRef<HTMLDivElement>(null), boxE = useRef<HTMLDivElement>(null), clockE = useRef<HTMLElement>(null), playE = useRef<HTMLButtonElement>(null), lineE = useRef<HTMLDivElement>(null);
  const ids = useStore(api.now, n => (n.sel?.is === 'things' && n.sel.path === path && n.sel.node === node ? n.sel.ids : NONE)), pick = (l: Id[]) => api.select(l.length ? { is: 'things', path, node, trail, ids: l } : null);
  const toolTo = (t: Tool) => { guide(null); setTool(t); }, snapTo = () => { magnet = !snaps; setSnaps(!snaps); };

  // ---- what is in sight
  const me = `${path} ${node}`, was = useRef(own(api.view.get().zooms, me)).current, good = !!was && was.every(Number.isFinite), [size, setSize] = useState({ w: 0, h: 0 }), HEAD_W = api.small || size.w < 620 ? 128 : 172, room = Math.max(1, size.w - HEAD_W);
  const [zoom, setZoom] = useState<number | null>(good ? was[0] : null), whole = useMemo(() => Math.max(ends, line.tracks ? endOf(line.tracks) : 0), [line, ends]), least = fitScale(whole, room), scale = clamp(zoom ?? least, Math.min(LEAST, least), MOST), goTo = useRef<number | null>(good ? was[1] * scale : null);
  const [part, setPart] = useState<[number, number]>([0, 0]), wide = Math.max(room, Math.ceil(Math.max(whole, length, end) * scale + (zoom === null ? 0 : room * 0.5)));
  const win = useMemo<Window>(() => ({ from: Math.max(0, (part[0] - 1) * STEP) / scale, to: ((part[0] + 2) * STEP + room) / scale }), [part[0], scale, room]);
  const [quick, setQuick] = useState(false), rest = useRef<ReturnType<typeof setTimeout>>(undefined), turning = () => { clearTimeout(rest.current); setQuick(true); rest.current = setTimeout(() => startTransition(() => setQuick(false)), 160); };
  useEffect(() => () => clearTimeout(rest.current), []);
  const see = () => { const e = view.current!, x = Math.floor(e.scrollLeft / STEP), y = Math.floor(e.scrollTop / (LANE * 4)); setPart(p => (p[0] === x && p[1] === y ? p : [x, y])); };
  const latest = useRef({ line, tracks, length, scale, room, zoom, whole, HEAD_W }); latest.current = { line, tracks, length, scale, room, zoom, whole, HEAD_W };
  useIsoEffect(() => { const e = view.current!, put = () => setSize(s => (s.w === e.clientWidth && s.h === e.clientHeight ? s : { w: e.clientWidth, h: e.clientHeight })), o = new ResizeObserver(put); put(); o.observe(e); return () => o.disconnect(); }, []);
  useIsoEffect(() => { if (goTo.current !== null && size.w) { view.current!.scrollLeft = goTo.current; goTo.current = null; } see(); }, [scale, size.w]);
  const save = useRef<ReturnType<typeof setTimeout>>(undefined), keepView = () => { clearTimeout(save.current); save.current = setTimeout(() => { const e = view.current, z = latest.current.zoom; if (!e) return; const { [me]: _, ...rest } = api.view.get().zooms ?? {}, l = Object.entries(rest).slice(-40); api.view.set({ zooms: Object.fromEntries(z === null ? l : [...l, [me, [z, e.scrollLeft / latest.current.scale] as [number, number]]]) }); }, 500); };
  useEffect(() => { if (zoom !== (good ? was[0] : null)) keepView(); return () => clearTimeout(save.current); }, [zoom]);
  /** The time at `x`, a place on the page, or in the middle, stays where it is. */
  const zoomBy = (f: number, x?: number) => { const e = view.current!, l = latest.current, at = clamp(x === undefined ? l.room / 2 : x - e.getBoundingClientRect().left - l.HEAD_W, 0, l.room), low = fitScale(l.whole, l.room), from = goTo.current ?? e.scrollLeft, next = clamp(l.scale * f, Math.min(low, l.scale), MOST); if (next === l.scale) return; turning(); goTo.current = Math.max(0, ((from + at) / l.scale) * next - at); setZoom(next <= low * 1.001 ? null : next); };
  const fit = () => { goTo.current = 0; setZoom(null); view.current!.scrollLeft = 0; };
  useEffect(() => {
    const e = view.current!, wheel = (ev: WheelEvent) => {
      if ((ev.target as Element).closest('.lane-h,.tl-corner') && !ev.ctrlKey) return;
      ev.preventDefault();
      if (ev.shiftKey || (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) && !ev.ctrlKey)) e.scrollLeft += ev.deltaX || ev.deltaY; else if (ev.altKey) e.scrollTop += ev.deltaY; else zoomBy(Math.exp(-clamp(ev.deltaY, -240, 240) * 0.0022), ev.clientX);
    };
    e.addEventListener('wheel', wheel, { passive: false }); return () => e.removeEventListener('wheel', wheel);
  }, []);
  const left = () => view.current!.getBoundingClientRect().left + latest.current.HEAD_W, timeAt = (x: number) => Math.max(0, (x - left() + view.current!.scrollLeft) / latest.current.scale);
  const down0 = () => view.current!.getBoundingClientRect().top - view.current!.scrollTop, trackAt = (y: number): Track | undefined => latest.current.tracks?.tracks[Math.floor((y - down0() - RULER) / LANE)];

  // ---- the head
  const head = useRef<Ms | null>(null), plays = useRef(false), seen = useRef<{ at: number; still: number; now: number; run: ReturnType<typeof run> }>({ at: 0, still: 9, now: 0, run: undefined }), scrub = useRef<Ms | null>(null), sent = useRef<{ at: Ms; until: number; playing: boolean } | null>(null), starting = useRef(0), asked = useRef('');
  const paintHead = () => { const h = scrub.current ?? head.current, e = headE.current; if (e) { e.style.visibility = h === null ? 'hidden' : 'visible'; if (h !== null) e.style.transform = `translateX(${h * latest.current.scale}px)`; } const t = h === null ? '–' : clock(h); if (clockE.current && clockE.current.textContent !== t) clockE.current.textContent = t; };
  useIsoEffect(paintHead, [scale]);
  const paintPlay = (go: boolean) => { plays.current = go; const e = playE.current; if (e && e.dataset.on !== String(go)) { e.dataset.on = String(go); e.setAttribute('aria-label', go ? 'Stop' : 'Play'); } };
  useLive(f => {
    const r = run(), p = outputNow(f, r, node, 'Position'), at = r === undefined || !f ? null : typeof p === 'number' ? p * 1000 : head.current ?? 0, m = seen.current, before = head.current;
    // First seen here, or put there by the hand: a place, not yet a movement.
    if (f && at !== null && f.visit.now !== m.now) { m.still = m.run !== r || (sent.current && !sent.current.playing) ? 9 : Math.abs(at - m.at) < 0.001 ? m.still + 1 : 0; m.at = at; m.now = f.visit.now; m.run = r; }
    // It plays when it moves: three images in one place are a stop.
    const go = at !== null && m.still < 3;
    paintPlay(go);
    // What was asked for is there one image later: until then the head stays where the hand put it.
    if (sent.current && (performance.now() > sent.current.until || (at !== null && Math.abs(at - sent.current.at) < (sent.current.playing ? 200 : 1)))) sent.current = null;
    head.current = sent.current ? sent.current.at : at;
    paintHead();
    const now = r !== undefined ? 'runs' : wayToPlay(api.project, f?.visit, trail) ? 'can' : 'not';
    if (now !== state) setState(now);
    if (starting.current) { if (r !== undefined || performance.now() > starting.current) starting.current = 0; else step(); }
    // The page is turned when the head walks out of it.
    const e = view.current;
    if (go && !busy() && e && at !== null && before !== null && at > before) { const edge = e.scrollLeft + latest.current.room, a = before * latest.current.scale, b = at * latest.current.scale; if (a <= edge && b > edge) e.scrollLeft = b - 24; }
  }, 'fast');
  const step = () => { const w = wayToPlay(api.project, api.painter.now?.visit, trail), k = JSON.stringify(w); if (w && k !== asked.current) { asked.current = k; api.hand({ kind: 'go', ...w }); } };
  const start = () => { asked.current = ''; starting.current = performance.now() + 2000; step(); };
  const put = (at: Ms, playing: boolean) => { const r = run(); if (r === undefined) return false; at = clamp(at, 0, latest.current.length); sent.current = { at, until: performance.now() + 250, playing }; head.current = at; paintHead(); api.hand({ kind: 'head', run: r, node, at, playing }); return true; };
  const toggle = () => { const h = head.current ?? 0, go = !plays.current; if (run() === undefined) { if (state === 'can') start(); else api.say('This Timeline does not play now'); return; } put(go && h >= latest.current.length - 20 ? 0 : h, go); seen.current.still = go ? 0 : 9; paintPlay(go); };
  const scrubFrom = (e: React.PointerEvent) => {
    if (run() === undefined) return;
    const on = plays.current, begun = head.current ?? 0; let frame = 0, at = 0;
    const go = (x: number) => { at = clamp(timeAt(x), 0, latest.current.length); scrub.current = at; paintHead(); if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (scrub.current !== null) put(scrub.current, false); }); }, over = () => { cancelAnimationFrame(frame); scrub.current = null; };
    go(e.clientX);
    gesture(e, { move: ev => go(ev.clientX), up: () => { over(); put(at, on); }, cancel: () => { over(); put(begun, on); } });
  };

  // ---- one change, one step
  const change = (op: (t: Tracks) => Tracks, more: Edit[] = [], merge?: string) => changeLine(api, here, op, more, merge), now = () => lineAt(api.project, path, node, api.pins)?.tracks ?? null, setLength = (value: Ms, merge?: string) => { const e = endEdit(line, path, node, value); if (e) api.send([e], merge); else api.say(FROM_WIRE); };
  const guide = (t: Ms | null) => { const e = guideE.current; if (e) { e.style.display = t === null ? 'none' : 'block'; if (t !== null) e.style.transform = `translateX(${t * latest.current.scale}px)`; } };
  /** To the nearest thing, unless Alt is down. */
  const pull = (times: Ms[], points: Ms[], alt: boolean): Ms => { const s = snaps && !alt ? snapBy(times, points, 8 / latest.current.scale) : null; guide(s?.guide ?? null); return s?.by ?? 0; };
  const pointsFor = (except: Iterable<Id> = [], long = length) => snapPoints(latest.current.line.tracks ?? NO_TRACKS, long, head.current, new Set(except));
  const edgeScroll = (ev: PointerEvent): boolean => { const e = view.current!, was = e.scrollLeft, dx = ev.clientX < left() + 20 ? -10 : ev.clientX > e.getBoundingClientRect().right - 20 ? 10 : 0; if (dx) e.scrollLeft += dx; return e.scrollLeft !== was; };
  /** What the hand does while it is down, shown at once and written when it lets go. `op` starts each time from the tracks as they were. */
  const dragging = (e: React.PointerEvent, op: (ev: PointerEvent, dt: Ms, dy: number) => (t: Tracks) => Tracks, click?: () => void) => {
    const base = latest.current.line.tracks!, time = (x: number) => (x - left() + view.current!.scrollLeft) / latest.current.scale, t0 = time(e.clientX); let last: ((t: Tracks) => Tracks) | null = null;
    const put = (ev: PointerEvent) => { last = op(ev, Math.round(time(ev.clientX) - t0), ev.clientY - e.clientY); setDraft(last(base)); }, over = () => { guide(null); setDraft(null); };
    gesture(e, { move: put, tick: ev => { if (edgeScroll(ev)) put(ev); }, up: (_, did) => { over(); if (did && last) change(last); else if (!did) click?.(); }, cancel: over });
  };
  const moveItems = (e: React.PointerEvent, id: Id, chosen: Id[], click: () => void) => {
    const t = latest.current.line.tracks!, set = loose(t, chosen), me = thingOf(t, id)!, mine = new Set(set), spans = t.tracks.flatMap(k => spansOf(k).filter(x => mine.has(x.id)));
    if (!set.length || look) return gesture(e, { up: (_, did) => { if (!did) click(); else api.say(look ? 'This is only to look at' : 'Its track is locked'); } });
    const points = pointsFor(set), times = (spans.length > 60 ? spans.filter(x => x.id === id) : spans).flatMap(x => (x.to > x.from ? [x.from, x.to] : [x.from])), rows = new Set(set.map(i => trackWith(t, i)!.id));
    dragging(e, (ev, dt, dy) => {
      const over = me.is === 'clip' && rows.size === 1 ? trackAt(ev.clientY) : undefined, to = over && over.kind === 'pictures' && !over.locked ? over.id : undefined;
      const by = ev.shiftKey && me.is === 'key' ? 0 : dt + pull(times.map(x => x + dt), points, ev.altKey);
      // Only one key goes up and down, and not by a trembling hand.
      const v = me.is === 'key' && me.track.kind === 'value' && set.length === 1 && Math.abs(dy) > 4 ? me.track.keys[me.i]!.v - (dy / (LANE - 15)) * (me.track.max - me.track.min) : null;
      return t => { const n = moveThings(t, set, by, to); return v === null ? n : setKey(n, id, { v }); };
    }, click);
  };
  const endless = (c: Content | undefined) => c?.kind !== 'film';
  const handle = (e: React.PointerEvent, id: Id, h: string) => {
    const th = thingOf(latest.current.line.tracks!, id); if (th?.is !== 'clip') return;
    const { clip } = th, points = pointsFor([id]), c = shown.get(clip.in)?.content, edge = h === 'start' ? clip.start : clip.start + clip.length;
    if (!ids.includes(id)) pick([id]);
    if (th.track.locked) return;
    dragging(e, (ev, dt) => {
      if (h === 'start' || h === 'end') { const at = edge + dt + pull([edge + dt], points, ev.altKey); return t => trimClip(t, id, h, at, endless(c)); }
      const by = h === 'in' ? (clip.fadeIn ?? 0) + dt : (clip.fadeOut ?? 0) - dt, v = by > 20 ? Math.round(by) : undefined;
      return t => setClip(t, id, h === 'in' ? { fadeIn: v } : { fadeOut: v });
    });
  };
  const lengthFrom = (e: React.PointerEvent) => {
    if (look) return;
    if (wired) return api.say(FROM_WIRE);
    const from = ends, points = pointsFor([], 0), t0 = timeAt(e.clientX), over = () => { guide(null); setLong(null); }; let v = from;
    gesture(e, { move: ev => { const t = from + timeAt(ev.clientX) - t0; v = Math.max(100, Math.round(t + pull([t], points, ev.altKey))); setLong(v); }, tick: ev => void edgeScroll(ev), up: (_, did) => { over(); if (did && v !== from) setLength(v); }, cancel: over });
  };
  const pan = (e: React.PointerEvent) => { e.preventDefault(); const v = view.current!, x = v.scrollLeft, y = v.scrollTop; gesture(e, { move: (_, dx, dy) => { v.scrollLeft = x - dx; v.scrollTop = y - dy; } }); };
  /** A frame around what is to be chosen. */
  const frame = (e: React.PointerEvent, had: Id[]) => {
    const b = boxE.current!, t0 = timeAt(e.clientX), Y0 = e.clientY - down0(), stop = () => { b.style.display = 'none'; };
    const area = (ev: PointerEvent) => { const t = timeAt(ev.clientX), y = ev.clientY - down0(); return { a: Math.min(t0, t), b: Math.max(t0, t), y0: Math.min(Y0, y), y1: Math.max(Y0, y) }; };
    gesture(e, { move: ev => { const r = area(ev), s = latest.current.scale; Object.assign(b.style, { display: 'block', left: `${latest.current.HEAD_W + r.a * s}px`, width: `${(r.b - r.a) * s}px`, top: `${r.y0}px`, height: `${r.y1 - r.y0}px` }); }, tick: ev => void edgeScroll(ev),
      up: (ev, did) => { stop(); if (!did) return pick(had); const r = area(ev); pick([...new Set([...had, ...latest.current.tracks!.tracks.flatMap((k, i) => (RULER + i * LANE < r.y1 && RULER + (i + 1) * LANE > r.y0 ? spansOf(k).filter(x => x.from <= r.b && x.to >= r.a).map(x => x.id) : []))])]); }, cancel: stop });
  };

  // ---- the hand on the page
  const locked = () => api.say('This track is locked');
  const newThing = (track: Track, at: Ms, v?: number) => {
    let id: Id | null = null;
    if (track.locked) return locked();
    if (change(t => { const k = trackOf(t, track.id), r = k?.kind === 'value' ? addKey(t, k.id, at, v ?? valueAt(k.keys, at, k.min)) : k?.kind === 'colour' ? addKey(t, k.id, at, colourAt(k.keys, at, { r: 1, g: 1, b: 1 })) : k?.kind === 'events' ? addMark(t, k.id, at) : { tracks: t, id: null }; id = r.id; return r.tracks; }) && id !== null) pick([id]);
  };
  const laneY = (e: { clientY: number }, t: Element) => e.clientY - t.closest('[data-t]')!.getBoundingClientRect().top;
  /** What the hand is on: its element, or, where they are only painted, the nearest. */
  const idAt = (t: Element, x: number): Id | undefined => { const id = t.closest<HTMLElement>('[data-i]')?.dataset.i, l = t.closest<HTMLElement>('.lane.dense')?.dataset.t, k = l === undefined ? undefined : trackOf(latest.current.line.tracks!, l); return id ?? (k && thingNear(k, timeAt(x), 5 / scale)); };
  const down = (e: React.PointerEvent) => {
    const t = e.target as Element, field = t.closest('button,input,select,.num,.pop');
    if (!field) root.current!.focus({ preventScroll: true });
    if (!line.tracks || field || t.closest('.tl-bar,.lane-h')) return;
    if (e.button === 1 || e.button === 2) return pan(e);
    if (e.button) return;
    if (t.closest('.tl-len')) return lengthFrom(e);
    if (t.closest('.tl-ruler,.tl-head')) return scrubFrom(e);
    const thing = idAt(t, e.clientX), lane = t.closest<HTMLElement>('[data-t]')?.dataset.t, many = e.shiftKey || e.ctrlKey || e.metaKey, track = lane === undefined ? undefined : trackOf(line.tracks, lane);
    if (tool === 'blade') {
      if (thing === undefined || track?.kind !== 'pictures') return;
      if (track.locked) return locked();
      const at = timeAt(e.clientX), cut = at + pull([at], pointsFor(), e.altKey); guide(null); change(t => splitAt(t, [thing], cut).tracks);
      return;
    }
    if (thing !== undefined) {
      const h = t.closest<HTMLElement>('[data-h]')?.dataset.h;
      if (h && !look && !many) return handle(e, thing, h);
      if (many) { const l = ids.filter(i => !trackOf(line.tracks!, i)); pick(l.includes(thing) ? l.filter(i => i !== thing) : [...l, thing]); return; }
      const l = ids.includes(thing) ? ids : [thing];
      if (l !== ids) pick(l);
      return moveItems(e, thing, l, () => pick([thing]));
    }
    if (track && track.kind !== 'pictures' && (e.ctrlKey || e.metaKey) && !look) return newThing(track, timeAt(e.clientX), track.kind === 'value' ? valueOf(track, laneY(e, t)) : undefined);
    frame(e, e.shiftKey ? ids : []);
  };
  const twice = (e: React.MouseEvent) => {
    const t = e.target as Element, id = line.tracks ? idAt(t, e.clientX) : undefined, track = line.tracks && trackOf(line.tracks, t.closest<HTMLElement>('[data-t]')?.dataset.t ?? '');
    if (look || t.closest('button,input,.num,.lane-h,.tl-bar') || tool === 'blade') return;
    if (t.closest('.tl-len')) { const v = Math.round(end); if (v >= 100 && v !== ends && !wired) setLength(v); return; }
    if (id !== undefined && line.tracks) { const x = thingOf(line.tracks, id); if (x?.is === 'key') openKey(id); else if (x?.is === 'clip' && shown.get(x.clip.in)?.content.kind === 'none') choose(id, t); return; }
    if (!track) return;
    if (track.locked) return locked();
    if (track.kind === 'pictures') setMenu({ at: menuAt(e.clientX, e.clientY), time: timeAt(e.clientX), track: track.id }); else newThing(track, timeAt(e.clientX), track.kind === 'value' ? valueOf(track, laneY(e, t)) : undefined);
  };
  const choose = useCallback((id: Id, e: Element) => { const r = e.getBoundingClientRect(); setMenu({ at: menuAt(r.left, r.top, r.bottom), time: 0, clip: id }); }, []);
  const openKey = (id: Id) => { const e = root.current?.querySelector(`.key[data-i="${id}"]`), r = (e ?? root.current!).getBoundingClientRect(); setKeyBox({ id, at: menuAt(r.left + 16, r.top, r.bottom, 372, 210) }); };
  const hover = (e: React.PointerEvent) => { if (tool !== 'blade' || e.buttons) return; if (!line.tracks || !(e.target as Element).closest('.clip')) return guide(null); const at = timeAt(e.clientX), by = pull([at], pointsFor(), e.altKey); guide(at + by); };

  // ---- the head of each track
  const doing = useRef({ change, pick }); doing.current = { change, pick };
  const acts = useMemo<LaneActs>(() => ({
    name: (id, name) => void doing.current.change(t => setTrack(t, id, { name })), hide: id => void doing.current.change(t => { const k = trackOf(t, id); return setTrack(t, id, { hidden: !(k?.kind === 'pictures' && k.hidden) }); }), lock: id => void doing.current.change(t => setTrack(t, id, { locked: !trackOf(t, id)?.locked })),
    order: (e, id) => {
      root.current!.focus({ preventScroll: true });
      const i = (ev: PointerEvent) => clamp(Math.round((ev.clientY - down0() - RULER) / LANE), 0, latest.current.line.tracks!.tracks.length), l = lineE.current!, off = () => { l.style.display = 'none'; };
      gesture(e, { move: ev => { if (!api.readOnly) Object.assign(l.style, { display: 'block', top: `${RULER + i(ev) * LANE - 1}px` }); }, up: (ev, did) => { off(); if (!did) return doing.current.pick([id]); const before = latest.current.line.tracks!.tracks[i(ev)]?.id ?? null; doing.current.change(t => (before === id ? t : moveTrack(t, id, before))); }, cancel: off });
    },
  }), [api]);

  // ---- keys
  const NO_HEAD = 'There is no head: this Timeline does not play now';
  const remove = () => { const t = now(); if (!t) return; const tr = ids.filter(i => trackOf(t, i)), l = loose(t, ids); if (!tr.length && !l.length) { if (ids.length) locked(); return; } if (change(t => tr.reduce(removeTrack, removeThings(t, l)))) api.select(null); };
  const split = () => { const at = head.current; if (at === null) return api.say(NO_HEAD); const t = now(), l = t ? loose(t, ids).filter(i => isClip(t, i)) : []; let made: Id[] = []; if (change(t => { const r = splitAt(t, l.length ? l : null, at); made = r.ids; return r.tracks; })) pick(made); };
  const paste = (c: Copied, at: Ms) => { const t = now(), tr = t && ids[0] !== undefined ? (trackOf(t, ids[0]) ?? trackWith(t, ids[0]))?.id : undefined; let made: Id[] = []; if (change(t => { const r = pasteThings(t, c, at, tr); made = r.ids; return r.tracks; })) pick(made); };
  const copied = () => { const t = now(), l = t ? ids.filter(i => trackWith(t, i)) : []; return t && l.length ? copyThings(t, l) : null; };
  const double = () => { const c = copied(), t = now(); if (!c || !t) return; paste(c, Math.max(...t.tracks.flatMap(k => spansOf(k).filter(x => ids.includes(x.id)).map(x => (x.to > x.from ? x.to : x.to + 200))))); };
  const show = (id: Id | null) => {
    const t = latest.current.tracks, e = view.current!; if (id === null || !t) return;
    pick([id]);
    const i = t.tracks.findIndex(k => k.id === id || spansOf(k).some(x => x.id === id)), x = spansOf(t.tracks[i]!).find(x => x.id === id), y = i * LANE;
    if (x) { const a = x.from * scale, b = Math.min(x.to * scale, a + room); if (a < e.scrollLeft || b > e.scrollLeft + room) e.scrollLeft = a - 40; }
    if (y < e.scrollTop) e.scrollTop = y; else if (y + LANE + RULER > e.scrollTop + size.h) e.scrollTop = y + LANE + RULER - size.h;
  };
  const nudge = (k: string, big: boolean) => {
    const t = now(), l = t ? loose(t, ids) : [], one = t && l.length === 1 ? thingOf(t, l[0]!) : null; if (!t || !ids.length) return; if (!l.length) return locked();
    const step = big ? 1000 : 40, merge = stepOf(`nudge ${me} ${ids}`), up = k === 'ArrowUp' ? 1 : -1;
    if (k === 'ArrowLeft' || k === 'ArrowRight') change(t => moveThings(t, l, k === 'ArrowLeft' ? -step : step), [], merge);
    else if (one?.is === 'key' && one.track.kind === 'value') { const { min, max } = one.track; change(t => setKey(t, l[0]!, { v: (one.key.v as number) + (up * (max - min)) / (big ? 10 : 100) }), [], merge); }
    else if (one?.is === 'clip') { const rows = t.tracks.filter(x => x.kind === 'pictures' && !x.locked), to = rows[rows.findIndex(x => x.id === one.track.id) - up]; if (to) change(t => moveThings(t, l, 0, to.id), [], merge); }
  };
  const trimTo = (edge: 'start' | 'end') => { const at = head.current, t = now(), l = t ? loose(t, ids).filter(i => isClip(t, i)) : []; if (at === null || !l.length) return api.say(at === null ? NO_HEAD : 'Select a clip first'); change(t => l.reduce((x, i) => { const { clip: c } = thingOf(x, i) as Extract<Thing, { is: 'clip' }>; return at > c.start && at < c.start + c.length ? trimClip(x, i, edge, at, endless(shown.get(c.in)?.content)) : x; }, t)); };
  const key = (e: Parameters<LineHandle['key']>[0]) => {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, done = () => { e.preventDefault(); e.stopPropagation(); }, one = ids.length === 1 && line.tracks ? thingOf(line.tracks, ids[0]!) : null;
    if (ctrl) { if (/^d$/i.test(k)) { done(); if (look) void api.send([]); else double(); } else if (/^a$/i.test(k)) { done(); pick(line.tracks?.tracks.flatMap(t => spansOf(t).map(x => x.id)) ?? []); } else if (/^g$/i.test(k)) done(); return; }
    if (k.startsWith('Arrow')) { done(); if (e.shiftKey || e.altKey) nudge(k, e.altKey); else if (line.tracks) show(nextThing(line.tracks, ids[0], k.slice(5).toLowerCase() as 'left')); return; }
    const f = ({
      ' ': toggle, Home: () => { if (!put(0, plays.current)) view.current!.scrollLeft = 0; }, End: () => { if (!put(length, false)) view.current!.scrollLeft = length * scale; }, Delete: remove, Backspace: remove, v: () => toolTo('select'), b: () => toolTo('blade'), c: split, n: snapTo, f: fit, '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4), '[': () => trimTo('start'), ']': () => trimTo('end'),
      e: () => { if (one?.is === 'key') openKey(one.key.id); else api.say('Select a key first'); },
      enter: () => { if (one?.is === 'key') openKey(one.key.id); else if (one?.is === 'clip' && shown.get(one.clip.in)?.content.kind === 'none') { const q = root.current!.querySelector(`[data-i="${one.clip.id}"]`); if (q) choose(one.clip.id, q); } },
      k: () => { const tr = one && one.track.kind !== 'pictures' ? one.track : null; if (!tr) api.say('Select a track of values, colours or events first'); else if (head.current === null) api.say(NO_HEAD); else newThing(tr, head.current); },
      Escape: () => { if (tool === 'blade') toolTo('select'); else if (ids.length) api.select(null); else root.current?.closest<HTMLElement>('.ixc')?.focus({ preventScroll: true }); },
    } as Record<string, () => void>)[k === 'Enter' ? 'enter' : k.length === 1 ? k.toLowerCase() : k];
    if (!f || e.altKey) return;
    done();
    if (look && /^([becknv[\]]|Delete|Backspace|Enter)$/i.test(k)) return;
    f();
  };
  const hands = useRef({ key, copied, paste, remove }); hands.current = { key, copied, paste, remove };
  useEffect(() => {
    const mine: LineHandle = { key: e => hands.current.key(e), copy: () => { const c = hands.current.copied(); return c && { timeline: c }; }, remove: () => hands.current.remove(), paste: what => { const c = (what as { timeline?: Copied } | null)?.timeline; try { hands.current.paste(c!, head.current ?? timeAt(left() + 8)); } catch { api.say('What was copied cannot be used here'); } } };
    api.line.current = mine; return () => { if (api.line.current === mine) api.line.current = null; };
  }, [api]);

  // ---- what the clips show
  const known = useRef(new Map<string, Shown>()), inputs = tracks?.inputs ?? NONE, contents = useMemo(() => inputs.map(pin => [pin, contentOf(project, path, trail, node, pin)] as const), [project, path, trail, node, inputs]), answers = useInfos(contents.flatMap(([, c]) => (c.file ? [c.file] : [])));
  const shown = useMemo(() => { const m = new Map<string, Shown>(); let same = known.current.size === contents.length; for (const [pin, content] of contents) { const info = infoNow(side, content.file) ?? null, o = known.current.get(pin); if (o && o.info === info && JSON.stringify(o.content) === JSON.stringify(content)) m.set(pin, o); else { m.set(pin, { content, info }); same = false; } } return same ? known.current : (known.current = m); }, [contents, answers, side]);
  const chosen = useChosen(tracks?.tracks ?? NO_TRACKS.tracks, ids), low = part[1] * 4 - 1, high = part[1] * 4 + 4 + Math.ceil(size.h / LANE);
  const gap = tickStep(scale), ticks = useMemo(() => { const out: Ms[] = []; for (let t = Math.floor(win.from / gap) * gap; t <= win.to && out.length < 400; t += gap) out.push(t); return out; }, [win, gap]);
  const only = ids.length === 1 && tracks ? thingOf(tracks, ids[0]!) : null, said = !ids.length ? '' : !only ? `${ids.length} chosen` : only.is === 'clip' ? `${contentTitle(shown.get(only.clip.in)?.content ?? { kind: 'none', name: '' }) || 'No content'}, ${clock(only.clip.start)} to ${clock(only.clip.start + only.clip.length)}, on ${only.track.name}` : only.is === 'track' ? `Track ${only.track.name}` : `${only.is === 'key' ? 'Key' : 'Mark'} at ${clock(only.is === 'key' ? only.key.t : only.mark.t)}, on ${only.track.name}`;
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const over = (e: React.DragEvent) => { if (!hasContent(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const at = timeAt(e.clientX); guide(at + pull([at], pointsFor(), e.altKey)); };
  const drop = (e: React.DragEvent) => {
    const k = trackAt(e.clientY), t = timeAt(e.clientX), at = t + pull([t], pointsFor(), e.altKey);
    guide(null);
    if (!hasContent(e.dataTransfer)) return;
    e.preventDefault(); e.stopPropagation();
    if (look) return void api.send([]);
    const c = stop.current = new AbortController();
    void received(e.dataTransfer, api.files, api.say, { signal: c.signal, progress: setCopying }).then(l => { if (l) return dropContents(api, here, l, at, k?.kind === 'pictures' ? k.id : undefined); });
  };
  const kinds: [Track['kind'], string, string][] = [['pictures', 'Pictures', 'films, images, live'], ['value', 'Value', 'a number that moves'], ['colour', 'Colour', 'a colour that changes'], ['events', 'Events', 'fires at its marks']];
  const box = keyBox && tracks ? thingOf(tracks, keyBox.id) : null, tr = ids[0] !== undefined && tracks ? trackOf(tracks, ids[0]) ?? trackWith(tracks, ids[0]) : undefined;
  return <div ref={root} className={`tl ${tool} ${api.small ? 'small' : ''}`} tabIndex={0} role="application" aria-label="Timeline" data-line={me} data-length={length} style={{ '--hw': `${HEAD_W}px` } as React.CSSProperties} onPointerDown={down} onPointerMove={hover} onPointerLeave={() => { if (tool === 'blade') guide(null); }} onDoubleClick={twice} onContextMenu={e => e.preventDefault()}
    onClick={e => { const b = (e.target as Element).closest('button'); if (e.detail && b && !b.closest('.pop') && b === document.activeElement) root.current!.focus({ preventScroll: true }); }}
    onKeyDown={e => { const t = e.target as Element; if (t.closest('input:not([type=checkbox]),textarea,select,.num,.pop') || ((e.key === ' ' || e.key === 'Enter') && t.closest('button'))) return; key(e); }} onDragOver={over} onDragLeave={() => guide(null)} onDrop={drop}>
    <div className="tl-bar">
      {all.length > 1 ? <Pick label="Which Timeline" value={me} options={all.map(x => [`${x.path} ${x.node}`, x.name])} onPick={v => { const x = all.find(x => `${x.path} ${x.node}` === v)!; api.view.set({ line: { path: x.path, node: x.node, trail: trailTo(project, x.path) ?? NOWHERE } }); }} /> : <b className="who" title={all[0]?.name}>{all[0]?.name}</b>}
      <button ref={playE} className="ic play" title="Play, stop (Space)" onClick={toggle}><Ic of="play" /><Ic of="pause" /></button><b ref={clockE} className="clock" title="The head. Home, End" /><span className="of">/ {wired ? <><b className={`clock tl-end ${sure ? '' : 'dim'}`} title={sure ? FROM_WIRE : `${FROM_WIRE}. It is not known now: until then it is Length`}>{clock(length)}</b><span className="tl-note">{FROM_WIRE}</span></> : <Num label={line.by === 'value' ? ENDS : 'Length'} min={100} unit="ms" value={line.length} onChange={setLength} />}</span>
      <button className={`ic ${line.loop ? 'on' : ''}`} aria-pressed={line.loop} disabled={look} aria-label="Loop" title="Loop" onClick={() => api.send([{ do: 'setSetting', graph: path, id: node, name: 'Loop', value: !line.loop }])}><Ic of="loop" /></button>
      {!look && <><span className="gap" /><button className={`ic ${tool === 'select' ? 'on' : ''}`} aria-pressed={tool === 'select'} aria-label="Select" title="Select (V)" onClick={() => toolTo('select')}><Ic of="select" /></button><button className={`ic ${tool === 'blade' ? 'on' : ''}`} aria-pressed={tool === 'blade'} aria-label="Blade" title="Blade: a click cuts a clip (B). C cuts at the head" onClick={() => toolTo('blade')}><Ic of="blade" /></button>
        <button className={`ic ${snaps ? 'on' : ''}`} aria-pressed={snaps} aria-label="Snap" title="Snap (N). Alt while you drag: not now" onClick={snapTo}><Ic of="snap" /></button><span className="gap" />
        <button className="bt" aria-haspopup="dialog" title="A film, an image, NDI or Spout, at the head" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ at: menuAt(r.left, r.top, r.bottom), time: head.current ?? timeAt(left()), track: tr?.kind === 'pictures' ? tr.id : undefined }); }}>+ Clip</button></>}
      {copying !== null && <span className="mute">Copying… {Math.round(copying * 100)} % <button className="x" aria-label="Stop copying" onClick={() => { stop.current?.abort(); setCopying(null); }}>✕</button></span>}
      {state !== 'runs' && <span className="off-now"><i>Not playing now</i>{state === 'can' && <Bt title="Goes to the state that plays it" onClick={start}>Start it</Bt>}</span>}
      <span className="tl-says" role="status" title={said}>{said}</span>
      <button className="ic" aria-label="Smaller" title="Smaller (−), or the wheel" onClick={() => zoomBy(1 / 1.4)}>−</button><button className="ic" aria-label="Larger" title="Larger (+), or the wheel" onClick={() => zoomBy(1.4)}>+</button><button className="ic word" title="All of it (F)" onClick={fit}>Fit</button></div>
    {line.wrong && <p className="problem error tl-wrong">{line.wrong}. <Act onClick={() => api.send([tracksEdit(path, node, simpleTracks(line.length, () => false))])}>Begin again, empty</Act></p>}
    <div ref={view} className="tl-view" onScroll={() => { see(); keepView(); }}><div className="tl-in" style={{ width: HEAD_W + wide }}>
      <div className="tl-top"><div className="tl-corner">{!look && line.tracks && <button className="bt" aria-haspopup="dialog" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMore(menuAt(r.left, r.top, r.bottom, 292, 140)); }}>+ Track</button>}</div>
        <div className="tl-ruler" style={{ width: wide }} title={state === 'runs' ? 'Click or drag: moves the head' : undefined}>{ticks.map(t => <i key={t} style={{ left: t * scale }}><span>{tickText(t, gap)}</span></i>)}<b className={`tl-len ${wired ? 'wired' : ''} ${sure ? '' : 'dim'}`} style={{ left: length * scale }} title={wired ? FROM_WIRE : `${line.by === 'value' ? ENDS : 'Length'}${look ? '' : ': drag it. Double-click: to the last clip'}`} />
          {end > length + 1 && <button className="tl-more" disabled={look || wired} style={(end - length) * scale > 76 ? { left: length * scale + 10 } : { left: length * scale - 8, transform: 'translateX(-100%)' }} title={`Beyond the end nothing plays. ${look || wired ? '' : `Click: ${line.by === 'value' ? ENDS : 'Length'} becomes ${clock(end)}`}`} onClick={() => setLength(Math.round(end))}>+{((end - length) / 1000).toFixed(1)} s</button>}</div></div>
      {tracks?.tracks.map((t, i) => <div key={t.id} className="tl-row" style={{ height: LANE }}>{i < low || i > high ? null : <><LaneHead track={t} sel={chosen[i]!.split(' ')[0] === t.id} run={run} node={node} act={acts} /><Lane track={t} scale={scale} win={win} quick={quick} sel={chosen[i]!} shown={t.kind === 'pictures' ? shown : NO_SHOWN} onContent={choose} /></>}</div>)}
      <div className={`tl-after ${sure ? '' : 'dim'}`} style={{ left: HEAD_W + length * scale, width: Math.max(0, wide - length * scale) }} />
      <div ref={guideE} className="tl-guide" /><div ref={headE} className="tl-head"><i /></div><div ref={boxE} className="frame" /><div ref={lineE} className="tl-line" />
    </div></div>
    {menu && <ContentMenu here={here} at={menu.at} time={menu.time} track={menu.track} clip={menu.clip} onClose={() => setMenu(null)} />}
    {more && <Pop at={more} label="A new track" onClose={() => setMore(null)}>{kinds.map(([k, name, says], i) => <button key={k} data-first={i === 0 || undefined} data-kind={k} onClick={() => { setMore(null); let id: Id | null = null; if (change(t => { const r = addTrack(t, k); id = r.id; return r.tracks; }) && id) pick([id]); }}><span>{name}</span><small>{says}</small></button>)}</Pop>}
    {keyBox && box?.is === 'key' && !box.track.locked && <Pop at={keyBox.at} className="keybox" label="Key" onClose={() => setKeyBox(null)}><KeyFields here={here} thing={box} /></Pop>}
  </div>;
}

/** On the closed node: its tracks, very small, and its head. */
export const MiniLine = memo(function MiniLine({ line, path, trail, node }: { line: Line; path: string; trail: Id[]; node: Id }) {
  const run = useRun(trail), { length } = useEnd(line, path, node, trail), e = useRef<SVGLineElement>(null), rows = useMemo(() => sketch({ ...line, length }), [line, length]), W = 152, H = 18, h = Math.min(6, H / Math.max(1, rows.length));
  useLive(f => { const p = outputNow(f, run(), node, 'Position'), x = e.current; if (!x) return; x.style.visibility = typeof p === 'number' ? 'visible' : 'hidden'; if (typeof p === 'number') x.setAttribute('transform', `translate(${(Math.min(1, (p * 1000) / Math.max(1, length)) * W).toFixed(1)})`); }, 'fast');
  return <svg className="mini" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden>{rows.map((r, i) => <g key={i} transform={`translate(0,${i * h + (H - rows.length * h) / 2})`}>{!r.bars.length && <path className="none" d={`M0,${h / 2}H${W}`} />}{r.bars.map(([a, b], k) => <rect key={k} x={a * W} width={Math.max(1, (b - a) * W - 1)} y={0.5} height={h - 1.5} rx={1} />)}{r.dots.map((x, k) => <circle key={k} cx={Math.min(W - 1.5, Math.max(1.5, x * W))} cy={h / 2} r={1.5} />)}</g>)}<line ref={e} y1={0} y2={H} /></svg>;
});
