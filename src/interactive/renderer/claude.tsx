// Claude, as the author sees it: one switch, and one line over the canvas while there is something to do.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Project } from '@artlux/ix-contracts';
import { plain } from '@artlux/ix-mcp/border';
import type { ClaudeAct, ClaudeNow } from '../preload/claude.ts';
import { createDesk } from './proposal.ts';
import type { Desk, Look, Side } from './proposal.ts';
import './claude.css';

export interface Claude { now: ClaudeNow; desk: Desk; act: (a: ClaudeAct) => void; /** The line was copied, or Claude is here: no need to say how it is done. */ known: boolean; know: () => void; /** The piece as it would be, while the author looks at it. */ shown: (session: number, p: Project) => Look | null }
const OFF: ClaudeNow = { state: 'off', moved: false, trouble: null };

export function useClaude(side: Omit<Side, 'tell'>): Claude {
  const [now, setNow] = useState(OFF), [known, setKnown] = useState(false), [desk] = useState(() => createDesk({ ...side, tell: m => window.ix.tellClaude(m) }));
  useSyncExternalStore(desk.subscribe, desk.version);
  useEffect(() => { window.ix.onClaude(setNow); window.ix.onClaudeAsk(desk.hear); void window.ix.claude('state').then(setNow); }, [desk]);
  useEffect(() => { if (now.state === 'off') { desk.clear(); setKnown(false); } else if (now.state === 'connected') setKnown(true); }, [now.state, desk]);
  const act = useCallback((a: ClaudeAct) => { void window.ix.claude(a).then(setNow); }, []), know = useCallback(() => setKnown(true), []);
  return { now, desk, act, known, know, shown: (session, p) => { const w = desk.showing ? desk.of(session) : null, l = w && desk.look(p, w); return l && 'project' in l ? l : null; } };
}

const SAYS = { off: 'Off. Click: Claude Code on this PC can look at this piece and propose changes. Nothing is changed before you accept it.', on: 'On: it waits for Claude Code. Click: off.', connected: 'Claude Code is connected. It can only propose. Click: off.' };
export function ClaudeSwitch({ c }: { c: Claude }) {
  const { state } = c.now, on = state !== 'off';
  return <button className={`bt claude ${state} ${on ? 'on' : ''}`} aria-pressed={on} title={SAYS[state]} onClick={() => c.act(on ? 'off' : 'on')}>Claude{state === 'on' ? ': on' : state === 'connected' ? ': connected' : ''}</button>;
}

export function ClaudeLine({ c, session, project }: { c: Claude; session: number; project: Project }) {
  const { desk, now } = c, w = desk.of(session);
  if (w) {
    const l = desk.look(project, w), fits = 'project' in l, rest = desk.asleep();
    return <section className="claude-line" role="region" aria-label="Claude proposes">
      <p><b>Claude proposes: <bdi>{w.why}</bdi></b>{w.instead && <span>It takes the place of the one before.</span>}<span>{fits ? <>{l.what}{l.errors.length > 0 && <em title={l.errors.map(e => e.text).join('\n')}> · {l.errors.length} new {l.errors.length > 1 ? 'errors' : 'error'}: {plain(l.errors[0]!.text, 200)}</em>}</> : <em>It does not fit the piece any more: {l.reason}</em>}</span></p>
      {fits && <button className={`bt ${desk.showing ? 'on' : ''}`} aria-pressed={desk.showing} title="The piece as it would be, only to look at" onClick={() => desk.show(!desk.showing)}>Show</button>}
      {fits && <button className="bt yes" disabled={rest} title="One step: Undo takes it back" onClick={() => desk.accept(w.name)}>Accept</button>}<button className="bt" disabled={rest} onClick={() => desk.refuse(w.name)}>Refuse</button></section>;
  }
  if (desk.note !== null) return <section className="claude-line" role="alert"><p><span>{desk.note}</span></p><button className="bt" onClick={() => desk.clear()}>OK</button></section>;
  if (now.trouble !== null) return <section className="claude-line" role="alert"><p><span>Claude cannot be switched on: {now.trouble}</span></p><button className="bt" onClick={() => c.act('off')}>OK</button></section>;
  if (now.state === 'off' || c.known) return null;
  return <section className="claude-line" role="region" aria-label="Claude">
    <p><b>{now.moved ? 'The line has changed: paste the new one in a terminal' : 'Only the first time: paste this line in a terminal, in the folder where you use Claude Code'}</b><span>What Claude reads of this piece, its texts too, goes to Anthropic.</span></p>
    <button className="bt yes" onClick={() => { c.act('copy'); c.know(); }}>Copy the line</button><button className="bt" onClick={c.know}>Close</button></section>;
}
