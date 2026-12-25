import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { nameOf } from '@artlux/ix-show';
import type { Row, ShowNow, Stays } from '@artlux/ix-show';
import { MOST } from '../most.ts';
import { press, say } from './link.tsx';
import { Choice, edit, Picture, Sheet, staysText, useLost, useView } from './parts.tsx';

const move = <T,>(all: T[], from: number, to: number): T[] => { const a = [...all], [x] = a.splice(from, 1); a.splice(to, 0, x!); return a; };
type Drag = { id: string; from: number; to: number; dy: number; high: number };

export function List() {
  const { said, mine } = useView(), now = said?.now, box = useRef<HTMLUListElement>(null), [drag, setDrag] = useState<Drag | null>(null), [stay, setStay] = useState<string | null>(null), [moves, setMoves] = useState<string | null>(null), [told, setTold] = useState('');
  const hand = useRef<{ y: number; start: number; mids: number[]; scroll: HTMLElement; frame: number; moved: boolean } | null>(null), live = useRef<Drag | null>(null), rows = (mine ?? now?.file)?.rows ?? [], order = rows.map(r => r.id).join('|'), put = (d: Drag | null) => { live.current = d; setDrag(d); };
  const drop = () => { if (hand.current) cancelAnimationFrame(hand.current.frame); hand.current = null; put(null); };
  // Somebody else moved the rows under the finger: the place it points at is another one now.
  useEffect(() => { if (hand.current?.moved) say('Somebody else changed the list first. This is how it is now.'); drop(); return drop; }, [order]);
  if (!now) return null;

  const place = async (id: string, to: number) => { const from = rows.findIndex(r => r.id === id); if (from < 0 || to < 0 || to >= rows.length || to === from) return; if (await edit('Move', f => ({ ...f, rows: move(f.rows, f.rows.findIndex(r => r.id === id), to) }))) setTold(`${nameOf(now, id)} is now ${to + 1} of ${rows.length}.`); };
  const take = (e: PointerEvent<HTMLButtonElement>, id: string, from: number) => {
    if (e.button || !e.isPrimary || !box.current) return; e.currentTarget.setPointerCapture(e.pointerId);
    const scroll = box.current.closest<HTMLElement>('.page')!, rects = [...box.current.children].map(c => c.getBoundingClientRect());
    hand.current = { y: e.clientY, start: scroll.scrollTop, mids: rects.map(r => r.top + r.height / 2), scroll, frame: 0, moved: false }; put({ id, from, to: from, dy: 0, high: rects[from]!.height });
  };
  const pull = (y: number) => {
    const h = hand.current, d = live.current; if (!h || !d) return; if (!h.moved && Math.abs(y - h.y) < 6) return; h.moved = true;
    const dy = y - h.y + h.scroll.scrollTop - h.start, mid = h.mids[d.from]! + dy; let to = d.from;
    while (to < h.mids.length - 1 && mid + d.high / 2 > h.mids[to + 1]!) to++; while (to > 0 && mid - d.high / 2 < h.mids[to - 1]!) to--;
    put({ ...d, dy, to }); cancelAnimationFrame(h.frame);
    // At an edge the list goes on by itself.
    const r = h.scroll.getBoundingClientRect(), by = y < r.top + 56 ? -8 : y > r.bottom - 56 ? 8 : 0; if (by) h.frame = requestAnimationFrame(() => { const was = h.scroll.scrollTop; h.scroll.scrollTop += by; if (h.scroll.scrollTop !== was) pull(y); });
  };
  const leave = () => { const d = live.current, moved = hand.current?.moved; drop(); if (!d) return; if (moved) void place(d.id, d.to); else setMoves(d.id); };
  const keys = (e: KeyboardEvent, id: string, i: number) => { const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (by) { e.preventDefault(); void place(id, i + by); } else if (e.key === 'Escape') drop(); };
  const shift = (i: number) => !drag ? 0 : i === drag.from ? drag.dy : i > drag.from && i <= drag.to ? -drag.high : i < drag.from && i >= drag.to ? drag.high : 0;

  return <section className="page list" aria-label="List">
    {!rows.length && <p className="tip">The list is empty.</p>}
    <ul ref={box} className={drag ? 'drags' : ''}>{rows.map((r, i) => {
      const name = nameOf(now, r.id), plays = now.plays && now.row === r.id, bad = now.bad[r.id];
      return <li key={r.id} data-row={r.id} className={`${plays ? 'on ' : ''}${drag?.id === r.id ? 'held ' : ''}${r.off || bad ? 'dim' : ''}`} style={drag ? { transform: `translateY(${shift(i)}px)` } : undefined} aria-current={plays || undefined}>
        <button type="button" className="grip" aria-label={`Move ${name}, ${i + 1} of ${rows.length}`} onPointerDown={e => take(e, r.id, i)} onPointerMove={e => pull(e.clientY)} onPointerUp={leave} onPointerCancel={drop} onKeyDown={e => keys(e, r.id, i)} onClick={e => { if (e.detail === 0) setMoves(r.id); }} onContextMenu={e => e.preventDefault()}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10" /></svg></button>
        <Picture row={r.id} />
        <div className="name"><b>{name}</b>{bad ? <small className="warn">Skipped: {bad}</small> : r.off ? <small>Left out</small> : null}</div>
        <button type="button" className="bt stays" aria-label={`${name} stays: ${staysText(r.stays)}`} onClick={() => setStay(r.id)}>{staysText(r.stays)}</button>
        {plays ? <span className="bt flat">Plays now</span> : <button type="button" className="bt starts" aria-label={`Start ${name}`} onClick={() => press(now.plays ? { do: 'go', row: r.id } : { do: 'start', row: r.id }, `Start ${name}`)}>Start</button>}
      </li>;
    })}</ul>
    <p className="tip">Pull ≡ to move a row. New projects are added on the PC, because their files must be there.</p>
    <p className="told" role="status">{told}</p>
    {stay && <Stay now={now} id={stay} onClose={() => setStay(null)} />}
    {moves && rows.some(r => r.id === moves) && <Sheet title={nameOf(now, moves)} onClose={() => setMoves(null)}><Moves rows={rows} id={moves} place={place} /><div className="ends"><button type="button" className="bt" onClick={() => setMoves(null)}>Done</button></div></Sheet>}
  </section>;
}
function Moves({ rows, id, place }: { rows: Row[]; id: string; place(id: string, to: number): void }) {
  const i = rows.findIndex(r => r.id === id), to = (n: number, text: string) => <button type="button" className="bt" disabled={n === i || n < 0 || n >= rows.length} onClick={() => place(id, n)}>{text}</button>;
  return <><p className="tip">{i + 1} of {rows.length}</p><div className="two">{to(i - 1, 'Up')}{to(0, 'To the top')}{to(i + 1, 'Down')}{to(rows.length - 1, 'To the end')}</div></>;
}

function Stay({ now, id, onClose }: { now: ShowNow; id: string; onClose(): void }) {
  const was = now.file.rows.find(r => r.id === id)?.stays, saves = useLost(was, onClose), [kind, setKind] = useState<Stays['for']>(was?.for ?? 'hand'), [n, setN] = useState(was && 'n' in was ? String(was.n) : ''), number = Number(n), counts = kind === 'minutes' || kind === 'visits';
  const good = !counts || (Number.isInteger(number) && number >= 1 && number <= MOST[kind]) || (was?.for === kind && was.n === number);
  const pick = (k: Stays['for']) => { setKind(k); if (k !== kind) setN(was?.for === k && 'n' in was ? String(was.n) : k === 'minutes' ? '20' : '3'); }, by = (d: number) => counts && setN(String(Math.min(MOST[kind], Math.max(1, Math.round((number || 0) + d)))));
  const save = async () => { saves.current = true; const stays: Stays = counts ? { for: kind, n: number } : { for: kind }; if (await edit('Stays', f => ({ ...f, rows: f.rows.map(r => r.id === id ? { ...r, stays } : r) }))) onClose(); else saves.current = false; };
  return <Sheet title={`${nameOf(now, id)} stays`} onClose={onClose}>
    <Choice name="Stays" value={kind} onChange={pick} all={[['minutes', 'For some minutes'], ['visits', 'For some visits'], ['signal', 'Until it says so'], ['hand', 'Until I press Next']]} />
    {counts && <div className="count"><button type="button" className="bt" aria-label="Less" onClick={() => by(-1)}>−</button><input type="text" inputMode="numeric" enterKeyHint="done" aria-label={kind === 'minutes' ? 'Minutes' : 'Visits'} value={n} onChange={e => setN(e.target.value)} /><button type="button" className="bt" aria-label="More" onClick={() => by(1)}>+</button><span>{kind === 'minutes' ? 'min' : number === 1 ? 'visit' : 'visits'}</span></div>}
    {!good && <p className="warn">{`A number from 1 to ${counts ? MOST[kind] : ''}.`}</p>}
    <div className="ends"><button type="button" className="bt" onClick={onClose}>Cancel</button><button type="button" className="bt main" disabled={!good} onClick={save}>Save</button></div>
  </Sheet>;
}
