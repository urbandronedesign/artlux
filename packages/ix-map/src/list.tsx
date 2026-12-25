// The objects on one projector, the one in front first: seen or not, their names, their order.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Sign } from './parts.tsx';
import { hidePiece, orderPiece, piecesOf, removePiece, renamePiece } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';
import { inputOf } from '@artlux/ix-contracts';
import { isSlice, partOf } from './cut.ts';
import { ofBox, shapeOf } from './forms.ts';

export function Pieces({ lay, sel, take, does, fixed, dim, add, word = 'Another object' }: { /** What the + makes. */ word?: string; lay: Lay; sel: string; take(name: string): void; /** `piece`: the one that is taken then. */ does(next: Change, piece?: string): void; fixed: boolean; /** What is set now counts for all of them. */ dim?: boolean; add?(): void }) {
  const plain = !lay.pieces, rows = [...piecesOf(lay)].reverse(), sliced = rows.some(isSlice), several = new Set(rows.map(inputOf)).size > 1, box = useRef<HTMLDivElement>(null), [name, setName] = useState<{ of: string; text: string; why: string } | null>(null);
  const [drag, setDrag] = useState<{ name: string; to: number } | null>(null), press = useRef<{ name: string; at: [number, number]; moved: boolean; to: number } | null>(null), again = useRef(false);
  // After a change made with keys the hand stays on the row, though it has another name or place now.
  useLayoutEffect(() => { if (again.current) { again.current = false; box.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus(); } });
  useEffect(() => { box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [sel, rows.length]);
  const write = (leave: boolean) => {
    if (!name) return; const r = renamePiece(lay, name.of, name.text);
    // Refused: it says why and waits; one who goes away keeps the old name.
    if (typeof r === 'string') { setName(leave ? null : { ...name, why: r }); return; }
    setName(null); again.current = !leave; if (r.renamed || name.text.trim() !== name.of) does(r, name.text.replace(/\s+/g, ' ').trim());
  };
  const away = (n: string) => { const next = removePiece(lay, n); if (next) { const i = rows.findIndex(r => r.name === n); again.current = true; does(next, n === sel ? (rows[i + 1] ?? rows[i - 1])?.name : undefined); } };
  const keys = (e: KeyboardEvent, n: string, i: number) => {
    if ((e.target as Element).closest('input')) return;
    const by = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (by) { e.preventDefault(); const to = i + by; if (to < 0 || to >= rows.length) return; again.current = true; if (!e.altKey) take(rows[to]!.name); else if (!fixed) does(orderPiece(lay, n, to)); }
    else if (fixed || plain) return;
    else if (e.key === 'F2') { e.preventDefault(); e.stopPropagation(); setName({ of: n, text: n, why: '' }); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); away(n); }
  };
  const place = (e: PointerEvent, n: string): number => {
    const flat = getComputedStyle(box.current!).flexDirection === 'row', others = [...box.current!.querySelectorAll<HTMLElement>('.m-row')].filter(r => r.dataset.name !== n);
    return others.filter(r => { const b = r.getBoundingClientRect(); return flat ? e.clientX > b.x + b.width / 2 : e.clientY > b.y + b.height / 2; }).length;
  };
  // Moved by style, not in the page: an element that is taken out of it loses the hand.
  const rank = (n: string, i: number) => { if (!drag) return i; const from = rows.findIndex(r => r.name === drag.name); return n === drag.name ? drag.to : i - (i > from ? 1 : 0) + (i - (i > from ? 1 : 0) >= drag.to ? 1 : 0); };
  return <div className={`m-list${dim ? ' m-dim' : ''}`} role="listbox" aria-label="Objects, the front one first" title={dim ? 'The same for all objects' : undefined} ref={box}>
    {rows.map((p, i) => { const edits = name?.of === p.name; return <div key={p.name} className={`m-row${plain ? ' m-plain' : ''}${p.hidden ? ' m-off' : ''}${drag?.name === p.name ? ' m-held' : ''}`} role="option" aria-selected={p.name === sel} data-name={p.name} style={{ order: rank(p.name, i) }} tabIndex={p.name === sel ? 0 : -1} title={edits ? undefined : p.name}
      onFocus={() => take(p.name)} onKeyDown={e => keys(e, p.name, i)} onDoubleClick={e => { if (!fixed && !plain && !(e.target as Element).closest('button')) setName({ of: p.name, text: p.name, why: '' }); }}
      onPointerDown={e => { if (e.button || (e.target as Element).closest('button,input')) return; take(p.name); if (!fixed && !plain) { press.current = { name: p.name, at: [e.clientX, e.clientY], moved: false, to: i }; e.currentTarget.setPointerCapture(e.pointerId); } }}
      onPointerMove={e => { const d = press.current; if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) < 5) return; d.moved = true; const to = place(e, d.name); if (to !== d.to || !drag) { d.to = to; setDrag({ name: d.name, to }); } }}
      onPointerUp={() => { const d = press.current; press.current = null; setDrag(null); if (d?.moved && rows[d.to]?.name !== d.name) does(orderPiece(lay, d.name, d.to)); }} onLostPointerCapture={() => { press.current = null; setDrag(null); }}>
      {!plain && <button type="button" className="m-eye" tabIndex={-1} aria-pressed={!p.hidden} aria-label={p.hidden ? 'Show' : 'Hide'} title={p.hidden ? 'Show' : 'Hide'} disabled={fixed} onClick={() => does(hidePiece(lay, p.name))}><Sign of={p.hidden ? 'shut' : 'eye'} /></button>}
      {edits ? <input autoFocus aria-label="Name" aria-invalid={!!name.why} title={name.why || undefined} value={name.text} onFocus={e => e.currentTarget.select()} onChange={e => setName({ ...name, text: e.target.value, why: '' })} onBlur={() => write(true)}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') write(false); else if (e.key === 'Escape') { again.current = true; setName(null); } }} /> : <>{sliced && <svg className="m-mini" viewBox="0 0 18 12" aria-hidden><rect x="0.500" y="0.500" width="17" height="11" />{shapeOf(p) ? <path className="m-on" fillRule="evenodd" d={`M${ofBox(shapeOf(p)!, partOf(p)).map(([x, y]) => `${(1 + x * 16).toFixed(1)} ${(1 + y * 10).toFixed(1)}`).join('L')}Z`} /> : (([x, y, w, h]) => <rect className="m-on" x={1 + x * 16} y={1 + y * 10} width={Math.max(1.5, w * 16)} height={Math.max(1.5, h * 10)} />)(partOf(p))}</svg>}<span className="m-name">{p.name}</span>{several && inputOf(p) !== p.name && <span className="m-of">{inputOf(p)}</span>}</>}
      {!edits && !fixed && !plain && <button type="button" className="m-away" tabIndex={-1} aria-label="Remove" title="Remove" onClick={() => away(p.name)}><Sign of="away" /></button>}
      {edits && name.why && <p className="m-why" role="alert">{name.why}</p>}
    </div>; })}
    {add && !fixed && <button type="button" className="m-more" aria-label={word} title={word} style={{ order: rows.length }} onClick={add}><Sign of="add" /></button>}
  </div>;
}
