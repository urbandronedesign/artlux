// The devices of the room: boards and programs that speak with the piece. A list behind the button *Devices* on the page Outputs, and the same panel for a node that names one.
// The project knows names, ports and addresses. Whether the network may reach a port of THIS PC is a word of the person at it, and is kept by the app (`TalkSide.allow`).
import { useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { badDevice, DEVICE_KINDS, freePort, isHere, socketHost, TALKS } from '@artlux/ix-contracts';
import type { DeviceKind, Edit, GraphNode, Id, Project, RoomDevice, TalkValue } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { useApi } from './api.ts';
import type { CanvasApi } from './api.ts';
import { Act, Ask, Bt, Look, Pick, Tick, Txt } from './fields.tsx';
import { freshId, freshName, nodeName, own } from './model.ts';
import type { Signs } from './model.ts';
import { OutputsContext } from './picture.ts';
import { NOT_LIVE } from './room.ts';
import type { DeviceState, TalkSide } from './room.ts';
import { Problems, SignMark } from './sign.tsx';

const Row = ({ label, title, children }: { label: string; title?: string; children: ReactNode }) => <div className="row"><span className="k" title={title ?? label}>{label}</span>{children}</div>;
const START: Record<DeviceKind, string> = { websocket: 'Board', osc: 'OSC' }, PORT: Record<DeviceKind, number> = { websocket: 8090, osc: 9000 };
/** `hears`: an OSC device that is wanted only to send to gets no port on this PC. */
export function newDevice(p: Project, kind: DeviceKind, hears = true): { id: Id; device: RoomDevice; edit: Edit } {
  const all = p.room.devices ?? {}, id = freshId(all, kind === 'osc' ? 'osc' : 'board'), name = freshName(Object.values(all).map(d => d.name), START[kind]), port = freePort(all, PORT[kind], kind);
  const device: RoomDevice = kind === 'osc' ? { kind, name, ...(hears && { listen: port }) } : { kind, name, way: 'in', port };
  return { id, device, edit: { do: 'setDevice', id, device } };
}
export const devicesOf = (p: Project, kind?: DeviceKind): [Id, RoomDevice][] => Object.entries(p.room.devices ?? {}).filter(([, d]) => !kind || d.kind === kind).sort(([a, x], [b, y]) => x.name.localeCompare(y.name) || (a < b ? -1 : 1));
export const deviceUsers = (p: Project, id: Id) => graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([node, n]) => (Object.hasOwn(TALKS, n.use) && n.set?.Device === id ? [{ path, node, name: nodeName(p, n, node) }] : [])));
/** What one writes in the field *Try*: 12.3, on, [1, 2], or words. */
export function tryValue(s: string): TalkValue {
  const t = s.trim(); if (/^(true|on)$/i.test(t)) return true; if (/^(false|off)$/i.test(t)) return false; if (t !== '' && Number.isFinite(Number(t))) return Number(t);
  if (t.startsWith('[')) try { const v: unknown = JSON.parse(t); if (Array.isArray(v) && v.length <= 100 && v.every(x => ['number', 'string', 'boolean'].includes(typeof x))) return v as TalkValue; } catch { /* Then it is a text. */ }
  return s;
}
export const agoText = (ms: number): string => (ms < 950 ? `${(Math.max(0, ms) / 1000).toFixed(1)} s ago` : ms < 59_500 ? `${Math.round(ms / 1000)} s ago` : ms < 3_570_000 ? `${Math.round(ms / 60_000)} min ago` : 'long ago');
const WORD: Record<DeviceState['is'], [string, string]> = { off: ['no address yet', ''], waits: ['nobody yet', ''], there: ['there', 'on'], asks: ['not allowed yet', 'warning'], wrong: ['trouble', 'error'] };

/** How the devices are now, drawn again when something is new, and the seconds while one looks. */
function useTalk(side: TalkSide | undefined): Readonly<Record<Id, DeviceState>> {
  const [, again] = useState(0);
  useEffect(() => { if (!side) return; const f = () => again(n => n + 1), off = side.on(f), t = setInterval(f, 500); return () => { off(); clearInterval(t); }; }, [side]);
  return side?.now() ?? {};
}
const Word = ({ now }: { now: DeviceState | undefined }) => { if (!now) return null; const [word, level] = WORD[now.is]; return <span className={`state ${level}`} title={now.why ?? undefined}><i />{now.links > 1 ? `${now.links} are there` : word}</span>; };

/** A port, or nothing when that is allowed. Not a number to drag: 8091 is no more than 8090. */
function Port({ label, value, least, empty, onDone }: { label: string; value: number | undefined; least: number; empty?: string; onDone: (n: number | undefined) => void }) {
  const api = useApi();
  return <Txt className="port" label={label} value={value === undefined ? '' : String(value)} {...(empty !== undefined && { empty })} onDone={t => { const n = Number(t); if (t === '' && empty !== undefined) onDone(undefined); else if (Number.isInteger(n) && n >= least && n <= 65535) onDone(n); else api.say(`A port is a whole number from ${least} to 65535`); }} />;
}
/** Reached from outside: the one thing here that is never saved in the project. */
function Network({ id, d, now, side }: { id: Id; d: RoomDevice; now: DeviceState; side: TalkSide }) {
  const [asks, ask] = useState(false), out = d.kind === 'websocket' && d.way === 'out', put = (on: boolean) => side.allow(id, on);
  if (out ? !d.url || isHere(socketHost(d.url) ?? '') : d.kind === 'osc' && d.listen === undefined) return null;
  return <><div className="row net"><Tick on={now.allowed} onPut={on => (on ? ask(true) : put(false))}>{out ? 'Connect to it' : 'Open to the network'}</Tick>{!now.allowed && !out && <span className="mute">only this computer</span>}</div>
    {asks && <Ask className="over-app" label={out ? 'Connect to it' : 'Open to the network'} yes={out ? 'Connect' : 'Open'} onYes={() => { ask(false); put(true); }} onNo={() => ask(false)}><p>{out ? `This PC connects to ${socketHost(d.url)}. Do you know this device?` : `Every device in this network can then send to port ${d.kind === 'osc' ? d.listen : (d as { port: number }).port} of this PC. Only in a network that you trust.`}</p></Ask>}</>;
}
/** The same question for the other half of an OSC device. */
function SendTo({ id, d, on, side }: { id: Id; d: Extract<RoomDevice, { kind: 'osc' }>; on: boolean; side: TalkSide }) {
  const [asks, ask] = useState(false);
  return <><div className="row net"><Tick on={on} onPut={yes => (yes ? ask(true) : side.allow(id, false, true))}>Send to it</Tick>{!on && <span className="mute">nothing is sent yet</span>}</div>
    {asks && <Ask className="over-app" label="Send to it" yes="Allow" onYes={() => { ask(false); side.allow(id, true, true); }} onNo={() => ask(false)}><p>{`This PC sends to ${d.host}, port ${d.port}. Do you know this device?`}</p></Ask>}</>;
}
function Try({ id, d, side, live, why }: { id: Id; d: RoomDevice; side: TalkSide; live: boolean; why: string }) {
  const [name, setName] = useState(d.kind === 'osc' ? '/value' : 'led'), [value, setValue] = useState('1'), send = () => side.send(id, name.trim(), tryValue(value));
  return <form className="row try" onSubmit={e => { e.preventDefault(); if (live) send(); }}><span className="k" title="Sends one message now">Try</span><input value={name} maxLength={200} aria-label={d.kind === 'osc' ? 'Address' : 'Name'} spellCheck={false} onChange={e => setName(e.currentTarget.value)} /><input className="val" value={value} maxLength={1000} aria-label="Value" spellCheck={false} onChange={e => setValue(e.currentTarget.value)} /><Bt off={!live} title={live ? 'Send this now' : why} onClick={send}>Send</Bt></form>;
}
/** `onNode`: below the settings of its node. */
export function DevicePanel({ project, id, signs, onNode, onGone }: { project: Project; id: Id; signs: Signs; onNode?: true; onGone?: () => void }) {
  const api = useApi(), outputs = useContext(OutputsContext), look = useContext(Look), side = outputs?.still ? undefined : outputs?.talk, now = own(useTalk(side), id), d = own(project.room.devices, id), [asks, ask] = useState(false);
  if (!d) return null;
  const put = (device: RoomDevice) => { const bad = badDevice(device); if (bad) api.say(bad); else api.send([{ do: 'setDevice', id, device }]); }, by = deviceUsers(project, id);
  const host = d.kind === 'osc' ? { ...d } : null, osc = (part: Partial<Extract<RoomDevice, { kind: 'osc' }>>) => { const { host: h, port, listen, ...rest } = { ...host!, ...part }; put({ ...rest, ...(h && { host: h }), ...(port !== undefined && { port }), ...(listen !== undefined && { listen }) }); };
  const remove = () => { if (api.send([{ do: 'removeDevice', id }])) onGone?.(); };
  return <div className="device">{onNode && <h4>Device</h4>}
    <Row label="Name"><Txt label="Name of the device" value={d.name} onDone={name => name && put({ ...d, name })} /></Row>
    <Problems sign={signs.of(`d ${id}`)} />
    {d.kind === 'websocket' ? <>
      <Row label="Way" title="Who opens the connection. A small board mostly connects to this PC"><Pick label="Way" value={d.way} options={[['in', 'It connects to us'], ['out', 'We connect to it']]} onPick={way => put(way === 'in' ? { kind: 'websocket', name: d.name, way, port: freePort(project.room.devices, PORT.websocket) } : { kind: 'websocket', name: d.name, way: 'out', url: '' })} /></Row>
      {d.way === 'in' ? <Row label="Port" title="The port of this PC"><Port label="Port of this PC" value={d.port} least={1024} onDone={port => port !== undefined && put({ ...d, port })} /></Row> : <Row label="Address"><Txt label="Address" value={d.url} empty="ws://sensor.local:81" onDone={url => put({ ...d, url })} /></Row>}</>
      : <><Row label="Hear on port" title="It sends to this port of our PC"><Port label="Port of this PC" value={d.listen} least={1024} empty="none" onDone={listen => osc({ listen })} /></Row>
        <Row label="Send to"><Txt label="Address" value={d.host ?? ''} empty="127.0.0.1" onDone={h => osc({ host: h })} /><Port label="Port to send to" value={d.port} least={1} empty="port" onDone={port => osc({ port })} /></Row></>}
    {side && now && <>
      <Network key={`${d.kind}${'port' in d ? d.port : ''}`} id={id} d={d} now={now} side={side} />
      {d.kind === 'osc' && now.sends !== null && <SendTo key={`${d.host}:${d.port}`} id={id} d={d} on={now.sends} side={side} />}
      <div className="row"><span className="k">Now</span><Word now={now} />{now.heard && now.heard.perSecond > 1 && <span className="mute rate">{Math.round(now.heard.perSecond)} per second</span>}</div>
      {now.is === 'wrong' && now.why !== null && <p className="problem error" role="status">{now.why}</p>}
      {now.at.length > 0 && <Row label={d.kind === 'osc' ? 'It sends to' : 'It connects to'} title="Write this in the program of the device"><code>{now.at[0]}</code></Row>}
      {now.at.length > 1 && <details><summary>This PC has other addresses too</summary>{now.at.slice(1).map(a => <p key={a}><code>{a}</code></p>)}</details>}
      {now.heard && <Row label="Heard" title={now.heard.text}><code className="last">{now.heard.text}</code><span className="mute">{agoText(now.heard.ago)}</span></Row>}
      {now.said && <Row label="Sent" title={now.said.text}><code className="last">{now.said.text}</code><span className="mute">{agoText(now.said.ago)}</span></Row>}
      {!look && (d.kind === 'websocket' || !!d.host && d.port !== undefined) && <Try id={id} d={d} side={side} live={!!outputs?.live && now.sends !== false} why={now.sends === false ? 'Allow it first: Send to it' : NOT_LIVE} />}</>}
    {!onNode && <><Row label="Canvas">{by.length ? by.slice(0, 6).map(s => <button key={s.path + s.node} className="chip" title="Show it on the canvas" onClick={() => api.show(s.path, s.node)}>{s.name}</button>) : <span className="mute">not used yet</span>}</Row>
      {!look && !by.length && (asks ? <Ask className="over-app" label="Remove" yes="Remove" onYes={remove} no="Keep" onNo={() => ask(false)}><p>{d.name} goes out of the room.</p></Ask> : <p className="buttons"><Bt onClick={() => ask(true)}>Remove</Bt></p>)}</>}
  </div>;
}

// ── the list ────────────────────────────────────────────────────────
let wanted: Id | null = null; const doors = new Set<() => void>();
/** From a list of problems: the page Outputs, with this device open. */
export function showDevice(api: CanvasApi, id: Id): void { const v = api.view.get(); wanted = id; if (!(v.dock && v.docked === 'outputs') && v.panes[v.active]?.at !== 'outputs') api.go({ at: 'outputs' }); for (const f of [...doors]) f(); }
export function DevicesButton({ project, signs }: { project: Project; signs: Signs }) {
  const api = useApi(), side = useContext(OutputsContext)?.talk, now = useTalk(side), box = useRef<HTMLSpanElement>(null), [open, setOpen] = useState(false), [at, setAt] = useState<Id | null>(null), all = devicesOf(project), bad = all.some(([id]) => ['wrong', 'asks'].includes(own(now, id)?.is ?? '') || signs.of(`d ${id}`));
  useEffect(() => { const f = () => { if (wanted === null) return; setAt(wanted); wanted = null; setOpen(true); }; f(); doors.add(f); return () => { doors.delete(f); }; }, []);
  useEffect(() => { if (!open) return; const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true); }, [open]);
  const add = (kind: DeviceKind) => { const n = newDevice(project, kind); if (api.send([n.edit])) setAt(n.id); };
  return <span ref={box} className="devices" onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); } }}>
    <button type="button" className={`bt ${open ? 'on' : ''} ${bad ? 'bad' : ''}`} aria-expanded={open} title="Boards and programs that send values to the piece, or get them" onClick={() => setOpen(!open)}>Devices{bad && ' !'}</button>
    {open && <div className="ask" role="group" aria-label="Devices">
      {!all.length && <p className="mute">A board with a sensor, or another program, that sends values to the piece or gets them.</p>}
      {all.map(([id, d]) => <section key={id} data-device={id}><button type="button" className="one" aria-expanded={at === id} onClick={() => setAt(at === id ? null : id)}><i aria-hidden>{at === id ? '▾' : '▸'}</i><b>{d.name}</b><SignMark sign={signs.of(`d ${id}`)} /><span className="mute">{DEVICE_KINDS[d.kind]}</span><span className="sp" />{own(now, id)?.heard ? <span className="mute">{agoText(now[id]!.heard!.ago)}</span> : null}<Word now={own(now, id)} /></button>
        {at === id && <DevicePanel project={project} id={id} signs={signs} onGone={() => setAt(null)} />}</section>)}
      <p className="buttons"><Act title="A small board such as an ESP32, or a program: names and values in JSON" onClick={() => add('websocket')}>+ WebSocket</Act><Act title="Another program, a console or a board: addresses and values by UDP" onClick={() => add('osc')}>+ OSC</Act></p></div>}</span>;
}

// ── the setting Device of a node ────────────────────────────────────
export const deviceNeed = (use: string) => (Object.hasOwn(TALKS, use) ? TALKS[use]! : undefined);
export const deviceOptions = (p: Project, use: string): [string, string][] => [['+', '+ new device…'], ...devicesOf(p, deviceNeed(use)!.kind).map(([id, d]): [string, string] => [id, d.name])];
/** `+`: a new one, and the node names it. */
export function chooseDevice(api: CanvasApi, p: Project, path: string, id: Id, node: GraphNode, to: string): void {
  const need = deviceNeed(node.use)!, n = to === '+' ? newDevice(p, need.kind, need.does === 'hears') : null;
  api.send([...(n ? [n.edit] : []), { do: 'setSetting', graph: path, id, name: 'Device', value: n?.id ?? to }]);
}
