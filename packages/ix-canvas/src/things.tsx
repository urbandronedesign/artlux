// Details of what is chosen on a Timeline: a clip, a key, a mark, a track, or several.
import { useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Colour, Project, Tracks } from '@artlux/ix-contracts';
import { graphAt, moveClip, moveThings, removeThings, removeTrack, setClip, setKey, setTrack, trimClip } from '@artlux/ix-project';
import { useApi } from './api.ts';
import type { Selection } from './api.ts';
import { changeLine, ContentMenu, infoNow, menuAt, useInfos } from './content.tsx';
import type { LineHere, MenuAt } from './content.tsx';
import { easePath, easeText, SHAPES, WAYS } from './curve.ts';
import { Act, Look, Num, Tick, Txt, ValueField } from './fields.tsx';
import { FilesContext } from './files.tsx';
import { contentOf, contentTitle, lineAt, thingOf } from './line.ts';
import type { Thing } from './line.ts';
import { keyText } from './model.ts';

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="row"><span className="k" title={label}>{label}</span>{children}</div>;
const Curve = ({ e, w = 26, h = 18 }: { e: string; w?: number; h?: number }) => <svg className="ez" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden><path d={easePath(e, w, h)} /></svg>;
/** The way from this key to the next: linear and hold, then a row for each of the three ways. */
export function EaseGrid({ value, onPick }: { value: string | undefined; onPick: (e: string) => void }) {
  const look = useContext(Look), one = (e: string) => <button key={e} disabled={look} className={(value ?? 'linear') === e ? 'on' : ''} aria-pressed={(value ?? 'linear') === e} aria-label={easeText(e)} title={easeText(e)} data-ease={e} onClick={() => onPick(e)}><Curve e={e} /></button>;
  return <div className="eases" role="group" aria-label="Ease"><div>{one('linear')}{one('hold')}<span className="mute">{easeText(value)}</span></div>
    {WAYS.map(([w, name]) => <section key={w}><small>{name}</small><div>{SHAPES.map(s => one(`${w}${s}`))}</div></section>)}</div>;
}
export function KeyFields({ here, thing }: { here: LineHere; thing: Extract<Thing, { is: 'key' }> }) {
  const api = useApi(), { track, key } = thing, put = (c: Parameters<typeof setKey>[2], merge?: string) => changeLine(api, here, t => setKey(t, key.id, c), [], merge), last = track.keys.at(-1)?.id === key.id;
  return <>
    <Row label="Value">{track.kind === 'value' ? <Num label="Value" min={track.min} max={track.max} {...(track.unit !== undefined && { unit: track.unit })} value={key.v as number} onChange={(v, m) => put({ v }, m)} /> : <ValueField kind="colour" label="Colour" value={key.v as Colour} onChange={(v, m) => put({ v: v as Colour }, m)} />}</Row>
    <Row label="Time"><Num label="Time" min={0} unit="ms" value={key.t} onChange={(t, m) => put({ t }, m)} /></Row>
    {last ? <p className="mute">The last key: its value stays.</p> : <EaseGrid value={key.ease} onPick={ease => put({ ease })} />}</>;
}
export function ThingsPanel({ project, sel }: { project: Project; sel: Extract<Selection, { is: 'things' }> }) {
  const api = useApi(), line = lineAt(project, sel.path, sel.node, api.pins), t = line?.tracks, all = useMemo(() => (t ? sel.ids.map(id => thingOf(t, id)).filter(x => x !== null) : []), [t, sel.ids]);
  if (!t || !all.length) return <p className="mute">Select a clip, a key or a track.</p>;
  const here: LineHere = sel, change = (op: (t: Tracks) => Tracks, merge?: string) => changeLine(api, here, op, [], merge), one = all.length === 1 ? all[0]! : null;
  const twice = () => api.line.current?.key({ key: 'd', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, preventDefault() {}, stopPropagation() {} });
  const remove = () => { if (change(t => all.reduce((x, y) => (y.is === 'track' ? removeTrack(x, y.track.id) : x), removeThings(t, sel.ids)))) api.select(null); };
  const locked = all.some(x => x.track.locked && x.is !== 'track'), ends = <p className="buttons">{one?.is !== 'track' && !locked && <Act title={keyText('Ctrl+D')} onClick={twice}>Duplicate</Act>}{!locked && <Act title="Delete" onClick={remove}>Remove</Act>}</p>, says = locked && <p className="mute">Its track is locked.</p>;
  if (!one) { const keys = all.filter(x => x.is === 'key'); return <><h3>{all.length} chosen</h3>{says}{!locked && keys.length === all.length && <EaseGrid value={keys.every(k => k.key.ease === keys[0]!.key.ease) ? keys[0]!.key.ease : ''} onPick={ease => change(t => keys.reduce((x, k) => setKey(x, k.key.id, { ease }), t))} />}{ends}</>; }
  if (one.is === 'clip') return <OneClip key={one.clip.id} project={project} here={here} thing={one} says={says} ends={ends} />;
  if (one.is === 'key') return <><h3>Key</h3><p className="mute">On {one.track.name}</p>{says}{!locked && <KeyFields key={one.key.id} here={here} thing={one} />}{ends}</>;
  if (one.is === 'mark') { const id = one.mark.id; return <><h3>Mark</h3><p className="mute">{one.track.name} fires when the head passes it.</p>{says}{!locked && <Row label="Time"><Num label="Time" min={0} unit="ms" value={one.mark.t} onChange={(v, m) => change(t => { const x = thingOf(t, id); return x?.is === 'mark' ? moveThings(t, [id], v - x.mark.t) : t; }, m)} /></Row>}{ends}</>; }
  const { track } = one, set = (c: Parameters<typeof setTrack>[2], merge?: string) => change(t => setTrack(t, track.id, c), merge), unit = track.kind === 'value' && track.unit !== undefined ? { unit: track.unit } : {};
  return <><label className="title">Track<Txt label="Name of the track" value={track.name} onDone={name => name && set({ name })} /></label>
    <p className="mute">{track.kind === 'pictures' ? 'What is higher lies in front.' : `Its name is an output of the node${track.kind === 'events' ? ': it fires at each mark' : ''}.`}</p>
    {track.kind === 'value' && <><Row label="From"><Num label="From" value={track.min} {...unit} onChange={(min, m) => set({ min }, m)} /></Row><Row label="To"><Num label="To" value={track.max} {...unit} onChange={(max, m) => set({ max }, m)} /></Row><Row label="Unit"><Txt label="Unit" value={track.unit ?? ''} onDone={u => set({ unit: u })} /></Row></>}
    {track.kind === 'pictures' && <Tick on={!!track.hidden} onPut={hidden => set({ hidden })}>Hidden</Tick>}<Tick on={!!track.locked} onPut={l => set({ locked: l })}>Locked</Tick>{ends}</>;
}
function OneClip({ project, here, thing: { track, clip }, says, ends }: { project: Project; here: LineHere; thing: Extract<Thing, { is: 'clip' }>; says: ReactNode; ends: ReactNode }) {
  const api = useApi(), side = useContext(FilesContext), c = contentOf(project, here.path, here.trail, here.node, clip.in), [menu, setMenu] = useState<MenuAt | null>(null), film = c.kind === 'film';
  useInfos(film ? [c.file!] : []);
  const ms = film ? infoNow(side, c.file)?.ms ?? clip.span : undefined, put = (op: (t: Tracks) => Tracks, merge?: string) => changeLine(api, here, op, [], merge), set = (x: Parameters<typeof setClip>[2], merge?: string) => put(t => setClip(t, clip.id, x), merge);
  const NAME = { film: 'Film', image: 'Image', live: `Live, ${c.from === 'ndi' ? 'NDI' : 'Spout'}`, picture: 'Picture', none: 'No content' }[c.kind], num = (label: string, value: number, change: (v: number, m?: string) => void, more: { min?: number; max?: number } = {}) => <Row label={label}><Num label={label} min={0} unit="ms" {...more} value={value} onChange={change} /></Row>;
  const inside = film ? infoNow(side, c.file)?.sound : undefined, hint = inside === null ? 'This film has no sound.' : inside?.wrong ? inside.wrong : graphAt(project, here.path)?.nodes[here.node]?.set?.Sound === true ? null : 'One hears it when Sound of this Timeline is on.';
  return <><h3 title={c.name}>{c.kind === 'none' ? 'Clip' : contentTitle(c)}</h3><p className="mute">{NAME}, on {track.name}</p>{says}
    {c.kind === 'none' && <p className="problem warning">Nothing gives a content to {clip.in}: the clip is empty.</p>}
    <Row label="Content">{c.at ? <button className="chip" title={`${clip.in}: show the node that gives it`} onClick={() => api.show(c.at!.path, c.at!.node)}>{clip.in}</button> : <span className="mute">{clip.in}</span>}{!track.locked && <Act onClick={() => setMenu(menuAt(innerWidth - 300, 190))}>{c.kind === 'none' ? 'Choose…' : 'Change…'}</Act>}</Row>
    {menu && <ContentMenu here={here} at={menu} time={clip.start} clip={clip.id} onClose={() => setMenu(null)} />}
    {!track.locked && <>{num('Start', clip.start, (v, m) => put(t => moveClip(t, clip.id, v), m))}
      {num('Length', clip.length, (v, m) => put(t => trimClip(t, clip.id, 'end', clip.start + v, !film), m), { min: 40 })}
      {film && num('Begins at', clip.from ?? 0, (v, m) => set({ from: v || undefined }, m), ms ? { max: Math.max(0, ms - 40) } : {})}
      {num('Fade in', clip.fadeIn ?? 0, (v, m) => set({ fadeIn: v || undefined }, m), { max: clip.length })}
      {num('Fade out', clip.fadeOut ?? 0, (v, m) => set({ fadeOut: v || undefined }, m), { max: clip.length })}
      {film && <Tick on={!!clip.again} onPut={on => (on && !ms ? api.say('The length of this film is not known yet') : void set(on ? { again: true, span: ms } : { again: undefined, span: undefined }))}>Again, when the film is shorter</Tick>}
      {film && <Tick on={!clip.silent} onPut={on => set({ silent: on ? undefined : true })}>Sound</Tick>}
      {film && !clip.silent && <Row label="Volume"><Num label="Volume" min={0} max={1} value={clip.volume ?? 1} onChange={(v, m) => set({ volume: v < 1 ? v : undefined }, m)} /></Row>}
      {film && !clip.silent && hint && <p className="mute">{hint}</p>}
      {film && ms ? <p className="mute">The film lasts {+(ms / 1000).toFixed(2)} s.</p> : null}</>}{ends}</>;
}
