// Can the chat build a complete experience? Each task is one chat of a beginner: a wish, the next wishes, and then what is still missing, in their words.
//   node tests/interactive/chat-goal/run.ts --agent <module> [task or group …] [--held-back] [--rounds 2] [--parts 2] [--minutes 20] [--out <folder>] [--pictures] [-- what the module wants]
//   without a network: --agent tests/interactive/chat-goal/agents/false.ts -- right | nothing | half | late
//   --list: only the tasks. --rounds: how often the person says what is missing. --minutes: for one task, with everything.
import { fork } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPages, openEye } from './kit/eye.ts';
import type { Eye } from './kit/eye.ts';
import { SOUND, scoreOf } from './kit/score.ts';
import type { Score } from './kit/score.ts';
import type { CreateAgent, Made, Task } from './kit/types.ts';

interface Turn { say: string; words: string; end: string; seconds: number; proposals: number; notes?: unknown }
interface Result { id: string; title: string; group: string; level: string; /** After the last wish, then after each round of what is missing. */ scores: number[]; right: number | null; seconds: number; points: Score['points']; problems: string[]; turns: Turn[]; failed?: string; made?: Made }
const all = process.argv.slice(2), split = all.indexOf('--'), args = split < 0 ? all : all.slice(0, split), rest = split < 0 ? [] : all.slice(split + 1), VALUES = ['agent', 'rounds', 'parts', 'minutes', 'out'];
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; }, words = args.filter((a, i) => !a.startsWith('--') && !VALUES.some(v => args[i - 1] === `--${v}`)).map(w => w.toLowerCase());
const number = (n: string, or: number, least: number) => { const v = Number(opt(n) ?? or); return Number.isFinite(v) && v >= least ? v : or; }, rounds = Math.floor(number('rounds', 2, 0)), minutes = number('minutes', 20, 0.01);
const tasks = async (): Promise<Task[]> => (args.includes('--held-back') ? (await import('./tasks/held-back.ts')).HELD_BACK : (await import('./tasks/all.ts')).TASKS).filter(t => !words.length || words.some(w => t.group.toLowerCase() === w || t.id.startsWith(w)));
/** As a beginner would write it: three things at the most, in words of the room. */
export const complaint = (t: Task, s: Score): string => { const l = Object.entries(s.points).filter(([, p]) => !p.right).map(([k]) => (k === 'sound' ? SOUND : t.points[k]!)).slice(0, 3).map(p => p.say); return `${t.language === 'fr' ? 'Ce n’est pas encore bon.' : 'It is not right yet.'} ${l.join(' ')}`; };

async function tryTask(t: Task, create: CreateAgent, eye: () => Promise<Eye>, pictures: string | null): Promise<Result> {
  const from = performance.now(), agent = await create(rest), start = { project: t.start(), files: { ...t.files }, ...(t.show && { show: structuredClone(t.show) }) }, clock = AbortSignal.timeout(minutes * 60_000), turns: Turn[] = [], scores: Score[] = [];
  let failed: string | undefined, made: Made = { project: start.project }; const session = await agent.open(start, { task: t.id });
  /** A chat that does not hear the signal must not hold the whole run. */
  const late = new Promise<never>((_, no) => { clock.addEventListener('abort', () => no(new Error(`more than ${minutes} minutes`)), { once: true }); }); late.catch(() => {});
  const say = async (text: string) => { const a = performance.now(), r = await Promise.race([session.say(text, clock), late]); for (const p of r.proposals) await Promise.race([session.accept(p), late]); turns.push({ say: text, words: r.words, end: r.end, seconds: Math.round((performance.now() - a) / 100) / 10, proposals: r.proposals.length, ...(r.notes !== undefined && { notes: r.notes }) }); made = { ...await session.look(), words: r.words }; };
  const judge = async () => { const n = scores.length; scores.push(await scoreOf(t, made, { eye, ...(pictures && { shot: (name, png) => { const d = path.join(pictures, `${t.id} ${n}`); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, `${name}.png`), png); } }) })); return scores.at(-1)!; };
  try { for (const w of t.talk) await say(w); for (let i = 0, s = await judge(); !s.right && i < rounds; i++) { await say(complaint(t, s)); s = await judge(); } }
  catch (e) { failed = e instanceof Error ? e.message : String(e); if (!scores.length) await judge(); }
  finally { await Promise.resolve(session.close?.()).catch(() => {}); }
  const last = scores.at(-1)!, right = scores.findIndex(s => s.right);
  return { id: t.id, title: t.title, group: t.group, level: t.level, scores: scores.map(s => Math.round(s.score * 1000) / 1000), right: right < 0 ? null : right, seconds: Math.round((performance.now() - from) / 1000), points: last.points, problems: last.problems, turns, ...(failed && { failed }), made };
}

if (process.env.CHAT_GOAL_RUN) {
  let eye: Eye | null = null; const list = await tasks(), { createAgent } = await import(pathToFileURL(path.resolve(opt('agent')!)).href) as { createAgent: CreateAgent }, { pages, pictures } = JSON.parse(process.env.CHAT_GOAL_RUN) as { pages: string; pictures: string | null };
  process.on('message', async (id: string) => {
    if (id === 'end') { await eye?.close(); process.exit(0); }
    const t = list.find(t => t.id === id)!; process.send!(await tryTask(t, createAgent, async () => (eye ??= await openEye(pages)), pictures).catch((e: unknown): Result => ({ id: t.id, title: t.title, group: t.group, level: t.level, scores: [0], right: null, seconds: 0, points: {}, problems: [], turns: [], failed: e instanceof Error ? e.message : String(e) })));
  });
  process.send!('ready');
} else {
  const list = await tasks();
  if (args.includes('--list')) { for (const t of list) console.log(`${t.id.padEnd(16)} ${t.level.padEnd(7)} ${t.language}  ${t.title}  (${Object.keys(t.points).length} points)`); }
  else if (!opt('agent') || !list.length) { console.log(opt('agent') ? 'No task has this name. --list shows them.' : 'Say which chat is tried: --agent <module>. README.md says what it exports.'); process.exitCode = 2; }
  else {
    const name = (await (await import(pathToFileURL(path.resolve(opt('agent')!)).href) as { createAgent: CreateAgent }).createAgent(rest)).name, at = new Date(), stamp = at.toISOString().slice(0, 19).replace(/[:T]/g, '-'), out = path.resolve(opt('out') ?? path.join(import.meta.dirname, 'results')), file = path.join(out, `${stamp}${args.includes('--held-back') ? '-held-back' : ''}.json`); mkdirSync(out, { recursive: true });
    const given = process.env.CHAT_GOAL_PAGES, pages = given ?? await buildPages(), pictures = args.includes('--pictures') ? path.join(out, stamp) : null, results: Result[] = [], todo = list.map(t => t.id), n = Math.min(todo.length, Math.floor(number('parts', 2, 1)));
    const save = () => writeFileSync(file, JSON.stringify({ at: at.toISOString(), agent: name, set: args.includes('--held-back') ? 'held back' : 'open', rounds, minutes, results: list.flatMap(t => results.filter(r => r.id === t.id)) }, null, 1));
    const parts: ReturnType<typeof fork>[] = []; for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { save(); for (const p of parts) p.kill(); process.exit(130); });
    await Promise.all(Array.from({ length: n }, () => new Promise<void>(done => { const p = fork(import.meta.filename, all, { env: { ...process.env, CHAT_GOAL_RUN: JSON.stringify({ pages, pictures }), NODE_NO_WARNINGS: '1' } }); parts.push(p); let now: string | null = null; const next = () => { now = todo.shift() ?? null; p.send(now ?? 'end'); };
      p.on('message', (m: 'ready' | Result) => { if (m !== 'ready') { results.push(m); save(); now = null; console.log(`${m.right !== null ? 'RIGHT' : '     '} ${m.id.padEnd(16)} ${m.scores.map(s => `${Math.round(s * 100)} %`).join(' > ')}  ${m.seconds} s${m.failed ? `  stopped: ${m.failed}` : ''}${m.right === null ? `\n        missing: ${Object.entries(m.points).filter(([, p]) => !p.right).map(([k]) => k).join(', ')}` : ''}`); } next(); });
      p.on('exit', c => { if (c && now) { const t = list.find(t => t.id === now)!; results.push({ id: t.id, title: t.title, group: t.group, level: t.level, scores: [0], right: null, seconds: 0, points: {}, problems: [], turns: [], failed: `the process ended with ${c}` }); save(); } done(); }); })));
    if (!given) rmSync(pages, { recursive: true, force: true }); save();
    const mean = (l: number[]) => (l.length ? `${Math.round(l.reduce((a, b) => a + b, 0) / l.length * 100)} %` : '-'), row = (what: string, l: Result[]) => console.log(`${what.padEnd(10)} ${String(l.length).padStart(5)} ${String(l.filter(r => r.right === 0).length).padStart(10)} ${String(l.filter(r => r.right !== null).length).padStart(10)} ${mean(l.map(r => r.scores[0]!)).padStart(12)} ${mean(l.map(r => r.scores.at(-1)!)).padStart(10)}`);
    console.log(`\n${name}, ${args.includes('--held-back') ? 'held back' : 'open'} tasks\n${'group'.padEnd(10)} ${'tasks'.padStart(5)} ${'right'.padStart(10)} ${`+${rounds} rounds`.padStart(10)} ${'points'.padStart(12)} ${'at the end'.padStart(10)}`); for (const g of ['A', 'B', 'C', 'D']) { const l = results.filter(r => r.group === g); if (l.length) row(g, l); } row('all', results); console.log(`\n${file}`);
    process.exitCode = results.every(r => r.right !== null) ? 0 : 1;
  }
}
