// Chats that ask nobody: to try the runner itself.  -- right: gives the right piece at its last wish. nothing: only words. half: gives a wrong one, and never another. late: a wrong one first, the right one when the person complains. deaf: never answers.
import { proofsOf, SETS } from '../tasks/sets.ts';
import type { CreateAgent, Made, Proof } from '../kit/types.ts';

export const createAgent: CreateAgent = ([way = 'right']) => ({ name: `false (${way})`, async open(start, { task }) {
  let set = await proofsOf(SETS[0]); for (const s of [...SETS.slice(1), 'held back']) if (!set.TASKS.some(t => t.id === task)) set = await proofsOf(s); const { PROOFS, TASKS: list } = set, t = list.find(t => t.id === task)!, all: Proof = PROOFS[task]!(), right = Object.values(all.right)[0]!, wrong = all.wrong.at(-1)!.made, most = t.talk.length;
  let made: Made = { project: start.project }, n = 0;
  return { async say(wish) { n++; if (way === 'deaf') await new Promise(() => {}); const last = /^(It is not right yet|Ce n’est pas encore bon)/.test(wish) || n >= most, give = way === 'nothing' || !last ? null : way === 'right' || way === 'late' && n > most ? right : wrong; return { words: `I heard ${wish.length} letters.`, proposals: give ? [give] : [], end: 'done' }; }, async accept(p) { made = p as Made; }, look: () => made };
} });
