// One track of the Timeline editor: its head on the left, its clips, keys or marks on the right. Only what is in sight is on the page, and a row is drawn again only when it changed itself.
import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Clip, Id, Key, Ms, Track } from '@artlux/ix-contracts';
import { useApi } from './api.ts';
import { stampOf } from './content.tsx';
import { colourAt, familyOf, halfKey, valueAt } from './curve.ts';
import { Look, Txt } from './fields.tsx';
import { FeedsContext, FilesContext } from './files.tsx';
import type { Info } from './files.tsx';
import { clock, contentTitle, spansOf } from './line.ts';
import type { Content, KeyTrack } from './line.ts';
import { useIsoEffect, useLive } from './live.ts';
import { ago, writeValue } from './node.tsx';
import { colourText, outputNow } from './values.ts';

export const LANE = 44, PAD = 7;
export interface Shown { content: Content; info: Info | null }
/** `from` and `to`: what is on the page, in ms: more than one sees, so a scroll finds it there. */
export interface Window { from: Ms; to: Ms }

export const Eye = ({ off }: { off: boolean }) => <svg viewBox="0 0 16 16" aria-hidden><path d="M1.5 8C4 3.5 12 3.5 14.5 8 12 12.5 4 12.5 1.5 8zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4" />{off && <path d="M3 13.5L13 2.5" />}</svg>;
export const Lock = ({ on }: { on: boolean }) => <svg viewBox="0 0 16 16" aria-hidden><path d={`M3.5 7.5h9v6h-9zM5.5 7.5V5a2.5 2.5 0 0 1 ${on ? '5 0v2.5' : '4.8-1'}`} /></svg>;
/** How the value arrives on the left half, how it leaves on the right one. */
export const KeyMark = memo(function KeyMark({ before, after, first, last, fill, s = 13 }: { before?: string | undefined; after?: string | undefined; first: boolean; last: boolean; fill?: string; s?: number }) {
  const half = (e: string | undefined, none: boolean, turn?: string) => { const d = halfKey(familyOf(e), s); return <g transform={turn} opacity={none ? 0.4 : 1}><path d={`${d}Z`} style={fill ? { fill } : undefined} /><path className="edge" d={d} /></g>; };
  return <svg className="mk" width={s} height={s} viewBox={`-0.5 -0.5 ${s + 1} ${s + 1}`} aria-hidden>{half(before, first, `translate(${s},0) scale(-1,1)`)}{half(after, last)}</svg>;
});

// ── the head ────────────────────────────────────────────────────────
interface HeadProps { track: Track; sel: boolean; run: () => number | undefined; node: Id; act: LaneActs }
export interface LaneActs { name: (id: Id, name: string) => void; hide: (id: Id) => void; lock: (id: Id) => void; order: (e: React.PointerEvent, id: Id) => void }
const KIND = { pictures: 'Pictures', value: 'Value', colour: 'Colour', events: 'Events' };
export const LaneHead = memo(function LaneHead({ track, sel, run, node, act }: HeadProps) {
  const api = useApi(), look = useContext(Look), [names, setNames] = useState(false), now = useRef<HTMLSpanElement>(null), box = useRef<HTMLDivElement>(null);
  useLive(f => {
    const e = now.current;
    if (!e) return;
    if (track.kind === 'events') { const t = api.painter.fired.get(`${run()}/${node}.${track.name}`), text = f && t !== undefined ? ago(f.visit.now - t) : ''; if (e.textContent !== text) e.textContent = text; }
    else writeValue(e, outputNow(f, run(), node, track.name));
  });
  useEffect(() => { if (names) box.current?.querySelector('input')?.select(); }, [names]);
  return <div ref={box} className={`lane-h ${sel ? 'sel' : ''}`} data-i={track.id} title={`${KIND[track.kind]}. Drag it up or down${look ? '' : '. Double-click: another name'}`} onPointerDown={e => { if (e.button || (e.target as Element).closest('button,input')) return; e.stopPropagation(); act.order(e, track.id); }} onDoubleClick={e => { if (!look && !(e.target as Element).closest('button')) setNames(true); }}>
    {names ? <span className="naming" onBlur={() => setNames(false)}><Txt label="Name of the track" value={track.name} onDone={n => n && act.name(track.id, n)} /></span> : <b>{track.name}</b>}
    {track.kind !== 'pictures' && !names && <span ref={now} className="v" />}
    {track.kind === 'pictures' && <button className={`ic ${track.hidden ? 'on' : ''}`} disabled={look} aria-pressed={!!track.hidden} aria-label={`Hide ${track.name}`} title={track.hidden ? 'Hidden. Show it' : 'Hide it'} onClick={() => act.hide(track.id)}><Eye off={!!track.hidden} /></button>}
    <button className={`ic ${track.locked ? 'on' : ''}`} disabled={look} aria-pressed={!!track.locked} aria-label={`Lock ${track.name}`} title={track.locked ? 'Locked. Unlock it' : 'Lock it: the hand changes nothing on it'} onClick={() => act.lock(track.id)}><Lock on={!!track.locked} /></button>
  </div>;
});

// ── what lies on it ─────────────────────────────────────────────────
interface LaneProps { track: Track; scale: number; win: Window; /** The zoom is in the hand: only what is far apart is made. */ quick: boolean; /** The chosen ids on this track, with spaces. */ sel: string; shown: ReadonlyMap<string, Shown>; onContent: (id: Id, e: Element) => void }
const DPR = () => Math.min(2, globalThis.devicePixelRatio || 1);
/** So many so near to each other that nobody could aim at one: they are painted, not made. */
export function isDense(t: Track, scale: number, near = 30): boolean { const l = spansOf(t); return l.length > 60 && ((l.at(-1)!.to - l[0]!.from) * scale) / l.length < near; }
export function thingNear(t: Track, at: Ms, reach: Ms): Id | undefined {
  let best: Id | undefined, far = reach;
  for (const x of spansOf(t)) { const d = at < x.from ? x.from - at : at > x.to ? at - x.to : 0; if (d === 0 && x.to > x.from) return x.id; if (d <= far) { far = d; best = x.id; } }
  return best;
}
function DenseLane({ track, scale, win, chosen, shown }: { track: Extract<Track, { kind: 'pictures' | 'events' }>; scale: number; win: Window; chosen: ReadonlySet<string>; shown: ReadonlyMap<string, Shown> }) {
  const pic = useRef<HTMLCanvasElement>(null), left = Math.max(0, Math.floor(win.from * scale)), wide = Math.min(8000, Math.ceil(win.to * scale) - left);
  useIsoEffect(() => {
    const e = pic.current!, d = DPR(), c = e.getContext('2d'), css = getComputedStyle(e), of = (n: string) => css.getPropertyValue(n);
    e.width = Math.max(1, wide * d); e.height = LANE * d;
    if (!c) return;
    c.scale(d, d); const bar = of('--surface-4'), line = of('--text-3'), sel = of('--accent'), light = of('--text-1');
    if (track.kind === 'events') { for (const m of track.marks) { const x = m.t * scale - left; if (x < -9 || x > wide) continue; c.fillStyle = chosen.has(m.id) ? sel : light; c.fillRect(x, 8, 1, 26); c.fillRect(x, 8, 4, 8); } return; }
    for (const k of track.clips) {
      const x = k.start * scale - left, w = Math.max(2, k.length * scale - 0.5); if (x + w < 0 || x > wide) continue;
      const on = chosen.has(k.id), none = (shown.get(k.in)?.content.kind ?? 'none') === 'none';
      if (!none) { c.fillStyle = bar; c.fillRect(x, 3, w, 36); }
      c.strokeStyle = on ? sel : line; c.lineWidth = on ? 2 : 1; c.strokeRect(x + 0.5, 3.5, Math.max(1, w - 1), 35);
    }
  }, [track, scale, left, wide, chosen, shown]);
  return <div className={`lane dense ${track.kind === 'pictures' && track.hidden ? 'off' : ''} ${track.locked ? 'locked' : ''}`} data-t={track.id}><canvas ref={pic} style={{ left, width: wide, height: LANE }} aria-hidden /></div>;
}
export const Lane = memo(function Lane({ track, scale, win, quick, sel, shown, onContent }: LaneProps) {
  const chosen = useMemo(() => new Set(sel.split(' ')), [sel]), dense = isDense(track, scale, quick ? 200 : 30);
  if (dense && (track.kind === 'pictures' || track.kind === 'events')) return <DenseLane track={track} scale={scale} win={win} chosen={chosen} shown={shown} />;
  if (track.kind === 'pictures') return <div className={`lane ${track.hidden ? 'off' : ''} ${track.locked ? 'locked' : ''}`} data-t={track.id}>
    {track.clips.map(c => (c.start + c.length < win.from || c.start > win.to ? null : <ClipBox key={c.id} clip={c} scale={scale} win={win} sel={chosen.has(c.id)} shown={shown.get(c.in)} onContent={onContent} />))}</div>;
  if (track.kind === 'events') return <div className={`lane ${track.locked ? 'locked' : ''}`} data-t={track.id}>
    {track.marks.map(m => (m.t < win.from || m.t > win.to ? null : <i key={m.id} className={`key flag ${chosen.has(m.id) ? 'sel' : ''}`} data-i={m.id} style={{ left: m.t * scale }} title={clock(m.t)}><svg viewBox="0 0 13 26" width={13} height={26} aria-hidden><path d="M1 25V1h11L8.5 5 12 9H1" /></svg></i>))}</div>;
  return <KeysLane track={track} scale={scale} win={win} chosen={chosen} dense={dense} />;
});
const yOf = (t: Extract<Track, { kind: 'value' }>, v: number) => PAD + (1 - (v - t.min) / (t.max - t.min)) * (LANE - 1 - 2 * PAD);
/** The value a height stands for. */
export const valueOf = (t: Extract<Track, { kind: 'value' }>, y: number) => { const v = t.min + (1 - (y - PAD) / (LANE - 1 - 2 * PAD)) * (t.max - t.min); return Math.min(t.max, Math.max(t.min, v)); };
function KeysLane({ track, scale, win, chosen, dense }: { track: KeyTrack; scale: number; win: Window; chosen: ReadonlySet<string>; dense: boolean }) {
  const pic = useRef<HTMLCanvasElement>(null), left = Math.max(0, Math.floor(win.from * scale)), wide = Math.min(8000, Math.ceil(win.to * scale) - left), list = track.keys as readonly Key<unknown>[];
  const dots = (c: CanvasRenderingContext2D, e: Element) => { if (!dense) return; const css = getComputedStyle(e), sel = css.getPropertyValue('--accent'), light = css.getPropertyValue('--text-1'); for (const k of track.keys) { const x = k.t * scale - left; if (x < -3 || x > wide + 3) continue; const on = chosen.has(k.id), r = on ? 2.5 : 1.5; c.fillStyle = on ? sel : light; c.fillRect(x - r, (track.kind === 'value' ? yOf(track, k.v as number) : LANE / 2) - r, r * 2, r * 2); } };
  useIsoEffect(() => {
    const e = pic.current!, d = DPR(), c = e.getContext('2d');
    e.width = Math.max(1, wide * d); e.height = LANE * d;
    if (!c || !track.keys.length) return;
    c.scale(d, d);
    // A curve is asked every other pixel, and nearer where it jumps.
    if (track.kind === 'colour') { for (let x = 0; x < wide; x += 2) { c.fillStyle = colourText(colourAt(track.keys, (left + x) / scale, { r: 0, g: 0, b: 0 })); c.fillRect(x, 5, 2, LANE - 11); } dots(c, e); return; }
    c.strokeStyle = getComputedStyle(e).color; c.lineWidth = 1.5; c.lineJoin = 'round'; c.beginPath();
    for (let x = 0; x <= wide; x++) { const y = yOf(track, valueAt(track.keys, (left + x) / scale, track.min)); if (x) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); dots(c, e);
  }, [track, scale, left, wide, dense && chosen]);
  return <div className={`lane ${track.kind} ${dense ? 'dense' : ''} ${track.locked ? 'locked' : ''}`} data-t={track.id}><canvas ref={pic} style={{ left, width: wide, height: LANE }} aria-hidden />
    {!dense && list.map((k, i) => (k.t < win.from || k.t > win.to ? null : <i key={k.id} className={`key ${chosen.has(k.id) ? 'sel' : ''}`} data-i={k.id} style={{ left: k.t * scale, top: track.kind === 'value' ? yOf(track, k.v as number) : LANE / 2 }}
      title={`${track.kind === 'value' ? `${+(k.v as number).toFixed(3)}${track.unit ? ` ${track.unit}` : ''}` : colourText(k.v as { r: number; g: number; b: number })} · ${clock(k.t)}`}><KeyMark before={list[i - 1]?.ease} after={k.ease} first={!i} last={i === list.length - 1} {...(track.kind === 'colour' && { fill: colourText(k.v as { r: number; g: number; b: number }) })} /></i>))}</div>;
}

const ClipBox = memo(function ClipBox({ clip, scale, win, sel, shown, onContent }: { clip: Clip; scale: number; win: Window; sel: boolean; shown: Shown | undefined; onContent: (id: Id, e: Element) => void }) {
  const look = useContext(Look), [over, setOver] = useState(false), c = shown?.content ?? { kind: 'none' as const, name: '' }, left = clip.start * scale, w = clip.length * scale, none = c.kind === 'none', live = c.kind === 'live', title = none ? 'No content' : contentTitle(c);
  // Too narrow for anything but a bar: two hundred of them stay light.
  if (w < 24) return <div className={`clip thin ${sel ? 'sel' : ''} ${none ? 'none' : ''}`} data-i={clip.id} style={{ left, width: Math.max(2, w) }} title={`${title} · ${clock(clip.start)}`} />;
  const span = clip.span ?? (c.kind === 'film' ? shown?.info?.ms : undefined), rest = span ? span - (clip.from ?? 0) : Infinity, ends: number[] = [];
  if (rest > 0 && rest < clip.length - 1) for (let t = rest; t < clip.length && ends.length < 200; t += rest) { ends.push(t * scale); if (!clip.again) break; }
  const fi = (clip.fadeIn ?? 0) * scale, fo = (clip.fadeOut ?? 0) * scale;
  return <div onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} className={`clip ${sel ? 'sel' : ''} ${none ? 'none' : ''} ${live ? 'live' : ''}`} data-i={clip.id} style={{ left, width: w }} title={`${title} · ${clock(clip.start)} – ${clock(clip.start + clip.length)}${ends.length ? clip.again ? '\nThe film begins again at each line' : '\nThe film ends at the line: its last picture stays' : ''}`}>
    {w >= 40 && (c.kind === 'film' || c.kind === 'image') && <Thumbs file={c.file!} wide={shown?.info?.height ? shown.info.width / shown.info.height : 16 / 9} film={c.kind === 'film'} clip={clip} span={span} scale={scale} win={win} />}
    {live && <LivePicture content={c} />}
    {ends.map(x => <u key={x} className={clip.again ? 'again' : ''} style={{ left: x }} />)}
    {(fi > 0 || fo > 0) && <svg className="fades" aria-hidden width={w} height={LANE - 8}>{fi > 0 && <path d={`M0,0H${fi}L0,${LANE - 8}Z`} />}{fo > 0 && <path d={`M${w},0H${w - fo}L${w},${LANE - 8}Z`} />}</svg>}
    <span className="cap">{live && <b className="is-live">LIVE</b>}{none ? (look || w < 90 ? 'No content' : <button className="choose" onClick={e => onContent(clip.id, e.currentTarget)}>Choose a content…</button>) : title}</span>
    {!look && <><i className="edge l" data-h="start" title="Trim the start" /><i className="edge r" data-h="end" title="Trim the end" />{w > 40 && (sel || over) && <><i className="fade l" data-h="in" style={{ left: fi }} title="Fade in" /><i className="fade r" data-h="out" style={{ right: fo }} title="Fade out" /></>}</>}
  </div>;
});
/** Pictures of the film along the clip, only for the part in sight. The bitmaps stay those of the host. */
function Thumbs({ file, wide, film, clip, span, scale, win }: { file: string; wide: number; film: boolean; clip: Clip; span: number | undefined; scale: number; win: Window }) {
  const side = useContext(FilesContext), pic = useRef<HTMLCanvasElement>(null), h = LANE - 8, tile = Math.max(12, Math.round(h * Math.min(4, Math.max(0.3, wide)))), w = clip.length * scale;
  const a = Math.max(0, Math.floor(((win.from - clip.start) * scale) / tile) * tile), b = Math.min(w, (win.to - clip.start) * scale), size = Math.max(0, Math.min(6000, b - a));
  useEffect(() => {
    const e = pic.current, c = e?.getContext('2d');
    if (!e || !c || !side?.thumb || size < 4) return;
    const stop = new AbortController(), d = DPR();
    const time = (x: number) => { if (!film) return 0; const from = clip.from ?? 0, t = x / scale, rest = span ? span - from : 0; return rest > 0 && t >= rest ? (clip.again ? from + (t % rest) : Math.max(0, span! - 40)) : from + t; };
    void (async () => {
      // A hand that still zooms asks for nothing; meanwhile the old ones stay.
      await new Promise(r => setTimeout(r, 70));
      let first = true;
      for (let x = 0; x < size && !stop.signal.aborted; x += tile) {
        const m = await side.thumb!(file, Math.round(time(a + x)), stop.signal).catch(() => null);
        if (stop.signal.aborted) return;
        if (first) { first = false; e.width = Math.ceil(size * d); e.height = Math.ceil(h * d); c.scale(d, d); }
        if (m) c.drawImage(m, x, 0, tile, h);
      }
    })();
    return () => stop.abort();
  }, [side, file, tile, film, clip.from, clip.again, clip.start === 0, span, scale, a, size, stampOf(file)]);
  return side?.thumb ? <canvas ref={pic} className="thumbs" style={{ left: a, width: size, height: h }} aria-hidden /> : null;
}
function LivePicture({ content }: { content: Content }) {
  const feeds = useContext(FeedsContext), pic = useRef<HTMLCanvasElement>(null);
  const last = useRef(-Infinity);
  useLive(() => {
    // Small, and there may be many of them: 25 a second are enough to see that it lives.
    const t = performance.now(); if (t - last.current < 38) return; last.current = t;
    const e = pic.current, m = content.source ? feeds?.picture(content.from!, content.source) : null, c = m && e?.getContext('2d');
    if (e) e.style.visibility = m ? 'visible' : 'hidden';
    if (!m || !c || !m.width || !m.height) return;
    const w = Math.max(1, Math.round((LANE - 8) * (m.width / m.height)));
    if (e!.width !== w) { e!.width = w; e!.height = LANE - 8; e!.style.width = `${w}px`; }
    c.drawImage(m.image, 0, 0, w, LANE - 8);
  }, 'fast');
  return feeds ? <canvas ref={pic} className="thumbs" style={{ left: 0, height: LANE - 8 }} aria-hidden /> : null;
}
/** The chosen things of each track as one text: a row is drawn again only when its own choice changed. */
export function useChosen(tracks: readonly Track[], ids: readonly Id[]): string[] {
  return useMemo(() => { if (!ids.length) return tracks.map(() => ''); const has = new Set(ids); return tracks.map(t => [...(has.has(t.id) ? [t.id] : []), ...spansOf(t).flatMap(x => (has.has(x.id) ? [x.id] : []))].join(' ')); }, [tracks, ids]);
}
