// What all three pages use: the words, the pictures, the button that is held, and the sheet from below.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Hour, ShowFile, Stays } from '@artlux/ix-show';
import { repeatOf } from '../show.js';
import { link, press, say, type View } from './link.tsx';

export const useView = (): View => useSyncExternalStore(link.on, link.get);
export const useMedia = (q: string) => useSyncExternalStore(f => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(q).matches);

export const staysText = (s: Stays) => s.for === 'minutes' ? `For ${+s.n.toFixed(2)} min` : s.for === 'visits' ? `For ${s.n} ${s.n === 1 ? 'visit' : 'visits'}` : s.for === 'signal' ? 'Until it says so' : 'Until I press Next';
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], WEEK = [1, 2, 3, 4, 5, 6, 0], LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const timeText = (t: string) => t.replace(/^0(\d)/, '$1');
export const whenText = (h: Hour) => { const r = repeatOf(h); return r === 'once' ? `Once, ${h.date ?? 'no day'}` : r === 'weekly' ? h.days?.length ? WEEK.filter(d => h.days!.includes(d)).map(d => DAYS[d]).join(' · ') : 'Every day, for no day is chosen' : 'Every day'; };
/** 7:36, or 1:07:36 */
export const leftText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)), two = (n: number) => String(n).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };

/** Changes the list or the hours as they are at this moment. */
export function edit(name: string, change: (f: ShowFile) => ShowFile): Promise<boolean> { const now = link.get().said?.now; return now ? press({ do: 'edit', rev: now.rev, file: change(now.file) }, name) : Promise.resolve(false); }

export function Picture({ row, big }: { row: string; big?: boolean }) {
  const { opens } = useView(), [bad, setBad] = useState(-1);
  return <span className={big ? 'pic big' : 'pic'}>{bad !== opens && <img key={row} src={`/picture/${encodeURIComponent(row)}`} alt="" draggable={false} onError={() => setBad(opens)} />}</span>;
}

const HOLD = 900;
/** For what must not happen in a pocket. A finger holds it; Enter or Space held do the same; who cannot hold (a screen reader, a switch) is asked. */
export function Hold({ name, does, className = '', onDone, children }: { name: string; /** After "Hold the button to". */ does: string; className?: string; onDone(): void; children?: ReactNode }) {
  const [down, setDown] = useState(false), [asks, setAsks] = useState(false), t = useRef<number | undefined>(undefined), at = useRef([0, 0]), did = useRef(0), id = useId();
  const stop = () => { clearTimeout(t.current); t.current = undefined; setDown(false); }, go = () => { if (t.current !== undefined) return; setDown(true); t.current = window.setTimeout(() => { stop(); did.current = performance.now(); navigator.vibrate?.(30); onDone(); }, HOLD); };
  const short = () => { if (t.current === undefined) return; stop(); say(`Hold the button to ${does}.`); };
  useEffect(() => { window.addEventListener('blur', stop); return () => { window.removeEventListener('blur', stop); clearTimeout(t.current); }; }, []);
  return <>
    <button type="button" className={`bt hold ${className}`} data-down={down || undefined} aria-describedby={id}
      onPointerDown={e => { if (e.button || !e.isPrimary) return; at.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); go(); }} onPointerMove={e => { if (t.current !== undefined && Math.hypot(e.clientX - at.current[0]!, e.clientY - at.current[1]!) > 24) stop(); }} onPointerUp={short} onPointerCancel={stop}
      onKeyDown={e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) go(); }} onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); short(); } }} onBlur={stop}
      onContextMenu={e => e.preventDefault()} onClick={e => { if (e.detail === 0 && performance.now() - did.current > 700) setAsks(true); }}><span>{children ?? name}</span></button>
    <span id={id} hidden>Hold it for one second.</span>
    {asks && <Sheet title={`${name}?`} onClose={() => setAsks(false)}><div className="ends"><button type="button" className="bt" onClick={() => setAsks(false)}>Cancel</button><button type="button" className="bt main" onClick={() => { setAsks(false); onDone(); }}>{name}</button></div></Sheet>}
  </>;
}

export function Note() {
  const { note } = useView();
  return <div role="alert" className="notes">{note && <div className="note" key={note.n}><span>{note.text}</span><button type="button" className="ic" aria-label="Close this message" onClick={() => say(null)}>×</button></div>}</div>;
}
export function Lost() { const { phase } = useView(); return <div role="status" className="lost">{phase === 'lost' && <span>No connection to the PC. Trying again…</span>}</div>; }

/** Of the browser itself: it keeps the keys and the screen reader inside, and closes on Escape or Back. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { d.current?.showModal(); }, []);
  return <dialog ref={d} aria-labelledby={id} onClose={onClose} onCancel={e => { e.preventDefault(); onClose(); }} onPointerDown={e => { if (e.target === d.current) onClose(); }}>
    <div className="sheet"><h2 id={id} tabIndex={-1} autoFocus>{title}</h2><Lost /><Note />{children}</div>
  </dialog>;
}
/** While a sheet is open somebody else may change the same thing: then what stands in the sheet is worth nothing. */
export function useLost(is: unknown, onClose: () => void) {
  const text = JSON.stringify(is) ?? '', was = useRef(text), saves = useRef(false);
  useEffect(() => { if (text !== was.current && !saves.current) { say('Somebody else changed it first. This is how it is now.'); onClose(); } }, [text]);
  return saves;
}
export function Choice<T extends string>({ name, value, all, onChange }: { name: string; value: T; all: [T, string][]; onChange(v: T): void }) {
  const id = useId(); return <div role="radiogroup" aria-label={name} className="choice">{all.map(([v, text]) => <label key={v}><input type="radio" name={id} checked={v === value} onChange={() => onChange(v)} /><span>{text}</span></label>)}</div>;
}
