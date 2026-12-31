// The outputs of the room, each one in a window: its name, its live picture, and nothing else. The real window on a desktop or a display is one click away.
// Where the windows stand is how one looks at it, on this PC: it is in the View, never in the project.
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Id, Output, Project, SendBy } from '@artlux/ix-contracts';
import { gesture, useApi, useStore } from './api.ts';
import { cleanDesk, covered, DESK, GRIPS, heightOf, inside, keyOf, moved, places, resized, shapeOf, spotOf } from './desk.ts';
import type { Desk, Grip, Rect, Thing } from './desk.ts';
import { Act, Ask, Bt } from './fields.tsx';
import type { Signs } from './model.ts';
import { add, MAPPING, openMapping, Picture, Send, sorted, StateWord, useWhere, Uses } from './outputs.tsx';
import type { Shown } from './outputs.tsx';
import { OutputsContext } from './picture.ts';
import { PuckContext, TablePage } from './puck.tsx';
import type { LookName } from './puck.tsx';
import { lampsWide } from './light.tsx';
import { hasPlace, hasTable, readerOf, removed, senders, whyNot } from './room.ts';
import { SignMark } from './sign.tsx';
import { DevicesButton } from './devices.tsx';
import { SensorPage } from './sensor.tsx';
import { SoundButton } from './sound.tsx';
import { Reads } from './strip.tsx';

/** The bar of the simulated table. */
const BAR = 40, WIDE = 16 / 9;
const things = (p: Project, desk: Desk, bare: boolean, still: boolean): Thing[] => { const { big, sent, strips, lights } = sorted(p); return [...big, ...sent, ...strips, ...lights].map((id): Thing => { const o = p.room.outputs[id]!; return o.kind === 'table' ? { id, ratio: o.widthMm / o.heightMm, main: true, ...(!bare && !still && { bar: BAR }) } : o.kind === 'screen' || o.kind === 'sender' ? { id, ratio: shapeOf(o.width / o.height) } : o.kind === 'light' ? { id, ratio: shapeOf(lampsWide(o)) } : { id, lights: bare ? 22 : 56, ...(desk.lines.includes(id) && readerOf(p, id) && { ratio: WIDE }) }; }); };

const DRAWN = { full: 'M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3', out: 'M9 2h5v5M14 2L8 8M12 9v5H2V4h5', small: 'M3 12h10', back: 'M9 2v5h5M14 2L9 7M7 14V9H2M2 14l5-5', line: 'M2 3h12v10H2zM4 11l8-6', map: 'M2 3.500l5-1.500v11l-5-1.500zM9 4l5-2v12l-5-2z' };
const Tool = ({ of, name, word, on, onClick }: { of: keyof typeof DRAWN; name: string; /** Beside the sign, where there is room. */ word?: string; on?: boolean; onClick: () => void }) => <button className={`tool t-${of}`} aria-label={name} title={name} aria-pressed={on} onClick={onClick}><svg viewBox="0 0 16 16" aria-hidden><path d={DRAWN[of]} /></svg>{word && <span>{word}</span>}</button>;

/** What opens over a window stays in the area as a whole: it goes up or to the side as far as it must. */
function useInside(box: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const e = box.current!, d = e.closest('.desk')!.getBoundingClientRect(), by = (a: number, b: number, from: number, to: number) => Math.max(from + 4 - a, Math.min(0, to - 4 - b));
    Object.assign(e.style, { translate: '', maxHeight: `${d.height - 8}px`, maxWidth: `${d.width - 8}px`, overflow: 'auto' });
    const r = e.getBoundingClientRect(); e.style.translate = `${by(r.left, r.right, d.left, d.right)}px ${by(r.top, r.bottom, d.top, d.bottom)}px`;
  });
}
const Over = ({ children }: { children: ReactNode }) => { const box = useRef<HTMLDivElement>(null); useInside(box); return <div ref={box} className="over">{children}</div>; };
/** A list on the spot. Escape, or a click elsewhere, closes it. */
function Menu({ label, at, onClose, children }: { label: string; at?: { x: number; y: number } | undefined; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose; useInside(box);
  useEffect(() => {
    const e = box.current!, was = document.activeElement, away = (p: PointerEvent) => { if (!e.contains(p.target as Node)) close.current(); };
    e.querySelector('button')?.focus({ preventScroll: true }); addEventListener('pointerdown', away, true);
    return () => { removeEventListener('pointerdown', away, true); if (was instanceof HTMLElement && was.isConnected && (document.activeElement === document.body || e.contains(document.activeElement))) was.focus({ preventScroll: true }); };
  }, []);
  const key = (e: React.KeyboardEvent) => {
    const l = [...box.current!.querySelectorAll('button')], i = l.indexOf(document.activeElement as HTMLButtonElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') onClose(); else if (to !== undefined) l[(to + l.length) % l.length]?.focus(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  return <div ref={box} className="menu" role="menu" aria-label={label} style={at && { left: at.x, top: at.y, right: 'auto' }} onKeyDown={key} onClick={e => { if ((e.target as Element).closest('button')) onClose(); }}>{children}</div>;
}
const Item = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) => <button role="menuitem" className={on ? 'on' : ''} onClick={onClick}>{children}</button>;

/** Nothing but the live picture. It is made once: the pictures of the piece go past React. */
const Body = memo(function Body({ id, o, project, line, bare, look, onLook }: { id: Id; o: Output; project: Project; line: boolean; bare: boolean; look: LookName; onLook: (l: LookName) => void }) {
  const side = useContext(OutputsContext), puck = useContext(PuckContext);
  if (o.kind === 'table') return puck?.sim ? <TablePage project={project} framed={bare ? 'bare' : 'bar'} look={look} onLook={onLook} /> : <Picture id={id} o={o} project={project} />;
  const live = o.kind === 'light' ? null : side?.preview?.(id);
  const ratio = o.kind === 'screen' || o.kind === 'sender' ? o.width / o.height : 1, odd = shapeOf(ratio) !== ratio;
  return <>{line && <div className="line-on"><Reads project={project} id={id} /></div>}<div className={odd ? 'live odd' : 'live'} style={odd ? { aspectRatio: ratio, [ratio > 1 ? 'width' : 'height']: '100%' } : undefined}>{live ?? <Picture id={id} o={o} project={project} />}</div></>;
});

interface WinProps { id: Id; o: Output; project: Project; signs: Signs; rect: Rect; z: number; hidden: boolean; line: boolean; big: boolean; proposed: boolean; bare: boolean; does: Does }
interface Does { raise: (id: Id) => void; grab: (id: Id, e: React.PointerEvent, grip: Grip | null) => void; big: (id: Id) => void; small: (id: Id, on: boolean) => void; line: (id: Id) => void; nudge: (id: Id, dx: number, dy: number, size: boolean) => void }
const Win = memo(function Win({ id, o, project, signs, rect, z, hidden, line, big, proposed, bare, does }: WinProps) {
  const api = useApi(), side = useContext(OutputsContext), sel = useStore(api.now, n => n.sel?.is === 'output' && n.sel.id === id), [view, setView] = useState<LookName>('whole'), sim = useContext(PuckContext)?.sim, table = o.kind === 'table' && !!sim, [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [chooses, setChooses] = useState(false), [drops, setDrops] = useState(false), root = useRef<HTMLElement>(null);
  const uses = senders(project, id), by = uses[0], reads = o.kind === 'strip' && !!readerOf(project, id), where = useWhere(id, o as Shown, project), out = hasPlace(o) ? where : null, p = out?.p;
  const remove = () => { setDrops(false); if (api.send(removed(project, id))) api.select(null); };
  const settings = () => { api.select({ is: 'output', id }); api.view.set({ inspector: true }); }, identify = () => { const why = whyNot(side!, id, o); if (why === null) side!.identify(id); else api.say(why); };
  const full = () => { if (p!.open && p!.as === 'full') out!.go({ ...p!, open: false }); else if (out!.free.length) setChooses(true); else api.say('There is no display for it'); }, own = () => { if (p!.open && p!.as === 'window') out!.go({ ...p!, open: false }); else out!.window(); };
  const key = (e: React.KeyboardEvent) => {
    if (e.target !== root.current || e.ctrlKey || e.altKey || e.metaKey) return;
    const by = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[e.key];
    if (by) does.nudge(id, by[0], by[1], e.shiftKey); else if (e.key === 'Enter' || (e.key === 'Escape' && big)) { api.select({ is: 'output', id }); does.big(id); } else if (e.key === 'ContextMenu') setMenu({ x: 8, y: 34 }); else return;
    e.preventDefault(); e.stopPropagation();
  };
  return <section ref={root} className={`win ${o.kind} ${sel ? 'sel' : ''} ${proposed ? 'proposed' : ''} ${hidden ? 'off' : ''}`} data-output={id} role="group" tabIndex={0} aria-label={`${o.name}, ${{ table: 'table', screen: 'screen', strip: 'strip', light: 'light', sender: 'sender' }[o.kind]}${proposed ? ', proposed' : ''}`} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: z }}
    onPointerDownCapture={() => does.raise(id)} onFocus={e => { if (e.target === root.current) does.raise(id); }} onKeyDown={key}
    onContextMenu={e => { if ((e.target as Element).closest('.ixp')) return; e.preventDefault(); const r = root.current!.getBoundingClientRect(); api.select({ is: 'output', id }); setMenu({ x: Math.min(e.clientX - r.left, Math.max(0, r.width - 160)), y: e.clientY - r.top }); }}>
    <header className="bar" title={proposed ? `${o.name}, proposed` : o.name} onPointerDown={e => { if (e.button || (e.target as Element).closest('button.tool, .quiet')) return; api.select({ is: 'output', id }); if (!big) does.grab(id, e, null); }} onDoubleClick={e => { if (!(e.target as Element).closest('button.tool, .quiet')) does.big(id); }}>
      <b className="name">{o.name}</b><SignMark sign={signs.of(`o ${id}`)} /><StateWord id={id} o={o} out />{!by?.wired && <button className="quiet" title={by ? 'Show it on the canvas' : 'Its settings'} onClick={() => (by ? api.show(by.path, by.node) : settings())}>{by ? 'not wired' : 'not on the canvas'}</button>}<span className="sp" />
      {reads && <Tool of="line" name="The line on the picture" on={line} onClick={() => does.line(id)} />}
      {o.kind === 'screen' && side?.map && <Tool of="map" name={MAPPING} word="Slices" onClick={() => openMapping(api, id)} />}
      {out && p && <><Tool of="full" name="Full screen" on={p.open && p.as === 'full'} onClick={full} />
        <Tool of="out" name="A window of its own" on={p.open && p.as === 'window'} onClick={own} /></>}
      {big && <Tool of="back" name="Back to its size" onClick={() => does.big(id)} />}
      <Tool of="small" name="Minimise" onClick={() => does.small(id, true)} />
    </header>
    <div className="body" {...o.kind !== 'table' && { onPointerDown: e => { if (!e.button && !(e.target as Element).closest('button')) api.select({ is: 'output', id }); } }} {...o.kind === 'screen' && side?.map && { title: 'Double-click: slices and mapping', onDoubleClick: () => openMapping(api, id) }}><Body id={id} o={o} project={project} line={line} bare={bare} look={view} onLook={setView} /></div>
    {!big && GRIPS.filter(g => o.kind !== 'strip' || line || !/^[ns]$/.test(g)).map(g => <i key={g} className={`grip-${g}`} onPointerDown={e => { if (!e.button) does.grab(id, e, g); }} />)}
    {chooses && out && <Menu label="Display" onClose={() => setChooses(false)}>{out.free.map(d => <Item key={d.id} on={p?.as === 'full' && p.display === d.id} onClick={() => out.go({ open: true, as: 'full', display: d.id })}>{d.name}<small>{d.app ? 'this app' : `${d.width} × ${d.height}`}</small></Item>)}</Menu>}
    {out?.asks && <Over><Ask className="ask" label="Over this app" yes="Cover it" onYes={() => out.put(out.asks!)} onNo={() => out.ask(null)}><p>It covers this app. Escape brings it back.</p></Ask></Over>}
    {drops && <Over><Ask className="ask" label="Remove" yes="Remove both" onYes={remove} no="Keep" onNo={() => setDrops(false)}><Uses project={project} id={id} /></Ask></Over>}
    {menu && <Menu label={o.name} at={menu} onClose={() => setMenu(null)}><Item onClick={settings}>Settings</Item>{side && !side.still && <Item onClick={identify}>Identify</Item>}
      {table && <><Item on={view === 'whole'} onClick={() => setView('whole')}>Whole table</Item><Item on={view === 'follow'} onClick={() => setView('follow')}>Follow the puck</Item></>}
      {out && p && <><Item on={p.open && p.as === 'full'} onClick={full}>Full screen</Item><Item on={p.open && p.as === 'window'} onClick={own}>A window of its own</Item></>}{side?.map && o.kind === 'screen' && <Item onClick={() => openMapping(api, id)}>{MAPPING}</Item>}{reads && <Item on={line} onClick={() => does.line(id)}>The line on the picture</Item>}
      {out && p?.open && p.as === 'window' && <>{o.kind === 'screen' && <><Item onClick={() => out.size(1)}>Real size</Item><Item onClick={() => out.size(0.5)}>Half</Item></>}{side?.front && <Item onClick={() => side.front!(id)}>To front</Item>}</>}
      {!api.readOnly && <Item onClick={() => (by ? setDrops(true) : remove())}>{by ? 'Remove…' : 'Remove'}</Item>}</Menu>}
  </section>;
});

export const Outputs = memo(function Outputs({ project, signs, area }: { project: Project; signs: Signs; area: 'page' | 'dock' }) {
  const api = useApi(), side = useContext(OutputsContext), puck = useContext(PuckContext)?.sim, box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), desk = useStore(api.view, v => v.desk?.[area] ?? DESK), sel = useStore(api.now, n => (n.sel?.is === 'output' ? n.sel.id : null));
  useLayoutEffect(() => { const e = box.current!, f = () => setSize({ w: e.clientWidth, h: e.clientHeight }), o = new ResizeObserver(f); f(); o.observe(e); return () => o.disconnect(); }, []);
  const list = useMemo(() => things(project, desk, area === 'dock', !puck), [project, desk, area, puck]), small = list.filter(t => desk.small.includes(t.id)), W = size.w, H = size.h;
  const rects = useMemo(() => (W > 0 && H > 0 ? places(list, desk, W, H) : new Map<Id, Rect>()), [list, desk, W, H]);
  /** From the back to the front. */
  const order = [...rects.keys()].sort((a, b) => (a === desk.big ? 1 : b === desk.big ? -1 : desk.up.indexOf(a) - desk.up.indexOf(b))), hidden = useMemo(() => covered(order.map(id => ({ id, ...rects.get(id)! }))), [rects, order.join('\n')]);
  const latest = useRef({ list, rects, W, H, order });
  latest.current = { list, rects, W, H, order };
  const does = useMemo<Does>(() => {
    const get = () => api.view.get().desk?.[area] ?? DESK, set = (c: Partial<Desk>) => api.view.set({ desk: { ...api.view.get().desk, [area]: cleanDesk({ ...get(), ...c }, id => Object.hasOwn(api.project.room.outputs, id)) } });
    /** From the first change on all have the place that the author sees. */
    const stay = () => keep(), keep = (id?: Id, r?: Rect) => { const { list, rects, W, H } = latest.current, d = get(), at = { ...d.at }; for (const t of list) { const v = t.id === id ? r : t.id !== d.big && !Object.hasOwn(at, keyOf(t)) && rects.get(t.id); if (v) at[keyOf(t)] = spotOf(v, W, H); } set({ at }); };
    const others = (id: Id) => [...latest.current.rects].filter(([k]) => k !== id).map(([, r]) => r);
    return {
      raise: id => { const { order } = latest.current, up = get().up; if (order.at(-1) !== id || !up.includes(id)) set({ up: [...up.filter(x => x !== id), id] }); },
      big: id => set({ big: get().big === id ? undefined : id }), small: (id, on) => { stay(); const d = get(); set({ small: on ? [...d.small, id] : d.small.filter(x => x !== id), ...(on ? d.big === id && { big: undefined } : { up: [...d.up.filter(x => x !== id), id] }) }); },
      line: id => {
        stay();
        const { list, rects, W, H } = latest.current, d = get(), l = d.lines, r = rects.get(id), t = { ...list.find(t => t.id === id)!, ratio: WIDE }, k = keyOf(t);
        if (l.includes(id)) return set({ lines: l.filter(x => x !== id) });
        // It grows upward from where it is, over the others.
        if (r && !d.at[k]) { const w = Math.min(r.w, W * 0.42); set({ at: { ...d.at, [k]: spotOf(inside(t, { x: r.x, y: r.y + r.h - heightOf(t, w), w }, W, H), W, H) } }); }
        set({ lines: [...l, id] });
      },
      nudge: (id, dx, dy, size) => { const { list, rects, W, H } = latest.current, t = list.find(t => t.id === id), r = rects.get(id); if (t && r && get().big !== id) keep(id, size ? resized(t, r, 'se', dx, dy, [], W, H, true) : moved(t, r, dx, dy, [], W, H, true)); },
      grab: (id, e, grip) => {
        const { list, rects, W, H } = latest.current, t = list.find(t => t.id === id), r = rects.get(id), w = (e.target as Element).closest<HTMLElement>('.win')!, rest = others(id);
        if (!t || !r) return;
        // Written past React: a picture or a frame in it is only moved, never made again.
        const put = (q: Rect) => { Object.assign(w.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px` }); }, end = () => { box.current?.classList.remove('held'); };
        let last: Rect | null = null;
        gesture(e, {
          move: (ev, dx, dy) => { if (!last) box.current?.classList.add('held'); put(last = grip ? resized(t, r, grip, dx, dy, rest, W, H, ev.altKey) : moved(t, r, dx, dy, rest, W, H, ev.altKey)); },
          up: () => { end(); if (last) keep(id, last); }, cancel: () => { end(); if (last) put(r); },
        });
      },
    };
  }, [api, area]);
  // New, or chosen somewhere else, such as in a list of problems: it must be there to see, before the others and not behind a large one.
  useEffect(() => { if (sel === null) return; if (small.some(t => t.id === sel)) does.small(sel, false); if (desk.big !== undefined && desk.big !== sel) does.big(desk.big); does.raise(sel); }, [sel]);
  const [sensing, setSensing] = useState(false);
  const [ways, setWays] = useState(false), WAYS: [SendBy, string, string][] = [['ndi', 'NDI', 'to this network'], ['spout', 'Spout', 'on this PC']];
  const open = list.filter(t => rects.has(t.id)).map(t => t.id).sort();
  return <div className="outs"><div className="does">{!hasTable(project) && <Act title="A touch table, one in a room" onClick={() => add(api, 'table', side)}>+ Table</Act>}<Act onClick={() => add(api, 'screen', side)}>+ Screen</Act><Act onClick={() => add(api, 'strip', side)}>+ Strip</Act><Act title="A lamp that DMX drives, from a plain one to a moving head" onClick={() => add(api, 'light', side)}>+ Light</Act><Act title="A picture for another program" onClick={() => setWays(true)}>+ Sender</Act><Bt title="Side by side, as large as possible" onClick={() => api.view.set({ desk: { ...api.view.get().desk, [area]: { ...DESK, lines: desk.lines } } })}>Arrange</Bt><span className="tray" onWheel={e => { e.currentTarget.scrollLeft += e.deltaY; }}>{small.map(t => { const { name } = project.room.outputs[t.id]!; return <button key={t.id} className="bt" data-small={t.id} title={`Open ${name} again`} onClick={() => does.small(t.id, false)}>{name}</button>; })}</span>{side?.sensor && !side.still && <Bt on={sensing} title="The LiDAR of the floor: connect it, watch it, lay it in the picture" onClick={() => setSensing(!sensing)}>Sensor</Bt>}{!side?.still && <DevicesButton project={project} signs={signs} />}{side?.sound && !side.still && <SoundButton side={side.sound} />}{side && !side.still ? <Send project={project} side={side} /> : <span className="mute">Preview</span>}</div>
    <div ref={box} className={`desk ${area === 'dock' ? 'in-dock' : ''}`}>{!list.length && <p className="none">Add a screen, a strip or a light</p>}
      {ways && <Menu label="Send by" at={{ x: 240, y: 4 }} onClose={() => setWays(false)}>{WAYS.map(([by, name, where]) => <Item key={by} onClick={() => add(api, by, side)}>{name}<small>{side?.noSend?.[by] ?? where}</small></Item>)}</Menu>}
      {open.map(id => <Win key={id} id={id} o={project.room.outputs[id]!} project={project} signs={signs} rect={rects.get(id)!} z={order.indexOf(id) + 1} hidden={hidden.has(id)} line={desk.lines.includes(id) && !!readerOf(project, id)} big={desk.big === id} proposed={!!signs.proposed?.of(`o ${id}`)} bare={area === 'dock'} does={does} />)}</div>{sensing && side?.sensor && !side.still && <SensorPage project={project} side={side.sensor} onBack={() => setSensing(false)} />}</div>;
});
