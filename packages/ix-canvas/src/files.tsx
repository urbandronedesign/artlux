// A file of the piece is chosen from a list, never typed. The files themselves belong to the host: here is only their name, as it stands in the pin.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Look, Txt } from './fields.tsx';

export type FileKind = 'film' | 'image' | 'scene';
export interface FilesSide {
  /** The files of the open project that fit, by the name that is written in the pin: `assets/x.mp4`. Rejects with an Error in words. */
  list(kind: FileKind): Promise<{ file: string; size?: number }[]>;
  /** The folder has changed on the disk. */
  onChange?(f: () => void): () => void;
  /** A small picture of it. */
  url?(file: string): string | null;
  /** Asks for a file of this PC and copies it into the project. An empty `reason`: the author gave up. Absent: only what is there. */
  bring?(kind: FileKind, o: { signal: AbortSignal; progress(done: number, total: number): void }): Promise<{ ok: true; file: string } | { ok: false; reason: string }>;
}
export const FilesContext = createContext<FilesSide | undefined>(undefined);
export const KINDS: FileKind[] = ['film', 'image', 'scene'];
const NAMES: Record<FileKind, string> = { film: 'film', image: 'image', scene: '3D scene' };
export const plainName = (file: string) => file.split(/[\\/]/).pop() || file;
/** What a pin plays. An input of a block may be anything. */
export const kindsOf = (use: string, pin: string): FileKind[] => (/\/(image-file|picture)@/.test(use) ? ['image'] : /\/video-file@/.test(use) ? ['film'] : /\/scene-file@/.test(use) ? ['scene'] : /^Film/.test(pin) ? ['film', 'image'] : KINDS);
/** Everything there is. */
export const filesThere = async (side: FilesSide): Promise<Set<string>> => new Set((await Promise.all(KINDS.map(k => side.list(k).catch(() => [])))).flat().map(f => f.file));

interface Item { kind: FileKind; file: string; size?: number }
function useList(side: FilesSide | undefined, kinds: FileKind[]): { items: Item[] | null; wrong: string } {
  const [l, setL] = useState<{ items: Item[] | null; wrong: string }>({ items: null, wrong: '' }), key = kinds.join();
  useEffect(() => {
    if (!side) return;
    let on = true, turn = 0;
    const ask = () => { const mine = ++turn, put = (x: typeof l) => { if (on && mine === turn) setL(x); }; Promise.all(kinds.map(async kind => (await side.list(kind)).map(f => ({ kind, ...f })))).then(x => put({ items: x.flat(), wrong: '' }), (e: unknown) => put({ items: null, wrong: e instanceof Error ? e.message : String(e) })); };
    ask(); const off = side.onChange?.(ask);
    return () => { on = false; off?.(); };
  }, [side, key]);
  return l;
}
const mb = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);

export function FileField({ value, label, kinds, onChange }: { value: string; label: string; kinds: FileKind[]; onChange: (file: string | null) => void }) {
  const side = useContext(FilesContext), look = useContext(Look), { items, wrong } = useList(side, kinds), button = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null), [done, setDone] = useState<number | null>(null), [says, setSays] = useState(''), stop = useRef<AbortController | null>(null), change = useRef(onChange);
  change.current = onChange;
  const close = (back = true) => { stop.current?.abort(); stop.current = null; setDone(null); setSays(''); setAt(null); if (back) button.current?.focus({ preventScroll: true }); }, shut = useRef(close);
  shut.current = close;
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!at) return;
    const e = box.current!;
    // The box itself while the list is still on its way: Enter must not find *No file* there.
    if (!e.contains(document.activeElement) || document.activeElement === e) { const to = items === null && !wrong ? e : e.querySelector<HTMLElement>('.on') ?? e.querySelector<HTMLElement>('[data-file]') ?? e.querySelector<HTMLElement>('.bring') ?? e; to.focus({ preventScroll: true }); if (to !== e) to.scrollIntoView({ block: 'nearest' }); }
    const away = (p: PointerEvent) => { if (!e.contains(p.target as Node) && !button.current?.contains(p.target as Node)) shut.current(false); };
    addEventListener('pointerdown', away, true); return () => removeEventListener('pointerdown', away, true);
  }, [at, items === null, wrong, done === null]);
  // A host that has no files to offer: the name is written by hand.
  if (!side) return <Txt label={label} value={value} onDone={v => onChange(v || null)} />;
  const open = () => { if (at) return close(); const r = button.current!.getBoundingClientRect(); setAt({ left: Math.max(8, Math.min(r.left, innerWidth - 268)), ...(r.bottom + 270 < innerHeight ? { top: r.bottom + 4 } : { bottom: innerHeight - r.top + 4 }) }); };
  const take = (file: string | null) => { close(); if (file !== (value || null)) change.current(file); };
  const bring = async (kind: FileKind) => {
    const c = stop.current = new AbortController(); setSays(''); setDone(0);
    const r = await side.bring!(kind, { signal: c.signal, progress: (n, total) => { if (!c.signal.aborted) setDone(total > 0 ? n / total : 0); } }).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    if (c.signal.aborted) return;
    stop.current = null; setDone(null);
    if (r.ok) take(r.file); else setSays(r.reason);
  };
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const l = [...box.current!.querySelectorAll('button')], i = l.indexOf(document.activeElement as HTMLButtonElement), to = ({ ArrowDown: i + 1, ArrowUp: i - 1 } as Record<string, number>)[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') close(); else if (to !== undefined) l[(to + l.length) % l.length]?.focus(); else return;
    e.preventDefault();
  };
  const gone = value !== '' && items !== null && !items.some(i => i.file === value);
  return <span className="of-file"><button ref={button} className={`file ${gone ? 'gone' : ''}`} disabled={look} aria-label={label} aria-haspopup="listbox" aria-expanded={!!at} title={value || undefined} onClick={open}><span>{value ? plainName(value) : 'choose…'}</span></button>
    {gone && <span className="problem error" role="alert">{plainName(value)} is not in this piece</span>}
    {at && <div ref={box} className="files" role="dialog" aria-label={`${label}: a file`} tabIndex={-1} style={at} onKeyDown={key}>
      {wrong ? <p className="mute">{wrong}</p> : items === null ? <p className="mute">…</p> : !items.length && <p className="mute">No {kinds.length > 1 ? 'file' : NAMES[kinds[0]!]} in this piece yet</p>}
      <div role="listbox" aria-label={label}>{items?.map(i => { const url = i.kind === 'image' ? side.url?.(i.file) : null; return <button key={i.file} role="option" aria-selected={i.file === value} className={i.file === value ? 'on' : ''} data-file={i.file} title={i.file} onClick={() => take(i.file)}>{url ? <img src={url} alt="" /> : null}<span>{plainName(i.file)}</span>{i.size !== undefined && <small>{mb(i.size)}</small>}</button>; })}</div>
      {value && <button className="none-of" onClick={() => take(null)}>No file</button>}
      {side.bring && (done === null ? kinds.map(k => <button key={k} className="bring" data-bring={k} onClick={() => void bring(k)}>{kinds.length > 1 ? `${k === 'image' ? 'An' : 'A'} ${NAMES[k]} from this computer…` : 'From this computer…'}</button>) : <div className="copying" role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Copying"><i style={{ width: `${done * 100}%` }} /><span>Copying… {Math.round(done * 100)} %</span></div>)}
      {says && <p className="problem error" role="alert">{says}</p>}</div>}</span>;
}
