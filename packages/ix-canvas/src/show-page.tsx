// The tab *Show*: several projects, one after the other, in one room (plans/artlux-interactive/show-control.md). The player and its files belong to the app and come in as `ShowSide`.
import { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { closedDays, comesOf, dropRow, hoursLost, LIMITS, nameOf, sayDays, sayDo, sayOnly, sayStays, sayWhen } from '@artlux/ix-show';
import type { Hour, Row, ShowAnswer, ShowAsk, ShowFile, ShowNow, Span, Stays } from '@artlux/ix-show';
import { useApi } from './api.ts';
import { menuAt, Pop } from './content.tsx';
import type { MenuAt } from './content.tsx';
import { Ask, Bt, Cross, Look, Pick, Tick, Txt } from './fields.tsx';
import { gesture } from './gesture.ts';
import { keyText } from './model.ts';
import { addHour, addRow, byTime, dayOf, DAYS, moveRow, newSteps, partOf, removeHour, same, send, takeTheirs, staysAs, tellNow, timeOf, timeText, whenOf, withClosed, withHour, withRow, withTurns, wrongHour } from './show.ts';
import type { RemoteSide, ShowSide, Steps, When } from './show.ts';
import { parseNumber } from './values.ts';

export const ShowContext = createContext<ShowSide | undefined>(undefined);
/** What can be undone outlives the page: one looks at the nodes, and comes back. By the function that never changes. */
const STEPS = new WeakMap<ShowSide['ask'], Steps>();

/** A number that is written, or moved with the arrow keys. Not dragged: each change goes to the player and to the disk. */
function Few({ value, min, max, unit, label, onDone }: { value: number; min: number; max: number; unit: string; label: string; onDone: (v: number) => void }) {
  const api = useApi(), look = useContext(Look), box = useRef<HTMLInputElement>(null), sent = useRef(value);
  useEffect(() => { sent.current = value; if (box.current && document.activeElement !== box.current) box.current.value = String(value); }, [value]);
  const put = (v: number) => { v = Math.min(max, Math.max(min, v)); if (box.current) box.current.value = String(v); if (v !== sent.current) onDone(sent.current = v); };
  const done = () => { const t = box.current!.value.trim(), v = t === '' ? null : parseNumber(t, false); if (v === null && t !== '') api.say(`"${t}" is no number for ${label}`); put(v ?? sent.current); };
  return <span className="show-few"><input ref={box} readOnly={look} inputMode="decimal" defaultValue={value} aria-label={`${label}, ${unit}`} onFocus={e => e.currentTarget.select()} onBlur={done}
    onKeyDown={e => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d && !look) { e.preventDefault(); put(Math.round((parseNumber(e.currentTarget.value, false) ?? sent.current) + d)); } if (e.key === 'Enter') done(); if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = String(sent.current); e.currentTarget.blur(); } }} />{unit}</span>;
}
function Time({ value, onDone }: { value: string; onDone: (v: string) => void }) {
  const api = useApi();
  return <Txt className="show-time" label="At" value={timeText(value)} onDone={t => { const v = timeOf(t); if (v) onDone(v); else api.say(`"${t}" is no hour: write 9:00 or 18:30`); }} />;
}
/** A date. What is typed is not sent with each figure: "2" would be the year 2. */
function Day({ value = '', label, must, onDone }: { value?: string | undefined; label: string; must?: boolean; onDone: (v: string | undefined) => void }) {
  const look = useContext(Look), box = useRef<HTMLInputElement>(null), sent = useRef(value), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { sent.current = value; if (box.current && document.activeElement !== box.current) box.current.value = value; }, [value]);
  useEffect(() => () => clearTimeout(wait.current), []);
  const put = () => { clearTimeout(wait.current); const e = box.current; if (!e || e.validity.badInput || e.value === sent.current || (e.value ? e.value < '2000' : must)) return; sent.current = e.value; onDone(e.value || undefined); };
  return <input ref={box} type="date" disabled={look} aria-label={label} defaultValue={value} onChange={() => { clearTimeout(wait.current); wait.current = setTimeout(put, 700); }} onKeyDown={e => { if (e.key === 'Enter') put(); }}
    // Refused, or not a whole date: what counts is shown again.
    onBlur={e => { put(); e.currentTarget.value = sent.current = value; }} />;
}
function Shot({ side, project }: { side: ShowSide; project: string | undefined }) {
  const url = project === undefined ? undefined : side.picture?.(project), [gone, setGone] = useState<string>();
  return url && url !== gone ? <img className="show-shot" src={url} alt="" draggable={false} onError={() => setGone(url)} /> : <span className="show-shot" />;
}

// ── now ─────────────────────────────────────────────────────────────
function Now({ now, side, ask }: { now: ShowNow; side: ShowSide; ask: (a: ShowAsk) => void }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  // The seconds are counted here: `now` changes only when something happens.
  useEffect(() => { const h = setInterval(tick, 250); return () => clearInterval(h); }, []);
  const t = Date.now(), says = tellNow(now, t), part = partOf(now, t), c = comesOf(now), comes = c && `Next hour: ${sayWhen(c.at, t)}, ${c.closed ? 'closed' : sayDo(now, c)}`;
  return <div className="show-now" role="group" aria-label="Now">
    <Shot side={side} project={now.file.rows.find(r => r.id === now.row)?.project} />
    <div className="show-says"><span className="kd">Now</span><b>{now.row === null ? 'Nothing' : nameOf(now, now.row)}</b>
      <span className="show-bar" role="progressbar" aria-label="How far it is" aria-valuemin={0} aria-valuemax={100} {...(part !== null && { 'aria-valuenow': Math.round(part * 100) })}><i style={{ width: `${(part ?? 0) * 100}%` }} /></span>
      <span className="show-left">{says.text}{says.then && <>, then <b>{says.then}</b></>}{says.warn && <em> · {says.warn}</em>}{now.dark && <em> · Blackout is on</em>}</span>
      {comes && <span className="kd">{comes}</span>}</div>
    <div className="buttons"><Bt on={now.dark} title="All screens and lamps are black, and all sound is silent. The show goes on" onClick={() => ask({ do: 'dark', on: !now.dark })}>Blackout</Bt><Bt onClick={() => ask({ do: 'back' })}>Back</Bt><Bt on={now.paused} title="It stays with this project until you go on" onClick={() => ask({ do: 'pause', on: !now.paused })}>{now.paused ? 'Go on' : 'Pause'}</Bt><button className="bt show-main" onClick={() => ask({ do: 'next' })}>Next</button></div>
  </div>;
}

// ── the list ────────────────────────────────────────────────────────
const KINDS: [Stays['for'], string][] = [['minutes', 'For minutes'], ['visits', 'For visits'], ['signal', 'Until it says so'], ['hand', 'Until I press Next']];
interface Doing { now: ShowNow; side: ShowSide; ask: (a: ShowAsk) => void; edit: (f: (f: ShowFile) => ShowFile) => Promise<boolean>; done: (r: Promise<ShowAnswer>) => void }
function List({ now, side, ask, edit, done }: Doing) {
  const api = useApi(), look = useContext(Look), { file } = now, list = useRef<HTMLOListElement>(null), [drop, setDrop] = useState<{ id: string; to: number } | null>(null), [menu, setMenu] = useState<{ row: Row; at: MenuAt } | null>(null);
  const carry = (e: React.PointerEvent, id: string) => {
    if (e.button || look) return;
    const from = file.rows.findIndex(r => r.id === id);
    let to = from;
    gesture(e, {
      move: ev => { const mids = [...list.current!.querySelectorAll('.show-row')].map(x => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; }); to = mids.filter((m, i) => i !== from && m < ev.clientY).length; setDrop({ id, to }); },
      up: (_, moved) => { setDrop(null); if (moved && to !== from) edit(f => moveRow(f, id, to)); }, cancel: () => setDrop(null),
    });
  };
  /** The line stands where the row will be: below the row before it. */
  const line = (i: number) => { if (!drop) return ''; const from = file.rows.findIndex(r => r.id === drop.id), others = file.rows.map((_, k) => k).filter(k => k !== from); return others[drop.to] === i ? 'above' : drop.to === others.length && others.at(-1) === i ? 'below' : ''; };
  const does = (f: () => void) => () => { setMenu(null); f(); };
  /** An hour that starts only this one goes too, and the room may then stay dark: that is said. */
  const remove = (id: string) => { let gone: string[] = []; void edit(f => { gone = byTime(hoursLost(f, id)).map(h => timeText(h.time)); return dropRow(f, id); }).then(ok => { if (ok && gone.length) api.say(gone.length > 1 ? `The hours ${gone.join(', ')} went with it. Undo brings them back` : `The hour ${gone[0]} went with it. Undo brings it back`); }); };
  return <><ol className="show-list" ref={list} aria-label="The projects, in their order">{file.rows.map((r, i) => { const name = nameOf(now, r.id), bad = Object.hasOwn(now.bad, r.id) ? now.bad[r.id] : undefined, on = now.plays && now.row === r.id;
    return <li key={r.id} data-row={r.id} className={`show-row ${on ? 'on' : ''} ${r.off ? 'off' : ''} ${drop?.id === r.id ? 'held' : ''} ${line(i)}`} aria-current={on || undefined}>
      <button className="show-grip" title="Drag it, or use the arrow keys" aria-label={`${name}, place ${i + 1}`} onPointerDown={e => carry(e, r.id)} onKeyDown={e => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d && !look) { e.preventDefault(); e.stopPropagation(); edit(f => moveRow(f, r.id, f.rows.findIndex(x => x.id === r.id) + d)); } }}>{i + 1}</button>
      <Shot side={side} project={r.project} /><span className="show-name"><b title={r.project}>{name}</b>{r.off && <span className="kd">Left out</span>}</span>
      <span className="show-stays"><Pick label={`How long ${name} stays`} value={r.stays.for} options={KINDS} onPick={k => edit(f => withRow(f, r.id, { stays: staysAs(k as Stays['for'], r.stays) }))} />{'n' in r.stays && <Few key={r.stays.for} label={`How long ${name} stays`} value={r.stays.n} min={LIMITS[r.stays.for][0]} max={LIMITS[r.stays.for][1]} unit={r.stays.for === 'visits' ? 'visits' : 'min'} onDone={n => edit(f => withRow(f, r.id, { stays: r.stays.for === 'visits' ? { for: 'visits', n: Math.max(1, Math.round(n)) } : { for: 'minutes', n } }))} />}</span>
      <span className="show-fade"><span className="kd">Fade</span><Few label={`Fade of ${name}`} value={r.fade ?? file.fade} min={0} max={10} unit="s" onDone={v => edit(f => withRow(f, r.id, { fade: v === f.fade ? undefined : v } as Partial<Row>))} /></span>
      <button className="bt show-more" aria-label={`More for ${name}`} title="More" aria-haspopup="dialog" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ row: r, at: menuAt(b.right - 200, b.top, b.bottom, 200, 180) }); }}>…</button>
      {bad && <p className="problem show-wrong">{!on ? `It is skipped: ${bad}` : now.changes ? `It is tried again. Before: ${bad}` : bad}</p>}</li>; })}</ol>
    {menu && (({ id, off, project }) => <Pop at={menu.at} className="show-menu" label={nameOf(now, id)} onClose={() => setMenu(null)}>
      <button data-first onClick={does(() => ask(now.plays ? { do: 'go', row: id } : { do: 'start', row: id }))}>{now.plays ? 'Play it now' : 'Start the show here'}</button>
      <button title={now.plays ? 'Stop the show first' : 'The copy in the show opens here'} disabled={now.plays} onClick={does(() => done(side.edit(id)))}>Edit</button>
      {!look && <><button onClick={does(() => edit(f => withRow(f, id, { off: off ? undefined : true } as Partial<Row>)))}>{off ? 'Play it again' : 'Leave it out'}</button>
        <button onClick={does(() => edit(f => addRow(f, project, id)))}>Once more in the list</button>
        <button onClick={does(() => remove(id))}>Remove from the list</button></>}</Pop>)(menu.row)}</>;
}

// ── the hours ───────────────────────────────────────────────────────
/** Who takes turns from an hour on. */
function Turns({ now, hour, edit }: { now: ShowNow; hour: Hour; edit: Doing['edit'] }) {
  const api = useApi(), look = useContext(Look), turns = 'start' in hour.do ? hour.do.turns : undefined, put = (f: Parameters<typeof withTurns>[2]) => edit(x => withTurns(x, hour.id, f));
  if (!turns) return null;
  return <ol className="show-turns" aria-label={`Who takes turns from ${timeText(hour.time)} on`}>{turns.map((t, i) => { const name = nameOf(now, t.row), s = t.stays; return <li key={t.row}><span className="kd">{i + 1}</span><b title={name}>{name}</b>
    <span className="show-few"><Txt label={`Minutes of ${name}`} empty="as in the list" value={!s ? '' : s.for === 'minutes' ? String(s.n) : sayStays(s)} onDone={v => { const n = v === '' ? null : parseNumber(v, false), [least, most] = LIMITS.minutes; if (v !== '' && n === null) return api.say(`"${v}" is no number of minutes`); put(l => l.map(x => (x.row !== t.row ? x : n === null ? { row: x.row } : { row: x.row, stays: { for: 'minutes', n: Math.min(most, Math.max(least, n)) } }))); }} />{(!s || s.for === 'minutes') && 'min'}</span>
    {!look && i > 0 && <button className="x" title={`${name} before ${nameOf(now, turns[i - 1]!.row)}`} aria-label={`${name} before ${nameOf(now, turns[i - 1]!.row)}`} onClick={() => put(l => { const k = l.findIndex(x => x.row === t.row); return k < 1 ? l : l.with(k - 1, l[k]!).with(k, l[k - 1]!); })}>↑</button>}
    {turns.length > 1 && <Cross title={`Without ${name}`} onClick={() => put(l => (l.length > 1 ? l.filter(x => x.row !== t.row) : l))} />}</li>; })}</ol>;
}
/** Dark all day. A line, and the list to change it. */
function Closed({ now, edit, open }: { now: ShowNow; edit: Doing['edit']; open: boolean }) {
  const [fresh, setFresh] = useState(false), today = dayOf(Date.now()), all = now.file.closed ?? [], come = closedDays(now.file, today);
  useEffect(() => { if (!open) setFresh(false); }, [open]);
  const put = (was: Span | null, is: Span | null) => edit(f => withClosed(f, was, is));
  const line = (c: Span | null, key: string | number) => <li key={key} className={c && !come.includes(c) ? 'off' : ''}>
    <Day label="First closed day" must value={c?.first} onDone={first => { if (!first) return; setFresh(false); put(c, { first, ...(c?.last !== undefined && c.last > first && { last: c.last }) }); }} /><span className="kd">to</span>
    <Day label="Last closed day" value={c ? c.last ?? c.first : ''} onDone={last => { if (c) put(c, { first: c.first, ...(last !== undefined && last !== c.first && { last }) }); }} />
    <Cross title={c ? `Not closed ${sayDays(c, today)}` : 'Remove'} onClick={() => (c ? put(c, null) : setFresh(false))} /></li>;
  return <>{come.length > 0 && <p className="show-closed">Closed: {come.map(c => sayDays(c, today)).join(', ')}</p>}
    {open && <div className="show-shut"><p className="mute">Dark all day, and no hour comes. If you write today, it gets dark at once.</p><ul className="show-hours">{all.map((c, i) => line(c, i))}{(fresh || !all.length) && line(null, 'new')}</ul>{!fresh && all.length > 0 && <Bt onClick={() => setFresh(true)}>Add days</Bt>}</div>}</>;
}
function Hours({ now, edit }: Doing) {
  const look = useContext(Look), { file } = now, today = dayOf(Date.now()), [dates, setDates] = useState<string | null>(null), [shut, setShut] = useState(false), starts = file.rows.map((r, i): [string, string] => [r.id, `Start ${nameOf(now, r.id)}${file.rows.some((x, k) => k !== i && x.project === r.project) ? ` (${i + 1})` : ''}`]);
  const when = (h: Hour, w: When) => edit(f => withHour(f, h.id, { repeat: w, days: w === 'weekly' ? (h.days?.length ? h.days : [new Date().getDay()]) : undefined, date: w === 'once' ? h.date ?? today : undefined, ...(w === 'once' && { first: undefined, last: undefined }) } as Partial<Hour>));
  return <section className="show-part" aria-label="Hours"><h4>Hours</h4>
    {!file.hours.length && <p className="mute">Nothing by the clock. An hour can start a project, or make all black.</p>}
    <ul className="show-hours">{byTime(file.hours).map(h => { const w = whenOf(h), wrong = h.off ? null : wrongHour(now, h, Date.now()), to = 'start' in h.do ? h.do.start : '', turns = 'start' in h.do ? h.do.turns : undefined, only = sayOnly(h, today), more = to && !look ? file.rows.filter(r => !(turns ?? [{ row: to }]).some(t => t.row === r.id)) : []; return <li key={h.id} className={h.off ? 'off' : ''} data-hour={h.id}>
      <input type="checkbox" checked={!h.off} disabled={look} aria-label={`At ${timeText(h.time)}`} title={h.off ? 'It does nothing now' : 'It counts'} onChange={() => edit(f => withHour(f, h.id, { off: h.off ? undefined : true } as Partial<Hour>))} />
      <Time value={h.time} onDone={time => edit(f => withHour(f, h.id, { time }))} />
      <span className="show-what"><Pick label="What happens" value={turns ? 'turns' : to ? `row ${to}` : 'black'} options={[...(turns ? [['turns', sayDo(now, h)] as [string, string]] : []), ...(to && !starts.some(([id]) => id === to) ? [[`row ${to}`, 'Start: not in the list'] as [string, string]] : []), ...starts.map(([id, t]): [string, string] => [`row ${id}`, t]), ['black', 'Black, lamps off']]} onPick={v => { if (v !== 'turns') edit(f => withHour(f, h.id, { do: v === 'black' ? { black: true } : { start: v.slice(4) } })); }} />
        {more.length > 0 && <Pick label="Then: only these take turns, until the next hour" value="" options={[['', 'Then…'], ...more.map((r): [string, string] => [r.id, starts.find(([id]) => id === r.id)![1].slice(6)])]} onPick={row => { if (row) edit(f => withTurns(f, h.id, l => (l.some(t => t.row === row) ? l : [...l, { row }]))); }} />}</span>
      <span className="show-when"><Pick label="On which days" value={w} options={[['daily', 'Every day'], ['weekly', 'Some days'], ['once', 'Once']]} onPick={v => when(h, v as When)} />
        {w === 'weekly' && <span className="show-days">{DAYS.map(([d, short, long]) => { const on = !!h.days?.includes(d); return <button key={d} aria-pressed={on} title={long} aria-label={long} disabled={look} className={on ? 'on' : ''} onClick={() => edit(f => { const l = f.hours.find(x => x.id === h.id)?.days ?? []; return withHour(f, h.id, { days: l.includes(d) ? l.filter(x => x !== d) : [...l, d].sort() }); })}>{short}</button>; })}</span>}
        {w === 'once' ? <Day label="Day" must value={h.date} onDone={date => { if (date) edit(f => withHour(f, h.id, { date })); }} /> : look ? only && <span className="kd">{only}</span> : <button className={`show-only ${only ? '' : 'show-any'}`} aria-expanded={dates === h.id} title="It comes only on these days" onClick={() => setDates(dates === h.id ? null : h.id)}>{dates === h.id ? 'Only' : only || 'Only from…'}</button>}
        {w !== 'once' && dates === h.id && !look && (['first', 'last'] as const).map(k => <label key={k} className="show-date">{k === 'first' ? 'from' : 'to'}<Day label={k === 'first' ? 'First day' : 'Last day'} value={h[k]} onDone={v => edit(f => withHour(f, h.id, { [k]: v } as Partial<Hour>))} /></label>)}</span>
      <Cross title={`Remove ${timeText(h.time)}`} onClick={() => edit(f => removeHour(f, h.id))} />
      <Turns now={now} hour={h} edit={edit} />
      {wrong && <p className="problem show-wrong">{wrong}</p>}</li>; })}</ul>
    <Closed now={now} edit={edit} open={shut && !look} />
    {!look && <p className="buttons"><Bt onClick={() => edit(addHour)}>Add an hour</Bt><Bt on={shut} title="Holidays, and days on which nothing plays" onClick={() => setShut(!shut)}>Closed days</Bt></p>}</section>;
}

// ── phones and tablets ──────────────────────────────────────────────
function Remote({ side, done }: { side: RemoteSide; done: (r: Promise<ShowAnswer>) => void }) {
  return <section className="show-part show-remote" aria-label="Remote"><h4>Phones and tablets</h4>
    <Tick on={side.on || !!side.tries} onPut={on => done(side.do({ do: 'on', on }))}>They can control this show</Tick>
    {!side.on && <p className="mute">Nothing to install on them. They need the same Wi-Fi as this PC.{side.asks && ' Windows may ask once if ArtLux Interactive can use the network: choose Allow.'}</p>}
    {side.trouble !== undefined && <p className="problem error" role="alert">{side.trouble}{side.tries && ' It is tried again every few seconds.'}</p>}
    <p className="buttons"><Bt title="The page of the phones, in the browser of this PC. It needs no network" onClick={() => done(side.do({ do: 'here', on: true }))}>Open on this computer</Bt>{side.here !== undefined && <Bt title="The page in the browser of this PC loses the show" onClick={() => done(side.do({ do: 'here', on: false }))}>Close it</Bt>}</p>
    {side.here !== undefined && <p className="mute">Open on this computer only, at <span className="show-address">{side.here}</span></p>}
    {side.on && <><ol className="show-how"><li>Join the same Wi-Fi as this PC</li><li>Scan the code of that network with the camera</li><li>Done: the page opens in the browser</li></ol>
      {!side.ways.length && <p className="problem">This PC is in no network now. Connect it to the Wi-Fi of the phone.</p>}
      <div className="show-ways">{side.ways.map(w => <figure key={w.address}><img src={w.qr} alt={`QR code for ${w.name}`} draggable={false} /><figcaption><b>{w.name}</b>{w.vpn && <span className="kd">VPN: seldom the right one</span>}<span className="show-address">{w.address}</span></figcaption></figure>)}</div>
    </>}
    {(side.on || side.here !== undefined) && <><div className="show-pin"><span>{side.on ? 'Or write the address and the PIN' : 'For another browser on this computer: the PIN'}</span><b aria-label={`PIN ${side.pin.split('').join(' ')}`}>{side.pin}</b><Bt title="The old one is no good any more. Those that are paired stay" onClick={() => done(side.do({ do: 'pin' }))}>New PIN</Bt></div>
      <Tick on={side.locked} onPut={on => done(side.do({ do: 'lock', on }))}>Lock: they can look, and not press</Tick>
      <h4>Paired</h4>{side.devices.length ? <ul className="show-devices">{side.devices.map(d => <li key={d.id}><span className={`state ${d.here ? 'on' : ''}`}><i />{d.here ? 'here' : 'away'}</span><span className="show-name"><b>{d.name}</b></span><Bt title="The PIN changes too, so that it cannot come back with the old one. The others stay" onClick={() => done(side.do({ do: 'kick', device: d.id }))}>Remove</Bt></li>)}</ul> : <p className="mute">None yet.</p>}
      {side.on && <details><summary>A phone cannot reach this PC?</summary>{side.help ? <ul>{side.help.map(t => <li key={t}>{t}</li>)}</ul> : <ul><li>It must be in the same Wi-Fi, and not in one for guests. Mobile data can be in the way: switch it off.</li><li>Try the code of another network, if there is one.</li><li>A VPN on the phone or on the PC can stop it: switch it off.</li>{side.asks && <li>Windows can block it. Open "Allow an app through Windows Firewall", and tick ArtLux Interactive for private and for public networks.</li>}<li>Some Wi-Fi keeps devices apart from each other. Then use a router of your own.</li></ul>}</details>}</>}
  </section>;
}

// ── the page ────────────────────────────────────────────────────────
const POLITE = [0, 1, 2, 5, 10, 15, 30];
const Part = ({ label, children }: { label: string; children: ReactNode }) => <span className="show-rule"><span className="kd">{label}</span>{children}</span>;
export function ShowPage() {
  const api = useApi(), look = useContext(Look), side = useContext(ShowContext)!, now = side.now, [remote, setRemote] = useState(false), [stop, setStop] = useState(false), [, again] = useReducer((n: number) => n + 1, 0);
  const here = useRef(side), waits = useRef(new Set<() => void>()).current;
  here.current = side;
  useEffect(() => { for (const f of [...waits]) f(); }, [now?.rev]);
  let steps = STEPS.get(side.ask);
  if (!steps) STEPS.set(side.ask, steps = newSteps());
  const mine = steps;
  takeTheirs(mine, side);
  /** The answer may be here before the new list is. Not for ever: the page goes on if it never comes. */
  const until = (file: ShowFile) => new Promise<void>(res => { const end = () => { clearTimeout(h); waits.delete(see); res(); }, see = () => { if (!here.current.now || same(here.current.now.file, file)) end(); }, h = setTimeout(end, 1500); waits.add(see); see(); });
  /** True: it is done. */
  const change = async (what: Parameters<typeof send>[3]): Promise<boolean> => { if (look) return false; const no = await send(mine, () => here.current, until, what); if (no) api.say(no); again(); return !no; };
  const done = (r: Promise<ShowAnswer>) => void r.then(a => { if (!a.ok && a.reason) api.say(a.reason); }, (e: unknown) => api.say(e instanceof Error ? e.message : String(e))), ask = (a: ShowAsk) => done(side.ask(a));
  if (!now) return <section className="shw show-none" aria-label="Show"><h3>No show yet</h3><p className="mute">A show plays several projects in this room, one after the other. It is a folder that holds them all.</p>
    {!look && <p className="buttons"><button className="bt show-main" onClick={() => done(side.make())}>Make a show</button><Bt onClick={() => done(side.open())}>Open a show</Bt></p>}</section>;
  const { file } = now, count = file.rows.length, ready = file.rows.some(r => !r.off && !Object.hasOwn(now.bad, r.id)), all: Doing = { now, side, ask, done, edit: change };
  const add = () => { void side.addProject().then(r => { if (!r.ok) { if (r.reason) api.say(r.reason); return; } change(f => addRow(f, r.project)); if (r.copied) api.say('Copied into the show. Edit opens this copy'); }, (e: unknown) => api.say(e instanceof Error ? e.message : String(e))); };
  /** Its own steps: Ctrl+Z here never takes back something in the project. */
  const key = (e: React.KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as Element).matches('input:not([type=checkbox])')) return; const k = e.key.toLowerCase(), what = k === 'y' || (k === 'z' && e.shiftKey) ? 'redo' as const : k === 'z' ? 'undo' as const : null; if (what) { e.preventDefault(); e.stopPropagation(); change(what); } };
  return <section className="shw" aria-label="Show" tabIndex={0} onKeyDown={key}>
    <div className="show-head"><Txt className="show-title" label="Name of the show" value={file.name} onDone={name => { if (name) change(f => ({ ...f, name })); }} /><span className="kd">{count} {count === 1 ? 'project' : 'projects'}</span>
      <span className={`state ${now.plays ? (now.dark || now.paused ? 'warning' : 'on') : ''}`} role="status"><i />{!now.plays ? 'stopped' : now.dark ? 'black' : now.paused ? 'paused' : 'plays'}</span><span className="sp" />
      {!look && <><Bt off={!mine.back.length} title={keyText('Undo in this list (Ctrl+Z)')} onClick={() => change('undo')}>Undo</Bt>{mine.forth.length > 0 && <Bt title={keyText('Redo in this list (Ctrl+Y)')} onClick={() => change('redo')}>Redo</Bt>}
        {side.remote && <Bt on={remote} title="Phones and tablets" onClick={() => setRemote(!remote)}>Remote</Bt>}
        {now.plays ? <span className="show-stop"><Bt onClick={() => setStop(true)}>Stop the show</Bt>{stop && <Ask label="Stop the show?" className="show-sure" yes="Stop it" onYes={() => { setStop(false); ask({ do: 'stop' }); }} no="Let it play" onNo={() => setStop(false)}><p>The visitors see it stop. You can edit again.</p></Ask>}</span>
          : <><button className="bt show-main" disabled={!ready} title={ready ? 'It plays what is saved' : count ? 'None of these projects can play' : 'Add a project first'} onClick={() => ask({ do: 'start' })}>Start the show</button><Cross title="Close this show" onClick={() => done(side.close())} /></>}</>}</div>
    {side.gave !== undefined && <div className="problem error show-gave" role="alert"><p>{side.gave}</p><Bt onClick={() => ask({ do: 'stop' })}>Back to the projects</Bt></div>}
    {remote && side.remote && <Remote side={side.remote} done={done} />}
    {now.plays && <Now now={now} side={side} ask={ask} />}
    {count > 0 ? <List {...all} /> : <p className="mute show-empty">Add the first project. A project from elsewhere is copied into the show.</p>}
    <div className="show-rules">{!look && <Bt onClick={add}>Add a project</Bt>}<span className="sp" />
      <Part label="After the last"><Pick label="After the last" value={file.after} options={[['again', 'Begin again'], ['stay', 'Stay there'], ['black', 'Black']]} onPick={v => change(f => ({ ...f, after: v as ShowFile['after'] }))} /></Part>
      <Part label="Wait for visitors"><Pick label="Wait for visitors" value={String(file.polite)} options={[...new Set([...POLITE, file.polite])].sort((a, b) => a - b).map(n => [String(n), n ? `${n} min at most` : 'No'])} onPick={v => change(f => ({ ...f, polite: Number(v) }))} /></Part>
      <Part label="Fade"><Few label="Fade of the show" value={file.fade} min={0} max={10} unit="s" onDone={fade => change(f => ({ ...f, fade }))} /></Part></div>
    <Hours {...all} />
  </section>;
}
