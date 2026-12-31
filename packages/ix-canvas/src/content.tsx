// How a content comes onto a Timeline: from the menu, from the computer, from what the node has already. All of it is one step to undo.
import { useContext, useEffect, useRef, useState } from 'react';
import type { Edit, Id, Ms, Project, Tracks } from '@artlux/ix-contracts';
import { applyEdits, clipOf, setClip } from '@artlux/ix-project';
import { useApi } from './api.ts';
import type { CanvasApi } from './api.ts';
import { Txt } from './fields.tsx';
import { FeedsContext, FilesContext, mb, plainName, Small, useList } from './files.tsx';
import type { FilesSide, Info } from './files.tsx';
import { bring, contentOf, contentTitle, FILM_FILE, IMAGE_FILE, lineAt, NDI, putClip, SPOUT, tracksEdit, withSpans } from './line.ts';
import type { Wanted } from './line.ts';
import type { Thing } from '@artlux/ix-content/uses';
import { hasTable } from './room.ts';

/** One Timeline, seen through one copy of its block. */
export interface LineHere { path: string; node: Id; trail: Id[] }

// ── how long a film is ──────────────────────────────────────────────
const ears = new Set<() => void>(), stamps = new Map<string, number>();
/** Another number when the file has changed on the disk: its pictures are drawn again. */
export const stampOf = (file: string) => stamps.get(file) ?? 0;
const asked = new WeakMap<FilesSide, Map<string, Promise<Info | null>>>(), told = new WeakMap<FilesSide, Map<string, Info>>();
export const infoNow = (side: FilesSide | undefined, file: string | undefined): Info | undefined => (side && file !== undefined ? told.get(side)?.get(file) : undefined);
export function infoOf(side: FilesSide | undefined, file: string): Promise<Info | null> {
  if (!side?.about) return Promise.resolve(null);
  let a = asked.get(side), t = told.get(side);
  if (!a || !t) {
    const was = a = new Map(), knew = t = new Map(); asked.set(side, a); told.set(side, t);
    // As long as the side lives: it is one per open project, and holds this alone.
    side.onChange?.(names => { for (const f of [...was.keys()]) if (!names || names.some(n => f === n || f.startsWith(`${n}/`))) { was.delete(f); knew.delete(f); stamps.set(f, stampOf(f) + 1); } for (const f of [...ears]) f(); });
  }
  // What failed is asked again next time: the file may be there by then.
  let r = a.get(file);
  if (!r) a.set(file, r = side.about(file).then(i => { if (a.get(file) === r) t.set(file, i); return i; }, () => { if (a.get(file) === r) a.delete(file); return null; }));
  return r;
}
/** Grows as the answers come. */
export function useInfos(files: readonly string[]): number {
  const side = useContext(FilesContext), [n, more] = useState(0), [turn, again] = useState(0), key = files.join('\n');
  useEffect(() => { const f = () => { again(x => x + 1); more(x => x + 1); }; ears.add(f); return () => void ears.delete(f); }, []);
  useEffect(() => { let on = true; for (const f of files) if (!infoNow(side, f)) void infoOf(side, f).then(i => { if (on && i) more(x => x + 1); }); return () => { on = false; }; }, [side, key, turn]);
  return n;
}

// ── one change, one step ────────────────────────────────────────────
/** From the tracks as they are now, not as they were when the hand began: nobody else's change is lost. False: nothing was changed. */
export function changeLine(api: CanvasApi, at: LineHere, op: (t: Tracks) => Tracks, more: Edit[] = [], merge?: string): boolean {
  if (api.readOnly) return api.send([]);
  const l = lineAt(api.project, at.path, at.node, api.pins);
  if (!l?.tracks) return false;
  const next = op(l.tracks);
  if (next === l.tracks) return more.length > 0 && api.send(more, merge);
  return api.send([tracksEdit(at.path, at.node, withSpans(next, pin => infoNow(api.files, contentOf(api.project, at.path, at.trail, at.node, pin).file)?.ms)), ...more], merge);
}
export const STILL: Ms = 5000;
/** At `at`, one after the other; or, with `clip`, that clip gets this content. */
export async function addContents(api: CanvasApi, here: LineHere, wanted: readonly Wanted[], at: Ms, o: { track?: Id | undefined; clip?: Id | undefined } = {}): Promise<void> {
  if (api.readOnly) return void api.send([]);
  const late = new Promise<null>(r => setTimeout(() => r(null), 4000)), infos = await Promise.all(wanted.map(w => ('file' in w ? Promise.race([infoOf(api.files, w.file), late]) : null)));
  let p: Project = api.project, where = at;
  const edits: Edit[] = [], says: string[] = [], ids: Id[] = [], first = lineAt(p, here.path, here.node, api.pins), bare = !first?.tracks?.tracks.some(k => k.kind === 'pictures' && k.clips.length);
  for (const [i, w] of wanted.entries()) {
    const l = lineAt(p, here.path, here.node, api.pins);
    if (!l?.tracks) return;
    const into = o.clip !== undefined ? clipOf(l.tracks, o.clip)?.in : undefined, b = bring(p, here.path, here.node, l.tracks, w, into, api.pins), ms = infos[i]?.ms;
    let next = b.tracks;
    if (o.clip !== undefined) { next = setClip(next, o.clip, { in: b.input, from: undefined, span: undefined, ...(!ms && { again: undefined }) }); ids.push(o.clip); } else {
      const r = putClip(next, b.input, where, ms || STILL, o.track);
      if (r.id === null) { api.say('There is no room for one more'); return; }
      next = r.tracks; ids.push(r.id); const c = clipOf(next, r.id)!; where = c.start + c.length;
    }
    const batch = [tracksEdit(here.path, here.node, withSpans(next, pin => (pin === b.input ? ms || undefined : infoNow(api.files, contentOf(p, here.path, here.trail, here.node, pin).file)?.ms))), ...b.edits], r = applyEdits(p, batch, api.pins);
    if (!r.ok) { api.say(r.reason); return; }
    edits.push(...batch); p = r.project;
    if (b.says) says.push(b.says);
  }
  // The first film on a Timeline without a clip: it is as long as the film. After that no clip ever changes Length.
  if (bare && o.clip === undefined && infos.some(i => i?.ms)) edits.push({ do: 'setSetting', graph: here.path, id: here.node, name: 'Length', value: Math.round(where) });
  if (api.send(edits)) { api.select({ is: 'things', ...here, ids }); if (says.length) api.say(says.at(-1)!); }
}
/** Contents that were let go on it, all as one step. */
export async function dropContents(api: CanvasApi, here: LineHere, things: readonly Thing[], at: Ms, track: Id | undefined): Promise<void> {
  const wanted = things.flatMap((t): Wanted[] => (!('file' in t) ? [{ use: t.from === 'ndi' ? NDI : SPOUT, source: t.source }] : t.kind === 'scene' || t.kind === 'model' || t.kind === 'font' || t.kind === 'sound' || t.kind === 'drawing' || t.kind === 'sky' || t.kind === 'table' ? [] : [{ use: t.kind === 'film' ? FILM_FILE : IMAGE_FILE, file: t.file }]));
  if (wanted.length) await addContents(api, here, wanted, at, { track });
  if (wanted.length < things.length) api.say(things.some(t => 'file' in t && t.kind === 'sound') ? 'A sound cannot lie on a Timeline: an AudioPlayer plays it, and an event track can start it' : things.some(t => 'file' in t && t.kind === 'font') ? 'A font cannot lie on a Timeline: a Text [2D] writes with it' : things.some(t => 'file' in t && t.kind === 'table') ? 'A table cannot lie on a Timeline: a TableFile gives its values' : things.some(t => 'file' in t && t.kind === 'sky') ? 'A sky cannot lie on a Timeline: a SkyboxLight brings it into a 3D scene' : things.some(t => 'file' in t && t.kind === 'model') ? 'A 3D model cannot lie on a Timeline: a Renderer [3D] draws it' : things.some(t => 'file' in t && t.kind === 'drawing') ? 'An SVG drawing cannot lie on a Timeline: a Renderer [2D] draws it, and its Picture can' : `A 3D scene cannot lie on a Timeline: a ${hasTable(api.project) ? 'Table or a Screen' : 'Screen'} shows it`);
}

// ── the menu ────────────────────────────────────────────────────────
const TABS = [['film', 'Film'], ['image', 'Image'], ['ndi', 'NDI'], ['spout', 'Spout'], ['here', 'Here already']] as const;
type Tab = (typeof TABS)[number][0];
let last: Tab = 'film';
export interface MenuAt { left: number; top?: number; bottom?: number }
/** Beside a button or a point, never outside the window. */
export function menuAt(x: number, y: number, below = y, wide = 292, high = 300): MenuAt { return { left: Math.max(8, Math.min(x, innerWidth - wide - 8)), ...(below + high < innerHeight ? { top: below + 4 } : { bottom: Math.max(8, Math.min(innerHeight - y + 4, innerHeight - high - 8)) }) }; }
/** A box over the page that has the keys while it is open. */
export function Pop({ at, label, className, onClose, children }: { at: MenuAt; label: string; className?: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const e = box.current!, was = document.activeElement, away = (p: PointerEvent) => { if (!e.contains(p.target as Node)) shut.current(); };
    if (!e.contains(document.activeElement)) (e.querySelector<HTMLElement>('[data-first]') ?? e).focus({ preventScroll: true });
    addEventListener('pointerdown', away, true);
    return () => { removeEventListener('pointerdown', away, true); if ((document.activeElement === document.body || e.contains(document.activeElement)) && was instanceof HTMLElement) (was.isConnected ? was : document.querySelector<HTMLElement>('.tl'))?.focus({ preventScroll: true }); };
  }, []);
  const key = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement, text = t.matches('input:not([type=color],[type=checkbox])');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (text || ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key))) return;
    e.stopPropagation();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const l = [...box.current!.querySelectorAll<HTMLElement>('button,select,input,[role=spinbutton]')], i = l.indexOf(t);
    if (t.matches('[role=spinbutton],select')) return;
    l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus(); e.preventDefault();
  };
  return <div ref={box} className={`files pop ${className ?? ''}`} role="dialog" aria-label={label} tabIndex={-1} style={at} onKeyDown={key} onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>{children}</div>;
}
export function ContentMenu({ here, at, time, track, clip, onClose }: { here: LineHere; at: MenuAt; time: Ms; track?: Id | undefined; clip?: Id | undefined; onClose: () => void }) {
  const api = useApi(), side = useContext(FilesContext), feeds = useContext(FeedsContext), [tab, setTab] = useState<Tab>(last), [done, setDone] = useState<number | null>(null), [says, setSays] = useState(''), stop = useRef<AbortController | null>(null);
  const live = tab === 'ndi' || tab === 'spout', { items, wrong } = useList(tab === 'film' || tab === 'image' ? side : undefined, [tab === 'image' ? 'image' : 'film']), [there, setThere] = useState<{ names: string[]; why: string | null } | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!live || !feeds) return;
    let on = true;
    const ask = () => void feeds.senders(tab).then(x => { if (on) setThere(x); }, (e: unknown) => { if (on) setThere({ names: [], why: e instanceof Error ? e.message : String(e) }); });
    setThere(null); ask(); const h = setInterval(ask, 3000);
    return () => { on = false; clearInterval(h); };
  }, [tab, live, feeds]);
  const add = (w: Wanted) => { onClose(); void addContents(api, here, [w], time, { track, clip }); }, file = (f: string) => add({ use: tab === 'image' ? IMAGE_FILE : FILM_FILE, file: f }), sender = (source: string) => source && add({ use: tab === 'ndi' ? NDI : SPOUT, source });
  /** An input that is there: no new node, only a clip. */
  const reuse = (pin: string, ms: Ms | undefined) => { onClose(); let id: Id | null | undefined = clip; if (changeLine(api, here, t => { if (clip !== undefined) return setClip(t, clip, { in: pin, from: undefined, span: undefined }); const r = putClip(t, pin, time, ms || STILL, track); id = r.id; return r.tracks; }) && id != null) api.select({ is: 'things', ...here, ids: [id] }); };
  const fromPc = async () => {
    const c = stop.current = new AbortController(); setSays(''); setDone(0);
    const r = await side!.bring!(tab as 'film' | 'image', { signal: c.signal, progress: (n, all) => { if (!c.signal.aborted) setDone(all > 0 ? n / all : 0); } }).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    if (c.signal.aborted) return;
    setDone(null);
    if (r.ok) file(r.file); else setSays(r.reason);
  };
  const inputs = tab === 'here' ? (lineAt(api.project, here.path, here.node, api.pins)?.tracks?.inputs ?? []).map(pin => ({ pin, c: contentOf(api.project, here.path, here.trail, here.node, pin) })) : [];
  return <Pop at={at} label="A content for the Timeline" onClose={onClose}>
    <div className="tabs" role="tablist">{TABS.map(([k, name]) => <button key={k} role="tab" aria-selected={tab === k} data-first={tab === k || undefined} className={tab === k ? 'on' : ''} onClick={() => { last = k; setSays(''); setTab(k); }}>{name}</button>)}</div>
    {(tab === 'film' || tab === 'image') && (!side ? <Txt label={`Name of the ${tab}`} value="" empty="assets/…" onDone={f => f && file(f)} /> : <>
      {wrong ? <p className="mute">{wrong}</p> : items === null ? <p className="mute">…</p> : !items.length && <p className="mute">No {tab} in this project yet</p>}
      <div>{items?.map(i => (<button key={i.file} data-file={i.file} title={i.file} onClick={() => file(i.file)}><Small file={i.file} kind={i.kind} /><span>{plainName(i.file)}</span>{i.size !== undefined && <small>{mb(i.size)}</small>}</button>))}</div>
      {side.bring && (done === null ? <button className="bring" onClick={() => void fromPc()}>From this computer…</button> : <div className="copying" role="progressbar" aria-label="Copying" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}><i style={{ width: `${done * 100}%` }} /><span>Copying… {Math.round(done * 100)} %</span></div>)}</>)}
    {live && <>{feeds && (there === null ? <p className="mute">…</p> : there.why ? <p className="mute">{there.why}</p> : !there.names.length && <p className="mute">Nobody sends now</p>)}
      <div>{there?.names.map(n => <button key={n} data-sender={n} onClick={() => sender(n)}><span>{n}</span><small>live</small></button>)}</div>
      <Txt label="Name of a sender" value="" empty="Name of a sender" onDone={sender} /></>}
    {tab === 'here' && <div>{inputs.map(({ pin, c }) => <button key={pin} data-input={pin} onClick={() => reuse(pin, infoNow(side, c.file)?.ms)}><span>{pin}</span><small>{c.kind === 'none' ? 'nothing yet' : contentTitle(c)}</small></button>)}</div>}
    {says && <p className="problem error" role="alert">{says}</p>}</Pop>;
}
