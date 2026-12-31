// Small controls, the same on a node, in the inspector and beside a channel.
import { createContext, memo, useContext, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { padStates, PUCKS, readMidi } from '@artlux/ix-contracts';
import type { Channel, Id, PinKind, Value } from '@artlux/ix-contracts';
import { gesture, stepOf, useApi } from './api.ts';
import { newGesture } from './gesture.ts';
import { FileField, KINDS } from './files.tsx';
import type { FileKind } from './files.tsx';
import { useLive, valuesSeen, write } from './live.ts';
import { channelValue } from './model.ts';
import { colourText, dragged, numberText, parseNumber, scaleOf, textOf } from './values.ts';
import { hasTable } from './room.ts';

/** The project is only looked at: fields show and take nothing. */
export const Look = createContext(false);
const fillOf = (v: number, min?: number, max?: number) => (min !== undefined && max !== undefined && max > min ? `${Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100))}%` : '0%');
interface NumProps { value: number; min?: number; max?: number; unit?: string; label: string; channel?: boolean; /** Only whole numbers: in "1,920" the comma is no decimal one. */ whole?: boolean; /** Its unit is written beside it. */ bare?: boolean; onChange: (v: number, merge?: string) => void; /** Follows a value of the running piece instead of `value`. */ read?: () => number | null }
/** Drag sideways, Shift for fine. Double-click, or just write, to type. */
export const Num = memo(function Num({ value, min, max, unit, label, channel, whole, bare, onChange, read }: NumProps) {
  const api = useApi(), look = useContext(Look) && !channel, box = useRef<HTMLDivElement>(null), [typing, setTyping] = useState<string | null>(null), me = useId(), { by, unit: shown, least } = scaleOf(unit);
  // Always those of the last drawing: the project may change under a hand that is still down.
  const change = useRef(onChange), known = useRef({ value, read });
  change.current = onChange; known.current = { value, read };
  const now = () => known.current.read?.() ?? known.current.value, limit = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  useLive(() => {
    const e = box.current;
    // In a node that nobody sees, or zoomed out: not written. In the inspector there is no node.
    if (!e || !valuesSeen(e.closest('.n'))) return;
    const v = now();
    write(e, `${numberText(+(v / by).toFixed(4))}${shown && !bare ? `${shown === '°' ? '' : ' '}${shown}` : ''}`);
    const f = fillOf(v, min, max);
    if (e.style.getPropertyValue('--f') !== f) e.style.setProperty('--f', f);
  });
  if (typing !== null) {
    const done = (e: HTMLInputElement) => { const t = e.value.trim(), v = parseNumber(t, !!whole, unit); setTyping(null); if (t === '' || t === e.dataset.was) return; if (v === null) api.say(`"${t}" is no number for ${label}`); else change.current(limit(v)); };
    return <input className="num typing" autoFocus defaultValue={typing} aria-label={label} onFocus={e => { e.currentTarget.dataset.was ??= String(+(now() / by).toFixed(4)); if (typing === e.currentTarget.dataset.was) e.currentTarget.select(); }} onBlur={e => done(e.currentTarget)}
      onKeyDown={e => { if (e.key === 'Enter') done(e.currentTarget); if (e.key === 'Escape') { e.stopPropagation(); setTyping(null); } }} />;
  }
  const type = () => setTyping(String(+(now() / by).toFixed(4)));
  if (look) return <div ref={box} className="num still" role="spinbutton" aria-readonly aria-label={label} aria-valuenow={value} title={label} />;
  return <div ref={box} className={`num ${channel ? 'follows' : ''}`} role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} title={`${label}: drag, or write a number`}
    onDoubleClick={e => { e.stopPropagation(); type(); }}
    onKeyDown={e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0, clear = e.key === 'Backspace' || e.key === 'Delete';
      if (!d && !clear && e.key !== 'Enter' && !/^[0-9.,-]$/.test(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Enter') type();
      else if (!d) setTyping(clear ? '' : e.key);
      else change.current(limit(dragged(now() / by, d * 2, min === undefined ? undefined : min / by, max === undefined ? undefined : max / by, e.shiftKey, least) * by), stepOf(`keys ${me}`));
    }}
    onPointerDown={e => {
      if (e.button) return;
      const start = now();
      let sent = false, v = start;
      gesture(e, {
        // A channel under the hand is the running piece, not the project: it has no steps.
        move: (ev, dx) => { if (!sent && !channel) api.hold(); sent = true; v = limit(dragged(start / by, dx, min === undefined ? undefined : min / by, max === undefined ? undefined : max / by, ev.shiftKey, least) * by); change.current(v); },
        up: () => { if (sent && !channel) api.release(true); },
        cancel: () => { if (!sent) return; if (channel) change.current(start); else api.release(false); },
      });
    }} />;
});

/** A text kept when one leaves it or presses Enter. Escape gives it up. What others change meanwhile never wipes what one is writing. */
export function Txt({ value, label, onDone, className, list, empty }: { value: string; label: string; onDone: (v: string) => void; className?: string; list?: string; /** What nothing written means. */ empty?: string }) {
  const look = useContext(Look), box = useRef<HTMLInputElement>(null), was = useRef(value), gone = useRef(false);
  useEffect(() => { const e = box.current; if (e && document.activeElement !== e) e.value = value; }, [value]);
  return <input ref={box} readOnly={look} className={className} list={list} defaultValue={value} placeholder={empty} aria-label={label} spellCheck={false} onFocus={e => { was.current = e.currentTarget.value; gone.current = false; }}
    onBlur={e => { const v = e.currentTarget.value.trim(); if (!gone.current && v !== was.current.trim()) onDone(v); e.currentTarget.value = value; }}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); gone.current = true; } if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />;
}
/** The button or stick that is pressed next, of any pad: what is down already when this starts does not count until it was let go. */
function learnPad(found: (name: string) => void): () => void {
  let was: Set<string> | null = null, frame = 0;
  const look = () => {
    const down = padStates(navigator.getGamepads()).states.filter(s => s.down).map(s => s.code), fresh = was && down.find(c => !was!.has(c));
    if (fresh) return found(fresh);
    was = new Set(down); frame = requestAnimationFrame(look);
  };
  look();
  return () => cancelAnimationFrame(frame);
}
/** The note that is struck next, or the control that moves. */
function learnMidi(found: (name: string) => void): () => void {
  let over = false, off = () => {};
  const hear = (e: Event) => { const s = readMidi((e as MIDIMessageEvent).data); if (s && (s.down || s.code.startsWith('Control'))) found(s.code); };
  navigator.requestMIDIAccess?.({ sysex: false }).then(a => {
    if (over) return;
    const inputs = [...a.inputs.values()];
    for (const i of inputs) { i.addEventListener('midimessage', hear); i.open().catch(() => {}); }
    off = () => { for (const i of inputs) i.removeEventListener('midimessage', hear); };
  }, () => {});
  return () => { over = true; off(); };
}
/** A key of the keyboard, a button of a gamepad or a note of MIDI, chosen by pressing it: a key is stored as its place, such as KeyA, so a button box works on every PC. The name can also be written. */
export function KeyField({ value, label, source, onDone }: { value: string; label: string; source: string; onDone: (v: string) => void }) {
  const look = useContext(Look), [listens, setListens] = useState(false), done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    if (!listens) return;
    // Before anything else of the window hears it: the key is neither a command of the canvas nor a press of this button.
    const press = (e: KeyboardEvent) => {
      // Of a gamepad or MIDI no key of the keyboard is one: only Escape counts here.
      if (source !== 'Keyboard' && e.key !== 'Escape') return;
      // Ctrl, Alt and the Windows key, and what is pressed with them, never reach a piece.
      if (e.ctrlKey || e.metaKey || e.altKey || /^(Control|Alt|Meta)$|^AltGraph$|^OS$/.test(e.key)) return;
      e.preventDefault(); e.stopPropagation(); setListens(false);
      if (e.key !== 'Escape') done.current(e.code || e.key);
    };
    const let_go = () => setListens(false);
    addEventListener('keydown', press, true); addEventListener('blur', let_go); addEventListener('pointerdown', let_go);
    const found = (name: string) => { setListens(false); done.current(name); }, stop = source === 'Gamepad' ? learnPad(found) : source === 'MIDI' ? learnMidi(found) : undefined;
    return () => { stop?.(); removeEventListener('keydown', press, true); removeEventListener('blur', let_go); removeEventListener('pointerdown', let_go); };
  }, [listens, source]);
  return <><Txt label={label} value={value} onDone={onDone} empty="which one?" />{!look && <Bt on={listens} title="Then press the key. Escape leaves it as it was." onClick={() => setListens(!listens)}>{listens ? 'Press it' : 'Choose'}</Bt>}</>;
}
/** Not more often than this while one types, in ms. */
const PACE = 200;
/** A text that is used while it is written: all of it is one step to undo, and Escape takes that step back. */
function LiveText({ value, label, lines, onChange }: { value: string; label: string; lines: boolean; onChange: (v: string, merge?: string) => void }) {
  const api = useApi(), look = useContext(Look), box = useRef<HTMLInputElement & HTMLTextAreaElement>(null), send = useRef(onChange), w = useRef({ was: value, last: value, key: '', sent: false, at: -Infinity, mine: null as unknown, timer: undefined as ReturnType<typeof setTimeout> | undefined, next: null as string | null }).current;
  send.current = onChange;
  useEffect(() => { const e = box.current; if (e && document.activeElement !== e) e.value = value; }, [value]);
  // What was sent comes back as another object of the same project.
  useEffect(() => { if (w.sent && value === w.last) w.mine = api.project; }, [value]);
  const put = (v: string) => { clearTimeout(w.timer); w.timer = undefined; w.next = null; if (v === w.last) return; const p = api.project; w.last = v; w.at = performance.now(); send.current(v, w.key); if (api.project !== p) { w.sent = true; w.mine = api.project; } };
  const type = (v: string) => { w.next = v; const left = w.at + PACE - performance.now(); if (left <= 0) put(v); else w.timer ??= setTimeout(() => { if (w.next !== null) put(w.next); }, left); };
  // The field may go away under the hand, with something else chosen: what was written counts.
  useEffect(() => () => { if (w.next !== null) put(w.next); }, []);
  const give = () => {
    clearTimeout(w.timer); w.timer = undefined; w.next = null;
    if (!w.sent) return;
    // Only when nothing else was done since: otherwise the old text is one more change.
    if (api.project === w.mine && api.history) api.history.undo(); else send.current(w.was, w.key);
  };
  const all = { ref: box, readOnly: look, defaultValue: value, 'aria-label': label, spellCheck: false,
    onFocus: () => { Object.assign(w, { was: value, last: value, key: newGesture(`text ${label}`), sent: false, at: -Infinity, next: null }); },
    onInput: (e: React.FormEvent<HTMLElement>) => { if (!look) type((e.currentTarget as HTMLInputElement).value); },
    onBlur: () => { const e = box.current!; if (w.key) { const v = lines ? e.value.trimEnd() : e.value.trim(); if (w.sent || w.next !== null) { put(v); e.value = v; } w.key = ''; } else e.value = w.was; },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); give(); w.key = ''; box.current!.blur(); } else if (e.key === 'Enter' && !lines) box.current!.blur(); } };
  return lines ? <textarea {...all} rows={Math.min(8, Math.max(2, value.split('\n').length + 1))} /> : <input {...all} />;
}
/** Several lines: Enter is one more, and they are kept when one leaves. */
export function Lines({ value, label, onDone }: { value: string; label: string; onDone: (v: string) => void }) {
  const look = useContext(Look), box = useRef<HTMLTextAreaElement>(null), gone = useRef(false);
  useEffect(() => { const e = box.current; if (e && document.activeElement !== e) e.value = value; }, [value]);
  return <textarea ref={box} readOnly={look} rows={Math.min(8, Math.max(2, value.split('\n').length + 1))} defaultValue={value} aria-label={label} spellCheck={false} onFocus={() => { gone.current = false; }}
    onBlur={e => { const v = e.currentTarget.value.trimEnd(); if (gone.current) e.currentTarget.value = value; else if (v !== value.trimEnd()) onDone(v); }}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); gone.current = true; e.currentTarget.blur(); } }} />;
}
export const Pick = ({ value, options, label, onPick, pale }: { value: string; options: [string, string][]; label: string; onPick: (v: string) => void; pale?: boolean }) =>
  <select disabled={useContext(Look)} className={pale ? 'mute' : undefined} value={value} aria-label={label} title={label} onChange={e => onPick(e.currentTarget.value)} >{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
export const Bt = ({ on, onClick, children, title, off }: { on?: boolean; onClick: (e: React.MouseEvent) => void; children: ReactNode; title?: string; off?: boolean }) => <button type="button" className={`bt ${on ? 'on' : ''}`} onClick={onClick} title={title} disabled={off} aria-pressed={on}>{children}</button>;

/** A button that changes the project: not there when it is only looked at. */
export const Act = (p: Parameters<typeof Bt>[0]) => (useContext(Look) ? null : <Bt {...p} />);
export const Cross = ({ title, onClick, children = '✕' }: { title: string; onClick: () => void; children?: ReactNode }) => (useContext(Look) ? null : <button className="x" title={title} aria-label={title} onClick={onClick}>{children}</button>);
export const Tick = ({ on, onPut, children }: { on: boolean; onPut: (on: boolean) => void; children: ReactNode }) => <label className="check"><input type="checkbox" disabled={useContext(Look)} checked={on} onChange={e => onPut(e.currentTarget.checked)} />{children}</label>;
/** A question on the spot. It has the keys: Escape, or a click elsewhere, is a no, and the keys go back to where they were. */
export function Ask({ label, className, yes, onYes, no = 'Not now', onNo, children }: { label: string; className: string; yes: string; onYes: () => void; no?: string; onNo: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), nay = useRef(onNo);
  nay.current = onNo;
  useEffect(() => {
    const was = document.activeElement, e = box.current!, away = (p: PointerEvent) => { if (!e.contains(p.target as Node)) nay.current(); };
    e.querySelector<HTMLElement>('[data-no]')?.focus({ preventScroll: true });
    e.scrollIntoView({ block: 'nearest' });
    addEventListener('pointerdown', away, true);
    return () => { removeEventListener('pointerdown', away, true); if ((document.activeElement === document.body || e.contains(document.activeElement)) && was instanceof HTMLElement && was.isConnected) was.focus({ preventScroll: true }); };
  }, []);
  return <div ref={box} className={className} role="alertdialog" aria-label={label} onKeyDown={e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); onNo(); }}>{children}<p className="buttons"><Bt onClick={onYes}>{yes}</Bt><button className="bt" data-no onClick={onNo}>{no}</button></p></div>;
}

interface FieldProps { kind: PinKind; value: Value; label: string; min?: number; max?: number; unit?: string; choices?: string[]; lines?: true; /** For a file. */ files?: FileKind[]; /** A text is used while it is written, not only at its end. For what one sees, never for a name. */ live?: boolean; onChange: (v: Value, merge?: string) => void }
export function ValueField({ kind, value, label, min, max, unit, choices, lines, files, live, onChange }: FieldProps) {
  const look = useContext(Look), me = useId(), lim = { ...(min !== undefined && { min }), ...(max !== undefined && { max }), ...(unit !== undefined && { unit }) };
  if (kind === 'number') return <Num {...lim} label={label} value={typeof value === 'number' ? value : 0} onChange={onChange} />;
  if (kind === 'switch') return <button className={`sw ${value === true ? 'on' : ''}`} role="switch" disabled={look} aria-checked={value === true} aria-label={label} onClick={() => onChange(value !== true)}><i />{value === true ? 'on' : 'off'}</button>;
  if (choices?.length) return <Pick label={label} value={String(value ?? '')} options={[...(choices.includes(String(value)) ? [] : [[String(value ?? ''), textOf(value)] as [string, string]]), ...choices.map(c => [c, c] as [string, string])]} onPick={onChange} />;
  if (kind === 'colour') {
    const c = value && typeof value === 'object' && 'r' in value ? value : { r: 0, g: 0, b: 0 }, g = () => stepOf(`colour ${me}`);
    return <input type="color" disabled={look} aria-label={label} value={colourText(c)} onChange={e => { const h = parseInt(e.currentTarget.value.slice(1), 16); onChange({ r: +((h >> 16) / 255).toFixed(3), g: +(((h >> 8) & 255) / 255).toFixed(3), b: +((h & 255) / 255).toFixed(3) }, g()); }} />;
  }
  if (kind === 'point') {
    const q = value && typeof value === 'object' && 'x' in value ? value : { x: 0, y: 0 };
    return <span className="two"><Num label={`${label} x`} value={q.x} onChange={(x, m) => onChange({ x, y: q.y }, m)} /><Num label={`${label} y`} value={q.y} onChange={(y, m) => onChange({ x: q.x, y }, m)} /></span>;
  }
  if (kind === 'text' && live) return <LiveText label={label} value={typeof value === 'string' ? value : ''} lines={!!lines} onChange={onChange} />;
  if (lines) return <Lines label={label} value={typeof value === 'string' ? value : ''} onDone={onChange} />;
  if (kind === 'content') return <FileField label={label} value={typeof value === 'string' ? value : ''} kinds={files ?? KINDS} onChange={onChange} />;
  if (kind === 'text' || kind === 'choice') return <Txt label={label} value={typeof value === 'string' ? value : ''} onDone={onChange} />;
  return <span className="mute">wire it</span>;
}

/** The value of a channel now. Moving it is a hand on the running piece, not a change of the project. */
export function ChannelValue({ id, channel }: { id: Id; channel: Channel }) {
  const api = useApi(), box = useRef<HTMLSpanElement>(null);
  const puck = () => PUCKS.find(p => api.painter.now?.visit.pucks[p]?.here), now = () => channelValue(api.project, api.painter.now?.visit, id, puck());
  const set = (value: Value) => { const p = channel.of === 'puck' ? puck() : undefined; if (channel.of === 'puck' && p === undefined) api.say(hasTable(api.project) ? 'This channel belongs to a puck, and none is on the table' : 'This channel belongs to a puck, and there is none'); else api.hand({ kind: 'set', channel: id, value, ...(p !== undefined && { puck: p }) }); };
  useLive(() => write(box.current, textOf(now())));
  if (channel.kind === 'number') return <Num channel label={channel.name} value={typeof channel.start === 'number' ? channel.start : 0} {...(channel.min !== undefined && { min: channel.min })} {...(channel.max !== undefined && { max: channel.max })} {...(channel.unit !== undefined && { unit: channel.unit })} read={() => { const v = now(); return typeof v === 'number' ? v : null; }} onChange={set} />;
  const next = () => { const v = now(); if (channel.kind === 'switch') set(v !== true); else if (channel.choices?.length) set(channel.choices[(channel.choices.indexOf(String(v)) + 1) % channel.choices.length]!); };
  return <button className="num follows" title={channel.kind === 'switch' || channel.choices?.length ? `${channel.name}: click for the next value` : channel.name} onClick={next}><span ref={box} /></button>;
}
