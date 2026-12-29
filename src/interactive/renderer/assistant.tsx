// An assistant, as the author sees it: one button with its panel, and one line over the canvas while there is something to decide.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Project } from '@artlux/ix-contracts';
import { plain } from '@artlux/ix-mcp/border';
import type { AssistantAct, AssistantCopy, AssistantNow, ShowCard } from '../preload/assistant.ts';
import { SAYS } from '../preload/chat-says.ts';
import type { Says } from '../preload/chat-says.ts';
import { createDesk } from './proposal.ts';
import type { Desk, Look, Proposal, Side } from './proposal.ts';
import './assistant.css';

export interface Assistant { now: AssistantNow; desk: Desk; act: (a: AssistantAct) => void; /** The piece as it would be, while the author looks at it. */ shown: (session: number, p: Project) => Look | null }
const OFF: AssistantNow = { state: 'off', who: null, port: 0, open: false, trouble: null, taken: false, show: null };

export function useAssistant(side: Omit<Side, 'tell'>): Assistant {
  const [now, setNow] = useState(OFF), [desk] = useState(() => createDesk({ ...side, tell: m => window.ix.tellAssistant(m) }));
  useSyncExternalStore(desk.subscribe, desk.version);
  useEffect(() => { window.ix.onAssistant(setNow); window.ix.onAssistantAsk(desk.hear); void window.ix.assistant('state').then(setNow); }, [desk]);
  useEffect(() => { if (now.state === 'off') desk.closed(); }, [now.state, desk]);
  const act = useCallback((a: AssistantAct) => { void window.ix.assistant(a).then(setNow); }, []);
  return { now, desk, act, shown: (session, p) => { const w = desk.showing ? desk.of(session) : null, l = w && desk.look(p, w); return l && 'project' in l ? l : null; } };
}

/** What each program is given, and what the author does with it there. */
const PROGRAMS: { copy: AssistantCopy; name: string; what: string; then: string }[] = [
  { copy: 'llmonlan', name: 'LlmOnLan', what: 'Copy the key', then: 'Paste it in Preferences, at ArtLux Interactive.' },
  { copy: 'webui', name: 'Open WebUI', what: 'Copy the address', then: 'Settings, Integrations, Add Connection. Type MCP, ID artlux, Auth Bearer, and the key from above.' },
  { copy: 'claude', name: 'Claude Code', what: 'Copy the line', then: 'Paste it once in a terminal, in the folder where you use Claude Code.' },
  { copy: 'other', name: 'Other', what: 'Copy as JSON', then: 'Paste it in the MCP settings of your program. The key is in it.' },
];
const STATE = { off: '', on: ': on', connected: ': connected' };

export function AssistantButton({ a }: { a: Assistant }) {
  const { now, act } = a, on = now.state !== 'off', button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<AssistantCopy | null>(null), [sure, setSure] = useState(false), [port, setPort] = useState<string | null>(null);
  const copy = (what: AssistantCopy) => { act({ copy: what }); setCopied(what); };
  const place = () => { const b = button.current!.getBoundingClientRect(), s = panel.current!.style; s.top = `${b.bottom + 6}px`; s.right = `${Math.max(8, innerWidth - b.right)}px`; };
  const typed = Number(port), good = Number.isInteger(typed) && typed > 1023 && typed < 65536;
  const usePort = () => { if (port !== null && good && typed !== now.port) act({ port: typed }); setPort(null); };
  return <>
    <button ref={button} className={`bt assistant ${on ? 'on' : ''} ${now.trouble !== null ? 'bad' : ''}`} popoverTarget="assistant-panel" title="An assistant on this PC can look at this project and propose changes" onClick={place}>{now.state === 'connected' && now.who !== null ? <bdi>{now.who}</bdi> : 'Assistant'}{STATE[now.state]}</button>
    <div ref={panel} id="assistant-panel" className="assistant-panel" popover="auto" role="dialog" aria-label="Assistant" onToggle={e => { if (e.newState === 'closed') { setCopied(null); setSure(false); setPort(null); } }}>
      <label className="switch"><input type="checkbox" checked={on} onChange={() => act(on ? 'off' : 'on')} /><b>An assistant may propose changes</b></label>
      <p>Nothing changes before you accept it. What it reads of this project, its texts too, goes to the program you connect, and to the model behind it.</p>
      {now.trouble !== null && <p className="bad" role="alert">{now.trouble}</p>}
      <dl>
        <dt>Address</dt><dd><code>http://127.0.0.1:</code><input className="port" aria-label="Port" inputMode="numeric" value={port ?? String(now.port)} aria-invalid={port !== null && !good} title="A number from 1024 to 65535. Programs that are connected need the new address." onChange={e => setPort(e.target.value.trim())} onKeyDown={e => { if (e.key === 'Enter') usePort(); }} onBlur={usePort} /><code>/mcp</code><button className="bt" onClick={() => copy('address')}>{copied === 'address' ? 'Copied' : 'Copy'}</button></dd>
        <dt>Key</dt><dd><code aria-label="hidden">••••••••</code><button className="bt" onClick={() => copy('key')}>{copied === 'key' ? 'Copied' : 'Copy'}</button><button className={`bt ${sure ? 'sure' : ''}`} title="The old key is worth nothing after that: every program needs the new one" onBlur={() => setSure(false)} onClick={() => { if (sure) act('new-key'); setSure(!sure); setCopied(null); }}>{sure ? 'Replace the key?' : 'New key'}</button></dd>
      </dl>
      <h3>Connect</h3>
      <ul>{PROGRAMS.map(p => <li key={p.copy}><b>{p.name}</b><button className="bt" onClick={() => copy(p.copy)}>{copied === p.copy ? 'Copied' : p.what}</button>{copied === p.copy && <span role="status">{p.then}</span>}</li>)}</ul>
      <label className="switch"><input type="checkbox" checked={now.open} onChange={() => act({ open: !now.open })} />Open with the app</label>
    </div></>;
}

/** The days of a schedule that waits, as main has written them. */
export function Days({ days }: { days: readonly string[] }) { return <ul className="days">{days.map((t, i) => <li key={i} className={t.startsWith('Look: ') ? 'look' : ''}><bdi>{t}</bdi></li>)}</ul>; }
export function ScheduleLine({ a, c }: { a: Assistant; c: ShowCard }) {
  return <section className="assistant-line schedule" role="region" aria-label="Schedule">
    <div><p><b>{c.who === null ? 'Assistant' : <bdi>{c.who}</bdi>} proposes for the show: <bdi>{c.why}</bdi></b></p><Days days={c.days} />{c.trouble !== null && <p className="bad" role="alert">{c.trouble}</p>}</div>
    <button className="bt yes" title="Undo in the tab Show takes it back" onClick={() => a.act({ show: c.name, take: true })}>Accept</button><button className="bt" onClick={() => a.act({ show: c.name, take: false })}>Refuse</button></section>;
}
/** What *Accept* does beside the change itself. */
export const fitsLine = (w: Proposal, says: Says = SAYS.en): string => { const l = w.fits ?? []; return l.length ? says.smaller(l.slice(0, 3).map(f => plain(f.slice(f.lastIndexOf('/') + 1), 80)).join(', '), Math.max(0, l.length - 3)) : ''; };
export function AssistantLine({ a, session, project }: { a: Assistant; session: number; project: Project }) {
  const { desk } = a, w = desk.of(session);
  if (w) {
    const l = desk.look(project, w), fits = 'project' in l, rest = desk.asleep(), copy = desk.copying, no = desk.trouble(w.name);
    return <section className="assistant-line" role="region" aria-label="Proposal">
      <p><b>{w.who === null ? 'Assistant' : <bdi>{w.who}</bdi>} proposes: <bdi>{w.why}</bdi></b>{w.instead && <span>It takes the place of the one before.</span>}<span>{fits ? <>{l.what}{l.errors.length > 0 && <em title={l.errors.map(e => e.text).join('\n')}> · {l.errors.length} new {l.errors.length > 1 ? 'errors' : 'error'}: {plain(l.errors[0]!.text, 200)}</em>}</> : <em>It does not fit the project any more: {l.reason}</em>}</span>{!copy && fitsLine(w) && <span>{fitsLine(w)}</span>}{copy ? <span role="status">{w.fits ? 'Writes' : 'Copies'} <bdi>{copy.what}</bdi> into the project{copy.total > 0 && `, ${Math.floor(100 * copy.done / copy.total)} %`}</span> : no !== null && <em role="alert">{no}</em>}</p>
      {copy && <button className="bt" onClick={() => desk.stopCopy()}>Stop</button>}
      {fits && <button className={`bt ${desk.showing ? 'on' : ''}`} aria-pressed={desk.showing} title="The piece as it would be, only to look at" onClick={() => desk.show(!desk.showing)}>Show</button>}
      {fits && <button className="bt yes" disabled={rest} title="One step: Undo takes it back" onClick={() => desk.accept(w.name)}>Accept</button>}<button className="bt" disabled={rest} onClick={() => desk.refuse(w.name)}>Refuse</button></section>;
  }
  return desk.note === null ? null : <section className="assistant-line" role="alert"><p><span>{desk.note}</span></p><button className="bt" onClick={() => desk.clear()}>OK</button></section>;
}
