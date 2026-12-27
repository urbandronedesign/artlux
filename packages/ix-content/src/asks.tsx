// The two questions of the page: which file takes the place of a missing one, and whether something that is used may go.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cardText } from '@artlux/ix-contracts';
import type { ContentItem, ContentKind, Weight } from '@artlux/ix-contracts';
import { bytesAt, edgeOf, nowBytes, SIZES } from './fit.ts';
import { base, drawn, KIND, Sign, size } from './parts.tsx';
import { usePicture } from './pictures.tsx';

/** `showModal`: also in a dock of 176 px there is room for it, and the page behind gets no key. */
function Box({ title, children, onAway }: { title: string; children: ReactNode; onAway: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  // React's autoFocus comes before showModal, which then takes the first button: here the one that deletes.
  useEffect(() => { box.current!.showModal(); box.current!.querySelector<HTMLElement>('[data-first]')?.focus(); }, []);
  return <dialog ref={box} className="f-ask" aria-label={title} onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); onAway(); }} onPointerDown={e => { e.stopPropagation(); if (e.target === box.current) onAway(); }}><div className="f-box"><h2>{title}</h2>{children}</div></dialog>;
}
export const Sure = ({ title, children, yes, onYes, onAway }: { title: string; children: ReactNode; yes: string; onYes: () => void; onAway: () => void }) =>
  <Box title={title} onAway={onAway}>{children}<div className="f-yes"><button type="button" className="f-bt" onClick={onYes}>{yes}</button><button type="button" className="f-bt f-main" data-first onClick={onAway}>Cancel</button></div></Box>;

/** `weight`: of the original. `now`: the size that is used at this moment, if that is a light one. */
export function Fit({ file, weight, first, seen, now, uses, code, onYes, onAway }: { file: string; weight: Weight; first: number; seen: number | null; now: number | null; uses: number; code: string; onYes: (size: number) => void; onAway: () => void }) {
  const edge = edgeOf(weight), sizes = SIZES.filter(n => n < edge && n !== now), [to, setTo] = useState<number>(sizes.find(n => n === first) ?? sizes.at(-1)!), was = now === null ? nowBytes(weight) : bytesAt(weight, now);
  return <Box title={`Make ${base(file)} fit`} onAway={onAway}>
    <p>{seen === null ? 'How large it is seen is not known. Look at it afterwards: you can go back.' : `It is seen about ${Math.round(seen)} pixels high.`}</p>
    <label className="f-size"><span>Pictures at most</span><select data-first value={to} onChange={e => setTo(Number(e.target.value))}>{sizes.map(n => <option key={n} value={n}>{n} pixels</option>)}</select></label>
    <p className="f-cost"><b>{cardText(was)} → {cardText(bytesAt(weight, to))}</b> <span className="f-mute">on the graphics card</span></p>
    <p className="f-mute">{uses > 1 ? `All ${uses} uses take the light one. ` : ''}The original stays in the project.</p>
    {code && <p className="f-warn">{code}</p>}
    <div className="f-yes"><button type="button" className="f-bt f-main" onClick={() => onYes(to)}>Make it fit</button><button type="button" className="f-bt" onClick={onAway}>Cancel</button></div></Box>;
}

const words = (s: string) => base(s).toLowerCase().replace(/\.\w+$/, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The likely ones first: the same name in another folder, then those that share words with it. */
export function alike(file: string, items: readonly ContentItem[], kind: ContentKind): ContentItem[] {
  const name = base(file).toLowerCase(), w = words(file), score = (i: ContentItem) => (base(i.file).toLowerCase() === name ? 100 : words(i.file).filter(x => w.some(y => x.startsWith(y) || y.startsWith(x))).length);
  return items.filter(i => i.kind === kind).map(i => [score(i), i] as const).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function Choice({ item, onTake }: { item: ContentItem; onTake: () => void }) { const url = usePicture(item, null); return <button type="button" className="f-choice" title={item.file} onClick={onTake}><span className="f-pic">{url ? <img src={url} alt="" /> : <Sign of={item.kind} />}</span><span className="f-name">{base(item.file)}</span><small>{size(item.size)}</small></button>; }
export function Find({ file, kind, items, uses, onTake, onBring, onAway }: { file: string; kind: ContentKind; items: readonly ContentItem[]; uses: number; onTake: (file: string) => void; onBring: () => void; onAway: () => void }) {
  const [find, setFind] = useState(''), all = useMemo(() => alike(file, items, kind), [file, items, kind]), l = all.filter(i => i.file.toLowerCase().includes(find.trim().toLowerCase()));
  return <Box title={`Find ${base(file)}`} onAway={onAway}><p>Choose the file that takes its place{uses > 1 ? ` in all ${uses} uses` : ''}.</p>
    {all.length > 8 && <input type="search" value={find} placeholder="Find" aria-label="Find" onChange={e => setFind(e.target.value)} />}
    <div className="f-choices">{l.slice(0, 60).map(i => <Choice key={i.file} item={i} onTake={() => onTake(i.file)} />)}{!l.length && <p className="f-mute">No {drawn(kind) ? KIND[kind].toLowerCase() : KIND[kind]} here.</p>}</div>
    <div className="f-yes"><button type="button" className="f-bt f-main" onClick={onBring}>From this computer…</button><button type="button" className="f-bt" onClick={onAway}>Cancel</button></div></Box>;
}
