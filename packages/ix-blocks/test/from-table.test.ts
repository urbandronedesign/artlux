// The Quiz from a table, played to its end by false fingers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryPins, readCsv } from '@artlux/ix-contracts';
import type { Project, Tables, Value } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { Player } from './player.ts';
import { alone } from './stage.ts';

const FILE = 'assets/questions.csv', bytes = (s: string) => new TextEncoder().encode(s), sheet = (s: string): Tables => ({ [FILE]: readCsv(bytes(s), FILE) }), OURS = readFileSync(new URL('../library/quiz-from-table/examples/questions.csv', import.meta.url), 'utf8');
const HEAD = 'Question,A,B,C,Right,Why\n', quiz = (values: Record<string, Value> = {}): Project => { const p = alone('quiz-from-table', { Table: FILE, ...values }); assert.deepEqual(checkProject(p, libraryPins).map(x => x.text), []); return p; };
const state = (r: Player) => r.of('logic', r.run('block:quiz-from-table')).State, score = (r: Player) => r.of('it').Score;
/** The question that is asked now, as one reads it on the wall. */
const asked = (r: Player): Record<string, Value | undefined> & { right: number; page: number; foot: number } => { const q = r.run('block:question-from-table', state(r) === 'Question' ? 'q0' : 'q1'), at = Object.values(r.now.out.visit.runs).find(x => x.part === 'block:page-of-question' && x.parent === q)!, row = Object.values(r.now.out.visit.runs).find(x => x.part === 'block:question-of-a-row' && x.parent === at.id)!; return { Question: r.of('table', row.id).Question, right: r.of('page', q).Right as number, answers: r.of('answers', row.id).Result, page: at.id, foot: Object.values(r.now.out.visit.runs).find(x => x.part === 'block:foot-of-question' && x.parent === at.id)!.id }; };
const answer = (r: Player, k: number) => { const { page } = asked(r), run = Object.values(r.now.out.visit.runs).find(x => x.part === 'block:four-answers' && x.parent === page)!.id; r.hands.push({ t: r.t, kind: 'gave', run, node: 'touch', values: { Which: k - 1 } }, { t: r.t, kind: 'press', run, node: 'touch', pin: 'Tapped' }); r.go(300); };
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said], [], what);

test('the whole table is played: each row once, in its order, and the score counts what was right', () => {
  const r = new Player(quiz({ 'By chance': false }), { tables: sheet(OURS) }).go(1500), had: string[] = [];
  for (let k = 0; k < 5; k++) {
    const q = asked(r); had.push(q.Question as string); assert.equal(r.of('words', q.foot).Text, `${k + 1} / 5`); assert.equal(state(r), k % 2 ? 'Next question' : 'Question');
    answer(r, k === 2 ? 1 : q.right); assert.equal(score(r), k < 2 ? k + 1 : k, `after question ${k + 1}`); r.go(6700);
  }
  assert.deepEqual(had, ['How many legs has a spider?', 'What do bees make?', 'Which one is a planet?', 'Is a whale a fish?', 'Which one is the largest?']);
  assert.equal(state(r), 'Result'); assert.equal(r.of('points', r.run('block:quiz-from-table')).Text, '4'); assert.equal(score(r), 4); r.go(9500); assert.equal(state(r), 'Question'); assert.equal(score(r), 0); quiet(r, 'five');
});
test('twenty questions by chance: each one once, another order in the next round', () => {
  const rows = Array.from({ length: 20 }, (_, k) => `Nr ${k},yes ${k},no ${k},,A,`).join('\n'), r = new Player(quiz({ Seconds: 0 }), { tables: sheet(HEAD + rows), step: 50 }).go(1500);
  const round = () => { const had: string[] = []; for (let k = 0; k < 20; k++) { const q = asked(r); had.push(q.Question as string); assert.equal(q.answers, 2); answer(r, 1); r.go(7000); } assert.equal(state(r), 'Result'); assert.equal(score(r), 20); return had; };
  const one = round(); assert.equal(new Set(one).size, 20); assert.notDeepEqual(one, Array.from({ length: 20 }, (_, k) => `Nr ${k}`)); r.go(10_500); const two = round(); assert.equal(new Set(two).size, 20); assert.notDeepEqual(two, one); quiet(r, 'twenty');
});
test('the time runs out: the right answer is shown and it goes on, and with nobody there it is over', () => {
  const r = new Player(quiz({ 'By chance': false, Seconds: 5, Wait: 20 }), { tables: sheet(OURS) }).go(3000), left = () => r.of('time', r.run('block:question-from-table', 'q0')).Left as number, was = left();
  assert.ok(was > 0.3 && was < 0.7, String(was)); r.go(2500); assert.equal(left(), 0); const known = () => r.of('first', r.run('block:question-from-table', 'q0')); assert.deepEqual([known().Known, known().Chosen], [1, 0]);
  answer(r, 2); assert.equal(score(r), 0, 'too late'); r.go(6000); assert.equal(state(r), 'Next question'); r.go(40_000); assert.equal(state(r), 'Question', 'a new round, and nobody has touched'); assert.equal(asked(r).Question, 'How many legs has a spider?'); quiet(r, 'time');
});
test('Right: the words win over the number, and what fits nothing is no answer', () => {
  const right = (row: string) => { const r = new Player(quiz({ 'By chance': false }), { tables: sheet(`${HEAD}Q,${row},\n`) }).go(1500); quiet(r, row); return asked(r).right; };
  for (const [row, k] of [['2,3,4,2', 1], ['2,3,4,4', 3], ['2,3,4,B', 2], ['5,6,7,2', 2], ['Six,Eight,Ten,Ten', 3], ['Six,Eight,Ten,Twelve', 0], ['Six,Eight,Ten,', 0]] as const) assert.equal(right(row), k, row);
});
test('Right may be a letter, a number or the words; English and French; as many as one wants', () => {
  for (const [cell, is] of [['A', 1], ['b', 2], ['3', 3], ['Un été', 2], ['nothing', 0]] as const) { const r = new Player(quiz(), { tables: sheet(`${HEAD}Quelle est la bonne réponse ?,Hiver,Un été,Pâques,${cell},Voilà pourquoi.`) }).go(1500); assert.equal(asked(r).right, is, cell); quiet(r, cell); }
  // As Excel saves it in France.
  const fr = new Player(quiz({ 'By chance': false, Goodbye: 'Merci d’avoir joué' }), { tables: sheet('\uFEFFQuestion;A;B;C;Right;Why\r\nCombien de pattes a une araignée ?;Six;Huit;Dix;B;Huit, pas six.\r\n') }).go(1500);
  assert.equal(asked(fr).Question, 'Combien de pattes a une araignée ?'); answer(fr, 2); fr.go(6500); assert.equal(state(fr), 'Result'); assert.equal(score(fr), 1); quiet(fr, 'French');
  const two = new Player(quiz({ Questions: 2 }), { tables: sheet(OURS) }).go(1500); for (const _ of [1, 2]) { answer(two, asked(two).right); two.go(6700); } assert.deepEqual([state(two), score(two)], ['Result', 2]);
});
test('without the columns C and Why it plays to the end; one that is needed is asked for', () => {
  const play = (text: string, answers: number, what: string) => { const r = new Player(quiz({ 'By chance': false }), { tables: sheet(text) }).go(1500), q = asked(r); assert.deepEqual([q.Question, q.answers, q.right], ['Q', answers, 2], what); answer(r, 2); r.go(6700); assert.deepEqual([state(r), score(r)], ['Result', 1], what); quiet(r, what); };
  play('Question,A,B,C,Right\nQ,x,y,z,B\n', 3, 'no Why'); play('Question,A,B,Right\nQ,x,y,B\n', 2, 'no C, no Why'); play('Question,A,B,Right\nQ,x,y,y\n', 2, 'the words');
  const all = ['Question', 'A', 'B', 'Right']; for (const gone of all) { const r = new Player(quiz(), { tables: sheet(`${all.filter(c => c !== gone).join(',')}\nx,y,z\n`) }).go(1500); assert.ok([...r.said].some(s => String(s).includes(`there is no column "${gone}"`)), `${gone}: ${[...r.said].join('; ')}`); }
});
test('no table: it waits and says what to do; and the table may come later', () => {
  const p = quiz(), none = new Player(p).go(20_000); assert.equal(state(none), 'No questions'); assert.ok(none.of('it').Wall); quiet(none, 'none');
  const late = new Player(p); late.go(2000); late.files.tables = sheet(OURS); late.go(1500); assert.equal(state(late), 'Question'); quiet(late, 'late');
});
