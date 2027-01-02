// The switch, the port, the key and the door of the assistant in this app. No Electron here, so that scripts/test-assistant.cjs
// runs it under plain Node. The door itself (key, Origin, Host, limits) is packages/assistant-door, shared with ArtLux Interactive.
//
// WHAT IS KEPT IS KEPT ON THIS PC (userData), NEVER IN A PROJECT: opening somebody else's show must not be able to open a door here.
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { HOST, openDoor, PATH } from '@artlux/assistant-door';
import type { About, Client, Door, Tools } from '@artlux/assistant-door';
import type { AssistantAct, AssistantAnswer, AssistantAsk, AssistantCopy, AssistantNow, ToolShown } from './types';

export interface KeeperOptions {
  file: string;
  /** The port of a PC that has chosen none. */
  port: number;
  about: About;
  /** What the model is told instead, when the person allows proposals. */
  proposing?: string;
  /** Not null: this launch never opens the door, and this is why. */
  barred: string | null;
  ask: (q: AssistantAsk) => void;
  tell: (now: AssistantNow) => void;
  /** How long the editor window may take for an answer, and how long after the last request it still says "connected". */
  patienceMs?: number; quietMs?: number;
}
interface Kept { port: number; key: string; atStart: boolean; propose: boolean }

const isPort = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 1023 && (v as number) < 65536;
/** A name a program gives itself is data, and may lie: one short line, and nothing that is only the name of a library. */
export function called(c: Client): string | null {
  const s = String(c.title || c.name || '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 40);
  return !s || /^(mcp|mcp[- ]?client|client|unknown|test)$/i.test(s) ? null : s === 'claude-code' ? 'Claude Code' : s;
}

export function createKeeper(o: KeeperOptions) {
  const patience = o.patienceMs ?? 10_000, quiet = o.quietMs ?? 600_000;
  let kept: Kept = { port: o.port, key: '', atStart: false, propose: false };
  try {
    const k = JSON.parse(fs.readFileSync(o.file, 'utf8')) as Partial<Kept>;
    kept = { port: isPort(k.port) ? k.port : o.port, key: typeof k.key === 'string' && /^[\w-]{43}$/.test(k.key) ? k.key : '', atStart: k.atStart === true, propose: k.propose === true };
  } catch { /* The first time, or damaged: a new key, and it stays off. */ }

  let door: Door | null = null, over = false, silence: ReturnType<typeof setTimeout> | undefined;
  let now: AssistantNow = { state: 'off', port: kept.port, atStart: kept.atStart, propose: kept.propose, who: null, trouble: null, barred: o.barred };
  const set = (c: Partial<AssistantNow>): void => {
    const next = { ...now, ...c };
    if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; o.tell(now); }
  };
  /** Written before it is used: a key shown once and then forgotten would send the person round every program again. */
  const keep = (c: Partial<Kept>): void => {
    const next = { ...kept, ...c }, half = `${o.file}.tmp`;
    fs.writeFileSync(half, JSON.stringify(next, null, 2), { mode: 0o600 });
    fs.renameSync(half, o.file);
    kept = next;
    set({ port: kept.port, atStart: kept.atStart, propose: kept.propose });
  };
  const withKey = (): string => { if (!kept.key) keep({ key: randomBytes(32).toString('base64url') }); return kept.key; };

  // ── the editor window ──
  const waiting = new Map<number, { done: (a: AssistantAnswer) => void; fail: (e: Error) => void }>();
  let asked = 0;
  type Question = { do: 'list' } | { do: 'call'; name: string; args: unknown };
  const ask = (q: Question, signal?: AbortSignal): Promise<AssistantAnswer> => new Promise((done, fail) => {
    const id = ++asked;
    const end = (): void => { clearTimeout(late); waiting.delete(id); signal?.removeEventListener('abort', gone); };
    const late = setTimeout(() => waiting.get(id)?.fail(new Error('The window of the app does not answer. Is a dialog open in it?')), patience);
    const gone = (): void => waiting.get(id)?.fail(new Error('cancelled'));
    waiting.set(id, { done: (a) => { end(); done(a); }, fail: (e) => { end(); fail(e); } });
    signal?.addEventListener('abort', gone);
    o.ask({ id, ...q } as AssistantAsk);
  });
  const said = (e: unknown) => ({ text: e instanceof Error ? e.message : String(e), isError: true });
  async function tools(): Promise<Tools> {
    const a = await ask({ do: 'list' }), every: ToolShown[] = 'list' in a ? a.list : [];
    // A tool that proposes is not even named until the person allows it, and is refused to who asks for it all the same.
    const list = every.filter((t) => !t.proposes || kept.propose);
    return {
      ...(kept.propose && every.some((t) => t.proposes) && o.proposing ? { instructions: o.proposing } : {}),
      // Said here once for every tool, so that no contribution can claim less or more. A proposal changes nothing either, but it puts a card on the screen.
      list: list.map(({ proposes, ...t }) => ({ ...t, annotations: { readOnlyHint: !proposes, destructiveHint: false, idempotentHint: !proposes, openWorldHint: false } })),
      async call(name, args, signal) {
        if (every.some((t) => t.name === name && t.proposes) && !kept.propose) return said(new Error('The person has not allowed proposals: Preferences, Assistant, in the app.'));
        try { const r = await ask({ do: 'call', name, args: args ?? {} }, signal); return 'text' in r ? { text: r.text, isError: r.isError } : said('No answer'); }
        catch (e) { return said(e); }
      },
    };
  }

  // ── on and off ──
  /** MCP over HTTP has no connection to look at: somebody is there while they ask now and then. Most requests do not say who sends them. */
  const heard = (c: Client): null => {
    const name = c.known ? called(c) : now.who;
    set({ state: 'connected', who: name });
    clearTimeout(silence);
    silence = setTimeout(() => { if (now.state === 'connected') set({ state: 'on', who: null }); }, quiet);
    silence.unref?.();
    return null;
  };
  const off = (): void => {
    door?.close(); door = null; clearTimeout(silence);
    for (const w of [...waiting.values()]) w.fail(new Error('The assistant was switched off in the app.'));
    set({ state: 'off', who: null, trouble: null });
  };
  async function on(): Promise<void> {
    if (door || o.barred || over) return;
    const { port } = kept;
    try {
      door = await openDoor({ about: o.about, keyAt: `In ${o.about.info.title}: Preferences, Assistant, Copy key`, key: withKey(), port, heard, tools });
      if (over) { off(); return; }
      set({ state: 'on', who: null, trouble: null });
    } catch (e) {
      const { code } = e as NodeJS.ErrnoException;
      set({ state: 'off', trouble: code === 'EADDRINUSE' ? `Port ${port} is used by another program. Close that program, or choose another port.`
        : code === 'EACCES' ? `Windows does not give port ${port} to programs. Choose another port.` : e instanceof Error ? e.message : String(e) });
    }
  }
  const address = (): string => `http://${HOST}:${kept.port}${PATH}`;

  let line: Promise<unknown> = Promise.resolve();
  const me = {
    now: (): AssistantNow => now,
    /** One after the other: two clicks must not open two doors. */
    act(a: AssistantAct): Promise<AssistantNow> {
      const next = line.then(async () => {
        if (over) return now;
        try {
          if (a === 'on') await on();
          else if (a === 'off') off();
          else if (a === 'new-key') { const was = !!door; keep({ key: randomBytes(32).toString('base64url') }); off(); if (was) await on(); }
          else if (typeof a === 'object' && a !== null) {
            if ('atStart' in a) keep({ atStart: a.atStart === true });
            else if ('propose' in a) keep({ propose: a.propose === true });
            else if (isPort(a.port) && a.port !== kept.port) { const was = !!door || now.trouble !== null; off(); keep({ port: a.port }); if (was) await on(); }
          }
        } catch (e) { set({ trouble: e instanceof Error ? e.message : String(e) }); }
        return now;
      });
      line = next.catch(() => {});
      return next;
    },
    /** What goes into the clipboard. */
    text(what: AssistantCopy): string {
      if (what === 'address') return address();
      if (what === 'key') return withKey();
      return JSON.stringify({ mcpServers: { [o.about.info.name]: { type: 'http', url: address(), headers: { Authorization: `Bearer ${withKey()}` } } } }, null, 2);
    },
    answer(a: AssistantAnswer): void { waiting.get(a?.id)?.done(a); },
    /** The app ends: at once, whoever is connected. */
    stop(): void { over = true; off(); },
  };
  if (kept.atStart) void me.act('on');
  return me;
}
export type Keeper = ReturnType<typeof createKeeper>;
