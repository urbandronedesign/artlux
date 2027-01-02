// An assistant in the running app: the tools of ix-mcp on the project that is open, for whoever speaks MCP over HTTP on this PC. That project stays in the window, with its undo; here it is only
// asked for (preload/assistant.ts). Off at each start of the app, unless the author has chosen *Open with the app*. What an assistant sends is a proposal: nothing of it is in the piece before the author accepts it. No Electron here.
import { listContent } from './content.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { chmod, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { ABOUT, apart, createTools, rehearseApart } from '@artlux/ix-mcp';
import type { Host, LookAt, See, ShowDesk, ShowProposal, Tools, TryCode } from '@artlux/ix-mcp';
import type { ShowAnswer, ShowAsk } from '@artlux/ix-show';
import { plain } from '@artlux/ix-mcp/border';
import { fitted, originOf } from '@artlux/ix-content/fit';
import { usesOf } from '@artlux/ix-content/uses';
import { applyEdits, checkProject, openProject } from '@artlux/ix-project';
import type { AssistantAct, AssistantAnswers, AssistantAsk, AssistantCopy, AssistantNow, AssistantSaid, Decided, ShowCard } from '../preload/assistant.ts';
import { listReferences, projectsBeside, readFolder, smallFile, weighFile, weighFiles } from '@artlux/ix-files';
import { hasFile, listAssets, why, writeSafe } from './files.ts';
import { HOST, openDoor, PATH } from '@artlux/assistant-door';
import type { Caller, Client, Door } from '@artlux/assistant-door';
import type { GivenDesk } from './given.ts';
/** What stands inside the films is read once, and is there at the next look: an assistant never waits for all of them. */
const later = () => {};

export interface AssistantOptions {
  /** Port, key, *Open with the app*: in the profile of this Windows user, never in a project. Beside it: what Claude Code reads. */
  file: string;
  /** Where a visit is tried, beside the app: packages/ix-mcp/src/worker.ts, or what the build made of it. */
  worker: string | URL;
  copy: (text: string) => void;
  /** A closed page where code is tried (code-node.md §3). Absent: `try_code` is not offered. */
  tryCode?: TryCode;
  /** A closed page that plays the whole piece and takes pictures. Absent: `see` is not offered. */
  see?: See;
  /** The same page, for one picture of the project or a sketch. */ picture?: LookAt;
  /** The same for a program outside: they read nothing but the project. */ outside?: { tryCode: TryCode; see: See; picture?: LookAt };
  /** The show that is open. It is read, and only a click of the person asks for anything. */
  show?: () => { read: ShowDesk['read']; ask: (a: Extract<ShowAsk, { do: 'edit' }>) => Promise<ShowAnswer> } | null;
  /** What the person gave in the chat. A program outside never hears of it. */ given?: Pick<GivenDesk, 'items' | 'of' | 'real' | 'other' | 'came' | 'lacked'>;
  ask: (q: AssistantAsk) => void;
  tell: (now: AssistantNow) => void;
  /** How long the window may take for an answer, and how long nobody has to ask until it no longer says *connected*. */
  patience?: number; quiet?: number;
}
/** The chat of the app itself (main/chat.ts): the same tools and the same way to the author, without the door. */
export interface Inside {
  id: string; name: string; /** Of this talk: a proposal grows within one only. */ talk: string;
  /** Looks at a proposal before the author sees it. Not null: why it does not fit, for the model. */
  gate: (was: Project, is: Project, missing: readonly string[], signal?: AbortSignal) => Promise<string | null>;
  /** It stands in the window now, under this name. */ sent: (name: string, why: string) => void;
  is: (name: string, d: Decided) => void;
  /** A schedule waits, or could not be taken just now. */ show: (c: ShowCard) => void;
}
const NAME = 'artlux-interactive', WINDOWS = process.platform === 'win32';
/** The same on every PC, so that an address that was written down once stays right. */
export const PORT = 41870;
const isPort = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 1023 && (v as number) < 65536;
interface Kept { port: number; key: string; open: boolean; /** The port in the line that Claude Code was given last. */ claude?: number }

/** A name a program gives itself: it is data, and it may lie. Null when it says nothing: all that is made with the Python library of MCP is called "mcp". */
export function called(c: Client): string | null {
  const s = plain(c.title || c.name || '', 40);
  return /^(mcp|mcp[- ]?client|client|unknown|test)?$/i.test(s) ? null : s === 'claude-code' ? 'Claude Code' : s;
}
const run = (file: string, args: string[]) => new Promise<string>(done => { execFile(file, args, { windowsHide: true, timeout: 3000, maxBuffer: 8e6 }, (_, out) => done(String(out ?? ''))); });
/** The program that has this port, by its name. Null: not known. */
async function holder(port: number): Promise<string | null> {
  if (!WINDOWS) return null;
  // Not the word for the state: it is in the language of Windows. Who listens has no other side.
  const pid = (await run('netstat', ['-ano', '-p', 'TCP'])).split('\n').map(l => l.trim().split(/\s+/)).find(c => c[1]?.endsWith(`:${port}`) && c[2] === '0.0.0.0:0')?.at(-1);
  const name = pid && /^\d+$/.test(pid) ? /^"([^"]+)"/.exec((await run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'])).trim())?.[1] : undefined;
  return name ? plain(name, 60) : null;
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function createAssistant(o: AssistantOptions) {
  const folderOf = dirname(o.file), setup = join(folderOf, 'claude-code.json'), keyFile = (port: number) => join(folderOf, `claude-key-${port}.json`), patience = o.patience ?? 5000, quiet = o.quiet ?? 600_000;
  let kept: Kept = { port: PORT, key: '', open: false };
  try { const k = JSON.parse(readFileSync(o.file, 'utf8')) as Partial<Kept>; kept = { port: isPort(k.port) ? k.port : PORT, key: typeof k.key === 'string' && /^[\w-]{43}$/.test(k.key) ? k.key : '', open: k.open === true, ...(isPort(k.claude) && { claude: k.claude }) }; } catch { /* The first time, or damaged: a new key, and it stays off. */ }
  // While the door is closed there is no key for Claude Code to send, to whoever may listen in our place. What a crash or an older version has left goes too.
  try {
    for (const f of readdirSync(folderOf)) if (/^claude-key-\d+\.json$/.test(f)) rmSync(join(folderOf, f), { force: true });
    const old = join(folderOf, 'claude.json');
    if (existsSync(old)) { kept.claude ??= 1024; rmSync(old, { force: true }); }
  } catch (e) { console.error('[assistant]', e); }
  let now: AssistantNow = { state: 'off', who: null, port: kept.port, open: kept.open, trouble: null, taken: false, show: null }, door: Door | null = null, heardAt = 0, silence: ReturnType<typeof setTimeout> | undefined;
  const set = (c: Partial<AssistantNow>) => { const next = { ...now, ...c }; if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; o.tell(now); } };
  /** Written before it is used: a key that is shown once and forgotten would send the author around all programs again. */
  const keep = async (c: Partial<Kept>) => { const next = { ...kept, ...c }; await writeSafe(o.file, JSON.stringify(next)); await chmod(o.file, 0o600).catch(() => {}); kept = next; set({ port: kept.port, open: kept.open }); };
  const newKey = () => randomBytes(32).toString('base64url');

  /** Set while the chat of the app asks. */
  const within = new AsyncLocalStorage<{ who: Inside; signal: AbortSignal | undefined }>();

  // ── the window ──
  const open = new Map<number, { done: (answer: unknown) => void; fail: (e: Error) => void; /** The chat asks: it does not end with the door. */ inside: boolean }>();
  const lateOnes = new Map<number, (a: unknown) => void>();
  let asked = 0;
  /** `heard`: also an answer that comes when nobody waits for it any more. */
  function ask<K extends keyof AssistantAnswers>(q: DistributiveOmit<Extract<AssistantAsk, { ask: K }>, 'id'>, heard: (a: AssistantAnswers[K]) => void = () => {}): Promise<AssistantAnswers[K]> {
    const id = ++asked;
    return new Promise<AssistantAnswers[K]>((done, fail) => {
      const late = setTimeout(() => open.get(id)?.fail(new Error('the window of the app does not answer')), patience), end = () => { clearTimeout(late); open.delete(id); };
      if (q.ask === 'propose') lateOnes.set(id, a => heard(a as AssistantAnswers[K]));
      open.set(id, { done: a => { end(); heard(a as AssistantAnswers[K]); done(a as AssistantAnswers[K]); }, fail: e => { end(); fail(e); }, inside: within.getStore() !== undefined });
      o.ask({ id, ...q } as AssistantAsk);
    });
  }

  /** Who has sent the request that is being answered. The tools work for one project, whoever asks. */
  const caller = new AsyncLocalStorage<Caller>();
  const insiders = new Map<string, Inside>();   // by the name of their proposal

  // ── the tools: one set for each project that is opened, because they remember what they have proposed ──
  interface Desk { session: number | null; tools: Tools; /** The newest proposal, for whoever comes after another piece was opened. */ last: { name: string; why: string; who: Caller } | null }
  interface Seen { session: number; n: number; path: string | null; project: Project }
  let seen: Seen | null = null, names = 0;
  const numbers = new WeakMap<Project, number>(), decisions = new Map<string, Decided | 'waiting' | 'unknown'>(), senders = new Map<string, Caller>(), sentAt = new Map<string, number>();
  const pends = (name: string) => { const is = decisions.get(name); return is === 'waiting' || is === 'unknown'; };
  // ── the schedule of the show: it belongs to no piece, so the window that holds the piece is not asked ──
  let plan: { card: ShowCard; by: string | null; chat: Inside | null; /** The show it was made for. */ was: string; file: ShowProposal['file']; busy: boolean; /** Its talk ended while the show was asked. */ dropped?: true } | null = null;
  const showPlan = () => { if (plan?.chat) plan.chat.show(plan.card); set({ show: plan && !plan.chat ? plan.card : null }); };
  const planned = (d: Decided) => { const p = plan!; plan = null; decisions.set(p.card.name, d); p.chat?.is(p.card.name, d); showPlan(); };
  async function proposeShow(p: ShowProposal): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
    const chat = within.getStore(), who = caller.getStore() ?? null, s = await o.show?.()?.read();
    if (chat?.signal?.aborted) return { ok: false, reason: 'the person stopped it' };
    if (!s) return { ok: false, reason: 'no show is open' };
    if (plan && (plan.by !== (who?.id ?? null) || plan.busy)) return { ok: false, reason: 'the person has another schedule before them, and has not decided yet' };
    if (plan) planned({ unanswered: 'a newer one took its place' });
    const name = `s${++names}`;
    decisions.set(name, 'waiting');
    plan = { card: { name, why: plain(p.why, 160), days: [...p.leftOut.map(t => `Look: not in it: ${plain(t, 300)}`), ...p.days.map(d => plain(d, 400))], who: who?.name ?? null, trouble: null }, by: who?.id ?? null, chat: chat?.who ?? null, was: JSON.stringify(s.file), file: p.file, busy: false };
    showPlan();
    return { ok: true, id: name };
  }
  /** The click of the person. */
  async function decideShow(name: string, take: boolean): Promise<void> {
    const p = plan;
    if (!p || p.card.name !== name || p.busy) return;
    if (!take) return planned({ refused: '' });
    p.busy = true;
    try {
      const show = o.show?.(), s = await show?.read();
      if (!show || !s) return planned({ unanswered: 'the show was closed' });
      if (JSON.stringify(s.file) !== p.was) return planned({ unanswered: 'somebody has changed the show since' });
      const r = await show.ask({ do: 'edit', rev: s.now.rev, file: p.file });
      if (r.ok) planned('accepted'); else if (p.dropped) planned({ unanswered: 'its talk has ended' }); else { p.card = { ...p.card, trouble: r.reason }; showPlan(); }
    } catch (e) { if (p.dropped) return planned({ unanswered: 'its talk has ended' }); p.card = { ...p.card, trouble: why(e) }; showPlan(); } finally { p.busy = false; }
  }
  /** What is open now. The project itself comes along only when it has changed. */
  async function look(): Promise<Seen | null> {
    const open = [...decisions].filter(([, is]) => is === 'unknown').map(([name]) => name);
    const have = seen, a = await ask<'project'>({ ask: 'project', session: have?.session ?? null, have: have?.n ?? null });
    // The window answers again and does not have it, a good while after: it is lost, and must not keep others away for ever.
    for (const name of open) if (decisions.get(name) === 'unknown') { if (a?.waiting === name) decisions.set(name, 'waiting'); else if (Date.now() - sentAt.get(name)! > 4 * patience) decisions.set(name, { unanswered: 'it did not reach the author' }); }
    if (!a) return seen = null;
    const project = a.project ?? have?.project;
    if (!project) throw new Error('the window of the app did not give the piece');
    numbers.set(project, a.n);
    return seen = { session: a.session, n: a.n, path: a.path, project };
  }
  function desk(session: number | null, news: string[]): Desk {
    const folder = () => (seen?.session === session ? seen?.path ?? null : null);
    let values: PlayValues | null = null;
    /** The name under which the chat was given this file; null: it was not, or a program outside asks. */
    const hears = (f: string) => (session !== null && (within.getStore() || o.given?.came(session, f)) && o.given?.real(session, f) != null ? o.given.of(session, f) : null);
    /** The original of a light one that is only proposed: the app makes it when the author accepts. Null: it is there, or nothing is there. */
    const lightOf = async (f: string): Promise<{ file: string; size: number } | null> => { const root = folder(), x = originOf(f); return x && root !== null && !await hasFile(root, f) && await hasFile(root, x.file) ? x : null; };
    const host: Host = {
      canFit: true,
      async project() {
        const s = await look();
        if (!s) throw new Error('no piece is open in ArtLux Interactive: ask the author to open one, or to start a new one');
        if (s.session !== session) throw new Error('the author has just opened another piece: look at it first');
        return s.project;
      },
      async propose(edits, reason, on) {
        const n = numbers.get(on), name = `p${++names}`, who = caller.getStore() ?? null;
        if (n === undefined) return { ok: false, reason: 'the piece was changed since', changed: true };
        // The window cannot look into the folder: what is not there is said with the proposal.
        const r = applyEdits(on, edits, libraryPins), named = new Set<string>(), missing: string[] = [];
        if (r.ok) checkProject(r.project, libraryPins, f => { named.add(f); return true; });
        for (const f of named) if (!(await host.has!(f))) missing.push(f);
        // Those are copied when the author accepts. One that the piece has already, under this very name, is there.
        const given = new Set<string>(), root = folder(), had = new Set(usesOf(on).map(u => u.file));
        if (r.ok) for (const f of [...named, ...usesOf(r.project).map(u => u.file)]) { const g = hears(f); if (g !== null && !(had.has(f) && root !== null && await hasFile(root, f))) given.add(g); }
        const fits: string[] = []; for (const f of named) if (await lightOf(f)) fits.push(f);
        const chat = within.getStore();
        // What does not work goes back to the model. The piece is tried on a copy, beside the app.
        if (chat && r.ok) { const bad = await chat.who.gate(on, r.project, /* Gone before, here or in the project that comes in: that is said, and no fault of these edits. */ missing.filter(f => !had.has(f) && !o.given?.lacked(session!, f)), chat.signal); if (bad !== null) return { ok: false, reason: `the app has tried it: ${bad}` }; if (chat.signal?.aborted) return { ok: false, reason: 'the person stopped it' }; insiders.set(name, chat.who); }
        decisions.set(name, 'unknown'); senders.set(name, who); sentAt.set(name, Date.now());
        const no = (a: AssistantAnswers['propose']) => (a ? (a.ok ? null : a) : { ok: false as const, reason: 'another piece is open now' });
        try {
          const a = await ask<'propose'>({ ask: 'propose', session, on: n, name, why: reason, who: who?.name ?? null, by: who?.id ?? null, edits, missing, ...(given.size && { given: [...given] }), ...(fits.length && { fits }) }, a => { const x = no(a); if (x) decisions.set(name, { unanswered: `it did not reach the author: ${x.reason}` }); else { if (decisions.get(name) === 'unknown') decisions.set(name, 'waiting'); me.last = { name, why: reason, who }; chat?.who.sent(name, reason); } });
          return no(a) ?? { ok: true, id: name };
        } catch (e) { return { ok: false, reason: why(e), id: name }; }
      },
      decided: id => decisions.get(id) ?? 'unknown',
      who: () => caller.getStore() ?? null,
      adds: () => within.getStore()?.who.talk ?? false,
      async visit() { const a = await ask<'now'>({ ask: 'now', session }); values = a?.values ?? null; return a?.visit ?? null; },
      /** Of the same image as the visit: that is always asked first. */
      values: () => values,
      // A piece that was never saved has no folder, so no film either.
      async content() { const f = folder(), given = session !== null && within.getStore() ? o.given?.items(session) ?? [] : []; try { const l = f === null ? [] : (await listContent(f, later)).items; return { items: [...l, ...given.filter(g => !l.some(i => i.file === g.file))] }; } catch (e) { throw new Error(why(e)); } },
      async assets() { const f = folder(); try { return f === null ? { files: [], more: false } : await listAssets(f); } catch (e) { throw new Error(why(e)); } },
      async references() { const f = folder(); return f === null ? [] : await listReferences(f).catch(() => []); },
      // Its folder is only read, and what comes of it is a proposal like any other.
      ...(o.given && {
        async others() { const f = folder(); return f === null ? [] : await projectsBeside(f); },
        async other(name) {
          const f = folder(); if (f === null || session === null) return { ok: false, reason: 'this project has no folder yet: the author saves it first' };
          try {
            if (!(await projectsBeside(f)).includes(name)) return { ok: false, reason: `there is no project "${name}" beside this one` };
            const at = join(dirname(f), name), r = openProject(await readFolder(at)); if (!r.ok) return { ok: false, reason: `"${name}" cannot be opened: ${r.reason}` };
            return { ok: true, project: r.project, ...await o.given!.other(session, at, usesOf(r.project).map(u => u.file)) };
          } catch (e) { return { ok: false, reason: `"${name}" cannot be read: ${why(e)}` }; }
        },
      } satisfies Pick<Host, 'others' | 'other'>),
      ...(o.picture && { picture: (a, s) => (within.getStore() ? o.picture! : o.outside?.picture ?? o.picture!)(a, s) }),
      async weigh(files) { const f = folder(); const l = f === null ? {} : await weighFiles(f, files);
        // Given in the chat, and not copied yet: just then the size can still be changed.
        for (const x of files) { const real = l[x] || hears(x) === null ? null : o.given!.real(session!, x), w = real ? await weighFile(real) : null; if (w) l[x] = w; }
        // One that is not made yet costs what it will.
        if (f !== null) for (const x of files) { const s = l[x] ? null : await lightOf(x), w = s && (await weighFiles(f, [s.file]))[s.file]; if (w) l[x] = { ...w, pictures: w.pictures.map(p => ({ ...fitted(p, s.size), key: `${p.key}@${s.size}` })) }; }
        return l; },
      async bytes(file, most) {
        const f = folder(), here = f === null ? null : await smallFile(f, file, most); if (here) return here;
        // Given in the chat, and not copied yet.
        const real = hears(file) === null ? null : o.given!.real(session!, file), s = real ? await stat(real).catch(() => null) : null; return real && s?.isFile() && s.size <= most ? readFile(real) : null;
      },
      async has(file) { const f = folder(); return f !== null && await hasFile(f, file) || hears(file) !== null || await lightOf(file) !== null; },
      ...(o.tryCode && { tryCode: (v, s) => (within.getStore() ? o.tryCode! : o.outside?.tryCode ?? o.tryCode!)(v, s) }), ...(o.see && { see: (v, s) => (within.getStore() ? o.see! : o.outside?.see ?? o.see!)(v, s) }),
      ...(o.show && { show: { read: async () => await o.show!()?.read() ?? null, propose: proposeShow } }),
      notices() { const l = news; news = []; return l; },
    };
    const me: Desk = { session, tools: createTools(host, { simulate: apart(o.worker), rehearse: rehearseApart(o.worker) }), last: null };
    return me;
  }
  let current = desk(null, []);
  /** Before each request. If the window does not answer, the tools say so themselves. */
  async function tools(): Promise<Tools> {
    const s = await look().catch(() => undefined);
    if (s !== undefined && (s?.session ?? null) !== current.session) {
      const l = current.last, is = l && decisions.get(l.name);
      current = desk(s?.session ?? null, l ? [`${is === 'accepted' ? 'The author accepted' : typeof is === 'object' && is && 'refused' in is ? 'The author refused' : 'The author did not answer'} ${l.who?.name ? `the proposal of ${l.who.name},` : 'the last proposal,'} "${l.why}", in the piece that was open before. Another one was opened since, or the same one again: read it before you propose.`] : []);
    }
    return current.tools;
  }

  // ── on and off ──
  /** Who has said hello, by program: the requests after it do not say who sends them, but mostly come with the same User-Agent. */
  const greeted = new Map<string, { at: number; agent: string; who: NonNullable<Caller> }>();
  const heard = (c: Client): Caller => {
    heardAt = Date.now();
    // Who has a proposal with the author is still here, however long the author takes.
    for (const [k, g] of greeted) if (g.at < heardAt - quiet && ![...senders].some(([name, s]) => s?.id === k && pends(name))) greeted.delete(k);
    const name = c.known ? called(c) : null, from = c.known ? [] : [...greeted.values()].filter(g => g.agent === c.agent), id = JSON.stringify([c.agent, name]);
    // Never said hello, and says no name now: a stranger, called by the first word of its User-Agent.
    const who: Caller = c.known ? { id, name } : !from.length ? { id, name: called({ ...c, name: /^[^\s/()]*/.exec(c.agent)![0] }) } : from.length === 1 ? from[0]!.who : null;
    if (c.begins) greeted.set(id, { at: heardAt, agent: c.agent, who: { id, name } });
    // One of several alike: not counted for any, or the one that has long gone would keep the other nameless.
    const me = from.length ? (from.length === 1 ? from[0] : undefined) : greeted.get(id);
    if (me) me.at = heardAt;
    set({ state: 'connected', who: greeted.size > 1 ? null : who?.name ?? null });
    // MCP over HTTP has no connection to look at: there is one while somebody asks now and then.
    silence ??= setTimeout(function check() { const left = heardAt + quiet - Date.now(); silence = left > 0 ? setTimeout(check, left) : undefined; if (left <= 0 && now.state === 'connected') set({ state: 'on', who: null }); }, quiet);
    return who;
  };
  const toolsFor = async (who: Caller): Promise<Tools> => { const t = await tools(); return { list: t.list, call: (name, args, signal) => caller.run(who, () => t.call(name, args, signal)), finish: (wish, signal) => caller.run(who, async () => await t.finish?.(wish, signal) ?? null) }; };
  const address = () => `http://${HOST}:${kept.port}${PATH}`;
  async function on(): Promise<void> {
    if (door) return;
    const { port } = kept;
    try {
      if (!kept.key) await keep({ key: newKey() });
      door = await openDoor({ about: ABOUT, keyAt: 'In ArtLux Interactive: Assistant, Key, Copy', key: kept.key, port, tools: toolsFor, heard });
      // Claude Code runs this at each connection, so the key is never in its settings. The number of the port is in the name: whoever listens on another port is never told the key.
      const file = keyFile(port);
      writeFileSync(file, JSON.stringify({ Authorization: `Bearer ${kept.key}` }), { mode: 0o600 });
      // Letters of other alphabets as \\u…: PowerShell loses them on the way.
      await writeSafe(setup, JSON.stringify({ type: 'http', url: address(), headersHelper: WINDOWS ? `type "${file}"` : `cat '${file.replaceAll("'", "'\\''")}'` }).replace(/[^\x20-\x7e]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
    } catch (e) {
      const { code } = e as NodeJS.ErrnoException, busy = !door && code === 'EADDRINUSE', barred = !door && code === 'EACCES';
      off();
      set({ trouble: busy ? `Port ${port} is used by ${await holder(port) ?? 'another program'}. Close that program, or choose another port.` : barred ? `Windows does not give port ${port} to programs. Choose another port.` : why(e), taken: busy || barred });
      return;
    }
    set({ state: 'on', who: null, trouble: null, taken: false });
  }
  function off(): void {
    if (door) { door.close(); try { rmSync(keyFile(door.port), { force: true }); } catch (e) { console.error('[assistant]', e); } }
    door = null; greeted.clear();
    clearTimeout(silence); silence = undefined;
    for (const x of [...open.values()]) if (over || !x.inside) x.fail(new Error('the assistant was switched off in the app'));
    set({ state: 'off', who: null, trouble: null, taken: false });
  }
  /** What a program needs to be told. */
  async function text(what: AssistantCopy): Promise<string> {
    if (!kept.key) await keep({ key: newKey() });
    if (what === 'address' || what === 'webui') return address();
    if (what === 'key' || what === 'llmonlan') return kept.key;
    if (what === 'other') return JSON.stringify({ mcpServers: { [NAME]: { type: 'http', url: address(), headers: { Authorization: `Bearer ${kept.key}` } } } }, null, 2);
    // No key in it: a line that is typed stays in the history of the terminal. `type` is right in PowerShell and in the old command prompt.
    const again = kept.claude !== undefined && kept.claude !== kept.port;
    if (kept.claude !== kept.port) await keep({ claude: kept.port });
    return `${again ? `claude mcp remove ${NAME}\n` : ''}${WINDOWS ? 'type' : 'cat'} "${setup}" | claude mcp add-json ${NAME} -`;
  }
  let line: Promise<unknown> = Promise.resolve(), over = false;
  const me = {
    /** From the window. One after the other: two clicks must not open two doors. */
    act(a: AssistantAct): Promise<AssistantNow> {
      const next = line.then(async () => {
        if (over) return now;
        try {
          if (a === 'on') await on(); else if (a === 'off') off();
          else if (a === 'new-key') { const was = !!door; await keep({ key: newKey() }); off(); if (was) await on(); }
          else if (typeof a === 'object' && a !== null) {
            if ('show' in a) await decideShow(String(a.show), a.take === true);
            else if ('copy' in a) o.copy(await text(a.copy));
            else if ('open' in a) await keep({ open: a.open === true });
            // One that could not begin tries again at once with the other port.
            else if (isPort(a.port) && a.port !== kept.port) { const was = !!door || now.taken; off(); await keep({ port: a.port }); if (was) await on(); }
          }
        } catch (e) { set({ trouble: why(e), taken: false }); }
        if (over) off();
        return now;
      });
      line = next.catch(() => {});
      return next;
    },
    heard(m: AssistantSaid): void {
      if ('is' in m) { decisions.set(m.name, m.is); insiders.get(m.name)?.is(m.name, m.is); insiders.delete(m.name); return; }
      const w = open.get(m.id), late = lateOnes.get(m.id);
      lateOnes.delete(m.id);
      if ('fault' in m) w?.fail(new Error(m.fault)); else if (w) w.done(m.answer); else late?.(m.answer);
    },
    /** From the chat. */ decideShow,
    /** A talk of the chat has ended: what waits of it is taken away. */
    drop(talk: string): void {
      for (const [name, w] of [...insiders]) if (w.talk === talk && pends(name)) { decisions.set(name, { unanswered: 'its talk has ended' }); void ask<'drop'>({ ask: 'drop', session: null, name }).catch(() => { /* The window is gone, and the proposal with it. */ }); }
      if (plan?.chat?.talk === talk) { if (plan.busy) plan.dropped = true; else planned({ unanswered: 'its talk has ended' }); }
    },
    /** The tools for the chat of the app. */
    async inside(who: Inside): Promise<Tools> { const { list } = await within.run({ who, signal: undefined }, tools); return { list, call: (name, args, signal) => within.run({ who, signal }, async () => (await toolsFor({ id: who.id, name: who.name })).call(name, args, signal)), finish: (wish, signal) => within.run({ who, signal }, async () => await (await toolsFor({ id: who.id, name: who.name })).finish?.(wish, signal) ?? null) }; },
    /** The app ends: at once, whoever is connected. */
    stop(): void { over = true; off(); },
  };
  if (kept.open) void me.act('on');
  return me;
}
type PlayValues = NonNullable<AssistantAnswers['now']>['values'];
