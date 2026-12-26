// The chat of the app (packages/ix-chat) with its own tools, checks and limits, without the app.
//   … --agent tests/interactive/chat-goal/agents/ix-chat.ts -- <host:port> --model <name> [--room 32000] [--minutes 10]      or: -- claude --model <name>
// A key is only read from ARTLUX_TRIAL_KEY. Neither the address nor the key goes into the result.
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { apart, createTools } from '@artlux/ix-mcp';
import type { Host } from '@artlux/ix-mcp';
import { mkdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { createPlayer } from '@artlux/ix-show';
import type { ShowFile } from '@artlux/ix-show';
import { addressOf, ask, CLAUDE_URL, createCheck, createTalk, SYSTEM } from '../../../../packages/ix-chat/src/index.ts';
import type { Model } from '../../../../packages/ix-chat/src/index.ts';
import { createTrial } from '../kit/try.ts';
import type { Answer, CreateAgent } from '../kit/types.ts';

/** One question at a time over all the processes of a run: the machine belongs to others too. A lock that nobody has touched for a while was left by a process that has died. */
const LOCK = path.join(tmpdir(), 'chat-goal-one-at-a-time');
const alone: typeof ask = async (m, q, o) => {
  for (;;) { if (o?.signal?.aborted) break; try { mkdirSync(LOCK); break; } catch { try { if (Date.now() - statSync(LOCK).mtimeMs > 20_000) rmSync(LOCK, { recursive: true, force: true }); } catch { /* Gone by itself. */ } await new Promise(r => setTimeout(r, 100)); } }
  const beat = setInterval(() => { const t = new Date(); try { utimesSync(LOCK, t, t); } catch { /* Then somebody took it: never mind. */ } }, 5000);
  try { return await ask(m, q, o); } finally { clearInterval(beat); rmSync(LOCK, { recursive: true, force: true }); }
};
type Proposal = { id: string; is: Project } | { file: ShowFile };
export const createAgent: CreateAgent = args => {
  const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; }, claude = args[0] === 'claude', a = claude ? { ok: true as const, url: CLAUDE_URL } : addressOf(args[0] ?? ''), name = opt('model'), key = process.env.ARTLUX_TRIAL_KEY, room = Number(opt('room')), minutes = Number(opt('minutes') ?? 10);
  if (!a.ok) throw new Error(a.reason); if (!name) throw new Error('Say which model: --model <name>');
  const model: Model = { kind: claude ? 'claude' : 'openai', url: a.url, model: name, ...(key && { key }), ...(room > 1000 && { room }) }, simulate = apart(new URL('../../../../packages/ix-mcp/src/worker.ts', import.meta.url)), check = createCheck(simulate);
  return { name: `ix-chat, ${name}`, open(start) {
    const trial = createTrial(); let project = start.project, waits: Proposal[] = [], file = start.show?.file, n = 0, rev = 0, asked = 0; const files = Object.keys(start.files), accepted = new Set<string>();
    // As in the app: the piece is the one that is accepted, and the proposal that waits grows. The tools put it together with the piece.
    const host: Host = { project: () => project, adds: () => true, tryCode: trial.tryCode, see: trial.see, decided: id => (accepted.has(id) ? 'accepted' : 'waiting'), undo: () => ({ ok: false, reason: 'the person does it' }), assets: () => ({ files, more: false }), has: f => files.includes(f),
      async propose(edits, _why, on) { const r = applyEdits(on, edits, libraryPins); if (!r.ok) return r; const missing: string[] = []; checkProject(r.project, libraryPins, f => { if (!files.includes(f)) missing.push(f); return true; }); const bad = await check(on, r.project, missing); if (bad !== null) return { ok: false, reason: `the app has tried it: ${bad}` }; const id = `p${++n}`; waits = [...waits.filter(p => 'file' in p), { id, is: r.project }]; return { ok: true, id }; },
      ...(start.show && file && { show: { read: () => ({ now: { ...createPlayer({ file: file!, at: Date.now() }).now(), rev }, file: file!, projects: start.show!.projects, more: false }), propose: (p: { file: ShowFile }) => { waits.push({ file: p.file }); return { ok: true as const, id: `s${++n}` }; } } }) } as Host;
    const tools = createTools(host, { simulate }), talk = createTalk({ model, system: SYSTEM, tools: async () => tools, limits: { ms: minutes * 60_000 }, ask: (...q) => { asked++; return alone(...q); } });
    return {
      async say(wish, signal): Promise<Answer> { let words = ''; waits = []; asked = 0; const from = talk.turns.length, e = await talk.say(wish, { signal, onText: t => { words += t; }, onDrop: () => { words = ''; } }), turns = talk.turns.slice(from); return { words, proposals: waits, end: e.end === 'failed' ? `failed: ${e.why}` : e.end === 'limit' ? `limit: ${e.what}` : e.end, notes: [{ asked }, ...turns.flatMap((t): object[] => (t.who === 'model' ? t.calls.map(c => ({ call: c.name, args: c.args })) : t.who === 'tools' ? t.results.filter(r => r.isError).map(r => ({ refused: r.text.slice(0, 1500) })) : []))] }; },
      async accept(p) { const x = p as Proposal; if ('file' in x) { file = x.file; rev++; } else { project = x.is; accepted.add(x.id); } }, look: () => ({ project, ...(file && { show: file }) }), close: () => trial.stop() };
  } };
};
