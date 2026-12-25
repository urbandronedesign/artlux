import { useState } from 'react';
import { closedDays, nameOf, sayDays, sayDo, sayOnly } from '@artlux/ix-show';
import type { Hour, ShowNow } from '@artlux/ix-show';
import { repeatOf } from '../show.js';
import { Choice, DAYS, edit, LONG, Sheet, timeText, useLost, useView, WEEK, whenText } from './parts.tsx';

// Not randomUUID: a browser has it only on https, and this page never is.
const newId = () => `h-${[...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('')}`;
const past = (h: Hour, wall: string) => h.last !== undefined && h.last < wall.slice(0, 10) || repeatOf(h) === 'once' && !!h.date && `${h.date} ${h.time.padStart(5, '0')}` <= wall;
const does = (now: ShowNow, h: Hour) => 'start' in h.do ? <>Start <b>{sayDo(now, h)}</b></> : <>Black, lamps off</>;

export function Hours() {
  const { said, mine } = useView(), now = said?.now, [open, setOpen] = useState<string | null>(null); if (!now) return null;
  const hours = [...(mine ?? now.file).hours].sort((a, b) => a.time.padStart(5, '0') < b.time.padStart(5, '0') ? -1 : 1), next = now.hour && now.file.hours.find(h => h.id === now.hour!.id), today = said.wall.slice(0, 10), closed = closedDays(now.file, today);
  return <section className="page hours" aria-label="Hours">
    {!hours.length && <p className="tip">No hours yet. The list plays in its order.</p>}
    <ul>{hours.map(h => <li key={h.id} data-hour={h.id}><button type="button" className={h.off || past(h, said.wall) ? 'hour dim' : 'hour'} onClick={() => setOpen(h.id)}>
      <b className="at">{timeText(h.time)}</b><span>{does(now, h)}</span><small>{h.off ? 'Off · ' : past(h, said.wall) ? 'Over · ' : next?.id === h.id && now.plays ? 'Next · ' : ''}{whenText(h)}{sayOnly(h, today) && ` · ${sayOnly(h, today)}`}</small></button></li>)}</ul>
    {closed.length > 0 && <p className="tip">Closed: {closed.map(c => sayDays(c, today)).join(', ')}</p>}
    <div className="foot"><button type="button" className="bt" onClick={() => setOpen('')}>Add an hour</button><p className="tip">On the PC it is {timeText(said.wall.slice(11))}.</p></div>
    {open !== null && <One key={open} now={now} id={open} today={today} onClose={() => setOpen(null)} />}
  </section>;
}

/** `id` empty: a new one. */
function One({ now, id, today, onClose }: { now: ShowNow; id: string; today: string; onClose(): void }) {
  const was = now.file.hours.find(h => h.id === id), saves = useLost(was, onClose), rows = now.file.rows;
  const [time, setTime] = useState(was?.time.padStart(5, '0') ?? '09:00'), [what, setWhat] = useState(was && 'black' in was.do ? '' : was && 'start' in was.do ? was.do.start : rows[0]?.id ?? ''), [repeat, setRepeat] = useState(was ? repeatOf(was) : 'daily'), [days, setDays] = useState(was?.days ?? []), [date, setDate] = useState(was?.date ?? today), [on, setOn] = useState(!was?.off);
  // Who takes turns, and the first and last day, are set on the PC: here they are kept.
  const turns = was && 'start' in was.do && was.do.start === what ? was.do.turns : undefined, set = was && 'start' in was.do && was.do.turns ? was.do : null, only = was && repeat !== 'once' ? sayOnly(was, today) : '';
  const missing = !/^\d\d:\d\d$/.test(time) ? 'Choose a time.' : what && !rows.some(r => r.id === what) ? 'This project is gone. Choose another one.' : repeat === 'weekly' && !days.length ? 'Choose at least one day.' : repeat === 'once' && !date ? 'Choose a day.' : null;
  const send = async (name: string, change: (all: Hour[]) => Hour[]) => { saves.current = true; if (await edit(name, f => ({ ...f, hours: change(f.hours) }))) onClose(); else saves.current = false; };
  const save = () => { const h: Hour = { id: id || newId(), time, do: what ? { start: what, ...(turns && { turns }) } : { black: true }, repeat, ...(repeat !== 'once' && was?.first !== undefined && { first: was.first }), ...(repeat !== 'once' && was?.last !== undefined && { last: was.last }), ...(repeat === 'weekly' ? { days: [...days].sort() } : {}), ...(repeat === 'once' ? { date } : {}), ...(on ? {} : { off: true }) }; return send(id ? 'Change the hour' : 'Add an hour', all => id ? all.map(x => x.id === id ? h : x) : [...all, h]); };
  return <Sheet title={id ? 'Hour' : 'New hour'} onClose={onClose}>
    <div className="fields">
      <label>At<input type="time" value={time} onChange={e => setTime(e.target.value.slice(0, 5))} /></label>
      <label>Do<select value={what} onChange={e => setWhat(e.target.value)}>{what && !rows.some(r => r.id === what) && <option value={what}>A project that is gone</option>}{rows.map(r => <option key={r.id} value={r.id}>Start {set?.start === r.id ? sayDo(now, { do: set }) : nameOf(now, r.id)}</option>)}<option value="">Black, lamps off</option></select></label>
    </div>
    <Choice name="On which days" value={repeat} onChange={v => setRepeat(v)} all={[['daily', 'Every day'], ['weekly', 'Some days'], ['once', 'Once']]} />
    {repeat === 'weekly' && <div className="days" role="group" aria-label="Days">{WEEK.map(d => <button type="button" key={d} aria-label={LONG[d]} aria-pressed={days.includes(d)} onClick={() => setDays(a => a.includes(d) ? a.filter(x => x !== d) : [...a, d])}>{DAYS[d]}</button>)}</div>}
    {repeat === 'once' && <div className="fields"><label>Day<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div>}
    {only && <p className="tip">Comes only {only.replace(/^only /, 'on ')}.</p>}
    {id && <label className="check"><input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} /><span>In use</span></label>}
    {missing && <p className="warn">{missing}</p>}
    <div className="ends">{id && <button type="button" className="bt left" onClick={() => send('Remove the hour', all => all.filter(x => x.id !== id))}>Remove</button>}<button type="button" className="bt" onClick={onClose}>Cancel</button><button type="button" className="bt main" disabled={!!missing} onClick={save}>Save</button></div>
  </Sheet>;
}
