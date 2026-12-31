// Are the judges good? Every right solution must have every point, and every wrong one must miss exactly the points that are named for it.
//   node tests/interactive/chat-goal/prove.ts [task or group …] [--set easy | short | maths | wave1 | wave1b] [--held-back] [--parts 4] [--pictures <folder>]
import { fork } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildPages, openEye } from './kit/eye.ts';
import type { Eye } from './kit/eye.ts';
import { scoreOf } from './kit/score.ts';
import type { Made, Proof, Task } from './kit/types.ts';
import { proofsOf, setOf } from './tasks/sets.ts';

export interface Case { task: string; name: string; right: boolean; expected: string[]; missing: string[]; ok: boolean; score: number; seconds: number; seen: Record<string, string>; problems: string[] }
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; }, words = args.filter((a, i) => !a.startsWith('--') && !['--parts', '--pictures', '--set'].includes(args[i - 1] ?? '')).map(w => w.toLowerCase());
const picked = async (): Promise<{ tasks: Task[]; proofs: Record<string, () => Proof> }> => { const { TASKS, PROOFS } = await proofsOf(setOf(args)); return { tasks: TASKS.filter(t => !words.length || words.some(w => t.group.toLowerCase() === w || t.id.startsWith(w))), proofs: PROOFS }; };
const casesOf = (t: Task, p: Proof): { name: string; right: boolean; made: Made; expected: string[] }[] => [...Object.entries(p.right).map(([name, made]) => ({ name, right: true, made, expected: Object.entries(t.points).filter(([, x]) => x.gap && !made.show).map(([k]) => k) })), ...p.wrong.map(w => ({ name: w.why, right: false, made: w.made, expected: w.misses === 'all' ? [...Object.keys(t.points), 'sound'] : w.misses }))];

if (process.env.CHAT_GOAL_PART) {
  let eye: Eye | null = null; const { tasks, proofs } = await picked(), shots = opt('pictures');
  process.on('message', async (m: { task: string; n: number } | 'end') => {
    if (m === 'end') { await eye?.close(); process.exit(0); }
    const t = tasks.find(t => t.id === m.task)!, c = casesOf(t, proofs[t.id]!())[m.n]!;
    const s = await scoreOf(t, c.made, { eye: async () => (eye ??= await openEye(process.env.CHAT_GOAL_PART!)), ...(shots && { shot: (name, png) => { const d = path.join(shots, `${t.id} ${c.right ? 'right' : 'wrong'} ${c.name.replace(/[^\w ]+/g, '').slice(0, 50)}`); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, `${name}.png`), png); } }) });
    const missing = Object.entries(s.points).filter(([, p]) => !p.right).map(([k]) => k).sort(), expected = [...c.expected].sort();
    process.send!({ task: t.id, name: c.name, right: c.right, expected, missing, ok: missing.join() === expected.join(), score: s.score, seconds: s.seconds, seen: Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, p.seen])), problems: s.problems } satisfies Case);
  });
  process.send!('ready');
} else {
  const { tasks, proofs } = await picked(), todo = tasks.flatMap(t => casesOf(t, proofs[t.id]?.() ?? { right: {}, wrong: [] }).map((_, n) => ({ task: t.id, n }))), given = process.env.CHAT_GOAL_PAGES, pages = given ?? await buildPages(), all: Case[] = []; for (const t of tasks) if (!proofs[t.id]) console.log(`NO PROOF  ${t.id}`);
  const from = performance.now(), n = Math.min(todo.length, Number(opt('parts') ?? 4));
  await Promise.all(Array.from({ length: n }, () => new Promise<void>((done, fail) => { const p = fork(import.meta.filename, args, { env: { ...process.env, CHAT_GOAL_PART: pages, NODE_NO_WARNINGS: '1' } }), next = () => { const x = todo.shift(); p.send(x ?? 'end'); };
    p.on('message', (m: 'ready' | Case) => { if (m !== 'ready') { all.push(m); console.log(`${m.ok ? 'ok ' : 'BAD'} ${m.right ? 'right' : 'wrong'} ${m.task}  ${m.name}  ${Math.round(m.score * 100)} %  ${m.seconds} s`); if (!m.ok) { console.log(`      expected to miss: ${m.expected.join(', ') || '-'}\n      missed:           ${m.missing.join(', ') || '-'}`); for (const k of new Set([...m.missing, ...m.expected])) if (m.missing.includes(k) !== m.expected.includes(k)) console.log(`      ${k}: ${m.seen[k]}`); } } next(); }); p.on('exit', c => (c ? fail(new Error(`a part ended with ${c}`)) : done())); })));
  if (!given) rmSync(pages, { recursive: true, force: true });
  const good = all.filter(c => c.right), bad = all.filter(c => !c.right), say = (l: Case[]) => `${l.filter(c => c.ok).length} of ${l.length}`;
  console.log(`\n${tasks.length} tasks. Right solutions with every point: ${say(good)}. Wrong ones that fail for the right reason: ${say(bad)}. ${Math.round((performance.now() - from) / 1000)} s.`); process.exitCode = all.every(c => c.ok) && tasks.every(t => proofs[t.id]) ? 0 : 1;
}
