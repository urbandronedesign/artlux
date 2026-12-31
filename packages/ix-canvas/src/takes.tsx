// TAKES: what the sensor said, recorded into the project and played instead of it. The app keeps the files (main/takes.ts); here they are only asked for.
// On the page *Sensor* below the areas, and a chip in the top bar while one is recorded or played.
import { useEffect, useRef, useState } from 'react';
import { useApi } from './api.ts';
import { Bt, Txt } from './fields.tsx';

export interface TakeRow { name: string; seconds: number; /** How many dots were there, over its time. */ curve: number[]; /** It cannot be played, in words. */ wrong?: string }
export interface TakesNow { rec: { seconds: number } | null; /** `at`: seconds from its start. */ play: { name: string; length: number; at: number } | null; /** How the last recording ended. */ said: string | null }
export type TakeDo = { do: 'list' | 'record' | 'keep' | 'drop' | 'stop' } | { do: 'play' | 'remove'; name: string } | { do: 'rename'; name: string; to: string } | { do: 'seek'; at: number } | { do: 'bring'; from: null };
export type TakeDone = { ok: true; takes?: TakeRow[] } | { ok: false; reason: string };
/** `now` gives the same object until `on` calls. */
export interface TakeSide { now(): TakesNow; on(f: () => void): () => void; act(a: TakeDo): Promise<TakeDone>; /** A file that was dropped. */ bring(file: File): Promise<TakeDone> }

/** A file laid into the folder by hand appears so soon. */
const LIST_MS = 2000;
export const takeTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function useTakes(side: TakeSide): TakesNow {
  const [now, setNow] = useState(() => side.now());
  useEffect(() => { setNow(side.now()); return side.on(() => setNow(side.now())); }, [side]);
  return now;
}

/** In the top bar: one sees it, and can stop it, wherever one is. */
export function TakeChip({ side }: { side: TakeSide }) {
  const { rec, play } = useTakes(side);
  if (rec) return <span className="take-chip" data-take="rec"><span className="state error"><i />Recording {takeTime(rec.seconds)}</span><Bt title="Stop and keep the take" onClick={() => void side.act({ do: 'keep' })}>Stop</Bt></span>;
  if (play) return <span className="take-chip" data-take="play"><span className="state warning"><i />Playing a take</span><Bt title={`Stop "${play.name}" and hear the sensor again`} onClick={() => void side.act({ do: 'stop' })}>Stop</Bt></span>;
  return null;
}

/** As many dots as were there, over the time of the take. */
const Curve = ({ curve }: { curve: number[] }) => { const top = Math.max(1, ...curve), points = curve.map((n, i) => `${i},${(17 - n / top * 16).toFixed(1)}`).join(' '); return <svg className="sx-curve" viewBox={`0 0 ${Math.max(1, curve.length - 1)} 18`} preserveAspectRatio="none" aria-hidden><polyline points={points} /></svg>; };

export function Takes({ side }: { side: TakeSide }) {
  const api = useApi(), now = useTakes(side), [rows, setRows] = useState<TakeRow[]>([]), [fold, setFold] = useState<boolean | null>(null), alive = useRef(true), shown = useRef('');
  const list = async () => { const r = await side.act({ do: 'list' }); if (!alive.current || !r.ok || !r.takes) return; const t = JSON.stringify(r.takes); if (t !== shown.current) { shown.current = t; setRows(r.takes); } };
  const done = (p: Promise<TakeDone>) => void p.then(r => { if (!r.ok && r.reason) api.say(r.reason); void list(); });
  const act = (a: TakeDo) => done(side.act(a));
  useEffect(() => { alive.current = true; void list(); const t = setInterval(() => void list(), LIST_MS); return () => { alive.current = false; clearInterval(t); }; }, [side]);
  // A take that has just been kept is in the list at once.
  useEffect(() => { void list(); }, [now.said, !!now.rec]);
  // Closed while there is nothing to show, so that the page stays calm.
  const open = !!now.rec || !!now.play || (fold ?? rows.length > 0);
  const files = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  return <section className="sx-takes" onDragOver={e => { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; }}
    onDrop={e => { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); setFold(true); const all = [...e.dataTransfer.files]; void (async () => { for (const f of all) { const r = await side.bring(f); if (!r.ok && r.reason) api.say(r.reason); } await list(); })(); }}>
    <button type="button" className="sx-head" aria-expanded={open} onClick={() => setFold(!open)}><i aria-hidden>{open ? '▾' : '▸'}</i>Takes</button>
    {open && <>
      {now.rec ? <p className="sx-state" role="status"><span className="state error"><i />Recording {takeTime(now.rec.seconds)}</span><Bt title="Keep what was recorded" onClick={() => act({ do: 'keep' })}>Stop</Bt><Bt onClick={() => act({ do: 'drop' })}>Throw away</Bt></p>
        : <p><Bt off={!!now.play} title="Keep what the sensor says, to play it at the desk" onClick={() => act({ do: 'record' })}>Record</Bt> <Bt title="A take of ArtLux Show or of another project (.lblob). Or drop it here" onClick={() => act({ do: 'bring', from: null })}>Bring in…</Bt></p>}
      {now.said && !now.rec && <p className="mute" data-said>{now.said}</p>}
      {rows.map(t => { const plays = now.play?.name === t.name; return <div key={t.name} className="sx-take" data-take={t.name}>
        <div className="row"><Txt label={`Name of ${t.name}`} value={t.name} onDone={to => { if (to) act({ do: 'rename', name: t.name, to }); }} />{t.wrong ? null : <span className="mute">{takeTime(t.seconds)}</span>}
          {plays ? <Bt on onClick={() => act({ do: 'stop' })}>Stop</Bt> : <Bt off={!!t.wrong || !!now.rec} title="Play it instead of the sensor" onClick={() => act({ do: 'play', name: t.name })}>Play</Bt>}
          <Bt title="Remove: it goes to the bin of this PC" onClick={() => act({ do: 'remove', name: t.name })}>×</Bt></div>
        {t.wrong ? <p className="mute">{t.wrong}</p> : plays
          ? <div className="row"><input type="range" aria-label="Where in the take" min={0} max={now.play!.length} step={0.1} value={now.play!.at} onChange={e => void side.act({ do: 'seek', at: Number(e.currentTarget.value) })} /><span className="mute">{takeTime(now.play!.at)}</span></div>
          : <Curve curve={t.curve} />}
      </div>; })}
    </>}
  </section>;
}
