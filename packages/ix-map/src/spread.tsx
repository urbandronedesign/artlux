// One picture over several projectors: which ones, in which order, and how far they lie over each other. It proposes; one press writes all of it.
import { useEffect, useRef, useState } from 'react';
import type { Edit, Id } from '@artlux/ix-contracts';
import { spread } from './cut.ts';
import type { Beam } from './cut.ts';
import { Bt, Sign } from './parts.tsx';

/** `beams`: all screens of the room, in its order. `first`: the one whose window is open; it always takes part. */
export function SpreadDialog({ beams, first, onDone, onClose }: { beams: readonly Beam[]; first: Id; onDone(edits: Edit[]): void; onClose(): void }) {
  const box = useRef<HTMLDialogElement>(null), [order, setOrder] = useState(() => beams.map(b => b.id)), [on, setOn] = useState<readonly Id[]>(() => (beams.length === 2 ? beams.map(b => b.id) : [first])), [text, setText] = useState('10');
  // The page behind gets no key and no click, and the focus comes back where it was.
  useEffect(() => { const e = box.current!; e.showModal(); return () => e.close(); }, []);
  const rows = order.flatMap(id => beams.find(b => b.id === id) ?? []), chosen = rows.filter(b => on.includes(b.id)), n = Number(text.replace(',', '.')), good = text.trim() !== '' && n >= 0 && n <= 50, plan = good ? spread(chosen, n / 100) : null;
  const go = (id: Id, by: number) => setOrder(o => { const i = o.indexOf(id), j = i + by; if (j < 0 || j >= o.length) return o; const next = [...o]; next[i] = o[j]!; next[j] = id; return next; });
  return <dialog ref={box} className="ixm-spread" aria-labelledby="ixm-spread" onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); onClose(); }}>
    <h2 id="ixm-spread">Spread over several projectors</h2>
    <div className="m-plan" style={plan ? { aspectRatio: `${plan.picture.width} / ${plan.picture.height}`, maxWidth: `calc(150px * ${plan.picture.width / plan.picture.height})` } : undefined}>{plan ? plan.parts.map(({ id, part: [x, , w] }, i) => <div key={id} style={{ left: `${x * 100}%`, width: `${w * 100}%` }}><b>{i + 1}</b></div>) : <p>Choose two or more</p>}</div>
    <ol>{rows.map((b, i) => { const k = chosen.indexOf(b); return <li key={b.id}><label><input type="checkbox" checked={k >= 0} disabled={b.id === first} onChange={e => setOn(e.target.checked ? [...on, b.id] : on.filter(x => x !== b.id))} /><b>{k >= 0 ? k + 1 : ''}</b><span>{b.output.name}</span><i>{b.raster.width} × {b.raster.height}</i></label>
      <button type="button" aria-label={`${b.output.name}: earlier`} title="More to the left" disabled={!i} onClick={() => go(b.id, -1)}><Sign of="up" /></button><button type="button" aria-label={`${b.output.name}: later`} title="More to the right" disabled={i === rows.length - 1} onClick={() => go(b.id, 1)}><Sign of="down" /></button></li>; })}</ol>
    <div className="m-row2"><label className="m-num"><span>Overlap</span><input inputMode="decimal" value={text} aria-invalid={!good} onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value)} /><i>%</i></label>{plan && <span>Picture: {plan.picture.width} × {plan.picture.height}{plan.exact ? '' : ', not pixel for pixel'}</span>}</div>
    <p>This replaces how these screens are mapped now. Wires to objects you named yourself go. Then wire the same picture to each screen.</p>
    <div className="m-row2 m-end"><Bt sign="away" word="Cancel" act={onClose} /><Bt sign="spread" word={`Spread over ${chosen.length}`} main off={!plan} act={() => { if (plan) onDone(plan.edits); }} /></div>
  </dialog>;
}
