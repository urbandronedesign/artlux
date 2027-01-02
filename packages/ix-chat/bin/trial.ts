// Trial U2: twenty wishes of a beginner against a real model. How many are right at once, and how many after one or two "no, not like this"?
//   node packages/ix-chat/bin/trial.ts 127.0.0.1:11434 [--model gemma4:latest] [--room 32000] [--only 1,4] [--talk]
//       [--minutes 20]: no longer than that in all. Ctrl+C ends it too. A model that Ollama loaded for the trial is taken out of the graphics card at the end, in both cases.
//       [--save file.json]: every answer and every edit, to be read by a person afterwards. [--fresh]: five other wishes, for the end.
// It asks one thing at a time, and ends by itself when the server is too busy, has a fault, or lets one wait: other people may be using it.
//   node packages/ix-chat/bin/trial.ts claude [--model claude-opus-5-6]
// A key is only read from ARTLUX_TRIAL_KEY, never from the line: a line stays in the history of the terminal. Nothing is written, and no app runs.
import { writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { pathToFileURL } from 'node:url';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { apart, createTools, rehearseApart } from '@artlux/ix-mcp';
import type { Host } from '@artlux/ix-mcp';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { addressOf, CLAUDE_MODELS, CLAUDE_URL, createCheck, createTalk, listModels, SYSTEM, Trouble, wordsOf } from '../src/index.ts';
import type { Check, Limits, Model } from '../src/index.ts';
import { firstPiece, FRESH, WISHES } from './wishes.ts';
import type { Wish } from './wishes.ts';

export interface Result { /** 1 to 3; 0: never right. */ at: number; seconds: number; why: string; /** Seconds until the first piece of words, and until the first proposal that fitted. */ first?: number; proposal?: number; log?: Said[] }
/** One message of the person: what came back, for the eye of a person. */
export interface Said { say: string; words: string; end: string; tools: string[]; refused: string[]; edits: unknown }
const worker = new URL('../../ix-mcp/src/worker.ts', import.meta.url), simulate = apart(worker), rehearse = rehearseApart(worker), check = createCheck(simulate);

/** One wish in a chat of its own, with the same tools, checks and limits as in the app. */
export async function tryWish(model: Model, wish: Wish, o: { limits?: Partial<Limits>; onText?: (t: string) => void; onTool?: (name: string) => void; signal?: AbortSignal; /** What is asked of a proposal. Absent: what the app asks, with its limit of time. */ check?: Check } = {}): Promise<Result> {
  const was = await firstPiece(), start = performance.now();
  let made: Project | null = null, words = '', n = 0, first: number | undefined, proposal: number | undefined, edited: unknown = null, refused: string[] = [];
  const log: Said[] = [], since = () => Math.round((performance.now() - start) / 100) / 10;
  const host: Host = { project: () => was, adds: () => true, decided: () => 'waiting', undo: () => ({ ok: false, reason: 'the person does it' }),
    async propose(edits, _why, on) {
      const r = applyEdits(on, edits, libraryPins); if (!r.ok) return r;
      const files = new Set<string>(); checkProject(was, libraryPins, f => { files.add(f); return true; });
      const missing: string[] = []; checkProject(r.project, libraryPins, f => { if (!files.has(f)) missing.push(f); return true; });
      const bad = await (o.check ?? check)(on, r.project, missing); if (bad !== null) return { ok: false, reason: `the app has tried it: ${bad}` };
      made = r.project; edited = edits; proposal ??= since(); return { ok: true, id: `p${++n}` };
    } } as Host;
  const tools = createTools(host, { simulate, rehearse }), talk = createTalk({ model, system: SYSTEM, tools: async () => tools, ...(o.limits && { limits: o.limits }) }), done = (at: number, why: string): Result => ({ at, seconds: Math.round((performance.now() - start) / 1000), why, ...(first !== undefined && { first }), ...(proposal !== undefined && { proposal }), log });
  let why = '';
  for (let at = 1; at <= 3; at++) {
    words = ''; edited = null; refused = [];
    const from = talk.turns.length, say = at === 1 ? wish.say : `No, not like this. ${wish.again ?? wish.say}`;
    const end = await talk.say(say, { onText: t => { first ??= since(); words += t; o.onText?.(t); }, ...(o.onTool && { onTool: o.onTool }), ...(o.signal && { signal: o.signal }) });
    const turns = talk.turns.slice(from);
    for (const t of turns) if (t.who === 'tools') refused.push(...t.results.filter(r => r.isError).map(r => r.text.slice(0, 600)));
    log.push({ say, words, end: end.end === 'failed' ? `failed: ${end.why}` : end.end === 'limit' ? `limit: ${end.what}` : end.end, tools: turns.flatMap(t => (t.who === 'model' ? t.calls.map(c => `${c.name} ${JSON.stringify(c.broken ?? c.args).slice(0, 400)}`) : [])), refused, edits: edited });
    if (end.end === 'stopped') return done(0, 'the trial was stopped');
    if (wish.right(was, made, words)) return done(at, '');
    why = end.end === 'failed' ? `it gave up: ${end.why}` : end.end === 'limit' ? `it did not come to an end (${end.what})` : made ? 'another change than the one asked for' : 'no proposal';
  }
  return done(0, why);
}

/** Ollama keeps a model on the graphics card for minutes after the last question. What is given back: a way to take it off, or nothing if it was there before the trial, or this is no Ollama. */
export async function unloader(url: string, model: string): Promise<(() => Promise<boolean>) | null> {
  const root = new URL(url).origin, wait = () => AbortSignal.timeout(5000), loaded = async (): Promise<string[] | null> => { try { const r = await fetch(`${root}/api/ps`, { signal: wait(), redirect: 'error' }); return r.ok ? ((await r.json()) as { models: { name: string }[] }).models.map(m => m.name) : null; } catch { return null; } };
  const before = await loaded();
  if (!before || before.includes(model)) return null;
  return async () => {
    await fetch(`${root}/api/generate`, { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(20_000), redirect: 'error' }).then(r => r.text()).catch(() => {});
    for (let i = 0; i < 20; i++) { if (!(await loaded())?.includes(model)) return true; await new Promise(ok => setTimeout(ok, 500)); }
    return false;
  };
}
/** Counts what the server says it used, and sees when it is not well. The app itself does not ask for this. */
function meter() {
  const real = globalThis.fetch, m = { asked: 0, in: 0, out: 0, kept: 0, /** The longest time until the head of an answer. */ wait: 0, bad: 0 };
  globalThis.fetch = async (url, init) => {
    if (init?.method !== 'POST' || typeof init.body !== 'string' || !String(url).endsWith('/chat/completions')) return real(url, init);
    // The piece is a neutral one, so nothing of this PC can be in it. If a tool ever says a path, nothing is sent.
    const low = init.body.toLowerCase().replaceAll('\\\\', '/').replaceAll('\\', '/'); for (const s of [userInfo().username, hostname(), process.cwd().replaceAll('\\', '/')]) if (s.length > 2 && low.includes(s.toLowerCase())) throw new Error('Something of this PC stood in the question, so it was not sent.');
    const from = performance.now(), r = await real(url, { ...init, body: JSON.stringify({ ...JSON.parse(init.body) as object, stream_options: { include_usage: true } }) });
    m.asked++; m.wait = Math.max(m.wait, performance.now() - from); if (r.status === 429 || r.status >= 500) m.bad = r.status;
    void r.clone().text().then(t => { const u = [...t.matchAll(/^data: ?(\{.*"usage".*)$/gm)].map(x => { try { return (JSON.parse(x[1]!) as { usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } }).usage; } catch { return null; } }).findLast(x => x); if (u) { m.in += u.prompt_tokens ?? 0; m.out += u.completion_tokens ?? 0; m.kept += u.prompt_tokens_details?.cached_tokens ?? 0; } }).catch(() => {});
    return r;
  };
  return m;
}
/** Less than the app allows: a wish that needs more is no help to a beginner, and others wait for the same machine. */
const SHORT: Partial<Limits> = { ms: 120_000, letters: 90_000 }, SLOW = 60_000;
async function main(args: string[]): Promise<void> {
  const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1]; }, where = args[0];
  if (!where || where.startsWith('--')) { console.log('Say where the model is: node packages/ix-chat/bin/trial.ts 127.0.0.1:11434, or: … claude'); process.exitCode = 2; return; }
  const key = process.env.ARTLUX_TRIAL_KEY, claude = where === 'claude', a = claude ? { ok: true as const, url: CLAUDE_URL } : addressOf(where);
  if (!a.ok) { console.log(a.reason); process.exitCode = 2; return; }
  const room = Number(opt('room')), kind = claude ? 'claude' as const : 'openai' as const, base = { kind, url: a.url, ...(key && { key }), ...(room > 1000 && { room }) };
  try {
    const list = await listModels(base), model: Model = { ...base, model: opt('model') ?? (claude ? CLAUDE_MODELS[0].id : list[0] ?? '') }, only = opt('only')?.split(',').map(Number);
    console.log(`${model.model} at ${a.url}, ${new Date().toISOString()}${list.length > 1 ? `\n(also there: ${list.filter(m => m !== model.model).slice(0, 10).join(', ')})` : ''}\n`);
    const count = meter(), wishes = args.includes('--fresh') ? FRESH : WISHES, saved: object[] = [], file = opt('save');
    const results: Result[] = [], stop = new AbortController(), minutes = Number(opt('minutes') ?? 20), clock = setTimeout(() => stop.abort(), (minutes > 0 ? minutes : 20) * 60_000), unload = claude ? null : await unloader(a.url, model.model);
    for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK'] as const) process.on(s, () => stop.abort());
    try {
    for (const [i, w] of wishes.entries()) {
      if (stop.signal.aborted) break;
      if (only && !only.includes(i + 1)) continue;
      const before = { ...count }, r = await tryWish(model, w, { limits: SHORT, signal: stop.signal, ...(args.includes('--talk') && { onText: (t: string) => { process.stdout.write(t); } }) }).catch((e: unknown): Result => { if (e instanceof Trouble && ['offline', 'key', 'no-model', 'no-tools', 'money', 'busy', 'server'].includes(e.code)) throw e; return { at: 0, seconds: 0, why: e instanceof Trouble ? wordsOf(e, model.model) : String(e) }; });
      if (stop.signal.aborted) break;
      results.push(r); console.log(`${String(i + 1).padStart(2)}  ${r.at ? `right at ${r.at}` : 'NOT RIGHT '}  ${String(r.seconds).padStart(4)} s  ${w.say}  [words ${r.first ?? '-'} s, proposal ${r.proposal ?? '-'} s, ${count.asked - before.asked} questions, tokens ${count.in - before.in} in (${count.kept - before.kept} kept), ${count.out - before.out} out]${r.why ? `\n      ${r.why}` : ''}`);
      saved.push({ n: i + 1, wish: w.say, ...r, tokensIn: count.in - before.in, tokensOut: count.out - before.out }); if (file) writeFileSync(file, JSON.stringify(saved, null, 1));
      if (count.bad || count.wait > SLOW) { console.log(count.bad ? `\nThe server says ${count.bad}: the trial ends here.` : '\nThe server lets one wait for a minute: the trial ends here.'); break; }
    }
    } finally { clearTimeout(clock); if (unload) console.log(await unload() ? '\nThe model is off the graphics card again.' : '\nThe model may still be on the graphics card: ollama stop ' + model.model); }
    if (stop.signal.aborted) console.log('\nStopped before the end.');
    const n = results.length, by = (k: number) => results.filter(r => r.at > 0 && r.at <= k).length;
    console.log(`\nRight at the first attempt: ${by(1)} of ${n}. At the third: ${by(3)} of ${n}. ${Math.round(results.reduce((s, r) => s + r.seconds, 0) / Math.max(1, n))} s each.`);
  } catch (e) { console.log(e instanceof Trouble ? `${wordsOf(e, where)}${e.detail ? ` (${e.detail})` : ''}` : e); process.exitCode = 1; }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
