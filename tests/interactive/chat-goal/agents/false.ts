// Chats that ask nobody: to try the runner itself.  -- right: gives the right piece at its last wish. nothing: only words. half: gives a wrong one, and never another. late: a wrong one first, the right one when the person complains. deaf: never answers.
import { TASKS } from '../tasks/all.ts';
import type { CreateAgent, Made, Proof } from '../kit/types.ts';

export const createAgent: CreateAgent = ([way = 'right']) => ({ name: `false (${way})`, async open(start, { task }) {
  const open = TASKS.some(t => t.id === task), { PROOFS, TASKS: list } = open ? await import('../tasks/all.proof.ts') : await import('../tasks/held-back.proof.ts'), t = list.find(t => t.id === task)!, all: Proof = PROOFS[task]!(), right = Object.values(all.right)[0]!, wrong = all.wrong.at(-1)!.made, most = t.talk.length;
  let made: Made = { project: start.project }, n = 0;
  return { async say(wish) { n++; if (way === 'deaf') await new Promise(() => {}); const last = /^(It is not right yet|Ce n’est pas encore bon)/.test(wish) || n >= most, give = way === 'nothing' || !last ? null : way === 'right' || way === 'late' && n > most ? right : wrong; return { words: `I heard ${wish.length} letters.`, proposals: give ? [give] : [], end: 'done' }; }, async accept(p) { made = p as Made; }, look: () => made };
} });
