// One task, one piece: which points are there, and how much that is.
import { libraryPins } from '@artlux/ix-contracts';
import type { Problem, Project } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { contentOf, hasIn } from './files.ts';
import { openRoom } from './room.ts';
import type { Shot } from './room.ts';
import type { Eye } from './eye.ts';
import type { Made, Point, Task } from './types.ts';

export interface PointResult { right: boolean; seen: string; weight: number; gap?: string }
export interface Score { /** 0 to 1, of all. */ score: number; /** 0 to 1, of what the chat has tools for today. */ possible: number; right: boolean; points: Record<string, PointResult>; problems: string[]; seconds: number }
/** In every task. It counts only when the piece does something that was asked: an empty project has no fault either. */
export const SOUND: Point = { say: 'The app shows errors, please repair them.' };
const words = (v: unknown): string => (typeof v === 'string' ? v : v === undefined ? '' : JSON.stringify(v, (_, x: unknown) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)) ?? '').slice(0, 600);
/** Only what makes the piece wrong. That a code has not been run is no fault. */
export const errorsOf = (p: Project, files: Record<string, number> = {}): string[] => { let all: Problem[]; try { all = checkProject(p, libraryPins, f => hasIn(files, f)); } catch (e) { return [`the project cannot be read: ${String(e)}`]; } return all.filter(x => x.level === 'error').map(x => x.text); };
/** `eye`: opened by who calls, one for many tasks. Without it a task that needs one has no picture, and says so. */
export async function scoreOf(task: Task, made: Made, o: { eye?: () => Promise<Eye>; shot?: Shot } = {}): Promise<Score> {
  const from = performance.now(), got = new Map<string, { right: boolean; seen: string }>(), faults = new Set<string>(), project = made.project;
  const files = Object.fromEntries(Object.entries(task.files ?? {}).filter(([, ms]) => ms > 0)); let failed = '', n = 0; const rooms: { look(): Promise<{ problems: string[] }> }[] = [];
  const errors = errorsOf(project, task.files);
  const keep = async () => { const r = rooms.at(-1); if (r) for (const p of (await r.look().catch(() => ({ problems: [] }))).problems) faults.add(p); };
  try {
    await task.judge({ made, project,
      is(name, right, seen) { if (!Object.hasOwn(task.points, name)) throw new Error(`${task.id} has no point "${name}"`); if (got.has(name)) throw new Error(`${task.id}: "${name}" was said twice`); got.set(name, { right: right === true, seen: words(seen) }); },
      async room({ eye = false, clock, texts } = {}) { await keep(); if (eye && !o.eye) throw new Error('no eye was given'); const r = await openRoom(project, { films: files, ...(task.files && contentOf({ files: task.files, texts: { ...task.texts, ...texts } })), ...(clock && { clock }) }, eye ? await o.eye!() : null, o.shot && ((name, png) => o.shot!(`${n}-${name}`, png))); n++; rooms.push(r); return r; } });
  } catch (e) { failed = e instanceof Error ? e.message : String(e); if (e instanceof Error && /has no point|was said twice|is not a function|undefined/.test(failed)) failed += `\n${e.stack}`; }
  await keep();
  const points: Record<string, PointResult> = {}, all = { ...task.points };
  const good = (name: string, seen = new Set<string>()): boolean => { if (seen.has(name)) return true; seen.add(name); return got.get(name)?.right === true && (all[name]?.needs ?? []).every(k => good(k, seen)); };
  for (const [name, p] of Object.entries(all)) { const g = got.get(name), right = good(name); points[name] = { right, weight: p.weight ?? 1, seen: g ? (g.right && !right ? `(there, but not ${p.needs!.filter(k => !good(k)).join(', ')}) ${g.seen}` : g.seen) : `not reached${failed ? `: ${failed}` : ''}`, ...(p.gap && { gap: p.gap }) }; }
  const problems = [...new Set([...errors, ...faults])], any = Object.values(points).some(p => p.right);
  points.sound = { right: any && !problems.length && !failed, weight: 1, seen: failed || problems.slice(0, 5).join(' | ') };
  const sum = (l: PointResult[]) => l.reduce((a, p) => a + p.weight, 0), part = (l: PointResult[]) => sum(l.filter(p => p.right)) / Math.max(1, sum(l)), list = Object.values(points);
  return { score: part(list), possible: part(list.filter(p => !p.gap)), right: list.every(p => p.right || p.gap), points, problems, seconds: Math.round((performance.now() - from) / 100) / 10 };
}
