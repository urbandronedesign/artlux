// Which tasks: `--set easy`, `--set short`, `--set maths`, `--set wave1`, `--set wave1b`, nothing for the 20 open ones, `--held-back` for the others.
import type { Proof, Task } from '../kit/types.ts';
export const SETS = ['open', 'easy', 'short', 'maths', 'wave1', 'wave1b'] as const;
export const setOf = (args: string[]): string => { if (args.includes('--held-back')) return 'held back'; const i = args.indexOf('--set'), s = i < 0 ? 'open' : args[i + 1] ?? ''; if (!(SETS as readonly string[]).includes(s)) throw new Error(`There is no set "${s}": ${SETS.join(', ')}.`); return s; };
export const tasksOf = async (set: string): Promise<Task[]> => (set === 'held back' ? (await import('./held-back.ts')).HELD_BACK : set === 'easy' ? (await import('./easy.ts')).TASKS : set === 'short' ? (await import('./short.ts')).TASKS : set === 'maths' ? (await import('./maths.ts')).TASKS : set === 'wave1' ? (await import('./wave1.ts')).TASKS : set === 'wave1b' ? (await import('./wave1b.ts')).TASKS : (await import('./all.ts')).TASKS);
export const proofsOf = async (set: string): Promise<{ TASKS: Task[]; PROOFS: Record<string, () => Proof> }> => {
  if (set === 'held back') return import('./held-back.proof.ts'); if (set === 'easy') return import('./easy.proof.ts'); if (set === 'maths') return import('./maths.proof.ts'); if (set === 'wave1') return import('./wave1.proof.ts'); if (set === 'wave1b') return import('./wave1b.proof.ts');
  const open = await import('./all.proof.ts'); if (set === 'open') return open;
  return { TASKS: await tasksOf(set), PROOFS: { ...open.PROOFS, ...Object.fromEntries(Object.entries(open.PROOFS).map(([k, f]) => [`${k}-fr`, f])) } };
};
