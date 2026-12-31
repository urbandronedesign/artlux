// Inputs, outputs, events: short lists. Every change passes `layerPins`; what it refuses is said in the row.
import { useRef, useState } from 'react';
import type { Value, ValueKind } from '@artlux/ix-contracts';
import { Num, Sign, Txt } from './parts.tsx';
import { addPin, asLayer, changePin, freeName, hex, KINDS, LIST, listText, movePin, readList, removePin, renamePin, unhex, valueText } from './pins.ts';
import type { Changed, Look, Pin, PinSet } from './pins.ts';
import { idOf } from './glsl.ts';
import type { Renamed } from './wired.ts';
import { plain, quoted } from './read.ts';
import type { Missing, Side } from './read.ts';

export type { Renamed };
interface Props {
  pins: PinSet; lost: Missing[]; off: boolean;
  /** A shader: only inputs, fewer kinds, other rules; its names are words of the code, so a rename is always in both. */
  shader?: { look: Look; kinds: ValueKind[] } | undefined;
  /** How often the code names it; null: that cannot be told. */
  used: (side: Side, name: string) => number | null;
  onPins: (p: PinSet, merge?: string) => void;
  onRename: (p: PinSet, r: Renamed, code: boolean) => void;
  /** Into the code, where the cursor is. */
  onWrite: (text: string) => void;
  /** The code says another name instead. */
  onSay: (side: Side, from: string, to: string) => void;
  onLine: (line: number) => void;
}
const TITLE: Record<Side, string> = { input: 'Inputs', output: 'Outputs', event: 'Events' }, ONE: Record<Side, string> = { input: 'input', output: 'output', event: 'event' };
const KIND: Partial<Record<ValueKind, string>> = { colour: 'colour' };
export const wordsFor = (side: Side, name: string) => (side === 'event' ? `emit(${quoted(name)});` : side === 'output' ? `out(${quoted(name)}, );` : plain(name) ? `inputs.${name}` : `inputs[${quoted(name)}]`);

export function Pins(p: Props) {
  const look = p.shader?.look ?? asLayer, words = (side: Side, name: string) => (p.shader ? idOf(name) : wordsFor(side, name)), [open, setOpen] = useState<string | null>(null), [bad, setBad] = useState<{ at: string; text: string } | null>(null), [ask, setAsk] = useState<{ pins: PinSet; r: Renamed; n: number; at: string } | null>(null), [drag, setDrag] = useState<{ side: Side; from: number; to: number } | null>(null), fresh = useRef<string | null>(null);
  const put = (c: Changed, at: string, merge?: string) => { if (c.ok) { setBad(null); p.onPins(c.pins, merge); } else setBad({ at, text: c.wrong }); return c.ok; };
  const add = (side: Side) => { const i = p.pins[LIST[side]].length, at = `${side} ${i}`; if (put(addPin(p.pins, side, { name: freeName(p.pins, side) }, undefined, look), side)) { setAsk(null); setOpen(at); fresh.current = at; } };
  const rename = (side: Side, i: number, name: string) => {
    const at = `${side} ${i}`, from = side === 'event' ? p.pins.events[i]! : p.pins[LIST[side] as 'inputs'][i]!.name, to = name.trim(), c = renamePin(p.pins, side, i, to, look);
    if (to === from) return;
    if (!c.ok) { setBad({ at, text: c.wrong }); return; }
    setBad(null);
    const n = p.used(side, from), r = { side, from, to };
    if (n && !p.shader) setAsk({ pins: c.pins, r, n, at }); else p.onRename(c.pins, r, !!p.shader);
  };
  const answer = (code: boolean) => { const a = ask!; setAsk(null); p.onRename(a.pins, a.r, code); };
  /** The row in the hand; a line shows where it will be. */
  const carry = (e: React.PointerEvent<HTMLElement>, side: Side, from: number) => {
    if (e.button || p.off) return;
    e.preventDefault();
    const grip = e.currentTarget, rows = [...grip.closest('.k-side')!.querySelectorAll<HTMLElement>('.k-pin')];
    let to = from, moved = false;
    grip.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => { const over = rows.filter(r => { const b = r.getBoundingClientRect(); return m.clientY > b.top + Math.min(b.height, 28) / 2; }).length; moved ||= Math.abs(m.clientY - e.clientY) > 4; if (!moved) return; to = over; setDrag({ side, from, to }); };
    const end = (x: PointerEvent) => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); setDrag(null); if (x.type === 'pointerup' && moved && to !== from && to !== from + 1) { setOpen(null); put(movePin(p.pins, side, from, to, look), side); } };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  };
  const row = (side: Side, i: number, pin: Pin | null, name: string) => {
    const at = `${side} ${i}`, on = open === at, n = p.used(side, name), kind = pin?.kind;
    const change = (c: Parameters<typeof changePin>[3], merge?: string) => put(changePin(p.pins, side as 'input', i, c, look), at, merge && `${at} ${merge}`);
    return <li key={at} className={`k-pin ${on ? 'k-open' : ''} ${drag?.side === side && drag.to === i ? 'k-before' : ''} ${drag?.side === side && drag.to === i + 1 ? 'k-after' : ''} ${drag?.side === side && drag.from === i ? 'k-held' : ''}`} data-pin={`${side}:${name}`}>
      <div className="k-row">
        <button className="k-grip" aria-label={`Move ${name}`} title="Drag to order" disabled={p.off} onPointerDown={e => carry(e, side, i)} onKeyDown={e => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 2 : 0, to = i + d; if (!d || !e.altKey) return; e.preventDefault(); if (to >= 0 && to <= p.pins[LIST[side]].length) put(movePin(p.pins, side, i, to, look), side); }}><Sign of="grip" /></button>
        <Name value={name} label={`Name of the ${ONE[side]} ${name}`} off={p.off} fresh={fresh.current === at} onFresh={() => { fresh.current = null; }} onDone={t => rename(side, i, t)} />
        <span className="k-live" data-live={`${side}:${name}`} data-start={side === 'input' ? valueText(pin?.value) : undefined} title="Now" />
        {side === 'input' && pin && (pin.many ? <span className="k-kind">list</span> : <Start pin={pin} off={p.off} onChange={(value, m) => change({ value }, m)} />)}
        {side === 'output' && <span className="k-kind">{KIND[kind!] ?? kind}</span>}
        <button className="k-ic" aria-label={`More of ${name}`} aria-expanded={on} title="More" onClick={() => setOpen(on ? null : at)}><Sign of="open" /></button>
      </div>
      {bad?.at === at && <p className="k-bad" role="alert">{bad.text}</p>}
      {ask?.at === at && <div className="k-asks" role="alertdialog" aria-label="Rename in the code"><span>The code says {ask.r.from} {ask.n === 1 ? 'once' : `${ask.n} times`}.</span><button className="k-bt k-main" autoFocus onClick={() => answer(true)}>Change it there too</button><button className="k-bt" onClick={() => answer(false)}>Only the pin</button></div>}
      {on && <div className="k-more">
        {pin && <label><span>Kind</span><select value={pin.kind} disabled={p.off} onChange={e => change({ kind: e.currentTarget.value as ValueKind })}>{(p.shader?.kinds.filter(k => !pin.many || k === 'number' || k === 'point' || k === 'colour') ?? KINDS[side as 'input']).map(k => <option key={k} value={k}>{k}</option>)}</select></label>}
        {side === 'output' && pin && <label><span>Start</span><Start pin={pin} off={p.off} onChange={(value, m) => change({ value }, m)} /></label>}
        {kind === 'number' && !pin!.many && (['min', 'max'] as const).map(k => <label key={k}><span>{k === 'min' ? 'Smallest' : 'Largest'}</span><Txt value={pin![k] === undefined ? '' : String(pin![k])} empty="any" off={p.off} label={`${k === 'min' ? 'Smallest' : 'Largest'} ${name}`} onDone={t => { const v = Number(t.trim().replace(',', '.')); if (!t.trim()) change({ [k]: undefined }); else if (Number.isFinite(v)) change({ [k]: v }); else setBad({ at, text: `"${t}" is no number` }); }} /></label>)}
        {kind === 'choice' && <label className="k-wide"><span>Choices</span><Txt value={(pin!.choices ?? []).join(', ')} empty="one, two, three" off={p.off} label={`Choices of ${name}`} onDone={t => change({ choices: [...new Set(t.split(',').map(x => x.trim()).filter(Boolean))] })} /></label>}
        <div className="k-does">
          <button className="k-code" disabled={p.off} title="Write it into the code, where the cursor is" onClick={() => p.onWrite(words(side, name))}><code>{words(side, name)}</code><Sign of="into" /></button>
          <button className="k-bt" disabled={p.off} onClick={() => { setOpen(null); setAsk(null); put(removePin(p.pins, side, i, look), side); }}>Delete</button>
        </div>
        {n === 0 && <p className="k-mute">The code does not use it yet.</p>}
      </div>}
    </li>;
  };
  return <>{(p.shader ? ['input'] as const : ['input', 'output', 'event'] as const).map(side => {
    const list = p.pins[LIST[side]], lost = p.lost.filter(m => m.side === side);
    return <section key={side} className="k-side" aria-label={TITLE[side]}>
      <header><h3>{TITLE[side]}</h3><button className="k-ic" aria-label={`Add an ${ONE[side]}`} title={`Add an ${ONE[side]}`} disabled={p.off} onClick={() => add(side)}><Sign of="add" /></button></header>
      {(list.length > 0 || lost.length > 0) && <ul>
        {list.map((x, i) => (typeof x === 'string' ? row(side, i, null, x) : row(side, i, x, x.name)))}
        {lost.map(m => <li key={`lost ${m.name}`} className="k-lost"><button className="k-name" title={`Line ${m.line}`} onClick={() => p.onLine(m.line)}>{m.name}</button>{!p.off && <span>{m.near && <button className="k-bt" onClick={() => p.onSay(side, m.name, m.near!)}>It is {m.near}</button>}<button className="k-bt" onClick={() => put(addPin(p.pins, side, { name: m.name, kind: m.kind, ...(m.choices && { choices: m.choices }), ...(m.kind === 'number' && side === 'input' && { value: m.start ?? 1 }) }, undefined, look), side)}>Make this {ONE[side]}</button></span>}</li>)}
      </ul>}
      {bad?.at === side && <p className="k-bad" role="alert">{bad.text}</p>}
    </section>;
  })}</>;
}

/** A new one has the keys at once, with its name chosen: one writes over it. */
function Name({ value, label, off, fresh, onFresh, onDone }: { value: string; label: string; off: boolean; fresh: boolean; onFresh: () => void; onDone: (t: string) => void }) {
  const box = useRef<HTMLSpanElement>(null);
  return <span className="k-name" ref={e => { box.current = e; if (e && fresh) { const i = e.querySelector('input')!; i.focus(); i.select(); onFresh(); } }}><Txt value={value} label={label} off={off} onDone={onDone} /></span>;
}
function Start({ pin, off, onChange }: { pin: Pin; off: boolean; onChange: (v: Value, merge?: string) => void }) {
  const v = pin.value, label = `Start value of ${pin.name}`;
  switch (pin.kind) {
    case 'number': return <Num label={label} value={typeof v === 'number' ? v : 0} min={pin.min} max={pin.max} off={off} onChange={onChange} />;
    case 'switch': return <button className={`k-sw ${v === true ? 'k-on' : ''}`} role="switch" aria-checked={v === true} aria-label={label} title={label} disabled={off} onClick={() => onChange(v !== true)}><i /></button>;
    case 'choice': return <select className="k-start" aria-label={label} title={label} value={String(v ?? '')} disabled={off} onChange={e => onChange(e.currentTarget.value)}>{(pin.choices ?? []).map(c => <option key={c}>{c}</option>)}</select>;
    case 'colour': { const c = v && typeof v === 'object' && 'r' in v ? v : { r: 0, g: 0, b: 0 }; return <input type="color" className="k-colour" aria-label={label} title={label} value={hex(c)} disabled={off} onChange={e => onChange(unhex(e.currentTarget.value), 'colour')} />; }
    case 'point': { const q = v && typeof v === 'object' && 'x' in v ? v as { x: number; y: number } : { x: 0, y: 0 }; return <span className="k-two"><Num label={`${label}, x`} value={q.x} off={off} onChange={(x, m) => onChange({ x, y: q.y }, m)} /><Num label={`${label}, y`} value={q.y} off={off} onChange={(y, m) => onChange({ x: q.x, y }, m)} /></span>; }
    case 'list': return <Txt className="k-txt k-start" label={label} value={listText(v)} empty="1, 2, 3" off={off} onDone={t => { const l = readList(t); if (l) onChange(l); }} />;
    case 'text': return <Txt className="k-txt k-start" label={label} value={typeof v === 'string' ? v : ''} empty="text" off={off} onDone={onChange} />;
    default: return <span className="k-kind">picture</span>;
  }
}
