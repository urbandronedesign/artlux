// One thing in the list: a tile or a row. Drawn only while it is in sight.
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { ContentItem, LiveItem } from '@artlux/ix-contracts';
import { base, clock, drawn, ending, KIND, Sign, size, times } from './parts.tsx';
import type { SignName } from './parts.tsx';
import { usePicture } from './pictures.tsx';

export type Entry = { key: string } & ({ is: 'file'; item: ContentItem; uses: number } | { is: 'gone'; file: string; kind: ContentItem['kind']; uses: number } | { is: 'folder'; folder: string; count: number } | { is: 'live'; live: LiveItem });
export const nameOf = (e: Entry) => (e.is === 'live' ? e.live.source : base(e.is === 'file' ? e.item.file : e.is === 'gone' ? e.file : e.folder));

/** A name that is written in its place. The ending is not touched: by it the app knows what a file is. */
export function Name({ name, end, onDone }: { name: string; end: string; /** null: as it was. */ onDone: (name: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null), over = useRef(false), stem = end ? name.slice(0, -end.length) : name;
  useLayoutEffect(() => { input.current!.focus(); input.current!.select(); }, []);
  const done = (keep: boolean) => { if (over.current) return; over.current = true; const v = input.current!.value.trim(); onDone(keep && v && v !== stem ? v + end : null); };
  return <span className="f-naming" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}><input ref={input} type="text" defaultValue={stem} aria-label="Name" spellCheck={false} onBlur={() => done(true)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); done(false); } }} />{end && <i>{end}</i>}</span>;
}

export interface TileProps {
  e: Entry; id: string; look: 'tile' | 'row'; on: boolean; /** The keyboard stands here. */ here: boolean; naming: boolean; drop: boolean; high: number;
  /** Numbers and no object: a tile that did not move is not drawn again. */ left: number; top: number; width: number; height: number;
  onName: (key: string, name: string | null) => void; onFind: (key: string) => void;
}
/** The events are heard by the list, by `data-key`: 5000 files need no 5000 functions. */
export const Tile = memo(function Tile({ e, id, look, on, here, naming, drop, high, left, top, width, height, onName, onFind }: TileProps) {
  const [place, setPlace] = useState<number | null>(null), item = e.is === 'file' ? e.item : null, film = item?.kind === 'film' && !!item.ms, url = usePicture(item, film ? place : null), name = nameOf(e);
  const sign: SignName = e.is === 'file' ? e.item.kind : e.is, end = e.is === 'file' ? ending(name, e.item.kind) : '';
  const meta = e.is === 'gone' ? 'not found' : e.is === 'folder' ? `${e.count} ${e.count === 1 ? 'file' : 'files'}` : e.is === 'live' ? (e.live.from === 'ndi' ? 'NDI' : 'Spout') : null;
  return <div id={id} role="option" aria-selected={on} aria-label={`${name}, ${meta ?? `${KIND[item!.kind]}, ${times((e as { uses: number }).uses)}`}`} data-key={e.key} {...(e.is === 'folder' && { 'data-folder': e.folder })} title={e.is === 'gone' ? `${e.file} is not in this project any more` : e.is === 'file' ? e.item.file.slice('assets/'.length) : name} draggable={!naming && e.is !== 'gone'}
    className={`f-${look} f-is-${e.is}${on ? ' f-on' : ''}${here ? ' f-here' : ''}${drop ? ' f-drop' : ''}`} style={{ left, top, width, height }}>
    <span className="f-pic" style={look === 'tile' ? { height: high } : undefined} {...(film && { onPointerMove: ev => { const r = ev.currentTarget.getBoundingClientRect(); setPlace(Math.min(0.999, Math.max(0, (ev.clientX - r.left) / r.width))); }, onPointerLeave: () => setPlace(null) })}>
      {url ? <img src={url} alt="" draggable={false} /> : <Sign of={sign} />}
      {film && place !== null && <i className="f-head" style={{ left: `${place * 100}%` }} />}
      {look === 'tile' && film ? <b className="f-long">{clock(place !== null ? place * item.ms! : item.ms!)}</b> : null}
      {look === 'tile' && item && !drawn(item.kind) && item.kind !== 'table' && (item.kind !== 'sound' || item.ms) && <b className="f-long">{item.kind === 'sound' ? clock(item.ms!) : '3D'}</b>}
      {e.is === 'live' && look === 'tile' && <b className="f-long">live</b>}
      {item?.wrong && <b className="f-wrong" title={item.wrong}>!</b>}
    </span>
    {naming ? <Name name={name} end={end} onDone={n => onName(e.key, n)} /> : <span className="f-name">{name}</span>}
    {look === 'tile' ? <span className="f-meta">{e.is === 'gone' ? <><em>{meta}</em><button type="button" className="f-findit" data-find onClick={() => onFind(e.key)}>Find it</button></> : meta ?? <><span>{size(item!.size)}</span><span className={(e as { uses: number }).uses ? '' : 'f-not'}>{times((e as { uses: number }).uses)}</span></>}</span>
      : <><span className="f-c1">{e.is === 'gone' ? <em>{meta}</em> : item ? item.inside ?? KIND[item.kind] : meta}</span><span className="f-c2">{item?.width ? `${item.width} × ${item.height}` : ''}</span><span className="f-c3">{item?.ms ? clock(item.ms) : ''}</span><span className="f-c4">{item ? size(item.size) : ''}</span><span className="f-c5">{e.is === 'gone' ? <button type="button" className="f-findit" data-find onClick={() => onFind(e.key)}>Find it</button> : 'uses' in e ? times(e.uses) : ''}</span></>}
  </div>;
});
