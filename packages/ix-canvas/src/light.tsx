// A real light in the page Outputs: which lamp it is, how it is reached, a test, and a picture of what it does without any lamp.
import { memo, useContext, useEffect, useId, useRef, useState } from 'react';
import { dimLight, keptProfile, lightLooks, lightMode, lightPlan, lightRow, MAX_ROW, packLight, PLAIN_LIGHTS, plainProfile } from '@artlux/ix-contracts';
import type { Id, LightOut, LightProfile, Output, Project } from '@artlux/ix-contracts';
import { useApi } from './api.ts';
import { Act, Bt, Lines, Num, Pick, Txt } from './fields.tsx';
import { useLive, write } from './live.ts';
import { own } from './model.ts';
import { OutputsContext } from './picture.ts';
import { findLamps, isAddress, isLamps, moved, NOT_LIVE, noWay } from './room.ts';
import type { LampRow, OutputsSide } from './room.ts';

const Row = ({ label, title, children }: { label: string; title?: string; children: React.ReactNode }) => <div className="row" title={title}><span className="k">{label}</span>{children}</div>;
const nameOf = (p: { manufacturer: string; model: string }) => `${p.manufacturer} ${p.model}`;
/** A device that nobody described: so many channels. */
const BY_CHANNELS = /^plain\/\d+-channels$/;

// ── the picture ─────────────────────────────────────────────────────
const grid = (n: number): [number, number] => { const cols = n <= 4 ? n : Math.ceil(Math.sqrt(n * 2)); return [cols, Math.ceil(n / cols)]; };
export const lampsWide = (o: LightOut): number => { const [cols, rows] = grid(lightRow(o).count); return Math.max(1.3, cols / rows); };
/** Each lamp as a disc of its light. A moving head is seen from above: the round line is as far as it can point to the side, and the disc is where its light falls. */
export function drawLamps(c: CanvasRenderingContext2D, w: number, h: number, o: LightOut, bytes: readonly number[], line: string): void {
  const looks = lightLooks(o, bytes), [cols, rows] = grid(Math.max(1, looks.length)), cw = w / cols, ch = h / rows;
  c.clearRect(0, 0, w, h);
  looks.forEach((l, i) => {
    const r = Math.max(1, Math.min(cw, ch) * 0.4), x = (i % cols + 0.5) * cw, y = (Math.floor(i / cols) + 0.5) * ch, head = l.pan !== null || l.tilt !== null, of = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v * l.level))), css = `rgb(${of(l.colour.r)} ${of(l.colour.g)} ${of(l.colour.b)})`;
    const pan = l.panTurn * Math.PI / 180, out = Math.sin((l.tilt === null ? 45 : l.tiltTurn) * Math.PI / 180) * r * 0.75, px = head ? x + Math.sin(pan) * out : x, py = head ? y + Math.cos(pan) * out : y, spot = head ? r * 0.25 : r;
    c.lineWidth = Math.max(1, r / 40); c.strokeStyle = line;
    if (head) { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.stroke(); c.beginPath(); c.moveTo(x, y); c.lineTo(px, py); c.stroke(); c.beginPath(); c.arc(x, y, r * 0.06, 0, 2 * Math.PI); c.fillStyle = line; c.fill(); }
    c.beginPath(); c.arc(px, py, spot, 0, 2 * Math.PI); c.fillStyle = css; c.fill(); c.stroke();
  });
}
const degrees = (v: number) => `${Math.round(v)}°`;
export const Lamps = memo(function Lamps({ id, o }: { id: Id; o: LightOut }) {
  const side = useContext(OutputsContext), ref = useRef<HTMLCanvasElement>(null), says = useRef<HTMLSpanElement>(null), dark = !!side?.dark;
  useLive(f => {
    const e = ref.current, c = e?.getContext('2d'), mode = lightMode(o);
    if (!e || !c || !e.clientWidth || !e.clientHeight) return;
    const w = Math.round(e.clientWidth * devicePixelRatio), h = Math.round(e.clientHeight * devicePixelRatio), { count, unit } = lightRow(o), now = f?.room && own(f.room.strips, id);
    if (e.width !== w || e.height !== h) { e.width = w; e.height = h; }
    // Made for another mode, each byte would mean something else.
    const bytes = now?.length === count * unit ? now : packLight(o, undefined, new Set()).bytes, seen = dark ? dimLight(o, bytes, 0) : bytes;
    drawLamps(c, w, h, o, seen, getComputedStyle(e).color);
    const l = count === 1 ? lightLooks(o, seen)[0] : undefined;
    write(says.current, !mode ? 'No such mode' : dark ? 'Blackout' : [l && l.pan !== null && `Pan ${degrees(l.pan)}`, l && l.tilt !== null && `Tilt ${degrees(l.tilt)}`].filter(Boolean).join('  '));
  }, 'fast');
  return <div className="lamps" title="A preview of its light" style={{ aspectRatio: lampsWide(o) }}><canvas ref={ref} aria-hidden /><span ref={says} /></div>;
});

// ── which lamp ──────────────────────────────────────────────────────
function Choose({ side, onPick, onClose }: { side: OutputsSide | undefined; onPick: (p: LightProfile) => void; onClose: () => void }) {
  const api = useApi(), [text, setText] = useState(''), [rows, setRows] = useState<readonly LampRow[] | null>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState<string | null>(null), here = useRef(true), lamps = side?.lamps;
  useEffect(() => { here.current = true; void lamps?.list().then(l => { if (here.current) setRows(l); }, () => { if (here.current) setRows([]); }); return () => { here.current = false; }; }, []);
  const take = (id: string) => { setBusy(true); void lamps!.get(id).catch(() => null).then(p => { if (!here.current) return; setBusy(false); if (p) onPick(keptProfile(p)); else api.say('This lamp cannot be read from the library'); }); };
  // Another program may have added one meanwhile: ArtLux Show, on this PC.
  useEffect(() => { const again = () => void lamps?.list().then(l => { if (here.current) setRows(l); }, () => {}); window.addEventListener('focus', again); return () => window.removeEventListener('focus', again); }, []);
  const bring = (from: File | null) => { setBusy(true); void lamps!.bring!(from).catch(() => ({ why: 'This file cannot be read.' })).then(r => { if (!here.current) return; setBusy(false); setWrong(r && 'why' in r ? r.why : null); if (r && 'profile' in r) onPick(keptProfile(r.profile)); }); };
  const carries = (e: React.DragEvent) => !!lamps?.bring && !busy && e.dataTransfer.types.includes('Files'), land = { onDragOver: (e: React.DragEvent) => { if (carries(e)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } }, onDrop: (e: React.DragEvent) => { if (carries(e)) { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer.files[0]; if (f) bring(f); } } };
  const found = text.trim() ? findLamps(rows ?? [], text) : (rows ?? []).filter(r => r.own).slice(0, 30), plain = PLAIN_LIGHTS.filter(p => !text.trim() || nameOf(p).toLowerCase().includes(text.trim().toLowerCase()));
  return <div className="lamp-find" {...land} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <input autoFocus value={text} placeholder="Maker or name" aria-label="Search the lamp" onChange={e => setText(e.currentTarget.value)} />
    <div className="lamp-rows" role="group" aria-label="Lamps" aria-busy={busy}>
      {found.map(r => <button key={r.id} disabled={busy} onClick={() => take(r.id)}><span>{nameOf(r)}</span><small>{r.own && (r.own === 'mine' ? 'yours · ' : 'yours, not checked · ')}{[...new Set(r.modes.map(m => m.footprint))].join(', ')} ch</small></button>)}
      {plain.map(p => <button key={p.id} disabled={busy} onClick={() => onPick(p)}><span>{nameOf(p)}</span><small>{p.modes[0]!.footprint} ch</small></button>)}
      <button disabled={busy} onClick={() => onPick(plainProfile(8))}><span>Not in the list: by channels</span></button>
    </div>
    {lamps?.bring && <p className="buttons"><Bt off={busy} title="The file that the maker of the lamp gives. You can also drop it here." onClick={() => bring(null)}>Import GDTF…</Bt></p>}
    {wrong && <p className="problem error" role="alert">{wrong}</p>}
    {!text.trim() ? rows && rows.length > 0 && <p className="mute">{rows.length} lamps in the library.</p> : rows && !found.length && !plain.length && <p className="mute">Not found. Take one with the same channels, or "by channels".</p>}
    {(!lamps || rows?.length === 0) && <p className="mute">The library of lamps is not here.</p>}
  </div>;
}

// ── the test ────────────────────────────────────────────────────────
const COLOURS: [string, [number, number, number]][] = [['White', [1, 1, 1]], ['Red', [1, 0, 0]], ['Green', [0, 1, 0]], ['Blue', [0, 0, 1]]];
/** One lamp of the row, and the others dark: so one sees which it is. Its head stays where it is. */
function LampTest({ id, o, side }: { id: Id; o: LightOut; side: OutputsSide }) {
  const api = useApi(), [on, setOn] = useState<{ at: number; colour: number } | null>(null), latest = useRef(side), { count } = lightRow(o), mode = lightMode(o), plan = mode && lightPlan(o.profile, mode), can = side.live && !side.dark && noWay(side, o) === null, was = useRef(o), going = on !== null;
  latest.current = side;
  // Whatever ends the test, also leaving the page, gives the lamps back to the piece.
  useEffect(() => (going ? () => latest.current.light(id, null) : undefined), [going, id]);
  useEffect(() => { if (going && (!can || was.current !== o)) setOn(null); }, [going, can, o]);
  if (!plan?.lamp) return null;
  const light = (at: number, colour: number) => { was.current = o; setOn({ at, colour }); side.light(id, COLOURS[colour]![1], at); };
  const start = () => { const why = noWay(side, o); if (why !== null) return api.say(why); if (!side.live) return api.say(NOT_LIVE); if (side.dark) return api.say('Blackout is on'); light(0, 0); };
  if (!on) return <div className="test"><Bt title="One lamp lights up. Its head does not move" onClick={start}>Test the light</Bt></div>;
  return <div className="test">{count > 1 && <p className="buttons"><Bt title="The one before" onClick={() => light((on.at + count - 1) % count, on.colour)}>‹</Bt><span>{on.at + 1} of {count}</span><Bt title="The next one" onClick={() => light((on.at + 1) % count, on.colour)}>›</Bt></p>}
    <p className="buttons">{plan.colour && COLOURS.map(([name], i) => <Bt key={name} on={i === on.colour} onClick={() => light(on.at, i)}>{name}</Bt>)}<Bt onClick={() => setOn(null)}>Stop</Bt></p></div>;
}

// ── the way to it ───────────────────────────────────────────────────
/** Which port the box has belongs to this PC. Its name here is all that the project knows. */
function UsbBox({ o, side, names, onName }: { o: LightOut; side: OutputsSide | undefined; names: string[]; onName: (name: string) => void }) {
  const api = useApi(), [found, setFound] = useState<string[] | null>(null), [busy, setBusy] = useState(false), list = useId(), port = own(side?.ports ?? {}, o.host) ?? '';
  /** One that was pasted from another project has no name yet, and a port belongs to a name. */
  const give = (v: string | null) => { if (!o.host) onName('USB'); side!.setPort!(o.host || 'USB', v); };
  const look = () => { setBusy(true); void side!.serial!().catch(() => []).then(l => { setFound(l); setBusy(false); }); };
  return <><Row label="Box" title="A name for the box. Lights with the same box share its 512 channels."><Txt label="Name of the box" value={o.host} list={list} empty="USB" onDone={onName} /><datalist id={list}>{names.map(n => <option key={n} value={n} />)}</datalist></Row>
    {side?.setPort && !side.still && <><Row label="Port" title="Of this PC. It is not in the project."><Txt label="USB port" value={port} empty="COM3" onDone={v => (!v || /^(COM\d{1,3}|\/dev\/[\w.-]+)$/i.test(v) ? give(v || null) : api.say(`"${v}" is no port. One is called COM3, or /dev/ttyUSB0`))} />{side.serial && <Bt off={busy} title="The serial ports of this PC" onClick={look}>Find</Bt>}</Row>
      {found && (found.length ? <p className="buttons">{found.map(p => <Bt key={p} on={p === port} onClick={() => give(p)}>{p}</Bt>)}</p> : <p className="mute">This PC has no such port. Plug the box in, and wait for its driver.</p>)}</>}</>;
}

export function LightPanel({ project, id, o, put }: { project: Project; id: Id; o: LightOut; put: (o: Output, merge?: string) => boolean }) {
  const api = useApi(), side = useContext(OutputsContext), [chooses, setChooses] = useState(false), { count, step, unit } = lightRow(o), plain = BY_CHANNELS.test(o.profile.id), free = moved(project, id, o), usb = o.protocol === 'enttec';
  const whole = (v: number, least: number, most: number) => Math.min(most, Math.max(least, Math.round(v))), lamps = Object.values(project.room.outputs).filter(isLamps), boxes = [...new Set(lamps.flatMap(l => (l.protocol === 'enttec' ? [l.host] : [])))];
  /** A step that was set for another mode would push the lamps into each other. */
  const as = (profile: LightProfile, mode: string): LightOut => { const { step: _, ...rest } = o; return { ...rest, profile, mode }; };
  const channels = (n: number, names: readonly string[], merge?: string) => { const profile = plainProfile(n, names); put({ ...as(profile, 'all') }, merge); }, names = o.profile.channels.map(c => c.label);
  const over = (protocol: LightOut['protocol']) => { const near = lamps.find(l => l.protocol === protocol && l !== o)?.host; put(moved(project, id, { ...o, protocol, host: protocol === 'enttec' ? near ?? 'USB' : usb ? near ?? '' : o.host })); };
  const starts = Array.from({ length: Math.min(count, 6) }, (_, k) => o.channel + k * step), fits = starts.every(s => s + unit <= 513);
  return <>
    <Row label="Lamp"><button className="chip" disabled={api.readOnly} aria-expanded={chooses} title="Choose another lamp" onClick={() => setChooses(!chooses)}>{nameOf(o.profile)}</button></Row>
    {chooses && !api.readOnly && <Choose side={side} onClose={() => setChooses(false)} onPick={p => { put(as(p, p.modes[0]?.key ?? '')); setChooses(false); }} />}
    {o.profile.verified === false && <p className="mute">Not checked with the real lamp: test it first.</p>}
    {plain ? <Row label="Channels"><Num whole label="Channels" value={unit} min={1} max={64} onChange={(v, g) => channels(whole(v, 1, 64), names, g)} /></Row>
      : (o.profile.modes.length > 1 || !lightMode(o)) && <Row label="Mode" title="As it is set on the lamp"><Pick label="Mode" value={o.mode} options={[...(lightMode(o) ? [] : [[o.mode, 'not there'] as [string, string]]), ...o.profile.modes.map((m): [string, string] => [m.key, /\d+ ?ch/i.test(m.name) ? m.name : `${m.name} (${m.footprint} ch)`])]} onPick={m => put(as(o.profile, m))} /></Row>}
    <Row label="How many" title="Equal lamps, one after the other. A list on an input gives each its own value."><Num whole label="How many" value={count} min={1} max={MAX_ROW} onChange={(v, g) => { const n = whole(v, 1, MAX_ROW), { count: _, ...rest } = o; put(n > 1 ? { ...rest, count: n } : rest, g); }} /></Row>
    <Row label="Sent by"><Pick label="Sent by" value={o.protocol} options={[['artnet', 'Art-Net'], ['sacn', 'sACN'], ['enttec', 'USB box']]} onPick={v => over(v as LightOut['protocol'])} /></Row>
    {usb ? <UsbBox o={o} side={side} names={boxes} onName={host => put(moved(project, id, { ...o, host: host || 'USB' }))} />
      : <><Row label="Address"><Txt label="Address" value={o.host} empty="192.168.1.40" onDone={host => put(moved(project, id, { ...o, host }))} /></Row>{!isAddress(o.host) && <p className="mute">Of the Art-Net or sACN box: four numbers.</p>}</>}
    <Row label="Channel" title="The first one. Set the same number on the lamp."><Num whole label="Channel" value={o.channel} min={1} max={512} onChange={(v, g) => put({ ...o, channel: whole(v, 1, 512) }, g)} /></Row>
    {count > 1 && fits && <p className="mute">Set on the lamps: {starts.join(', ')}{count > starts.length && ' …'}</p>}
    {free !== o && !api.readOnly && <p className="buttons"><Act title="After the last lamp on this box" onClick={() => put(free)}>Use the free channel {free.channel}{free.universe !== o.universe && ` of universe ${free.universe}`}</Act></p>}
    {side && !side.still && !api.readOnly && <LampTest key={id} id={id} o={o} side={side} />}
    <details><summary>More</summary>
      {!usb && <Row label="Universe"><Num whole label="Universe" value={o.universe} min={0} onChange={(v, g) => put({ ...o, universe: Math.max(0, Math.round(v)) }, g)} /></Row>}
      {count > 1 && <Row label="Distance" title="Channels from one lamp to the next"><Num whole label="Channels from one lamp to the next" value={step} min={unit} max={512} onChange={(v, g) => { const n = whole(v, unit, 512), { step: _, ...rest } = o; put(n > unit ? { ...rest, step: n } : rest, g); }} /></Row>}
      {plain && <><p className="mute">The names of its channels, one on each line:</p><Lines label="Names of the channels" value={names.join('\n')} onDone={t => channels(unit, t.split('\n'))} /></>}
    </details>
  </>;
}
