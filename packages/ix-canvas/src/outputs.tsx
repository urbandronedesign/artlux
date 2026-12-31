// The outputs of the room: each one as a picture of what it shows, and the door to the real screens and strips.
// The project knows names and sizes; where a screen is on THIS PC, and whether anything is really sent, belongs to the app and comes in as `OutputsSide`.
import { memo, useContext, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { inputsOf, MOST_SENT, ndiNames, ndiSize, outputOrder, sentNames } from '@artlux/ix-contracts';
import type { Id, Layer, Output, Project } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import { Act, Ask, Bt, Num, Pick, Tick, Txt } from './fields.tsx';
import { FeedsContext } from './files.tsx';
import { useLive, write } from './live.ts';
import { same } from './merge.ts';
import { outputKind, own } from './model.ts';
import type { Signs } from './model.ts';
import { OutputsContext, paintLayers, urlOf } from './picture.ts';
import { Lamps, LightPanel } from './light.tsx';
import { hasPlace, hasTable, unseen, isAddress, isLamps, isShown, moved, newOutput, nodeFor, NOT_LIVE, noWay, orderFrom, ORDERS, placeBack, placeOn, removed, renamed, seenText, senders, stateOf, whyNot } from './room.ts';
import type { NewKind, OutputsSide, ScreenPlace, Seen, Sender, Strip } from './room.ts';
import { Problems } from './sign.tsx';
import { ObjectsList } from './objects.tsx';
import { TableDetails } from './puck.tsx';
import { Cut, ReadsPanel } from './strip.tsx';
import { inputNow, pictureText } from './values.ts';
import type { LiveFrame } from './values.ts';

export type Screen = Extract<Output, { kind: 'screen' }>;
/** What has a window or a display of its own. */
export type Shown = Extract<Output, { kind: 'screen' | 'table' }>;
export const sorted = (p: Project) => { const l = outputOrder(p.room.outputs), of = (k: Output['kind']) => l.filter(id => p.room.outputs[id]!.kind === k); return { big: [...of('table'), ...of('screen')], sent: of('sender'), strips: of('strip'), lights: of('light') }; };
const monitor = (side: OutputsSide, p: ScreenPlace) => (p.as === 'full' ? side.displays.find(d => d.id === p.display) : undefined);
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="row"><span className="k">{label}</span>{children}</div>;

/** `out`: for a window that shows its picture here all the same. There *closed* and *preview* say nothing. */
export function StateWord({ id, o, out }: { id: Id; o: Output; out?: boolean }) {
  const side = useContext(OutputsContext), s = stateOf(side, id, o), at = side && hasPlace(o) && s.word !== 'closed' ? monitor(side, placeOn(side, id))?.name : undefined;
  return s.word && !(out && (s.word === 'closed' || s.word === 'preview')) ? <span className={`state ${s.level ?? ''}`} title={s.text}><i />{s.word}{at !== undefined && ` · ${at}`}</span> : null;
}

// ── the picture ─────────────────────────────────────────────────────
/** The layers of a screen: of each picture that its objects read, back to front, or of its one picture. */
export const objectsOf = (room: NonNullable<LiveFrame['room']>, id: Id, o: Screen | Sender): Layer[][] => { if (o.kind === 'sender') return [own(room.screens, id) ?? []]; const of = o.pieces && own(room.pieces ?? {}, id); return o.pieces ? inputsOf(o.pieces.filter(x => !x.hidden)).map(k => (of && own(of, k)) ?? []) : [own(room.screens, id) ?? []]; };
function playsText(p: Project, f: LiveFrame | null, id: Id, o: Output): string {
  const node = senders(p, id).find(s => s.path === 'root')?.node, from = p.root.wires.find(w => w.to[0] === node)?.from;
  const now = (name: string) => (node === undefined ? undefined : inputNow(p, f, 'root', 0, node, { name, kind: 'picture', many: true })), one = (v: unknown) => (v && typeof v === 'object' && 'kind' in v ? pictureText(v as Layer['picture']) : '');
  // A picture on it covers its colour, so that is what is told.
  if (o.kind === 'light') return '';
  const read = f?.room?.sampled && own(f.room.sampled, id);
  if (read && seenText(read.layers) !== 'black') return seenText(read.layers);
  if (o.kind === 'strip') return from ? `from ${own(p.root.nodes, from[0])?.name ?? from[0]} › ${from[1]}` : '';
  if (o.kind === 'screen' || o.kind === 'sender') { const l = f?.room && objectsOf(f.room, id, o); return (l ? l.map(seenText) : (o.kind === 'screen' && o.pieces ? inputsOf(o.pieces.filter(x => !x.hidden)) : ['Picture']).map(k => one(now(k)))).filter((t, i, all) => t && t !== 'black' && all.indexOf(t) === i).join(' + ') || 'black'; }
  const pages = now('Puck UI'), n = Array.isArray(pages) ? pages.length : pages ? 1 : 0;
  return [one(now('3D Scene')), n ? `${n} puck UI` : ''].filter(Boolean).join(' + ') || 'black';
}
/** Something is in it that we cannot draw: its name is written in the picture. */
const isNamed = (side: OutputsSide | undefined, f: LiveFrame | null, id: Id, o: Output) => o.kind === 'table' || ((o.kind === 'screen' || o.kind === 'sender') && (!f?.room || objectsOf(f.room, id, o).flat().some(l => l.opacity > 0 && l.picture.kind !== 'fill' && !urlOf(side, l))));
/** Painted past React, with each image of the piece. */
export const Picture = memo(function Picture({ id, o, project }: { id: Id; o: Output; project: Project }) {
  const side = useContext(OutputsContext), box = useRef<HTMLDivElement>(null), names = useRef<HTMLSpanElement>(null), row = useRef<HTMLCanvasElement>(null);
  useLive(f => {
    if (o.kind === 'strip') {
      const e = row.current, c = e?.getContext('2d'), v = f?.room && own(f.room.strips, id), n = Math.min(4096, Math.max(1, Math.floor(o.count)));
      if (!e || !c) return;
      if (e.width !== n) e.width = n;
      // The bytes are in the order of the lamps: here back to red, green, blue.
      const img = c.createImageData(n, 1), r = o.order.indexOf('r'), g = o.order.indexOf('g'), b = o.order.indexOf('b');
      for (let i = 0; i < n; i++) { img.data[i * 4] = v?.[i * 3 + r] ?? 0; img.data[i * 4 + 1] = v?.[i * 3 + g] ?? 0; img.data[i * 4 + 2] = v?.[i * 3 + b] ?? 0; img.data[i * 4 + 3] = 255; }
      c.putImageData(img, 0, 0);
      return;
    }
    const e = box.current, layers = f?.room && (o.kind === 'screen' || o.kind === 'sender') ? objectsOf(f.room, id, o).flat() : [];
    if (!e) return;
    paintLayers(e, layers, side);
    write(names.current, isNamed(side, f, id, o) ? playsText(project, f, id, o) : '');
  }, 'fast');
  if (o.kind === 'light') return <Lamps id={id} o={o} />;
  if (o.kind === 'strip') return <div className="lit" title="A preview of its lights"><canvas ref={row} className="lights" width={1} height={1} aria-hidden /><Cut id={id} /></div>;
  const ratio = o.kind === 'table' ? o.widthMm / o.heightMm : o.width / o.height;
  return <div className={`scr ${o.kind === 'sender' ? 'screen' : o.kind}`} style={{ aspectRatio: ratio, '--w': ratio } as CSSProperties}><div ref={box} className="layers" /><span ref={names} className="says" /></div>;
});

// ── where a screen is ───────────────────────────────────────────────
function Identify({ id, o }: { id: Id; o: Output }) {
  const api = useApi(), side = useContext(OutputsContext);
  if (!side || side.still) return null;
  const go = () => { const why = whyNot(side, id, o); if (why === null) side.identify(id); else api.say(why); };
  return <Bt title="It shows which one it is" onClick={go}>Identify</Bt>;
}
const Mode = ({ full }: { full?: boolean }) => <svg viewBox="0 0 26 18" aria-hidden><path d="M1.5 1.5h23v12h-23zM9 16.5h8" /><path className="in" d={full ? 'M3.5 3.5h19v8h-19z' : 'M11 6h9v5.5h-9z'} /></svg>;
/** What can be done with the real window of a screen or of the table. One monitor shows one of them, and what covers this app is asked first (`asks`). */
export function useWhere(id: Id, o: Shown, project: Project) {
  const api = useApi(), side = useContext(OutputsContext), [asks, ask] = useState<ScreenPlace | null>(null);
  if (!side || side.still) return null;
  const p = placeOn(side, id), free = side.displays.filter(d => !d.table), there = monitor(side, p), others = Object.keys(project.room.outputs).filter(x => x !== id && hasPlace(project.room.outputs[x]));
  const holds = (x: Id, display: string) => { const q = placeOn(side, x); return q.as === 'full' && q.open && q.display === display; };
  const put = (next: ScreenPlace) => {
    const says: string[] = [], d = monitor(side, next);
    ask(null);
    // One monitor shows one output: the other would be hidden behind it, and nobody would know why.
    if (next.open && next.as === 'full') for (const x of others) if (holds(x, next.display)) { side.place(x, { open: false, as: 'full', display: next.display }); says.push(`${project.room.outputs[x]!.name} is closed: a display shows one output.`); }
    side.place(id, next);
    if (next.open && d && !d.app && !side.live) says.push(`${NOT_LIVE}.`);
    if (says.length) api.say(says.join(' '));
  };
  const go = (next: ScreenPlace) => {
    const d = monitor(side, next);
    if (next.open && d?.app && !holds(id, d.id)) return ask(next);
    put(next);
  };
  const toFull = () => {
    if (p.as === 'full') return;
    const d = free.find(d => !d.app && !others.some(x => holds(x, d.id))) ?? free.find(d => !d.app) ?? free[0];
    if (d) go({ open: p.open, as: 'full', display: d.id }); else api.say('There is no display for it');
  };
  const size = (by: number) => o.kind === 'screen' && side.place(id, { ...(p.as === 'window' && p), as: 'window', open: true, width: Math.round(o.width * by), height: Math.round(o.height * by) });
  const window = () => { ask(null); go({ ...(p.as === 'window' ? p : { as: 'window' }), open: true }); };
  return { side, p, there, free, asks, ask, put, go, toFull, size, window };
}
/** The table on a display of another shape: never pressed into it, because a millimetre must stay one. */
function Fits({ id, o, there }: { id: Id; o: Extract<Output, { kind: 'table' }>; there: { width: number; height: number } }) {
  const api = useApi(), by = there.width / there.height / (o.widthMm / o.heightMm), high = Math.round(o.widthMm * there.height / there.width);
  if (Math.abs(by - 1) < 0.01) return null;
  return <><p className="mute">This display has another shape: black {by > 1 ? 'at the left and right' : 'above and below'}. A puck UI has its true size when the picture is {o.widthMm} × {o.heightMm} mm.</p>
    <p className="buttons"><Act title="Only if the glass of the table is so large" onClick={() => api.send([{ do: 'setOutput', id, output: { ...o, heightMm: high } }])}>Make it {o.widthMm} × {high} mm</Act></p></>;
}
/** In the inspector: the real window of a screen or of the table, its display or its size. */
function Where({ id, o, project }: { id: Id; o: Shown; project: Project }) {
  const x = useWhere(id, o, project);
  if (!x) return null;
  const api = useApi(), { side, p, there, free, asks, ask, put, go, toFull, size } = x;
  return <div className="where"><div className="modes"><button className="mode" aria-pressed={p.as === 'window'} title="A window at the desk" onClick={() => { ask(null); if (p.as !== 'window') go({ open: p.open, as: 'window' }); }}><Mode />Window</button><button className="mode" aria-pressed={p.as === 'full'} title={there ? `Full screen on ${there.name}` : 'Full screen on a display'} onClick={toFull}><Mode full />Full screen</button><span className="sp" /><Bt onClick={() => go({ ...p, open: !p.open })}>{p.open ? 'Close' : 'Open'}</Bt></div>
    {asks && <Ask className="over-app" label="Over this app" yes="Cover it" onYes={() => put(asks)} onNo={() => ask(null)}><p>It covers this app. Escape brings it back.</p></Ask>}
    {p.as === 'full' && <Row label="Display"><Pick label="Display" value={p.display} onPick={d => go({ open: p.open, as: 'full', display: d })} options={[...(there && !there.table ? [] : [[p.display, 'not there'] as [string, string]]), ...free.map((d): [string, string] => [d.id, `${d.name}${d.app ? ' (this app)' : ''}`])]} /></Row>}
    {p.open && <div className="buttons tools">{p.as === 'window' && <>{p.width !== undefined && p.height !== undefined && <span className="now" title="The size of its window now">{Math.round(p.width)} × {Math.round(p.height)}</span>}{o.kind === 'screen' && <><Bt title={`${o.width} × ${o.height}`} onClick={() => size(1)}>Real size</Bt><Bt onClick={() => size(0.5)}>Half</Bt></>}{side.front && <Bt title="Before the other windows" onClick={() => side.front!(id)}>To front</Bt>}</>}<Identify id={id} o={o} /></div>}
    {o.kind === 'table' && there && <Fits id={id} o={o} there={there} />}
    {o.kind === 'table' && p.open && <p className="mute">A hand on the real table lifts the simulated pucks.</p>}
    {o.kind === 'screen' && there && (there.width !== o.width || there.height !== o.height) && <p className="buttons"><Act title="Otherwise it is made larger or smaller, never stretched" onClick={() => api.send([{ do: 'setOutput', id, output: { ...o, width: there.width, height: there.height } }])}>Make it {there.width} × {there.height}</Act></p>}
  </div>;
}

/** What went wrong in the room, such as a film that the engine cannot open: said once, wherever the author is. */
export function useTroubles(project: Project, side: OutputsSide | undefined, say: (text: string) => void): void {
  const told = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(Object.entries(side?.states ?? {}).flatMap(([id, s]) => (s.state === 'problem' && s.text && own(project.room.outputs, id) ? [s.text] : []))), fresh = [...now].filter(t => !told.current.has(t));
    told.current = now;
    if (fresh.length) say(fresh.join(' '));
  }, [project, side]);
}
/** A removed output that comes back exactly as it was, by an undo, comes back to its place too. The app has forgotten it: another one with that id must not open there. */
export function usePlacesBack(project: Project, side: OutputsSide | undefined): void {
  const last = useRef({ outputs: project.room.outputs, places: side?.places ?? {} }), gone = useRef(new Map<Id, { o: Output; place: ScreenPlace }>());
  useEffect(() => {
    const now = project.room.outputs, was = last.current;
    if (now !== was.outputs) {
      for (const [id, o] of Object.entries(was.outputs)) { const place = own(was.places, id); if (!own(now, id) && place) gone.current.set(id, { o, place }); }
      for (const [id, o] of Object.entries(now)) { const g = own(was.outputs, id) ? undefined : gone.current.get(id); if (!g) continue; gone.current.delete(id); if (side && !own(side.places, id) && same(g.o, o)) side.place(id, placeBack(side, g.place)); }
    }
    last.current = { outputs: now, places: side?.places ?? {} };
  }, [project, side]);
}

// ── the page, and the same in the dock ──────────────────────────────
export function showOutput(api: CanvasApi, id: Id): void { const v = api.view.get(); if (!(v.dock && v.docked === 'outputs') && v.panes[v.active]?.at !== 'outputs') api.go({ at: 'outputs' }); api.select({ is: 'output', id }); }
/** To the page where the picture is cut into slices, and where each is bent. */
export function openMapping(api: CanvasApi, id: Id): void { const v = api.view.get(); api.view.set({ mapped: id }); if (!(v.dock && v.docked === 'mapping') && !v.panes.some(p => p.at === 'mapping')) { const i = v.panes.findIndex(p => p.at === 'outputs'); api.go({ at: 'mapping' }, i < 0 ? undefined : i); } api.select({ is: 'output', id }); }
export const MAPPING = 'Slices and mapping';
/** The screen that this node sends to, when it can be mapped here. */
export const mappedBy = (p: Project, side: OutputsSide | undefined, node: { use: string; set?: Record<string, unknown> }): Id | null => { const id = node.set?.Output; return side?.map && typeof id === 'string' && outputKind(node.use) === 'screen' && own(p.room.outputs, id)?.kind === 'screen' ? id : null; };
/** In the inspector: the way there, and what one finds. */
function ToMapping({ id, o }: { id: Id; o: Screen }) {
  const api = useApi(), side = useContext(OutputsContext), there = useStore(api.view, v => (v.dock !== null && v.docked === 'mapping') || v.panes.some(p => p.at === 'mapping')), n = o.pieces?.length ?? 0;
  return !side?.map || there ? null : <div className="buttons to-map"><Bt title="Cut the picture into slices, and bend each one" onClick={() => openMapping(api, id)}>{MAPPING}</Bt>{n > 0 && <span className="mute">{n === 1 ? '1 part' : `${n} parts`}</span>}</div>;
}
export function choose(api: CanvasApi, id: Id): void { api.select({ is: 'output', id }); api.view.set({ inspector: true }); }
export function add(api: CanvasApi, kind: NewKind, side: OutputsSide | undefined): void {
  const n = newOutput(api.project, kind, api.pins, api.lib, side?.places);
  if (!api.send(n.edits)) return;
  choose(api, n.id);
  api.say(`${n.output.name} is on the canvas too, not wired yet`);
}
/** What the question before a removal says. */
export function Uses({ project, id }: { project: Project; id: Id }) {
  const by = senders(project, id), pages = unseen(project, id);
  return <><p>{by.map(s => s.name).join(', ')} on the canvas {by.length > 1 ? 'use' : 'uses'} it.</p>{pages.length > 0 && <p>The puck pages of {pages.join(', ')} are no longer seen.</p>}</>;
}
/** On is asked, off is not. */
export function Send({ project, side }: { project: Project; side: OutputsSide }) {
  const [asks, ask] = useState(false), ready = { ...side, live: true, dark: false }, not = Object.entries(project.room.outputs).flatMap(([id, o]): [Id, string, string][] => { const why = hasPlace(o) && !placeOn(side, id).open ? null : whyNot(ready, id, o); return why === null ? [] : [[id, o.name, why]]; }), to = Object.entries(project.room.outputs).flatMap(([id, o]): [Id, string, string][] => (isLamps(o) ? (noWay(side, o) === null ? [[id, o.name, o.protocol === 'enttec' ? own(side.ports ?? {}, o.host) ?? '' : o.host]] : []) : o.kind === 'sender' ? (o.by === 'spout' && !side.noSend?.spout ? [[id, o.name, 'other programs on this PC']] : []) : !isShown(side, id) && isShown(ready, id) ? [[id, o.name, monitor(side, placeOn(side, id))!.name]] : []));
  const net = Object.entries(project.room.outputs).filter(([id, o]) => (o.kind === 'sender' ? o.by === 'ndi' && !side.noSend?.ndi : o.kind === 'screen' && o.ndi && !side.noNdi && isShown(ready, id)));
  return <span className="send"><button className={`sw ${side.live ? 'on' : ''}`} role="switch" aria-checked={side.live} title="Full screen on other displays, and the lamps" onClick={() => (side.live ? side.setLive(false) : ask(!asks))}><i />Send to the room</button>
    <Bt on={side.dark} title={hasTable(project) ? 'Screens and lights are black, and all sound is silent. The table and the piece go on.' : 'Screens and lights are black, and all sound is silent. The piece goes on.'} onClick={() => side.setDark(!side.dark)}>Blackout</Bt>
    {asks && !side.live && <Ask className="ask" label="Send to the room" yes="Send" onYes={() => { ask(false); side.setLive(true); }} onNo={() => ask(false)}><p>{to.length ? 'These light up for real:' : net.length ? 'No lamp, and no other display.' : 'No lamp, and nothing that is open on another display.'}</p>
      {to.map(([id, name, where]) => <p key={id}><b>{name}</b> <span className="mute">{where}</span></p>)}
      {net.length > 0 && <><p>Everybody in this network can see these (NDI):</p>{net.map(([id, o]) => <p key={id}><b>{o.name}</b></p>)}</>}
      {not.length > 0 && <><p>These stay dark:</p>{not.map(([id, name, why]) => <p key={id}><b>{name}</b> <span className="mute">{why}</span></p>)}</>}</Ask>}</span>;
}
// ── one output: the same for its window and for its node on the canvas ─
const COLOURS: [Seen, string, string][] = [['r', 'Red', '#f00'], ['g', 'Green', '#0f0'], ['b', 'Blue', '#00f']];
/** Two questions instead of three letters nobody knows. */
function ColourTest({ id, o, side }: { id: Id; o: Strip; side: OutputsSide }) {
  const api = useApi(), [step, setStep] = useState<{ ask: 1 | 2; red?: Seen } | { say: string } | null>(null), asking = !!step && 'ask' in step, sent = useRef(o.order), latest = useRef(side), can = side.live && !side.dark;
  latest.current = side;
  // Whatever ends the test, also leaving the page, gives the strip back to the piece.
  useEffect(() => (asking ? () => latest.current.light(id, null) : undefined), [asking, id]);
  useEffect(() => { if (asking && (!can || o.order !== sent.current)) setStep(null); }, [asking, can, o.order]);
  const start = () => { if (!side.live) return api.say(NOT_LIVE); if (side.dark) return api.say('Blackout is on'); if (!isAddress(o.host)) return api.say('It needs an address first'); sent.current = o.order; setStep({ ask: 1 }); side.light(id, [1, 0, 0]); };
  const answer = (c: Seen | null) => {
    if (!step || !('ask' in step)) return;
    if (!c) return setStep({ say: 'Look at its power, its address and its channel.' });
    if (step.ask === 1) { setStep({ ask: 2, red: c }); side.light(id, [0, 1, 0]); return; }
    const order = orderFrom(sent.current, step.red!, c);
    if (!order) return setStep({ say: 'Twice the same colour. Try again.' });
    if (order === sent.current || api.send([{ do: 'setOutput', id, output: { ...o, order } }])) setStep({ say: 'The colours are right.' });
  };
  return <div className="test">{asking ? <><p>{(step as { ask: 1 | 2 }).ask === 1 ? 'What colour is the strip?' : 'And now?'}</p><p className="buttons">{COLOURS.map(([c, name, css]) => <Bt key={c} onClick={() => answer(c)}><span className="swatch" style={{ '--c': css } as CSSProperties}>{name}</span></Bt>)}<Bt onClick={() => answer(null)}>Nothing</Bt></p></>
    : <>{step && 'say' in step && <p>{step.say}</p>}<Bt title="The strip lights up, and you say what you see" onClick={start}>Test the colours</Bt></>}</div>;
}
/** The picture of a screen for everybody in the network: one tick, the name that they look for, and in one line why nothing goes out now. */
function SendNdi({ project, id, o, put }: { project: Project; id: Id; o: Screen; put: (o: Output) => void }) {
  const side = useContext(OutputsContext), feeds = useContext(FeedsContext), [lacks, setLacks] = useState<string | null>(null), on = !!o.ndi, can = !!side && !side.still && !side.noNdi;
  // Without the program of NDI the engine sends nothing and does not say so. The list of the senders does.
  useEffect(() => { setLacks(null); if (!on || !can || !feeds) return; let here = true; void feeds.senders('ndi').then(x => { if (here) setLacks(x.why); }, () => {}); return () => { here = false; }; }, [on, can, feeds]);
  if (!side || side.still || (side.noNdi && !on)) return null;
  const { ndi: _, ...rest } = o, size = ndiSize(o), why = side.noNdi ?? lacks ?? (!placeOn(side, id).open ? 'Open its window: NDI sends what is in it.' : !side.live ? `${NOT_LIVE}.` : null);
  return <div className="ndi"><Tick on={on} onPut={v => put(v ? { ...o, ndi: true } : rest)}>Send as NDI</Tick>{on && <p className="mute">{why ?? <>Everybody in this network can see it, as <b>{ndiNames(project.room.outputs)[id]}</b>, {size.width} × {size.height}.</>}</p>}</div>;
}
/** What others look for, and in one line why nothing goes out. */
function SentAs({ project, id, o }: { project: Project; id: Id; o: Sender }) {
  const side = useContext(OutputsContext), why = side && !side.still ? whyNot(side, id, o) : null, name = sentNames(project.room.outputs, o.by)[id]!;
  return <><p className="mute">{o.by === 'ndi' ? 'Everybody in this network can see it' : 'Every program on this PC can take it'}, as <b className="sent-as">{name}</b>.</p>{why !== null && <p className="mute">{why}.</p>}</>;
}
/** `onNode`: shown for its node, which already has the name, and whose removal is its own. */
export function OutputPanel({ project, id, signs, onNode }: { project: Project; id: Id; signs: Signs; onNode?: true }) {
  const api = useApi(), side = useContext(OutputsContext), o = project.room.outputs[id]!, by = senders(project, id), [asks, ask] = useState(false), state = stateOf(side, id, o), trouble = side && own(side.states, id)?.state !== 'sending' && own(side.states, id) ? state.text : undefined;
  const put = (output: Output, merge?: string) => api.send([{ do: 'setOutput', id, output }], merge), whole = (v: number, most: number) => Math.min(most, Math.max(1, Math.round(v)));
  const remove = () => { if (api.send(removed(project, id))) api.select(null); };
  return <>
    {onNode ? <><h4>In the room</h4><div className="pic"><Picture id={id} o={o} project={project} /></div><div className="foot"><StateWord id={id} o={o} /></div>{hasPlace(o) ? <Where id={id} o={o} project={project} /> : side && !side.still && <p className="buttons"><Identify id={id} o={o} /></p>}</>
      : <label className="title">{{ table: 'Table', screen: 'Screen', strip: 'Strip', light: 'Light', sender: o.kind === 'sender' && o.by === 'spout' ? 'Spout sender' : 'NDI sender' }[o.kind]}<Txt label="Name" value={o.name} onDone={name => name && api.send(renamed(project, id, name))} /></label>}
    {!onNode && (hasPlace(o) ? <Where id={id} o={o} project={project} /> : side && !side.still && <p className="buttons"><Identify id={id} o={o} /></p>)}
    {o.kind === 'screen' && <ToMapping id={id} o={o} />}
    {trouble !== undefined && <p className={`problem ${state.level ?? ''}`}>{trouble}</p>}
    <Problems sign={signs.of(`o ${id}`)} />
    {o.kind === 'screen' && <Row label="Size"><span className="size"><Num whole label="Width" value={o.width} min={1} onChange={(v, g) => put({ ...o, width: whole(v, 8192) }, g)} />×<Num whole label="Height" value={o.height} min={1} onChange={(v, g) => put({ ...o, height: whole(v, 8192) }, g)} /></span></Row>}
    {o.kind === 'sender' && <><Row label="Size"><span className="size"><Num whole label="Width" value={o.width} min={16} onChange={(v, g) => put({ ...o, width: Math.max(16, whole(v, MOST_SENT)) }, g)} />×<Num whole label="Height" value={o.height} min={16} onChange={(v, g) => put({ ...o, height: Math.max(16, whole(v, MOST_SENT)) }, g)} /></span></Row><SentAs project={project} id={id} o={o} /></>}
    {o.kind === 'screen' && <SendNdi project={project} id={id} o={o} put={put} />}
    {o.kind === 'table' && <TableDetails />}
    {o.kind === 'table' && <Row label="Size, mm"><span className="size"><Num whole label="Width" value={o.widthMm} min={1} onChange={(v, g) => put({ ...o, widthMm: whole(v, 99999) }, g)} />×<Num whole label="Height" value={o.heightMm} min={1} onChange={(v, g) => put({ ...o, heightMm: whole(v, 99999) }, g)} /></span></Row>}
    {o.kind === 'table' && !onNode && <ObjectsList project={project} />}
    {o.kind === 'light' && <LightPanel key={id} project={project} id={id} o={o} put={put} />}
    {o.kind === 'strip' && <><ReadsPanel project={project} id={id} /><Row label="Pixels"><Num whole label="Pixels" value={o.count} min={1} onChange={(v, g) => put({ ...o, count: whole(v, 100000) }, g)} /></Row>
      <Row label="Address"><Txt label="Address" value={o.host} empty="192.168.1.40" onDone={host => put(moved(project, id, { ...o, host }))} /></Row>{!isAddress(o.host) && <p className="mute">The box of the strip: four numbers.</p>}
      {side && !side.still && !api.readOnly && <ColourTest key={id} id={id} o={o} side={side} />}
      <details><summary>More</summary>
        <Row label="Universe"><Num whole label="Universe" value={o.universe} min={0} onChange={(v, g) => put({ ...o, universe: Math.max(0, Math.round(v)) }, g)} /></Row><Row label="Channel"><Num whole label="Channel" value={o.channel} min={1} onChange={(v, g) => put({ ...o, channel: whole(v, 512) }, g)} /></Row>
        <Row label="Protocol"><Pick label="Protocol" value={o.protocol} options={[['artnet', 'Art-Net'], ['sacn', 'sACN']]} onPick={v => put(moved(project, id, { ...o, protocol: v as Strip['protocol'] }))} /></Row>
        <Row label="Colours"><Pick label="Order of the colours" value={o.order} options={ORDERS.map(o => [o, o.toUpperCase()])} onPick={v => put({ ...o, order: v as Strip['order'] })} /></Row></details></>}
    {!onNode && <><Row label="Canvas">{by.length ? by.map(s => <button key={s.path + s.node} className="chip" title="Show it on the canvas" onClick={() => api.show(s.path, s.node)}>{s.name}</button>) : <Act onClick={() => api.send([nodeFor(project, id, o, api.pins, api.lib)])}>Put it there</Act>}{by.length > 0 && !by.some(s => s.wired) && <span className="mute">not wired</span>}</Row>
      {!api.readOnly && (asks && by.length ? <Ask className="over-app" label="Remove" yes="Remove both" onYes={remove} no="Keep" onNo={() => ask(false)}><Uses project={project} id={id} /></Ask> : <p className="buttons"><Bt onClick={() => (by.length ? ask(true) : remove())}>Remove</Bt></p>)}</>}
  </>;
}
