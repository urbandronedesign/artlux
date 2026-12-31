// A file of the piece is chosen from a list, never typed. The files themselves belong to the host: here is only their name, as it stands in the pin.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { isFontPin, PICTURE_FOLDER, TABLE_FILE } from '@artlux/ix-contracts';
import type { FilmSoundInfo } from '@artlux/ix-contracts';
import { useApi } from './api.ts';
import { Look, Txt } from './fields.tsx';
import { ContentContext, hasContent, received, showContent } from './library-page.tsx';

export type FileKind = 'film' | 'image' | 'drawing' | 'model' | 'scene' | 'font' | 'sound' | 'sky' | 'table' | /** One with pictures in it. Nobody brings it from here: it is made on the page *Content*. */ 'folder';
export type FileOnly = Exclude<FileKind, 'folder'>;
export interface FilesSide {
  /** The files of the open project that fit, by the name that is written in the pin: `assets/x.mp4`. Rejects with an Error in words. */
  list(kind: FileKind): Promise<{ file: string; size?: number }[]>;
  /** The folder has changed on the disk. `names`: which files; a folder stands for all below it. Without them: any. */
  onChange?(f: (names?: string[]) => void): () => void;
  /** A small picture of it. */
  url?(file: string): string | null;
  /** Asks for a file of this PC and copies it into the project. An empty `reason`: the author gave up. Absent: only what is there. */
  bring?(kind: FileOnly, o: { signal: AbortSignal; progress(done: number, total: number): void }): Promise<{ ok: true; file: string } | { ok: false; reason: string }>;
  /** Length and size. `ms` 0: an image. Rejects with an Error in words. Kept by the host, so it may be asked freely. */
  about?(file: string): Promise<Info>;
  /** A small picture, 90 px high, at `ms` of the film. Null: there is none. Given up with the signal. The bitmap stays the host's: draw it, never close it. */
  thumb?(file: string, ms: number, signal: AbortSignal): Promise<ImageBitmap | null>;
  /** A file that was dropped from the computer: copied as `bring` does; its kind comes from its name. */
  drop?(file: File, o: { signal: AbortSignal; progress(done: number, total: number): void }): Promise<{ ok: true; file: string; kind: FileOnly } | { ok: false; reason: string }>;
}
export interface Info { ms: number; width: number; height: number; /** As on the page *Content*. */ sound?: FilmSoundInfo | null }
/** Live pictures of other programs and machines. */
export interface FeedsSide {
  /** Who sends now. `why`: this PC cannot, in words. Asked again about every 3 s while the list is open. */
  senders(from: 'ndi' | 'spout'): Promise<{ names: string[]; why: string | null }>;
  /** The newest picture, small. Asked in each image while it is in sight: that keeps the receiver open. */
  picture(from: 'ndi' | 'spout', source: string): { image: CanvasImageSource; width: number; height: number } | null;
}
export const FeedsContext = createContext<FeedsSide | undefined>(undefined);
export const FilesContext = createContext<FilesSide | undefined>(undefined);
export const KINDS: FileKind[] = ['film', 'image', 'drawing', 'model', 'scene'];
const NAMES: Record<FileKind, string> = { film: 'film', image: 'image', drawing: 'drawing (SVG)', model: '3D model', scene: '3D scene', font: 'font', sound: 'sound', sky: 'sky (HDR)', table: 'table (CSV)', folder: 'folder with pictures' };
export const plainName = (file: string) => file.split(/[\\/]/).pop() || file;
/** What a pin plays. An input of a block may be anything, but no model: that never travels as a file, only *Model* reads it. */
export const kindsOf = (use: string, pin: string): FileKind[] => (/\/(image-file|picture)@/.test(use) ? ['image'] : /\/svg-file@/.test(use) || /^Icon File/.test(pin) ? ['drawing'] : /\/video-file@/.test(use) ? ['film'] : /\/scene-file@/.test(use) ? ['scene'] : /\/model-file@/.test(use) ? ['model'] : /\/skybox-light@/.test(use) ? ['sky'] : use === TABLE_FILE ? ['table'] : use === PICTURE_FOLDER ? ['folder'] : isFontPin(use, pin) ? ['font'] : /\/audio-player@/.test(use) ? ['sound'] : /^Film/.test(pin) ? ['film', 'image'] : /^Table/.test(pin) ? ['table'] : /^Folder/.test(pin) ? ['folder'] : ['film', 'image', 'scene']);
/** Everything there is. */
export const filesThere = async (side: FilesSide): Promise<Set<string>> => new Set((await Promise.all([...KINDS, 'font' as const, 'sound' as const, 'sky' as const, 'table' as const, 'folder' as const].map(k => side.list(k).catch(() => [])))).flat().map(f => f.file));

interface Item { kind: FileKind; file: string; size?: number }
export function useList(side: FilesSide | undefined, kinds: FileKind[]): { items: Item[] | null; wrong: string } {
  const [l, setL] = useState<{ items: Item[] | null; wrong: string }>({ items: null, wrong: '' }), key = kinds.join();
  useEffect(() => {
    if (!side) return;
    let on = true, turn = 0;
    const ask = () => { const mine = ++turn, put = (x: typeof l) => { if (on && mine === turn) setL(x); }; Promise.all(kinds.map(async kind => (await side.list(kind)).map(f => ({ kind, ...f })))).then(x => put({ items: x.flat(), wrong: '' }), (e: unknown) => put({ items: null, wrong: e instanceof Error ? e.message : String(e) })); };
    ask(); const off = side.onChange?.(() => ask());
    return () => { on = false; off?.(); };
  }, [side, key]);
  return l;
}
export const mb = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);

/** What one sees in a list of files. Of a film: its beginning. */
export function Small({ file, kind }: { file: string; kind: FileKind }) {
  const side = useContext(FilesContext), content = useContext(ContentContext), [url, setUrl] = useState<string | null>(null), pic = useRef<HTMLCanvasElement>(null), flat = kind === 'film' || kind === 'image' || kind === 'drawing' || kind === 'font', drawn = flat && kind !== 'font' && !content && !!side?.thumb;
  useEffect(() => {
    const c = new AbortController(); setUrl(kind === 'image' || kind === 'drawing' ? side?.url?.(file) ?? null : null);
    if (content && flat) void content.picture(file).then(u => { if (u && !c.signal.aborted) setUrl(u); }, () => {});
    else if (drawn) void side!.thumb!(file, 0, c.signal).then(m => { const e = pic.current; if (m && e && !c.signal.aborted) { e.width = Math.round((m.width / m.height) * 48); e.height = 48; e.getContext('2d')?.drawImage(m, 0, 0, e.width, 48); } }, () => {});
    return () => c.abort();
  }, [side, content, file, kind]);
  return url ? <img src={url} alt="" /> : drawn ? <canvas ref={pic} width={1} height={1} aria-hidden /> : content ? <i className="no-pic" /> : null;
}
/** `other`: a value that is no file may stand here too: the name of a font. `none`: what stands here without one. */
export function FileField({ value, label, kinds, onChange, none, other }: { value: string; label: string; kinds: FileKind[]; onChange: (file: string | null) => void; none?: string; other?: string }) {
  const api = useApi(), content = useContext(ContentContext), side = useContext(FilesContext), look = useContext(Look), { items, wrong } = useList(side, kinds), button = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null), [done, setDone] = useState<number | null>(null), [says, setSays] = useState(''), stop = useRef<AbortController | null>(null), change = useRef(onChange);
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
  const bring = async (kind: FileOnly) => {
    const c = stop.current = new AbortController(); setSays(''); setDone(0);
    const r = await side.bring!(kind, { signal: c.signal, progress: (n, total) => { if (!c.signal.aborted) setDone(total > 0 ? n / total : 0); } }).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    if (c.signal.aborted) return;
    stop.current = null; setDone(null);
    if (r.ok) take(r.file); else setSays(r.reason);
  };
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const l = [...box.current!.querySelectorAll('button')], i = l.indexOf(document.activeElement as HTMLButtonElement), to = ({ ArrowDown: i + 1, ArrowUp: i - 1 } as Record<string, number>)[e.key];
    // A name that was written has closed the list and given the focus to its button: the same Enter would open it again.
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); return; }
    if (e.key === 'Escape' || e.key === 'Tab') close(); else if (to !== undefined) l[(to + l.length) % l.length]?.focus(); else return;
    e.preventDefault();
  };
  const drop = (e: React.DragEvent) => {
    e.currentTarget.classList.remove('land'); if (look || !hasContent(e.dataTransfer)) return; e.preventDefault(); e.stopPropagation();
    const c = stop.current = new AbortController();
    void received(e.dataTransfer, side, api.say, { signal: c.signal, progress: d => { if (d !== null) api.say(`Copying… ${Math.round(d * 100)} %`); } }).then(l => { if (!l) return; const t = l.find(x => 'file' in x && kinds.includes(x.kind)); if (t && 'file' in t) take(t.file); else api.say(`${kinds.length > 1 ? 'A file' : `${kinds[0] === 'image' ? 'An' : 'A'} ${NAMES[kinds[0]!]}`} belongs here`); });
  };
  const gone = value !== '' && (!other || value.startsWith('assets/')) && items !== null && !items.some(i => i.file === value);
  return <span className="of-file" onDragOver={e => { if (look || !hasContent(e.dataTransfer)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; e.currentTarget.classList.add('land'); }} onDragLeave={e => e.currentTarget.classList.remove('land')} onDrop={drop}><button ref={button} className={`file ${gone ? 'gone' : ''}`} disabled={look} aria-label={label} aria-haspopup="listbox" aria-expanded={!!at} title={value || undefined} onClick={open}><span>{value ? plainName(value) : none ?? 'choose…'}</span></button>
    {gone && <span className="problem error" role="alert">{plainName(value)} is not in this project</span>}
    {at && <div ref={box} className="files" role="dialog" aria-label={`${label}: a file`} tabIndex={-1} style={at} onKeyDown={key}>
      {wrong ? <p className="mute">{wrong}</p> : items === null ? <p className="mute">…</p> : !items.length && <p className="mute">No {kinds.length > 1 ? 'file' : NAMES[kinds[0]!]} in this project yet</p>}
      <div role="listbox" aria-label={label}>{items?.map(i => (<button key={i.file} role="option" aria-selected={i.file === value} className={i.file === value ? 'on' : ''} data-file={i.file} title={i.file} onClick={() => take(i.file)}><Small file={i.file} kind={i.kind} /><span>{plainName(i.file)}</span>{i.size !== undefined && <small>{mb(i.size)}</small>}</button>))}</div>
      {value && <button className="none-of" onClick={() => take(null)}>{none ?? 'No file'}</button>}
      {side.bring && (done === null ? kinds.filter((k): k is FileOnly => k !== 'folder').map(k => <button key={k} className="bring" data-bring={k} onClick={() => void bring(k)}>{kinds.length > 1 ? `${k === 'image' ? 'An' : 'A'} ${NAMES[k]} from this computer…` : 'From this computer…'}</button>) : <div className="copying" role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Copying"><i style={{ width: `${done * 100}%` }} /><span>Copying… {Math.round(done * 100)} %</span></div>)}
      {content && <button className="bring" data-content onClick={() => { close(false); showContent(api); }}>Content…</button>}
      {other && <Txt label={other} value={value.startsWith('assets/') ? '' : value} empty={other} onDone={v => { if (v.trim()) take(v.trim()); }} />}
      {says && <p className="problem error" role="alert">{says}</p>}</div>}</span>;
}
