// The show on a phone or a tablet. On a phone one page at a time; on a tablet Now stays at the left.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Hours } from './hours.tsx';
import { pair, start } from './link.tsx';
import { List } from './list.tsx';
import { Now, Stop } from './now.tsx';
import { Lost, Note, useMedia, useView } from './parts.tsx';
import './page.css';

type Tab = 'now' | 'list' | 'hours';
const NAMES: Record<Tab, string> = { now: 'Now', list: 'List', hours: 'Hours' };

function Pin() {
  const [pin, setPin] = useState(''), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const send = async (p: string) => { if (busy) return; setBusy(true); const w = await pair(p); setBusy(false); if (w) { setWhy(w); setPin(''); } };
  return <form className="pin" onSubmit={e => { e.preventDefault(); if (pin.length === 4) void send(pin); }}>
    <h1>PIN</h1><p>It is on the PC, in the tab Show. Or scan the code there again.</p>
    <input type="text" inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} aria-label="PIN, four digits" aria-describedby="why" value={pin} aria-busy={busy} onChange={e => { /* Not switched off: that would put the keyboard of the phone away. */ if (busy) return; const p = e.target.value.replace(/\D/g, '').slice(0, 4); setPin(p); if (p) setWhy(null); if (p.length === 4) void send(p); }} />
    <p id="why" role="alert" className="warn">{why}</p>
  </form>;
}

function App() {
  const v = useView(), wide = useMedia('(min-width: 700px) and (min-height: 600px)'), [tab, setTab] = useState<Tab>('now'), shown = wide && tab === 'now' ? 'list' : tab;
  useEffect(() => { document.title = v.said?.now ? `${v.said.now.file.name} · Show` : 'Show · ArtLux Interactive'; }, [v.said?.now?.file.name]);
  if (v.phase === 'out') return <main className="app alone"><Pin /></main>;
  if (!v.said) return <main className="app alone"><p role="status">{v.phase === 'opens' ? 'Looking for the PC…' : ''}</p></main>;
  const names = (which: Tab[]) => <nav aria-label="Pages">{which.map(t => <button type="button" key={t} aria-current={shown === t ? 'page' : undefined} onClick={() => setTab(t)}>{NAMES[t]}</button>)}</nav>;
  const top = <><Lost />{v.said.locked && <p className="locked" role="status">Locked on the PC. You can look, but not press.</p>}<Note /></>, right = shown === 'hours' ? <Hours /> : <List />;
  if (!v.said.now) return <main className="app alone">{top}<p>No show is open on the PC.</p></main>;
  const state = v.phase !== 'here' || v.said.locked ? ' off' : '';
  return wide ? <main className={`app wide${state}`}><div className="top">{top}</div><Now stop={false} /><div className="side"><header>{names(['list', 'hours'])}{v.said.now.plays && <Stop />}</header>{right}</div></main>
    : <main className={`app${state}`}><div className="top">{top}</div>{shown === 'now' ? <Now stop /> : right}{names(['now', 'list', 'hours'])}</main>;
}

start();
createRoot(document.getElementById('root')!).render(<App />);
