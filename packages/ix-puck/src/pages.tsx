// The pages of the pucks on a table, under real fingers. Everything shown comes from the last image; all that is kept here is which finger holds what.
import { memo, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Id, Point, Project, PuckId } from '@artlux/ix-contracts';
import { createGrips } from './grips.ts';
import type { Untimed } from './grips.ts';
import { TURN } from './element.ts';
import { pageAngle } from './layout.ts';
import type { Side, Table } from './layout.ts';
import { FACES } from './face.tsx';
import type { Url, Values } from './face.tsx';
import { Page } from './page.tsx';
import { OnTable } from './on-table.tsx';
import { createGlide } from './glide.ts';
import { createShown } from './shown.ts';
import type { Feed, Frame, Shown } from './shown.ts';

export interface PagesProps {
  project: Project; feed: Feed; table: Table;
  /** Pixels for one mm. */
  scale: number;
  /** Where visitors stand. Absent: all around. */
  sides?: readonly Side[] | undefined;
  url?: Url | undefined;
  onHand: (h: Untimed) => void;
  /** For a picture: every page stands where it belongs, at once. */
  still?: boolean | undefined;
  /** Only the page of this puck UI, and there: the designer shows it in its middle, whichever way it faces on the table. */
  alone?: { part: Id; x: number; y: number } | undefined;
}
type End = 'move' | 'up' | 'cancel' | 'gone';
const NOTHING: Shown[] = [], num = (v: unknown) => (typeof v === 'number' ? v : null);
/** Alone in the middle of the designer, a page has no edge to flee from. */
const ENDLESS: Table = { w: 1e6, h: 1e6 };

/** As long as the animation in puck.css. What leaves cannot be touched any more; what comes can be from its first image. */
const LEAVING_MS = 150;
/** An element keeps its place in the page while it leaves. */
const keyOf = (s: Shown) => `${s.run}/${s.page}${s.waits ? '/waits' : ''}`;

export const PuckPages = memo(function PuckPages(props: PagesProps) {
  const { feed, scale } = props, latest = useRef(props), [list, setList] = useState(NOTHING);
  latest.current = props;
  const [shown] = useState(createShown), pages = useRef(new Map<string, HTMLElement>()), drawn = useRef(NOTHING), root = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(NOTHING), values = useRef(new Map<string, Values>());
  drawn.current = list;
  const [glide] = useState(createGlide), clock = useRef(0), [, again] = useReducer((n: number) => n + 1, 0);
  const grips = useMemo(() => createGrips(h => latest.current.onHand(h), (id: Id, puck: PuckId) => { const f = feed.now, c = latest.current.project.channels[id]; return !f || !c ? null : num(c.of === 'puck' ? f.visit.pucks[puck]?.channels[id] ?? c.start : f.visit.channels[id] ?? c.start); }), [feed]);

  /** What was written last on each thing; after React has drawn, all is written again. */
  const [moved] = useState(() => new WeakMap<Element, string>());
  /** Written on the page itself, in every image: where each page is, and its dials. */
  const place = (f: Frame | null) => {
    const { alone, scale } = latest.current;
    for (const s of drawn.current) {
      const e = pages.current.get(keyOf(s)), pose = f?.pucks.find(p => p.puck === s.puck);
      if (!e || !pose) continue;
      const to = alone ? `translate(${alone.x}px, ${alone.y}px)` : `translate(${(pose.at.x * scale).toFixed(2)}px, ${(pose.at.y * scale).toFixed(2)}px) rotate(${pageAngle(s.faces, pose, s.side).toFixed(2)}deg)`;
      if (e.style.transform !== to) e.style.transform = to;
      e.classList.toggle('lost', pose.state === 'lost');
      const key = keyOf(s);
      for (const t of glide.look(key, s.things)) { const g = e.querySelector<SVGGElement>(`[data-node="${t.node}"]`), n = glide.at(key, t.node);
        if (g && n) { const to = `translate(${+n.x.toFixed(2)}px, ${+n.y.toFixed(2)}px)`; if (moved.get(g) !== to) { moved.set(g, to); g.style.transform = to; } const o = n.seen < 1 ? n.seen.toFixed(2) : ''; if (g.style.opacity !== o) g.style.opacity = o; }
        const now = f!.values[`${s.run}/${t.node}`], paint = FACES[t.kind]?.paint; if (!now) continue; values.current.set(`${s.run}/${t.node}`, now); if (paint && g) paint(g, t, t.turns ? { ...now, [TURN]: pose.angle - pageAngle(s.faces, pose, s.side) } : now, s.colour); }
    }
  };
  const image = useRef<(f: Frame | null) => void>(() => {});
  image.current = f => {
    const { project, table, sides, alone, still } = latest.current, t = performance.now(), held = new Set([...fingers.current.values()].map(h => h.run)), l = shown(project, f, alone ? ENDLESS : table, sides, { t, held, still, only: alone?.part });
    let anew = false;
    for (const s of l) if (glide.step(keyOf(s), s.things, still ? Infinity : t - clock.current, held.has(s.run))) anew = true;
    clock.current = t; if (anew) again();
    // What a finger holds has gone, or its whole page has: the finger lets go, and writes nothing more.
    for (const [id, h] of [...fingers.current]) if (!l.some(s => keyOf(s) === h.page && s.things.some(t => t.node === h.node && t.touch))) { fingers.current.delete(id); h.tell(null, 'gone'); }
    if (l.length !== drawn.current.length || l.some((s, i) => s !== drawn.current[i])) { const left = drawn.current.filter(s => !l.some(x => keyOf(x) === keyOf(s))); setList(l); setGone(g => (left.length || g.length ? [...g.filter(s => !l.some(x => keyOf(x) === keyOf(s)) && !left.some(x => keyOf(x) === keyOf(s))), ...left] : g)); }
    place(f); grips.image();
  };
  useEffect(() => { image.current(feed.now); return feed.subscribe(f => image.current(f)); }, [feed]);
  // Before one sees it: a page that is new must not stand in the corner for one image.
  useLayoutEffect(() => { for (const e of pages.current.values()) for (const g of e.querySelectorAll('[data-node]')) moved.delete(g); place(feed.now); });

  useEffect(() => { if (!gone.length) return; const t = setTimeout(() => { setGone(NOTHING); values.current.clear(); glide.keep(new Set(drawn.current.map(keyOf))); }, LEAVING_MS); return () => clearTimeout(t); }, [gone]);

  // ---- fingers. Each one holds one thing, from down to up; a cancel lets go and presses nothing.
  const fingers = useRef(new Map<number, { run: number; page: string; node: Id; tell: (e: PointerEvent | null, end: End) => void }>());
  useEffect(() => {
    // The table may stand in a window of its own: its fingers are there.
    const w = root.current!.ownerDocument.defaultView!;
    const tell = (end: End) => (e: PointerEvent) => { const f = fingers.current.get(e.pointerId); if (!f) return; if (end !== 'move') fingers.current.delete(e.pointerId); f.tell(e, end); };
    const away = () => { const all = [...fingers.current.values()]; fingers.current.clear(); for (const f of all) f.tell(null, 'cancel'); };
    const on = [['pointermove', tell('move')], ['pointerup', tell('up')], ['pointercancel', tell('cancel')]] as const;
    for (const [k, f] of on) w.addEventListener(k, f);
    w.addEventListener('blur', away);
    return () => { for (const [k, f] of on) w.removeEventListener(k, f); w.removeEventListener('blur', away); away(); };
  }, []);
  const down = (e: React.PointerEvent) => {
    const g = (e.target as Element).closest<SVGGElement>('[data-node]'), page = g?.closest<HTMLElement>('[data-run]'), s = drawn.current.find(x => x.run === Number(page?.dataset.run)), t = s && glide.look(keyOf(s), s.things).find(x => x.node === g!.dataset.node), spot = t && (glide.at(keyOf(s), t.node) ?? t), x0 = spot?.x ?? 0, y0 = spot?.y ?? 0, face = t && FACES[t.kind];
    if (e.button !== 0 || !g || !page || !s || !t || !t.touch || !face?.down) return;
    e.preventDefault();
    // In mm of the thing. The page is asked each time: the puck may move, or the page turn, under the finger.
    const mm = (p: { clientX: number; clientY: number }): Point => { const m = new DOMMatrix(getComputedStyle(page).transform), o = page.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }, k = latest.current.scale, dx = p.clientX - o.left - m.e, dy = p.clientY - o.top - m.f; return { x: (dx * m.a + dy * m.b) / k - x0, y: (dy * m.a - dx * m.b) / k - y0 }; };
    const under = (p: { clientX: number; clientY: number }): Element | null => { if (!g.isConnected) return null; const on = g.ownerDocument.elementsFromPoint(p.clientX, p.clientY).find(x => g.contains(x)); return on ? on.closest('[data-part]') ?? g : null; };
    const partOf = (x: Element | null) => (x === null ? null : x === g ? '' : (x as SVGElement).dataset.part!), first = under(e) ?? g, face0 = first === g ? g.querySelector('.in')! : first, press = (pin: string) => latest.current.onHand({ kind: 'press', run: s.run, node: t.node, pin });
    let quiet = false;
    const hold = face.down({ t, at: mm(e), part: partOf(first)!, now: values.current.get(`${s.run}/${t.node}`), press, keep: item => latest.current.onHand({ kind: 'gave', run: s.run, node: t.node, values: { Chosen: item } }), set: (channel, value) => latest.current.onHand({ kind: 'turn', channel, puck: s.puck, value }), grip: (channel, min, max) => { const g = grips.take(channel, s.puck, latest.current.project.channels[channel]?.of === 'puck', min, max); return { ...g, drop: () => (quiet ? g.leave() : g.drop()) }; } });
    if (!hold) return;
    let inside = false, was = { clientX: e.clientX, clientY: e.clientY };
    const show = (now: boolean) => { if (now !== inside) { inside = now; count(face0, now ? 1 : -1); } };
    show(true);
    fingers.current.set(e.pointerId, { run: s.run, page: keyOf(s), node: t.node, tell(ev, end) {
      quiet = end === 'gone';
      const here = ev && under(ev);
      if (ev && end !== 'cancel' && end !== 'gone') { hold.move?.(mm(ev), mm(was)); was = ev; }
      if (end === 'move') return show(hold.keeps || here === first);
      show(false);
      // The page may have changed under the finger: what is not there any more is not pressed.
      if (ev && end === 'up' && hold.up) hold.up(mm(ev), partOf(here)); else hold.cancel?.();
    } });
  };
  // Below the pages: a puck that is put on a button of a block covers it.
  return <>{!props.alone && <OnTable project={props.project} feed={feed} table={props.table} scale={scale} sides={props.sides} onHand={props.onHand} />}<div ref={root} className="ixp-pages" onPointerDown={down} onContextMenu={e => e.preventDefault()}>
    {[...list, ...gone.filter(s => !list.some(x => keyOf(x) === keyOf(s)))].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1)).map(s => { const leaves = !list.includes(s), key = keyOf(s); return <div key={key} ref={e => { if (e) pages.current.set(key, e); else pages.current.delete(key); }} className={`ixp-puckpage ${leaves ? 'leaves' : ''}`} {...(!leaves && { 'data-run': s.run, 'data-puck': s.puck, 'data-page': s.page })}>
      <Page still things={glide.look(key, s.things)} colour={s.colour} scale={scale} url={props.url} rim={!props.alone} style={s.style} glass={s.waits ? 0 : s.glass} values={t => values.current.get(`${s.run}/${t.node}`) ?? feed.now?.values[`${s.run}/${t.node}`]} /></div>; })}
  </div></>;
});
/** Two fingers may be on one button. */
function count(e: Element, by: number) { const g = e as SVGElement, n = Number(g.dataset.fingers ?? 0) + by; g.dataset.fingers = String(n); g.classList.toggle('down', n > 0); }
