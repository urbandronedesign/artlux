// The chat: words of the author, the answers of a model, and one proposal at a time with Accept, Try it and No. Everything it knows comes from main/chat.ts; the proposal itself is the one of proposal.ts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent, KeyboardEvent, ReactNode } from 'react';
import type { Project } from '@artlux/ix-contracts';
import type { ChatAct, ChatLine, ChatNow, Found } from '../preload/chat.ts';
import { SAYS } from '../preload/chat-says.ts';
import type { Says } from '../preload/chat-says.ts';
import type { Chip } from '../preload/given.ts';
import { useShown } from './shown.ts';
import { joined } from '../preload/chat-told.ts';
import { Days, fitsLine } from './assistant.tsx';
import type { Assistant } from './assistant.tsx';
import { copied } from './files.ts';
import { pathsIn } from './paths.ts';
import { tellLines } from './tell.ts';
import './chat.css';

export interface Chat { now: ChatNow; open: boolean; show: (open: boolean) => void; act: (a: ChatAct) => Promise<ChatNow>; /** Null: the person chooses them. */ give: (files: File[] | null) => Promise<ChatNow>; /** The proposal of this name stands in the panel, so nowhere else. */ has: (name: string) => boolean }
const NONE: ChatNow = { model: null, key: null, agreed: false, talk: '', auto: true, claude: false, carries: false, tongue: 'en', busy: false, lines: [], given: [], eyes: null, notGiven: null, looking: false, found: [], trouble: null, link: { is: 'closed', name: null }, at: null, off: false, open: false };

export function useChat(): Chat {
  const [now, setNow] = useState(NONE), [open, setOpen] = useState(false);
  const has = useRef(NONE), put = useCallback((n: ChatNow) => { has.current = n; setNow(n); }, []), act = useCallback(async (a: ChatAct) => { const n = await window.ix.chat(a); put(n); return n; }, [put]);
  const give = useCallback(async (f: File[] | null) => { const n = await window.ix.giveChat(f, has.current.talk); put(n); return n; }, [put]);
  // It finds its machine while the panel is open, and at the start if it was open the last time.
  const show = useCallback((on: boolean) => { setOpen(on); void act(on ? 'open' : 'close'); }, [act]);
  useEffect(() => { window.ix.onChat(t => { const n = joined(has.current, t); if (n) put(n); else void act('state'); }); void act('state').then(n => { if (n.open) show(true); }); }, [act, put, show]);
  return { now, open, show, act, give, has: name => open && now.lines.some(l => l.who === 'proposal' && l.name === name && l.is === 'waiting') };
}
export const ChatButton = ({ c }: { c: Chat }) => <button className={`bt chat-bt ${c.open ? 'on' : ''}`} aria-pressed={c.open} title="Say what you want, and a model proposes it" onClick={() => c.show(!c.open)}>Chat</button>;

/** What a model writes with stars and signs, as words. */
const said = (t: string): ReactNode[] => t.trim().replace(/\n{3,}/g, '\n\n').replace(/^#+\s*/gm, '').split(/\*\*([^*\n]+)\*\*/).map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s.replace(/`([^`\n]+)`/g, '$1').replace(/^[ \t]*[*-][ \t]+/gm, '• ')));
const WISHES = ['What does this piece do?', 'Add a quiz at the end', 'Make the texts larger'], FIRST = ['Show the word "Welcome" on the wall', 'Put three buttons around the puck', 'Make a quiz with two questions'];
/** Can a message go now? */
const there = (n: ChatNow) => n.model !== null && n.agreed && (n.model.kind !== 'farm' || n.link.is === 'on');

export function ChatPanel({ c, a, session, project, trying, onTry }: { c: Chat; a: Assistant; session: number; project: Project; /** The proposal of this name is being tried. */ trying: string | null; onTry: (p: { name: string; project: Project } | null) => void }) {
  const { now, act, give } = c, [over, setOver] = useState(false), [text, setText] = useState(''), [setup, setSetup] = useState(false), list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), low = useRef(true), /** The words are on their way: a second Enter does not send them again. */ going = useRef(false);
  // It follows the words, unless somebody reads further up.
  useLayoutEffect(() => { const l = list.current; if (l && low.current) l.scrollTop = l.scrollHeight; });
  // What waits for an answer stands last, under the words about it.
  const waits = (l: ChatLine) => (l.who === 'proposal' || l.who === 'show') && l.is === 'waiting', lines = [...now.lines.filter(l => !waits(l)), ...now.lines.filter(waits)], live = now.busy ? now.lines.at(-1) : null;
  const m = now.model, picking = setup || !now.off && m === null && now.link.is === 'choose', notice = !picking && m !== null && !now.agreed, can = there(now), says = SAYS[now.tongue], empty = !Object.keys(project.root.nodes).length;
  useEffect(() => { if (can && !picking) field.current?.focus(); }, [can, picking]);
  // What was typed stays while nobody is there.
  const chips = now.given, shown = useShown(chips), [copy, setCopy] = useState<{ id: string; say: string } | null>(null);
  /** Into the project now, for a file that nothing shows yet. */
  const keepIt = async (g: Chip) => {
    if (copy) return; setCopy({ id: g.id, say: says.copies(null) }); let say = '';
    try { const r = await copied({ signal: new AbortController().signal, progress: (n, all) => setCopy({ id: g.id, say: says.copies(all ? Math.floor(100 * n / all) : 0) }) }, () => window.ix.bringGiven(session, [g.file])); if (r.ok) await act({ ungive: g.id }); else say = r.reason; } catch (e) { say = (e as Error).message; } finally { setCopy(say ? { id: '', say } : null); }
  };
  /** Paths in the words become chips, and the words keep only the name. Null: one of them could not be taken, and the words stay as they are. */
  const taken = async (t: string): Promise<string | null> => {
    const l = pathsIn(t); if (!l.length) return t;
    const { talk } = now, mark = m?.mark, n = await act({ give: l.map(w => w.path), way: 'path', talk });
    // Meanwhile another project was opened, or another model came: the words were not for that one.
    if (n.notGiven !== null || n.talk !== talk || n.model?.mark !== mark) return null;
    return l.reduceRight((s, w) => `${s.slice(0, w.at)}${w.path.split(/[\\/]/).filter(Boolean).at(-1)}${s.slice(w.at + w.length)}`, t);
  };
  const send = () => { const t = text.trim(); if (!t && !chips.length || now.busy || !can || going.current) return; going.current = true; const { talk } = now, to = m && `${m.mark} ${m.model}`; void taken(t).then(async w => { if (w === null) return; const pictures = now.eyes === false ? [] : await shown.of(chips); const last = (n: ChatNow) => n.lines.findLast(l => l.who === 'me')?.id, was = last(now), n = await act({ say: w, talk, ...(to !== null && { to }), ...(pictures.length && { pictures }) }); /* Not taken: the words stay. */ if (last(n) !== was && n.talk === talk) { low.current = true; setText(x => (x.trim() === t ? '' : x)); } }).finally(() => { going.current = false; }); };
  const state = now.off ? 'The chat is off.' : m === null ? (picking ? 'Not connected' : 'Looks for a machine in this network…') : m.kind !== 'farm' ? m.name : now.link.is === 'on' ? <>Connected to <bdi>{m.name}</bdi></> : <><bdi>{m.name}</bdi> is not there now. The chat connects again by itself.</>;
  // Dropped on any part of the panel, for the field below. The rest of the window would take it for the piece.
  const carries = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files') && !picking && !notice, drag = { onDragOver: (e: DragEvent) => { if (carries(e)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer!.dropEffect = 'copy'; setOver(true); } }, onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setOver(false); }, onDrop: (e: DragEvent) => { setOver(false); if (carries(e)) { e.preventDefault(); e.stopPropagation(); void give([...e.dataTransfer!.files]); field.current?.focus(); } } };
  return <aside className="chat" aria-label="Chat" {...drag}>
    <header><h2>Chat</h2>{now.lines.length > 0 && !picking && <button className="link" title="Begin again with nothing said. Your piece stays as it is." onClick={() => void act('new')}>New chat</button>}<button className="x" aria-label="Close the chat" title="Close" onClick={() => c.show(false)}>×</button></header>
    {/* Once it is connected, the bar below says who answers. */ (setup || !can) && <div className="who"><span role="status" className={m?.kind === 'farm' && now.link.is !== 'on' ? 'bad' : ''}>{state}</span>{now.off ? <button className="which" onClick={() => void act('on')}>Turn it on</button> : <button className="which" aria-expanded={picking} title="Another model, or no chat" onClick={() => setSetup(!setup)}>{setup ? 'Back' : m === null && !picking ? 'Enter its address' : 'Change'}</button>}</div>}
    {picking ? <Setup c={c} onDone={() => setSetup(false)} /> : notice ? <Notice key={m.mark} c={c} /> : <>
      <div className="lines" ref={list} role="log" onScroll={e => { const l = e.currentTarget; low.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40; }}>
        {lines.map(l => <Line key={l.id} says={says} l={l} last={l === live} a={a} session={session} project={project} trying={trying} onTry={onTry} onOther={() => field.current?.focus()} onAct={x => void act(x)} />)}
        {now.busy && now.lines.at(-1)?.who === 'me' && <p className="did live" role="status">{says.thinks}</p>}
        {!now.lines.length && <p className="hello">Say what you want, in your own language. I propose it, and nothing changes before you accept.</p>}
      </div>
      {!now.lines.length && <div className="wishes">{(empty ? FIRST : WISHES).map(w => <button key={w} onClick={() => { setText(w); field.current?.focus(); }}>{w}</button>)}</div>}
      <form className={`say ${over ? 'over' : ''}`} onSubmit={e => { e.preventDefault(); send(); }}>
        {chips.length > 0 && <ul className="chips" aria-label="Files for this message">{chips.map(g => <li key={g.id} className={g.wrong ? 'odd' : ''}>{shown.url(g.id) && <img src={shown.url(g.id)} alt="" />}<span title={g.name}><bdi>{g.name}</bdi><small>{g.wrong ?? [KINDS[g.kind], g.inside, mb(g.size)].filter(Boolean).join(' · ')}</small>{(g.kind === 'image' || g.kind === 'drawing') && !g.wrong && <Roles g={g} act={act} />}</span>{copy?.id === g.id ? <small role="status">{copy.say}</small> : g.goes && <button type="button" className="link" disabled={copy !== null && copy.id !== ''} title="Copy it into the project now, without a proposal" onClick={() => void keepIt(g)}>To content</button>}<button type="button" className="x" aria-label={`Take ${g.name} away`} title="Take it away" onClick={() => void act({ ungive: g.id })}>×</button></li>)}</ul>}
        {chips.some(g => g.sees) && (now.eyes === false ? <p className="bad" role="alert">{blindSays(now, says)}</p> : now.eyes === 'asks' && <p className="did" role="status">{says.eyes}</p>)}
        {(now.notGiven ?? (copy?.id === '' ? copy.say : null)) !== null && <p className="bad" role="alert">{now.notGiven ?? copy!.say}</p>}
        <textarea ref={field} aria-label="Say what you want" placeholder="Say what you want…" maxLength={8000} rows={Math.min(6, Math.max(2, text.split('\n').length))} value={text} onChange={e => setText(e.target.value)} onPaste={e => { const f = [...e.clipboardData.files], words = e.clipboardData.getData('text').trim(); /* A table copied out of a spreadsheet comes with a picture of itself. */ if (f.length && !(words && f.every(x => x.name === 'image.png'))) { e.preventDefault(); void give(f); } else { const t = words, l = pathsIn(t); /* Nothing but the place of a file, as Windows and macOS copy it. */ if (l.length === 1 && l[0]!.length === t.length) { e.preventDefault(); void act({ give: [l[0]!.path], way: 'path', talk: now.talk }); } } }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <div><button type="button" className="add" aria-label="Add files" title="A sketch to show, or films, images, 3D models and fonts for the piece. You can also drop or paste them here, or write where they are." onClick={() => void give(null)}>+</button><span className="sp" /><Models c={c} onMore={() => setSetup(true)} onDone={() => field.current?.focus()} />
          {now.busy ? <button type="button" className="bt stop" onClick={() => void act('stop')}>Stop</button> : <button className="bt yes" aria-label="Send" title="Enter" disabled={!text.trim() && !chips.length || !can}>Send</button>}</div>
      </form></>}
  </aside>;
}

/** What a picture is for. One of them is always on, and what is a sketch does not go into the piece. */
const Roles = ({ g, act }: { g: Chip; act: Chat['act'] }) => <span className="roles" role="group" aria-label={`What ${g.name} is for`}>
  {g.kind === 'image' && <button type="button" aria-pressed={g.sees} disabled={g.sees && !g.goes && !g.sketch} title="A small copy of it goes to the model" onClick={() => void act({ role: g.id, sees: !g.sees, goes: g.goes, sketch: !!g.sketch })}>The model sees it</button>}
  <button type="button" aria-pressed={!!g.sketch} title="To build from. It is kept in the project, and no screen ever shows it" onClick={() => void act({ role: g.id, sees: g.kind === 'image' && (g.sees || !g.sketch), goes: g.kind !== 'image' && !!g.sketch, sketch: !g.sketch })}>Sketch</button>
  <button type="button" aria-pressed={g.goes} disabled={g.goes && (!g.sees || g.kind !== 'image')} title="The model can use the file in the piece" onClick={() => void act({ role: g.id, sees: g.sees, goes: !g.goes })}>Goes into the piece</button></span>;
/** With those that can, as far as that is known. */
const blindSays = (n: ChatNow, says: Says): string => { const l = [...new Set([...n.found.flatMap(f => (f.closed ? [] : f.models.filter(m => m.sees).map(m => `${m.name} (${f.name})`))), ...(n.claude ? ['Claude'] : [])])].slice(0, 3); return says.blind(l.join(', ')); };

const KINDS = { film: 'film', image: 'image', drawing: 'drawing', model: '3D model', scene: '3D scene', font: 'font', sound: 'sound', sky: 'sky', table: 'table' }, mb = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);
function Line({ says, l, last, a, session, project, trying, onTry, onOther, onAct }: { says: Says; l: ChatLine; onAct: (a: ChatAct) => void; last: boolean; a: Assistant; session: number; project: Project; trying: string | null; onTry: (p: { name: string; project: Project } | null) => void; onOther: () => void }) {
  if (l.who === 'me' || l.who === 'model') return <p className={l.who}><bdi>{l.who === 'me' ? l.text : said(l.text)}</bdi>{l.who === 'me' && l.files && <small><bdi>{l.files.slice(0, 5).join(', ')}{l.files.length > 5 && ` ${says.more(l.files.length - 5)}`}</bdi></small>}</p>;
  if (l.who === 'did') return <p className={`did ${last ? 'live' : ''}`} role="status" title={l.steps.join('\n')}>{l.steps.at(-1)}{l.steps.length > 1 && ` · ${says.count(l.steps.length)}`}</p>;
  if (l.who === 'note') return <p className="did">{l.text}</p>;
  if (l.who === 'trouble') return <p className="bad" role="alert">{l.text}{l.detail && <details><summary>{says.details}</summary><small>{l.detail}</small></details>}</p>;
  if (l.who === 'show') return <Schedule says={says} l={l} onAct={onAct} onOther={onOther} />;
  const { desk } = a, w = desk.of(session);
  if (l.is !== 'waiting' || !w || w.name !== l.name) return <p className={`done ${l.is}`}><b><bdi>{l.why}</bdi></b>{/* Decided here, and main has not said it back yet. */ l.is === 'waiting' ? '' : says.ended[l.is]}</p>;
  const look = desk.look(project, w), fits = 'project' in look, rest = desk.asleep(), on = trying === l.name, copy = desk.copying, no = desk.trouble(l.name);
  return <section className="card" aria-label="Proposal"><h3><bdi>{l.why}</bdi></h3>
    {fits ? <ul title={look.what}>{tellLines(project, look.project, look.marks, look.first[says.tongue], 3, says).map(t => <li key={t}><bdi>{t}</bdi></li>)}</ul> : <p className="bad">{says.unfit} {look.reason}</p>}
    {!copy && fitsLine(w) && <p className="did">{fitsLine(w, says)}</p>}
    {copy ? <p className="did" role="status">{says.into(!!w.fits)[0]} <bdi>{copy.what}</bdi> {says.into(!!w.fits)[1]}{copy.total > 0 && `, ${Math.floor(100 * copy.done / copy.total)} %`} <button className="link" onClick={() => desk.stopCopy()}>Stop</button></p> : no !== null && <p className="bad" role="alert">{no}</p>}
    <div className="row">{fits && <button className="bt yes" disabled={rest} title="One step: Undo takes it back" onClick={() => desk.accept(l.name)}>Accept</button>}
      {fits && <button className={`bt ${on ? 'on' : ''}`} aria-pressed={on} title="Play it here, only to look. The piece and the room stay as they are." onClick={() => onTry(on ? null : { name: l.name, project: look.project })}>{on ? 'Stop' : 'Try it'}</button>}
      <button className="bt" disabled={rest} onClick={() => desk.refuse(l.name)}>No</button><span className="sp" /><button className="link" title="Write what should be other. The better proposal takes the place of this one." onClick={onOther}>Change it</button></div></section>;
}

function Schedule({ says, l, onAct, onOther }: { says: Says; l: Extract<ChatLine, { who: 'show' }>; onAct: (a: ChatAct) => void; onOther: () => void }) {
  if (l.is !== 'waiting') return <p className={`done ${l.is}`}><b><bdi>{l.why}</bdi></b>{l.is === 'accepted' ? says.showTaken : l.trouble !== null ? says.showNot(l.trouble) : says.ended[l.is]}</p>;
  return <section className="card" aria-label="Schedule"><h3><bdi>{l.why}</bdi></h3><Days days={l.days} />{l.trouble !== null && <p className="bad" role="alert">{l.trouble}</p>}
    <div className="row"><button className="bt yes" title="One step: Undo in the tab Show takes it back. It does not start the show." onClick={() => onAct({ show: l.name, take: true })}>Accept</button><button className="bt" onClick={() => onAct({ show: l.name, take: false })}>No</button><span className="sp" /><button className="link" title="Write what should be other. The better schedule takes the place of this one." onClick={onOther}>Change it</button></div></section>;
}

/** Said once for each address, before the first word goes there. */
function Notice({ c }: { c: Chat }) {
  const m = c.now.model!, [awake, setAwake] = useState(false), ok = useRef<HTMLButtonElement>(null);
  // Another machine may come under the hand: a click in the first moment was meant for what stood there before.
  useEffect(() => { const t = setTimeout(() => setAwake(true), 1000); return () => clearTimeout(t); }, []); useEffect(() => { if (awake) ok.current?.focus(); }, [awake]);
  return <div className="setup"><h3>What leaves this PC</h3>
    {c.now.lines.some(l => l.who === 'me') && (c.now.carries ? <p>The last messages of this talk go there too, so that it knows what was said. Press <b>New chat</b> first if you do not want that.</p> : <p>This is not the one you talked to before, or it has another address now. What you said before does not go there.</p>)}
    <p>Your words, and the texts, names and settings of this piece. They go to <b><bdi>{m.name}</bdi></b> ({m.where}).</p>
    <p>Small pictures of what your screens and your table show go too, when it checks its work. Your films and photos can be seen in them.</p>
    <p>A picture that you show to the model goes there as a small copy, without the place and the date that a phone writes in it.</p>
    <p>Of any other file that you add here: its name, kind, length and size. Never where it lies, and never the file itself.</p>
    <p>Never a live camera, other windows of this PC, or your keys.</p>
    {m.kind === 'claude' && <p>Each message costs a little money on the account of your key.</p>}
    <p>It cannot save, touch your files, or send anything to the lamps and projectors. Nothing changes before you accept it.</p>
    <div className="row"><button ref={ok} className="bt yes" disabled={!awake} onClick={() => void c.act({ agree: m.mark })}>OK, begin</button></div></div>;
}

type Pick = { id: string; name: string; about: string; dot: 'ok' | 'busy' | 'gone' | null; say: string; on: boolean; act: ChatAct | null };
/** Every model of every machine that can be heard, under the name of its machine. `act` null: it needs something first, such as a password. */
function shelves(n: ChatNow): { of: string; all: Pick[] }[] {
  const m = n.model, memory = (r?: number) => (r === undefined ? '' : r >= 100_000 ? 'long memory' : r < 24_000 ? 'short memory' : ''), here = (url: string, f: Found) => m !== null && (m.kind === 'farm' ? f.kind === 'farm' && m.name === f.name && n.link.is === 'on' : m.kind === 'other' && f.kind === 'other' && m.where === new URL(url).host);
  const out = n.found.map(f => ({ of: f.name, all: f.models.map((x): Pick => ({ id: `${f.url} ${x.id}`, name: x.name, about: [f.closed ? 'wants a password' : '', memory(f.room), x.sees === undefined ? '' : x.sees ? 'sees pictures' : 'sees no pictures'].filter(Boolean).join(' · '), dot: f.full ? 'busy' : 'ok', say: f.full ? (f.waiting ? `${f.waiting} waiting` : 'busy') : f.full === false ? 'free' : '', on: here(f.url, f) && m!.model === x.id, act: f.closed ? null : { choose: { kind: 'farm', url: f.url, model: x.id } } })) }));
  // What was chosen, and is not heard now, stays in the list.
  if (m && m.kind !== 'claude' && !out.some(s => s.all.some(p => p.on))) out.unshift({ of: m.kind === 'farm' ? m.name : m.where, all: m.models.map((x): Pick => ({ id: `mine ${x.id}`, name: x.name, about: '', dot: m.kind === 'farm' ? 'gone' : null, say: m.kind === 'farm' ? 'does not answer' : '', on: x.id === m.model, act: { model: x.id } })) });
  out.push({ of: 'Internet', all: (m?.kind === 'claude' ? m.models : [{ id: '', name: 'Claude' }]).map((x): Pick => ({ id: `claude ${x.id}`, name: x.name, about: n.claude ? 'costs a little' : 'wants your key', dot: null, say: '', on: m?.kind === 'claude' && m.model === x.id, act: m?.kind === 'claude' ? { model: x.id } : n.claude ? { choose: { kind: 'claude' } } : null })) });
  return out;
}
/** Who answers: its name in the bar, and one list of all of them. */
function Models({ c, onMore, onDone }: { c: Chat; onMore: () => void; onDone: () => void }) {
  const { now, act } = c, m = now.model, [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), [wait, setWait] = useState(false);
  const shut = useCallback((back: boolean) => { setOpen(false); if (back) button.current?.focus(); }, []), buttons = () => [...box.current?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? []];
  useEffect(() => { if (!open) return; const all = buttons(); (all.find(b => b.ariaChecked === 'true') ?? all[0])?.focus(); const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) shut(false); }; document.addEventListener('pointerdown', off, true); return () => document.removeEventListener('pointerdown', off, true); }, [open, shut]);
  const key = (e: KeyboardEvent) => { const all = buttons(), at = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: at + 1, ArrowUp: at - 1 + all.length, Home: 0, End: all.length - 1 }[e.key]; if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); shut(true); } else if (to !== undefined) { e.preventDefault(); all[to % all.length]?.focus(); } };
  const take = async (a: ChatAct | null) => { shut(false); if (!a) return onMore(); setWait(true); try { const n = await act(a); if (n.trouble !== null) onMore(); else onDone(); } finally { setWait(false); } };
  const name = m === null ? 'Choose a model' : m.models.find(x => x.id === m.model)?.name ?? m.name, dot = m?.kind === 'farm' ? (now.link.is === 'on' ? 'ok' : 'gone') : null;
  const item = (p: Pick) => <button type="button" key={p.id} role="menuitemradio" aria-checked={p.on && (p.id === 'auto' || !now.auto)} tabIndex={-1} className="it" onClick={() => void take(p.act)}><i className={`dot ${p.dot ?? ''}`} /><b><bdi>{p.name}</bdi></b><u>{p.say}</u>{p.about && <small>{p.about}</small>}</button>;
  return <div className="who-answers">
    <button ref={button} type="button" className="mo" aria-haspopup="menu" aria-expanded={open} disabled={now.busy || wait} title={m ? `${name}, ${m.kind === 'farm' ? m.name : m.where}. Click for another one.` : 'Who answers'} onClick={() => setOpen(!open)}><i className={`dot ${dot ?? ''}`} /><bdi>{name}</bdi><span aria-hidden>▾</span></button>
    {open && <div className="models" role="menu" aria-label="Who answers" ref={box} onKeyDown={key}>
      {item({ id: 'auto', name: 'Automatic', about: 'Connects by itself in this network', dot: null, say: '', on: now.auto, act: 'automatic' })}
      {shelves(now).map((s, i) => <div key={i} role="group" aria-label={s.of}><p><bdi>{s.of}</bdi></p>{s.all.map(item)}</div>)}
      <button type="button" role="menuitem" tabIndex={-1} className="it more" onClick={() => { shut(false); onMore(); }}><b>Other models, keys and addresses…</b></button></div>}
  </div>;
}

function Setup({ c, onDone }: { c: Chat; onDone: () => void }) {
  const { now, act } = c, m = now.model, [busy, setBusy] = useState(false), [address, setAddress] = useState(''), [host, setHost] = useState(now.at ?? ''), [asked, setAsked] = useState(false);
  const use = async (e: FormEvent<HTMLFormElement> | null, make: (key: string) => ChatAct) => {
    e?.preventDefault(); const k = e?.currentTarget.elements.namedItem('key') as HTMLInputElement | null, key = k?.value ?? '';
    if (busy) return;
    setBusy(true);
    // The key does not stay in the page.
    try { const n = await act(make(key)); if (n.trouble === null) { if (k) k.value = ''; onDone(); } } finally { setBusy(false); }
  };
  const key = (label: string) => <input name="key" type="password" autoComplete="off" spellCheck={false} aria-label={label} placeholder={label} />;
  const farms = now.found.filter(f => f.kind === 'farm'), row = (f: Found) => <form key={f.url} className="found" onSubmit={e => void use(e, k => ({ choose: { kind: 'farm', url: f.url, ...(k && { key: k }) } }))}><span><b><bdi>{f.name}</bdi></b><i>{f.models[0]?.name}{f.models.length > 1 && `, ${f.models.length - 1} more`}</i></span>{f.locked && key('Password')}{m?.kind === 'farm' && now.link.is === 'on' && m.name === f.name ? <i>In use</i> : <button className="bt" disabled={busy}>Use</button>}</form>;
  return <div className="setup">
    {m && m.models.length > 1 && <><h3>Model</h3><select aria-label="Model" value={m.model} onChange={e => void act({ model: e.target.value })}>{m.models.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></>}
    {m && now.key !== null && <p>{now.key === 'kept' ? 'Its key is sealed on this PC.' : 'This PC cannot seal the key, so it is forgotten when the app ends.'} <button className="link" onClick={() => void act('forget-key')}>Forget the key</button></p>}
    {now.trouble !== null && <p className="bad" role="alert">{now.trouble}</p>}
    <section><h3>In this network</h3><p>{farms.length ? 'These say that they are there. No account.' : 'No machine says that it is there. It appears here as soon as it does.'}</p>{farms.map(row)}
      <p>Not in the list? Write the IP address of the machine where LlmOnLan runs its models.</p>
      <form onSubmit={e => void use(e, k => ({ choose: { kind: 'other', address: host, ...(k && { key: k }) } }))}><input aria-label="IP address of the machine" placeholder="192.168.1.20" spellCheck={false} value={host} onChange={e => setHost(e.target.value)} />
        <div className="found">{key('Password, if it has one')}<button className="bt" disabled={busy || !host.trim()}>Connect</button></div></form>
      {now.at !== null && <p>The app asks <bdi>{now.at}</bdi> by itself. <button className="link" onClick={() => { setHost(''); void act('forget-address'); }}>Forget this address</button></p>}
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
