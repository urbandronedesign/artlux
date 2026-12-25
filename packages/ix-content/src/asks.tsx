// The two questions of the page: which file takes the place of a missing one, and whether something that is used may go.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ContentItem, ContentKind } from '@artlux/ix-contracts';
import { base, KIND, Sign, size } from './parts.tsx';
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
    <div className="f-choices">{l.slice(0, 60).map(i => <Choice key={i.file} item={i} onTake={() => onTake(i.file)} />)}{!l.length && <p className="f-mute">No {KIND[kind] === '3D scene' ? '3D scene' : KIND[kind].toLowerCase()} here.</p>}</div>
    <div className="f-yes"><button type="button" className="f-bt f-main" onClick={onBring}>From this computer…</button><button type="button" className="f-bt" onClick={onAway}>Cancel</button></div></Box>;
}
