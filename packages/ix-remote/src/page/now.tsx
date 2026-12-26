import { useEffect, useState } from 'react';
import { lastOne, nameOf, nonePlays, sayClosed, sayDo } from '@artlux/ix-show';
import type { End, ShowNow } from '@artlux/ix-show';
import { pcTime, press } from './link.tsx';
import { Hold, leftText, Picture, useView } from './parts.tsx';

/** Drawn again only when a second has gone by, whatever the clock of the phone says. */
function useLeft(ends: number | null): number { const [, again] = useState(0), left = ends === null ? 0 : Math.max(0, ends - pcTime()); useEffect(() => { if (ends === null) return; const t = setTimeout(() => again(n => n + 1), (left % 1000) + 15); return () => clearTimeout(t); }); return left; }

function Time({ now, end }: { now: ShowNow; end: End | null }) {
  const s = now.turns?.find(t => t.row === now.row)?.stays ?? now.file.rows.find(r => r.id === now.row)?.stays, ms = useLeft(now.paused ? null : end?.at ?? now.waits ?? now.ends), left = now.paused ? now.left : now.ends === null && now.waits === null ? null : ms, all = end ? end.at - (now.began ?? 0) : s?.for === 'minutes' ? s.n * 60_000 : 0;
  const then = end ? <> · then <b>{end.then !== null ? nameOf(now, end.then) : end.closed ? 'closed' : 'black'}</b></> : now.next ? <> · then <b>{nameOf(now, now.next)}</b></> : now.plays && now.row && now.file.after === 'black' ? <> · then black</> : null, bar = all && left !== null && now.waits === null ? Math.min(1, Math.max(0, 1 - left / all)) : null;
  const text = now.changes ? 'It changes now' : now.waits !== null ? null : now.paused ? (left === null ? 'Paused' : `Paused · ${leftText(left)} left`) : left !== null ? `${leftText(left)} left` : now.visitsLeft !== null ? `${now.visitsLeft} ${now.visitsLeft === 1 ? 'visit' : 'visits'} left` : s?.for === 'signal' && !lastOne(now) ? 'Until it says so' : now.next ? 'Until you press Next' : 'It stays';
  return <>
    <div className="bar" aria-hidden="true">{bar !== null && <i style={{ transform: `scaleX(${bar})` }} />}</div>
    <p className="when">{now.waits !== null ? <span className="warn">A visitor is at the table: it changes in {leftText(ms)} at the latest</span> : text}{then}</p>
  </>;
}

export function Now({ stop }: { /** Here, and not at the top of the list. */ stop: boolean }) {
  const { said, phase } = useView(), now = said?.now; if (!now) return null;
  const c = said.comes, nothing = now.plays && !now.row;
  return <section className="now" aria-label="Now">
    <div className="what">
      <p className="state"><i className={now.plays && phase === 'here' ? 'dot on' : 'dot'} />{now.file.name}</p>
      {now.row && now.plays ? <Picture row={now.row} big /> : <span className="pic big" />}
      <h1>{!now.plays ? 'The show is stopped' : nothing ? now.closed ? sayClosed(now.closed, said.wall.slice(0, 10)) : nonePlays(now) ? 'No project can play' : 'Black' : nameOf(now, now.row)}</h1>
      {now.plays && !nothing && <Time now={now} end={said.end} />}
      {c && <p className="when">Next hour: {c.when} · <b>{c.closed ? 'Closed' : 'black' in c.do ? 'Black' : sayDo(now, c)}</b></p>}
      {now.dark && <p className="when warn">Blackout: the screens, the lamps and the sound are off</p>}
    </div>
    <div className="does">
      {now.plays ? <>
        <button type="button" className="bt main next" onClick={() => press({ do: 'next' }, 'Next')}>Next</button>
        <button type="button" className="bt" onClick={() => press({ do: 'back' }, 'Back')}>Back</button>
        <button type="button" className="bt" onClick={() => now.paused ? press({ do: 'pause', on: false }, 'Go on') : press({ do: 'pause', on: true }, 'Pause')}>{now.paused ? 'Go on' : 'Pause'}</button>
        <Hold name={now.dark ? 'End blackout' : 'Blackout'} does={now.dark ? 'end the blackout' : 'make it black'} className={now.dark ? 'dark on' : 'dark'} onDone={() => press({ do: 'dark', on: !now.dark }, now.dark ? 'End blackout' : 'Blackout')} />
        {stop && <Stop />}
      </> : <button type="button" className="bt main next" onClick={() => press({ do: 'start' }, 'Start the show')}>Start the show</button>}
    </div>
  </section>;
}
export const Stop = () => <Hold name="Stop the show" does="stop the show" className="quiet stop" onDone={() => press({ do: 'stop' }, 'Stop the show')} />;
