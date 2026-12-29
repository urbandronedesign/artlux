// The results of one or several runs as a table; two runs side by side.
//   node tests/interactive/chat-goal/table.ts <run.json> [more.json …]          all together, one table for each model
//   node tests/interactive/chat-goal/table.ts --again <run.json> …          the judges of today look at the pieces of then, nobody is asked; a new file beside each (it needs a Chrome)
//   node tests/interactive/chat-goal/table.ts --compare <before.json> <after.json>      ends with 1 when the second is worse than chance explains
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Score } from './kit/score.ts';
import type { Cost, Made } from './kit/types.ts';

export interface Turn { say: string; words: string; end: string; seconds: number; proposals: number; cost?: Cost; notes?: unknown }
export interface Result { id: string; title: string; group: string; level: string; language?: string; scores: number[]; right: number | null; seconds: number; points: Score['points']; problems: string[]; turns: Turn[]; /** How many turns were its own wishes: the others are complaints. */ wishes?: number; failed?: string; /** It says nothing about the model: nobody was asked, or the server or this kit has failed. */ away?: true; made?: Made }
export interface Run { at: string; agent: string; code?: string; set: string; rounds: number; minutes: number; times?: number; results: Result[] }

export const skipped = (r: Result): boolean => r.away === true || (/^the machine was busy/.test(r.failed ?? '') && !r.turns.length);
const own = (r: Result): Turn[] => (r.wishes ? r.turns.slice(0, r.wishes) : r.turns);
/** Where the true share lies, 95 of 100 times (Wilson). 8 of 8 is not "always". */
export const range = (n: number, of: number): [number, number] => { if (!of) return [0, 1]; const z = 1.96, p = n / of, d = 1 + z * z / of, m = p + z * z / (2 * of), w = z * Math.sqrt(p * (1 - p) / of + z * z / (4 * of * of)); return [Math.max(0, (m - w) / d), Math.min(1, (m + w) / d)]; };
/** By how much `b` is better than `a`, and between what, 95 of 100 times (Newcombe). */
export const change = (a: [number, number], b: [number, number]): [number, number, number] => { const p = a[0] / a[1], q = b[0] / b[1], [al, ah] = range(...a), [bl, bh] = range(...b), d = q - p; return [d, d - Math.hypot(q - bl, ah - p), d + Math.hypot(bh - q, p - al)]; };
const mid = (l: number[]) => { if (!l.length) return NaN; const s = [...l].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2; }, sum = (l: number[]) => l.reduce((a, b) => a + b, 0), pct = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 100)} %` : '-'), num = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '-'), kilo = (v: number) => (Number.isFinite(v) ? (v < 10_000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v / 1000)}k`) : '-');
const costs = (r: Result): Cost | null => { const l = own(r).flatMap(t => (t.cost ? [t.cost] : [])), k = ['questions', 'calls', 'refused', 'in', 'fresh', 'out', 'model', 'tools'] as const; return l.length ? Object.fromEntries(k.map(k => [k, l.reduce((a, c) => a + (c[k] ?? NaN), 0)])) as unknown as Cost : null; };
const first = (l: Result[]): [number, number] => [l.filter(r => r.right === 0).length, l.length];
const lines = (head: string[], rows: string[][]) => { const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => r[i]!.length))); return [head, ...rows].map(r => r.map((c, i) => (i ? c.padStart(w[i]!) : c.padEnd(w[i]!))).join('  ')).join('\n'); };
/** `right`: every point after the last wish, without a complaint. The middle ones (medians) are for one task. */
export const tableOf = (run: Pick<Run, 'agent' | 'set' | 'rounds' | 'code'>, results: Result[]): string => {
  const ok = results.filter(r => !skipped(r)), away = results.length - ok.length, more = ok.some(r => r.right !== null && r.right > 0) || run.rounds > 0;
  const row = (what: string, l: Result[]) => { const [n, of] = first(l), [lo, hi] = range(n, of), c = l.flatMap(r => costs(r) ?? []), told = c.filter(x => Number.isFinite(x.in)), m = (k: keyof Cost) => mid(c.map(x => x[k]!).filter(Number.isFinite)); return [what, `${n} of ${of}`, `${pct(lo)} to ${pct(hi)}`, ...(more ? [String(l.filter(r => r.right !== null).length)] : []), pct(sum(l.map(r => r.scores[0]!)) / of), num(m('questions')), pct(sum(c.map(x => x.refused)) / sum(c.map(x => x.calls))), kilo(m('in')), pct(1 - sum(told.map(x => x.fresh!)) / sum(told.map(x => x.in!))), kilo(m('out')), num(m('model')), num(m('tools')), String(l.filter(r => (r.failed && !(r.wishes && r.turns.length > r.wishes)) || own(r).some(t => /^(limit|failed)/.test(t.end))).length)]; };
  const by = (k: (r: Result) => string) => [...new Set(ok.map(k))].sort().map(v => [v, ok.filter(r => k(r) === v)] as const), lang = by(r => r.language ?? 'en'), group = by(r => r.group), task = by(r => r.id);
  const rows = [...(group.length > 1 ? group.map(([g, l]) => row(`group ${g}`, l)) : []), ...(lang.length > 1 ? lang.map(([g, l]) => row(g === 'fr' ? 'French' : 'English', l)) : []), row('all', ok)];
  const missed = new Map<string, number>(); for (const r of ok) for (const [k, p] of Object.entries(r.points)) if (!p.right) missed.set(`${r.id} ${k}`, (missed.get(`${r.id} ${k}`) ?? 0) + 1);
  return `${run.agent}, set: ${run.set}${run.code ? `, code ${run.code}` : ''}\n${lines(['', 'right', '95 % range', ...(more ? ['+ rounds'] : []), 'points', 'questions', 'refused', 'read', 'kept', 'written', 's model', 's tools', 'cut off'], rows)}${ok.length > task.length ? `\n\n${lines(['task', 'right', 'points', 's'], task.map(([id, l]) => [id, first(l).join(' of '), pct(sum(l.map(r => r.scores[0]!)) / l.length), num(mid(l.map(r => r.seconds)))]))}` : ''}${missed.size ? `\n\nmissing at the end: ${[...missed].sort((a, b) => b[1] - a[1]).map(([k, n]) => (n > 1 ? `${k} (${n})` : k)).join(', ')}` : ''}${away ? `\n\n${away} left out: ${[...new Set(results.filter(skipped).map(r => r.failed ?? 'the server has failed'))].join('; ').slice(0, 300)}.` : ''}`;
};
/** The gate: only tasks that both have. `worse` when even the best end of the range is below nothing. */
export const compare = (a: Run, b: Run): { text: string; worse: boolean } => {
  const both = new Set(a.results.filter(r => !skipped(r)).map(r => r.id).filter(id => b.results.some(r => r.id === id && !skipped(r)))), ok = (r: Run, id: string) => r.results.filter(x => x.id === id && !skipped(x));
  // The same number of answers for each task on both sides: otherwise a hard one that was tried less often looks like a gain.
  const n = new Map([...both].map(id => [id, Math.min(ok(a, id).length, ok(b, id).length)])), of = (r: Run) => [...both].flatMap(id => ok(r, id).slice(0, n.get(id))), x = first(of(a)), y = first(of(b)); if (!both.size) return { text: 'The two runs have no task in common.', worse: true };
  const [d, lo, hi] = change(x, y), sign = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`, moved = [...both].sort().flatMap(id => { const p = first(of(a).filter(r => r.id === id)), q = first(of(b).filter(r => r.id === id)); return p[0] / p[1] === q[0] / q[1] ? [] : [`  ${id.padEnd(16)} ${p.join(' of ')} > ${q.join(' of ')}`]; });
  return { text: `${x.join(' of ')} > ${y.join(' of ')}: ${sign(d)} points of 100, between ${sign(lo)} and ${sign(hi)}. ${lo > 0 ? 'Better.' : hi < 0 ? 'Worse.' : 'No difference that chance does not explain.'}${moved.length ? `\n${moved.join('\n')}` : ''}`, worse: hi < 0 };
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), read = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Run, files = args.filter(a => !a.startsWith('--')).map(read);
  if (args.includes('--compare') && files.length === 2) { const c = compare(files[0]!, files[1]!); console.log(c.text); process.exitCode = c.worse ? 1 : 0; }
  else if (args.includes('--again')) {
    const { buildPages, openEye } = await import('./kit/eye.ts'), { scoreOf } = await import('./kit/score.ts'), { tasksOf } = await import('./tasks/sets.ts'), pages = await buildPages(), eye = await openEye(pages);
    for (const [i, f] of files.entries()) { const list = await tasksOf(f.set), results: Result[] = []; for (const r of f.results) { const t = list.find(t => t.id === r.id); if (!t || !r.made || skipped(r)) { results.push(r); continue; } const s = await scoreOf(t, r.made, { eye: async () => eye }), score = Math.round(s.score * 1000) / 1000; if (score !== r.scores.at(-1)) console.log(`${r.id}: ${r.scores.at(-1)} > ${score}`); results.push({ ...r, scores: [...r.scores.slice(0, -1), score], right: s.right ? r.right ?? r.scores.length - 1 : r.right === r.scores.length - 1 ? null : r.right, points: s.points, problems: s.problems }); }
      const run = { ...f, results }; writeFileSync(args.filter(a => !a.startsWith('--'))[i]!.replace(/(-again)?\.json$/, '-again.json'), JSON.stringify(run, null, 1)); console.log(`${tableOf(run, results)}\n`); }
    await eye.close(); rmSync(pages, { recursive: true, force: true });
  } else if (!files.length) { console.log('table.ts <run.json …>, or --compare <before.json> <after.json>'); process.exitCode = 2; }
  else for (const k of new Set(files.map(f => `${f.agent}|${f.set}`))) { const l = files.filter(f => `${f.agent}|${f.set}` === k); console.log(`${tableOf(l[0]!, l.flatMap(f => f.results))}\n`); }
}
