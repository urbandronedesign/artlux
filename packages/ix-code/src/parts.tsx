// The small things of the page.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

const SIGNS = {
  add: 'M8 3v10M3 8h10', copy: 'M6 6h7v7H6zM10 6V3H3v7h3', done: 'M3 8.500l3.200 3.200L13 5', close: 'M4 4l8 8M12 4l-8 8', open: 'M4 6l4 4 4-4', grip: 'M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01', help: 'M5.800 6a2.200 2.200 0 1 1 3.200 2c-.700.400-1 .800-1 1.500M8 12v.010', into: 'M3 8h8M8 5l3 3-3 3M13.500 3v10',
} as const;
export const Sign = ({ of }: { of: keyof typeof SIGNS }) => <svg className={`k-sign k-sign-${of}`} viewBox="0 0 16 16" aria-hidden><path d={SIGNS[of]} /></svg>;

let gestures = 0;
/** A number: drag sideways, Shift for fine, or write. One drag is one step to undo. */
export function Num({ value, min, max, whole, label, off, onChange }: { value: number; min?: number | undefined; max?: number | undefined; whole?: boolean; label: string; off?: boolean; onChange: (v: number, merge?: string) => void }) {
  const shown = String(+value.toFixed(4)), [text, setText] = useState<string | null>(null), given = useRef(onChange), box = useRef<HTMLInputElement>(null);
  given.current = onChange;
  const limit = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, whole ? Math.round(v) : v));
  const done = () => { if (text === null) return; const v = Number(text.trim().replace(',', '.')); setText(null); if (text.trim() !== '' && Number.isFinite(v) && limit(v) !== value) given.current(limit(v)); };
  return <input ref={box} className="k-num" type="text" inputMode="decimal" aria-label={label} title={off ? label : `${label}: drag, or write a number`} disabled={off} value={text ?? shown} onChange={e => setText(e.currentTarget.value)} onBlur={done}
    onKeyDown={e => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (e.key === 'Enter') { done(); e.currentTarget.select(); } else if (e.key === 'Escape') { setText(null); } else if (d) { e.preventDefault(); setText(null); given.current(limit(+(value + d * stepOf(value, min, max, whole) * (e.shiftKey ? 1 : 10)).toFixed(4)), `keys ${label}`); } }}
    onPointerDown={e => {
      if (e.button || document.activeElement === e.currentTarget) return;
      e.preventDefault();
      const x = e.clientX, start = value, key = `drag ${++gestures}`, step = stepOf(value, min, max, whole), el = e.currentTarget;
      let moved = false;
      el.setPointerCapture(e.pointerId);
      const move = (m: PointerEvent) => { const d = m.clientX - x; if (!moved && Math.abs(d) < 4) return; moved = true; given.current(limit(+(start + d * step * (m.shiftKey ? 0.1 : 1)).toFixed(4)), key); };
      const up = () => { for (const k of ['pointermove', 'pointerup', 'pointercancel'] as const) el.removeEventListener(k, k === 'pointermove' ? move : up); if (!moved) { el.focus(); el.select(); } };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }} />;
}
const stepOf = (v: number, min?: number, max?: number, whole?: boolean) => (whole ? 1 : min !== undefined && max !== undefined && max > min ? (max - min) / 200 : Math.max(0.01, 10 ** Math.floor(Math.log10(Math.abs(v) || 1)) / 20));

/** A text that is kept when one leaves it. What others change meanwhile never wipes what one is writing. */
export function Txt({ value, label, off, onDone, className, empty }: { value: string; label: string; off?: boolean; onDone: (v: string) => void; className?: string; empty?: string }) {
  const [text, setText] = useState<string | null>(null), gone = useRef(false);
  return <input className={className ?? 'k-txt'} type="text" spellCheck={false} aria-label={label} title={label} disabled={off} placeholder={empty} value={text ?? value} onFocus={() => { gone.current = false; }} onChange={e => setText(e.currentTarget.value)}
    onBlur={() => { const t = text; setText(null); if (t !== null && !gone.current && t !== value) onDone(t); }} onKeyDown={e => { if (e.key === 'Escape') { gone.current = true; setText(null); } if (e.key !== 'Escape' && e.key !== 'Enter') return; /* The same Enter must not press the button of a question that comes now. */ e.preventDefault(); e.currentTarget.blur(); }} />;
}

/** Something that lies over the page until one chooses, clicks elsewhere or presses Escape. The keys go back to where they were. */
export function Pop({ label, className, onClose, children, role = 'dialog' }: { label: string; className: string; onClose: () => void; children: ReactNode; role?: string }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const e = box.current!, was = document.activeElement, away = (p: PointerEvent) => { const t = p.target as Element; if (!e.contains(t) && !t.closest('[data-pops]')) close.current(); };
    (e.querySelector<HTMLElement>('[data-first]') ?? e.querySelector<HTMLElement>('button') ?? e).focus({ preventScroll: true });
    addEventListener('pointerdown', away, true);
    return () => { removeEventListener('pointerdown', away, true); if ((document.activeElement === document.body || e.contains(document.activeElement)) && was instanceof HTMLElement && was.isConnected) was.focus({ preventScroll: true }); };
  }, []);
  return <div ref={box} tabIndex={-1} className={`k-pop ${className}`} role={role} aria-label={label} onKeyDown={e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0, l = [...box.current!.querySelectorAll<HTMLElement>('button')], i = l.indexOf(document.activeElement as HTMLElement);
    if (d && i >= 0) { e.preventDefault(); l[(i + d + l.length) % l.length]!.focus(); }
  }}>{children}</div>;
}

export type PictureFrom = HTMLElement | ((ctx: CanvasRenderingContext2D, width: number, height: number) => void) | null | undefined;
/** The live picture. A drawer is asked for each image, and only while the box is seen. */
export function Picture({ from, width, height, none }: { from: PictureFrom; width: number; height: number; none: string }) {
  const box = useRef<HTMLDivElement>(null), draw = useRef(from);
  draw.current = from;
  const how = typeof from === 'function' ? 'draw' : from ? 'element' : 'none';
  useEffect(() => { const e = box.current!; if (!(from instanceof HTMLElement)) return; e.append(from); return () => { if (from.parentElement === e) from.remove(); }; }, [from]);
  useEffect(() => {
    if (how !== 'draw') return;
    const e = box.current!, c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    e.append(c);
    let h = 0, bad = '';
    const each = () => {
      h = requestAnimationFrame(each);
      const w = Math.round(c.clientWidth * devicePixelRatio), v = Math.round(c.clientHeight * devicePixelRatio);
      if (!w || !v || document.hidden) return;
      if (c.width !== w || c.height !== v) { c.width = w; c.height = v; }
      try { (draw.current as (ctx: CanvasRenderingContext2D, width: number, height: number) => void)(ctx, w, v); } catch (x) { if (String(x) !== bad) console.warn('The picture could not be drawn.', bad = String(x)); }
    };
    each();
    return () => { cancelAnimationFrame(h); c.remove(); };
  }, [how]);
  return <div className="k-frame"><div ref={box} className={`k-pic ${how === 'none' ? 'k-nopic' : ''}`} style={{ '--w': width, '--h': height } as React.CSSProperties}>{how === 'none' && <p>{none}</p>}</div></div>;
}
