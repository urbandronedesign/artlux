// Claude in the running app: the tools of ix-mcp on the project that is open. That project stays in the window, with its undo; here it is only asked for (preload/claude.ts).
// Off until the author turns it on, at each start of the app. What Claude sends is a proposal: nothing of it is in the piece before the author accepts it. No Electron here.
import { randomBytes } from 'node:crypto';
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { apart, createTools } from '@artlux/ix-mcp';
import type { Host, Tools } from '@artlux/ix-mcp';
import { applyEdits, checkProject } from '@artlux/ix-project';
import type { ClaudeAct, ClaudeAnswers, ClaudeAsk, ClaudeNow, ClaudeSaid, Decided } from '../preload/claude.ts';
import { hasFile, listAssets, why, writeSafe } from './files.ts';
import { HOST, openDoor, PATH } from './door.ts';
import type { Door } from './door.ts';

export interface ClaudeOptions {
  /** The port, in the profile of this Windows user. Beside it, while it is on: the key, and what Claude Code has to know. Never in a project. */
  file: string;
  /** Where a visit is tried, beside the app: packages/ix-mcp/src/worker.ts, or what the build made of it. */
  worker: string | URL;
  copy: (text: string) => void;
  ask: (q: ClaudeAsk) => void;
  tell: (now: ClaudeNow) => void;
  /** How long the window may take for an answer, and how long nobody has to ask until it no longer says *connected*. */
  patience?: number; quiet?: number;
}
const NAME = 'artlux-interactive', WINDOWS = process.platform === 'win32';
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function createClaude(o: ClaudeOptions) {
  const folderOf = dirname(o.file), setup = join(folderOf, 'claude-code.json'), keyFile = (port: number) => join(folderOf, `claude-key-${port}.json`), patience = o.patience ?? 5000, quiet = o.quiet ?? 600_000;
  // A key that a crash has left opens nothing any more. It goes all the same.
  try { for (const f of readdirSync(folderOf)) if (/^claude-key-\d+\.json$/.test(f)) rmSync(join(folderOf, f), { force: true }); } catch (e) { console.error('[claude]', e); }
  let now: ClaudeNow = { state: 'off', moved: false, trouble: null }, door: Door | null = null, key = '', heardAt = 0, silence: ReturnType<typeof setTimeout> | undefined;
  const set = (c: Partial<ClaudeNow>) => { const next = { ...now, ...c }; if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; o.tell(now); } };

  // ── the window ──
  const open = new Map<number, { done: (answer: unknown) => void; fail: (e: Error) => void }>();
  const lateOnes = new Map<number, (a: unknown) => void>();
  let asked = 0;
  /** `heard`: also an answer that comes when nobody waits for it any more. */
  function ask<K extends keyof ClaudeAnswers>(q: DistributiveOmit<Extract<ClaudeAsk, { ask: K }>, 'id'>, heard: (a: ClaudeAnswers[K]) => void = () => {}): Promise<ClaudeAnswers[K]> {
    const id = ++asked;
    return new Promise<ClaudeAnswers[K]>((done, fail) => {
      const late = setTimeout(() => open.get(id)?.fail(new Error('the window of the app does not answer')), patience), end = () => { clearTimeout(late); open.delete(id); };
      if (q.ask === 'propose') lateOnes.set(id, a => heard(a as ClaudeAnswers[K]));
      open.set(id, { done: a => { end(); heard(a as ClaudeAnswers[K]); done(a as ClaudeAnswers[K]); }, fail: e => { end(); fail(e); } });
      o.ask({ id, ...q } as ClaudeAsk);
    });
  }

  // ── the tools: one set for each project that is opened, because they remember what they have proposed ──
  interface Desk { session: number | null; tools: Tools; /** The newest proposal, for whoever comes after another piece was opened. */ last: { name: string; why: string } | null }
  interface Seen { session: number; n: number; path: string | null; project: Project }
  let seen: Seen | null = null, names = 0;
  const numbers = new WeakMap<Project, number>(), decisions = new Map<string, Decided | 'waiting' | 'unknown'>();
  /** What is open now. The project itself comes along only when it has changed. */
  async function look(): Promise<Seen | null> {
    const have = seen, a = await ask<'project'>({ ask: 'project', session: have?.session ?? null, have: have?.n ?? null });
    if (!a) return seen = null;
    const project = a.project ?? have?.project;
    if (!project) throw new Error('the window of the app did not give the piece');
    numbers.set(project, a.n);
    return seen = { session: a.session, n: a.n, path: a.path, project };
  }
  function desk(session: number | null, news: string[]): Desk {
    const folder = () => (seen?.session === session ? seen?.path ?? null : null);
    let values: PlayValues | null = null;
    const host: Host = {
      async project() {
        const s = await look();
        if (!s) throw new Error('no piece is open in ArtLux Interactive: ask the author to open one, or to start a new one');
        if (s.session !== session) throw new Error('the author has just opened another piece: look at it first');
        return s.project;
      },
      async propose(edits, reason, on) {
        const n = numbers.get(on), name = `p${++names}`;
        if (n === undefined) return { ok: false, reason: 'the piece was changed since', changed: true };
        // The window cannot look into the folder: what is not there is said with the proposal.
        const r = applyEdits(on, edits, libraryPins), named = new Set<string>(), missing: string[] = [];
        if (r.ok) checkProject(r.project, libraryPins, f => { named.add(f); return true; });
        for (const f of named) if (!(await host.has!(f))) missing.push(f);
        decisions.set(name, 'unknown');
        const no = (a: ClaudeAnswers['propose']) => (a ? (a.ok ? null : a) : { ok: false as const, reason: 'another piece is open now' });
        try {
          const a = await ask<'propose'>({ ask: 'propose', session, on: n, name, why: reason, edits, missing }, a => { const x = no(a); if (x) decisions.set(name, { unanswered: `it did not reach the author: ${x.reason}` }); else { if (decisions.get(name) === 'unknown') decisions.set(name, 'waiting'); me.last = { name, why: reason }; } });
          return no(a) ?? { ok: true, id: name };
        } catch (e) { return { ok: false, reason: why(e), id: name }; }
      },
      decided: id => decisions.get(id) ?? 'unknown',
      async visit() { const a = await ask<'now'>({ ask: 'now', session }); values = a?.values ?? null; return a?.visit ?? null; },
      /** Of the same image as the visit: that is always asked first. */
      values: () => values,
      // A piece that was never saved has no folder, so no film either.
      async assets() { const f = folder(); try { return f === null ? { files: [], more: false } : await listAssets(f); } catch (e) { throw new Error(why(e)); } },
      async has(file) { const f = folder(); return f !== null && hasFile(f, file); },
      notices() { const l = news; news = []; return l; },
    };
    const me: Desk = { session, tools: createTools(host, { simulate: apart(o.worker) }), last: null };
    return me;
  }
  let current = desk(null, []);
  /** Before each request. If the window does not answer, the tools say so themselves. */
  async function tools(): Promise<Tools> {
    const s = await look().catch(() => undefined);
    if (s !== undefined && (s?.session ?? null) !== current.session) {
      const l = current.last, is = l && decisions.get(l.name);
      current = desk(s?.session ?? null, l ? [`${is === 'accepted' ? 'The author accepted' : typeof is === 'object' && is && 'refused' in is ? 'The author refused' : 'The author did not answer'} your proposal "${l.why}" in the piece that was open before. Another one was opened since, or the same one again: read it before you propose.`] : []);
    }
    return current.tools;
  }

  // ── on and off ──
  const heard = () => {
    heardAt = Date.now();
    if (now.state === 'on') set({ state: 'connected' });
    // MCP over HTTP has no connection to look at: there is one while somebody asks now and then.
    silence ??= setTimeout(function check() { const left = heardAt + quiet - Date.now(); silence = left > 0 ? setTimeout(check, left) : undefined; if (left <= 0 && now.state === 'connected') set({ state: 'on' }); }, quiet);
  };
  async function on(): Promise<void> {
    if (door) return;
    let port = 0, old = false;
    // The port stays, because Claude Code has it in its settings. The key never does.
    try { const k = JSON.parse(await readFile(o.file, 'utf8')); old = k !== null && 'key' in k; if (Number.isInteger(k?.port) && k.port > 1023 && k.port < 65536) port = k.port; } catch { /* The first time, or damaged: another port. */ }
    key = randomBytes(32).toString('base64url');
    try {
      const at = (p: number) => openDoor({ key, port: p, tools, heard });
      door = await at(port).catch(e => { if (port === 0) throw e; return at(0); });
      // The number of the port is in its name: whoever listens on the old one meanwhile is never told the key of the new one.
      const file = keyFile(door.port); rmSync(keyFile(port), { force: true }); rmSync(file, { force: true });
      writeFileSync(file, JSON.stringify({ Authorization: `Bearer ${key}` }), { mode: 0o600 });
      // Claude Code runs this at each connection, so a new key needs no new line. Letters of other alphabets as \\u…: PowerShell loses them on the way.
      await writeSafe(setup, JSON.stringify({ type: 'http', url: `http://${HOST}:${door.port}${PATH}`, headersHelper: WINDOWS ? `type "${file}"` : `cat '${file.replaceAll("'", "'\\''")}'` }).replace(/[^\x20-\x7e]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
      if (door.port !== port || old) await writeSafe(o.file, JSON.stringify({ port: door.port }));
    } catch (e) { off(); set({ trouble: why(e) }); return; }
    set({ state: 'on', /* `old`: from a version whose line had the key in it. That line is no longer right. */ moved: port !== 0 && (old || door.port !== port), trouble: null });
  }
  function off(): void {
    if (door) { door.close(); try { rmSync(keyFile(door.port), { force: true }); } catch (e) { console.error('[claude]', e); } }
    door = null; key = '';
    clearTimeout(silence); silence = undefined;
    for (const x of [...open.values()]) x.fail(new Error('Claude was switched off in the app'));
    set({ state: 'off', moved: false, trouble: null });
  }
  let line: Promise<unknown> = Promise.resolve(), over = false;
  return {
    /** From the window. One after the other: two clicks must not open two doors. */
    act(a: ClaudeAct): Promise<ClaudeNow> {
      const next = line.then(async () => {
        if (a === 'on' && !over) { await on(); if (over) off(); } else if (a === 'off') off();
        // No key in it: a line that is typed stays in the history of the terminal. `type` is right in PowerShell and in the old command prompt.
        else if (a === 'copy' && door) o.copy(`${now.moved ? `claude mcp remove ${NAME}\n` : ''}${WINDOWS ? 'type' : 'cat'} "${setup}" | claude mcp add-json ${NAME} -`);
        return now;
      });
      line = next.catch(() => {});
      return next;
    },
    heard(m: ClaudeSaid): void {
      if ('is' in m) { decisions.set(m.name, m.is); return; }
      const w = open.get(m.id), late = lateOnes.get(m.id);
      lateOnes.delete(m.id);
      if ('fault' in m) w?.fail(new Error(m.fault)); else if (w) w.done(m.answer); else late?.(m.answer);
    },
    /** The app ends: at once, whoever is connected. */
    stop(): void { over = true; off(); },
  };
}
type PlayValues = NonNullable<ClaudeAnswers['now']>['values'];
