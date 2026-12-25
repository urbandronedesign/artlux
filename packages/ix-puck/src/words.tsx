import { useRef } from 'react';
/** A line to write in. Enter keeps it, Esc does not. `next`: Tab keeps it and goes on to the next one. */
export function Words({ text, label, done, next = false, style }: { text: string; label: string; done: (t: string | null, next?: boolean) => void; next?: boolean; style?: React.CSSProperties }) {
  const over = useRef(false), end = (t: string | null, on?: boolean) => { if (!over.current) { over.current = true; done(t, on); } };
  return <input className="words" aria-label={label} style={style} defaultValue={text} autoFocus onFocus={e => e.currentTarget.select()} onPointerDown={e => e.stopPropagation()} onBlur={e => end(e.currentTarget.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') end(e.currentTarget.value); else if (e.key === 'Escape') end(null); else if (next && e.key === 'Tab') { e.preventDefault(); end(e.currentTarget.value, true); } }} />;
}
