// The chat: words of the author, the answers of a model, and one proposal at a time with Accept, Try it and No. Everything it knows comes from main/chat.ts; the proposal itself is the one of proposal.ts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Project } from '@artlux/ix-contracts';
import type { ChatAct, ChatLine, ChatNow, Found } from '../preload/chat.ts';
import { joined } from '../preload/chat-told.ts';
import { Days } from './assistant.tsx';
import type { Assistant } from './assistant.tsx';
import { tellLines } from './tell.ts';
import './chat.css';

export interface Chat { now: ChatNow; open: boolean; show: (open: boolean) => void; act: (a: ChatAct) => Promise<ChatNow>; /** The proposal of this name stands in the panel, so nowhere else. */ has: (name: string) => boolean }
const NONE: ChatNow = { model: null, key: null, agreed: false, busy: false, lines: [], looking: false, found: [], trouble: null, link: { is: 'closed', name: null }, off: false, open: false };

export function useChat(): Chat {
  const [now, setNow] = useState(NONE), [open, setOpen] = useState(false);
  const has = useRef(NONE), put = useCallback((n: ChatNow) => { has.current = n; setNow(n); }, []), act = useCallback(async (a: ChatAct) => { const n = await window.ix.chat(a); put(n); return n; }, [put]);
  // It finds its machine while the panel is open, and at the start if it was open the last time.
  const show = useCallback((on: boolean) => { setOpen(on); void act(on ? 'open' : 'close'); }, [act]);
  useEffect(() => { window.ix.onChat(t => { const n = joined(has.current, t); if (n) put(n); else void act('state'); }); void act('state').then(n => { if (n.open) show(true); }); }, [act, put, show]);
  return { now, open, show, act, has: name => open && now.lines.some(l => l.who === 'proposal' && l.name === name && l.is === 'waiting') };
}
export const ChatButton = ({ c }: { c: Chat }) => <button className={`bt chat-bt ${c.open ? 'on' : ''}`} aria-pressed={c.open} title="Say what you want, and a model proposes it" onClick={() => c.show(!c.open)}>Chat</button>;

/** What a model writes with stars and signs, as words. */
const said = (t: string): ReactNode[] => t.trim().replace(/\n{3,}/g, '\n\n').replace(/^#+\s*/gm, '').split(/\*\*([^*\n]+)\*\*/).map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s.replace(/`([^`\n]+)`/g, '$1').replace(/^[ \t]*[*-][ \t]+/gm, '• ')));
const WISHES = ['What does this piece do?', 'Add a quiz at the end', 'Make the texts larger'], FIRST = ['Show the word "Welcome" on the wall', 'Put three buttons around the puck', 'Make a quiz with two questions'];
/** Can a message go now? */
const there = (n: ChatNow) => n.model !== null && n.agreed && (n.model.kind !== 'farm' || n.link.is === 'on');

export function ChatPanel({ c, a, session, project, trying, onTry }: { c: Chat; a: Assistant; session: number; project: Project; /** The proposal of this name is being tried. */ trying: string | null; onTry: (p: { name: string; project: Project } | null) => void }) {
  const { now, act } = c, [text, setText] = useState(''), [setup, setSetup] = useState(false), list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), low = useRef(true);
  // It follows the words, unless somebody reads further up.
  useLayoutEffect(() => { const l = list.current; if (l && low.current) l.scrollTop = l.scrollHeight; });
  // What waits for an answer stands last, under the words about it.
  const waits = (l: ChatLine) => (l.who === 'proposal' || l.who === 'show') && l.is === 'waiting', lines = [...now.lines.filter(l => !waits(l)), ...now.lines.filter(waits)], live = now.busy ? now.lines.at(-1) : null;
  const m = now.model, picking = setup || !now.off && m === null && now.link.is === 'choose', notice = !picking && m !== null && !now.agreed, can = there(now), empty = !Object.keys(project.root.nodes).length;
  useEffect(() => { if (can && !picking) field.current?.focus(); }, [can, picking]);
  // What was typed stays while nobody is there.
  const send = () => { const t = text.trim(); if (!t || now.busy || !can) return; low.current = true; setText(''); void act({ say: t }); };
  const state = now.off ? 'The chat is off.' : m === null ? (picking ? 'Not connected' : 'Looks for a machine in this network…') : m.kind !== 'farm' ? m.name : now.link.is === 'on' ? <>Connected to <bdi>{m.name}</bdi></> : <><bdi>{m.name}</bdi> is not there now. The chat connects again by itself.</>;
  return <aside className="chat" aria-label="Chat">
    <header><h2>Chat</h2><button className="x" aria-label="Close the chat" title="Close" onClick={() => c.show(false)}>×</button></header>
    <div className="who"><span role="status" className={m?.kind === 'farm' && now.link.is !== 'on' ? 'bad' : ''}>{state}</span>{now.off ? <button className="which" onClick={() => void act('on')}>Turn it on</button> : <button className="which" aria-expanded={picking} title="Another model, or no chat" onClick={() => setSetup(!setup)}>{setup ? 'Back' : 'Change'}</button>}</div>
    {picking ? <Setup c={c} onDone={() => setSetup(false)} /> : notice ? <Notice key={m.mark} c={c} /> : <>
      <div className="lines" ref={list} role="log" onScroll={e => { const l = e.currentTarget; low.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40; }}>
        {lines.map(l => <Line key={l.id} l={l} last={l === live} a={a} session={session} project={project} trying={trying} onTry={onTry} onOther={() => field.current?.focus()} onAct={x => void act(x)} />)}
        {now.busy && now.lines.at(-1)?.who === 'me' && <p className="did live" role="status">Thinks</p>}
        {!now.lines.length && <p className="hello">Say what you want, in your own language. I propose it, and nothing changes before you accept.</p>}
      </div>
      {!now.lines.length && <div className="wishes">{(empty ? FIRST : WISHES).map(w => <button key={w} onClick={() => { setText(w); field.current?.focus(); }}>{w}</button>)}</div>}
      <form className="say" onSubmit={e => { e.preventDefault(); send(); }}>
        <textarea ref={field} aria-label="Say what you want" placeholder="Say what you want…" maxLength={8000} rows={Math.min(6, Math.max(2, text.split('\n').length))} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <div>{now.lines.length > 0 && <button type="button" className="bt" title="Begin again with nothing said. Your piece stays as it is." onClick={() => void act('new')}>New chat</button>}<span className="sp" />
          {now.busy ? <button type="button" className="bt stop" onClick={() => void act('stop')}>Stop</button> : <button className="bt yes" aria-label="Send" title="Enter" disabled={!text.trim() || !can}>↑</button>}</div>
      </form></>}
  </aside>;
}

const ENDED = { accepted: 'Accepted. Undo takes it back.', refused: 'Not taken. Nothing was changed.', gone: 'No longer there.' };
function Line({ l, last, a, session, project, trying, onTry, onOther, onAct }: { l: ChatLine; onAct: (a: ChatAct) => void; last: boolean; a: Assistant; session: number; project: Project; trying: string | null; onTry: (p: { name: string; project: Project } | null) => void; onOther: () => void }) {
  if (l.who === 'me' || l.who === 'model') return <p className={l.who}><bdi>{l.who === 'me' ? l.text : said(l.text)}</bdi></p>;
  if (l.who === 'did') return <p className={`did ${last ? 'live' : ''}`} role="status" title={l.steps.join('\n')}>{l.steps.at(-1)}{l.steps.length > 1 && ` · ${l.steps.length} steps`}</p>;
  if (l.who === 'note') return <p className="did">{l.text}</p>;
  if (l.who === 'trouble') return <p className="bad" role="alert">{l.text}{l.detail && <details><summary>Details</summary><small>{l.detail}</small></details>}</p>;
  if (l.who === 'show') return <Schedule l={l} onAct={onAct} onOther={onOther} />;
  const { desk } = a, w = desk.of(session);
  if (l.is !== 'waiting' || !w || w.name !== l.name) return <p className={`done ${l.is}`}><b><bdi>{l.why}</bdi></b>{/* Decided here, and main has not said it back yet. */ l.is === 'waiting' ? '' : ENDED[l.is]}</p>;
  const look = desk.look(project, w), fits = 'project' in look, rest = desk.asleep(), on = trying === l.name;
  return <section className="card" aria-label="Proposal"><h3><bdi>{l.why}</bdi></h3>
    {fits ? <ul title={look.what}>{tellLines(project, look.project, look.marks, look.first).map(t => <li key={t}><bdi>{t}</bdi></li>)}</ul> : <p className="bad">It does not fit your piece any more: {look.reason}</p>}
    <div className="row">{fits && <button className="bt yes" disabled={rest} title="One step: Undo takes it back" onClick={() => desk.accept(l.name)}>Accept</button>}
      {fits && <button className={`bt ${on ? 'on' : ''}`} aria-pressed={on} title="Play it here, only to look. The piece and the room stay as they are." onClick={() => onTry(on ? null : { name: l.name, project: look.project })}>{on ? 'Stop' : 'Try it'}</button>}
      <button className="bt" disabled={rest} onClick={() => desk.refuse(l.name)}>No</button><span className="sp" /><button className="link" title="Write what should be other. The better proposal takes the place of this one." onClick={onOther}>Change it</button></div></section>;
}

function Schedule({ l, onAct, onOther }: { l: Extract<ChatLine, { who: 'show' }>; onAct: (a: ChatAct) => void; onOther: () => void }) {
  if (l.is !== 'waiting') return <p className={`done ${l.is}`}><b><bdi>{l.why}</bdi></b>{l.is === 'accepted' ? 'Accepted. Undo in the tab Show takes it back.' : l.trouble !== null ? `Not taken: ${l.trouble}. Ask again, and I make it from the show as it is now.` : ENDED[l.is]}</p>;
  return <section className="card" aria-label="Schedule"><h3><bdi>{l.why}</bdi></h3><Days days={l.days} />{l.trouble !== null && <p className="bad" role="alert">{l.trouble}</p>}
    <div className="row"><button className="bt yes" title="One step: Undo in the tab Show takes it back. It does not start the show." onClick={() => onAct({ show: l.name, take: true })}>Accept</button><button className="bt" onClick={() => onAct({ show: l.name, take: false })}>No</button><span className="sp" /><button className="link" title="Write what should be other. The better schedule takes the place of this one." onClick={onOther}>Change it</button></div></section>;
}

/** Said once for each address, before the first word goes there. */
function Notice({ c }: { c: Chat }) {
  const m = c.now.model!, [awake, setAwake] = useState(false), ok = useRef<HTMLButtonElement>(null);
  // Another machine may come under the hand: a click in the first moment was meant for what stood there before.
  useEffect(() => { const t = setTimeout(() => setAwake(true), 1000); return () => clearTimeout(t); }, []); useEffect(() => { if (awake) ok.current?.focus(); }, [awake]);
  return <div className="setup"><h3>What leaves this PC</h3>
    {c.now.lines.some(l => l.who === 'me') && <p>This is not the one you talked to before, or it has another address now. What you said before does not go there.</p>}
    <p>Your words, and the texts, names and settings of this piece. They go to <b><bdi>{m.name}</bdi></b> ({m.where}).</p>
    <p>Small pictures of what your screens and your table show go too, when it checks its work. Your films and photos can be seen in them.</p>
    <p>Never the files themselves, a live camera, other windows of this PC, or your keys.</p>
    {m.kind === 'claude' && <p>Each message costs a little money on the account of your key.</p>}
    <p>It cannot save, touch your files, or send anything to the lamps and projectors. Nothing changes before you accept it.</p>
    <div className="row"><button ref={ok} className="bt yes" disabled={!awake} onClick={() => void c.act({ agree: m.mark })}>OK, begin</button></div></div>;
}

function Setup({ c, onDone }: { c: Chat; onDone: () => void }) {
  const { now, act } = c, m = now.model, [busy, setBusy] = useState(false), [address, setAddress] = useState(''), [asked, setAsked] = useState(false);
  const use = async (e: FormEvent<HTMLFormElement> | null, make: (key: string) => ChatAct) => {
    e?.preventDefault(); const k = e?.currentTarget.elements.namedItem('key') as HTMLInputElement | null, key = k?.value ?? '';
    if (busy) return;
    setBusy(true);
    // The key does not stay in the page.
    try { const n = await act(make(key)); if (n.trouble === null) { if (k) k.value = ''; onDone(); } } finally { setBusy(false); }
  };
  const key = (label: string) => <input name="key" type="password" autoComplete="off" spellCheck={false} aria-label={label} placeholder={label} />;
  const farms = now.found.filter(f => f.kind === 'farm'), row = (f: Found) => <form key={f.url} className="found" onSubmit={e => void use(e, k => ({ choose: { kind: 'farm', url: f.url, ...(k && { key: k }) } }))}><span><b><bdi>{f.name}</bdi></b><i>{f.models[0]}{f.models.length > 1 && `, ${f.models.length - 1} more`}</i></span>{f.locked && key('Password')}{m?.kind === 'farm' && now.link.is === 'on' && m.name === f.name ? <i>In use</i> : <button className="bt" disabled={busy}>Use</button>}</form>;
  return <div className="setup">
    {m && m.models.length > 1 && <><h3>Model</h3><select aria-label="Model" value={m.model} onChange={e => void act({ model: e.target.value })}>{m.models.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></>}
    {m && now.key !== null && <p>{now.key === 'kept' ? 'Its key is sealed on this PC.' : 'This PC cannot seal the key, so it is forgotten when the app ends.'} <button className="link" onClick={() => void act('forget-key')}>Forget the key</button></p>}
    {now.trouble !== null && <p className="bad" role="alert">{now.trouble}</p>}
    <section><h3>In this network</h3><p>{farms.length ? 'These say that they are there. No account.' : 'No machine says that it is there. It appears here as soon as it does.'}</p>{farms.map(row)}
      {m && m.kind !== 'farm' && <button className="link" onClick={() => void act('automatic').then(onDone)}>Connect by itself again</button>}</section>
    <section><h3>On this PC</h3><p>A program such as Ollama or LM Studio.</p>
      <button className="bt" disabled={now.looking || busy} onClick={() => { setAsked(true); void act('find'); }}>{now.looking ? 'Looks around…' : 'Look for it'}</button>
      {now.found.filter(f => f.kind !== 'farm').map(row)}
      {asked && !now.looking && now.found.every(f => f.kind === 'farm') && <p className="bad">Nothing answers. Is the program open? You can also write its address below.</p>}</section>
    <section><h3>Claude</h3><p>Over the internet, with your own key from platform.claude.com. Each message costs a little.</p>
      <form className="found" onSubmit={e => void use(e, k => ({ choose: { kind: 'claude', ...(k && { key: k }) } }))}>{key('Key')}<button className="bt" disabled={busy}>Use</button></form></section>
    <section><h3>Another address</h3><p>Any program that speaks the chat API of OpenAI, and can use tools.</p>
      <form onSubmit={e => void use(e, k => ({ choose: { kind: 'other', address, ...(k && { key: k }) } }))}><input aria-label="Address" placeholder="127.0.0.1:4000" value={address} onChange={e => setAddress(e.target.value)} />
        <div className="found">{key('Key, if it wants one')}<button className="bt" disabled={busy || !address.trim()}>Use</button></div></form></section>
    <section><button className="link" onClick={() => { onDone(); void act('off'); }}>Turn the chat off</button></section>
  </div>;
}
