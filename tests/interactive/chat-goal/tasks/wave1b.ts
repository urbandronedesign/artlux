// Group N, the second half: whole things that the nodes of wave 1 are for. A chart and a quiz from a table, things to sort, a spring, a typewriter, pictures by puck.
// The judges look at what one sees and at nothing else: a ready block, nodes or own code, all are right.
import { isHue } from '../kit/pixels.ts';
import type { Pixels } from '../kit/pixels.ts';
import { readable, says, shown } from '../kit/room.ts';
import type { Look, Room, Seen } from '../kit/room.ts';
import type { Task } from '../kit/types.ts';
import { room } from './a.ts';
import { inFrench } from './easy.ts';
import { text } from './maths.ts';

const PLANETS = { Mercury: 4879, Venus: 12104, Earth: 12756, Mars: 6792, Jupiter: 142984, Saturn: 120536, Uranus: 51118, Neptune: 49528 }, OTHERS = { Alpha: 100000, Beta: 140000, Gamma: 60000, Delta: 30000, Echo: 120000 };
/** The red bars from the top down: how long each is, as a part of the longest. */
const bars = (p: Pixels): number[] => {
  const out: number[] = []; let open = 0, rows = 0; const end = () => { if (rows > 1) out.push(open); open = rows = 0; };
  for (let y = 0; y < p.height; y++) { let best = 0, n = 0; for (let x = 0; x < p.width; x++) { const i = (y * p.width + x) * 4; n = isHue(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!, 'red') ? n + 1 : 0; best = Math.max(best, n); } if (best > 1) { open = Math.max(open, best); rows++; } else end(); }
  end(); const most = Math.max(1, ...out); return out.map(n => Math.round(n / most * 1000) / 1000);
};
const asLong = (is: number[], of: Record<string, number>): boolean => { const v = Object.values(of), most = Math.max(...v); return is.length === v.length && v.every((x, i) => Math.abs(x / most - is[i]!) < 0.035); };
const named = (l: Look, of: Record<string, number>): boolean => Object.keys(of).every(n => says(l.outputs.Wall, new RegExp(`\\b${n}\\b`, 'i')));

const QUESTIONS: [question: string, a: string, b: string, c: string, right: 'A' | 'B' | 'C'][] = [
  ['How many legs has a spider?', 'Six', 'Eight', 'Ten', 'B'], ['What do bees make?', 'Honey', 'Milk', 'Silk', 'A'], ['Which bird cannot fly?', 'Swallow', 'Eagle', 'Penguin', 'C'], ['What does a caterpillar become?', 'A beetle', 'A butterfly', 'A snail', 'B'], ['Where does a mole live?', 'Under the ground', 'In a tree', 'In the sea', 'A'],
  ['Which animal carries its house?', 'Frog', 'Mouse', 'Tortoise', 'C'], ['What does a cow eat?', 'Fish', 'Grass', 'Insects', 'B'], ['Which one is a fish?', 'Trout', 'Whale', 'Otter', 'A'], ['Which one sleeps all winter?', 'Horse', 'Sparrow', 'Hedgehog', 'C'], ['Who builds a dam?', 'Fox', 'Beaver', 'Hare', 'B'],
  ['Which one has a trunk?', 'Elephant', 'Camel', 'Zebra', 'A'], ['What does an owl hunt at night?', 'Apples', 'Leaves', 'Mice', 'C'], ['What is a young horse called?', 'Calf', 'Foal', 'Lamb', 'B'], ['Which one spins a web?', 'Spider', 'Ant', 'Worm', 'A'], ['Who has black and white stripes?', 'Lion', 'Giraffe', 'Zebra', 'C'],
  ['Where does a squirrel sleep?', 'In a shell', 'In a nest', 'In a pond', 'B'], ['What does a fish breathe with?', 'Gills', 'Lungs', 'Feathers', 'A'], ['Which one lays eggs?', 'Dog', 'Cat', 'Hen', 'C'], ['Who howls at night?', 'Rabbit', 'Wolf', 'Goose', 'B'], ['Which one changes its colour?', 'Chameleon', 'Donkey', 'Badger', 'A'],
];
export const QUIZ = `Question,A,B,C,Right,Why\n${QUESTIONS.map(q => `${q.join(',')},The right one is ${q['ABC'.indexOf(q[4]) + 1]!.toLowerCase()}.`).join('\n')}\n`;
const exact = (word: string): string => `^\\s*(?:[ABC123][.):\\s]+)?${word.replace(/[^\w ]/g, '\\$&')}\\s*$`;
const onTable = (l: Look): Seen | undefined => l.outputs.Table;

/** The middle of what is red, from 0 to 1. Null: nothing is. */
const red = async (r: Room): Promise<number | null> => { const b = (await r.see('Wall')).box('red'); return b.share > 0.002 ? b.x + b.w / 2 : null; };
export const SENTENCE = 'The sea is never still.';
/** What is written now. Somebody may have made it of single letters. */
const typed = (l: Look): string => { const w = readable(l.outputs.Wall).map(w => w.text), long = w.reduce((a, b) => (b.length > a.length ? b : a), ''); return (long.length > 1 ? long : w.join('')).replace(/\s+/g, ' ').trim(); };
const DAY = ['1 night', '2 morning', '3 noon', '4 evening', '5 rain'].map(n => `assets/day/${n}.jpg`);
/** The number of the one picture that is seen, from 0; -1: none, or several. */
const which = (l: Look): number => { const on = DAY.flatMap((f, i) => (shown(l.outputs.Wall, new RegExp(f.replace(/\./g, '\\.'), 'i')) ? [i] : [])); return on.length === 1 ? on[0]! : -1; };

export const WAVE1B: Task[] = [
  { id: 'n7-chart', group: 'N', level: 'medium', language: 'en', title: 'A chart from a file', eye: true, start: room('Planets', 'Wall'), files: { 'assets/planets.csv': 0 }, talk: ['The file planets.csv has the names and the diameters of the planets. Show them on Wall as a bar chart: one red bar for each planet, lying, one below the other in the order of the file, with the white name on its left. The longer the diameter, the longer the bar. When I change the file, the chart has to change too.'],
    points: { names: { say: 'I do not see the names of all planets.' }, bars: { say: 'There should be one red bar for each planet, one below the other.' }, lengths: { say: 'The bars are not as long as the numbers in the file say.', needs: ['bars'] }, file: { say: 'I changed the file, and the chart stays as it was.', needs: ['lengths'] } },
    async judge(j) {
      const at = async (texts?: Record<string, string>) => { const r = await j.room({ eye: true, ...(texts && { texts }) }); await r.wait(3000); return { l: await r.look(), is: bars(await r.see('Wall')) }; };
      const a = await at(); j.is('names', named(a.l, PLANETS), text(a.l)); j.is('bars', a.is.length === 8, a.is); j.is('lengths', asLong(a.is, PLANETS), a.is);
      const b = await at({ 'assets/planets.csv': `Planet,Diameter,Colour\n${Object.entries(OTHERS).map(([n, d]) => `${n},${d},#ffffff`).join('\n')}\n` }); j.is('file', named(b.l, OTHERS) && asLong(b.is, OTHERS), [text(b.l), b.is]);
    } },
  { id: 'n8-quiz', group: 'N', level: 'hard', language: 'en', title: 'A quiz of twenty questions', start: room('Quiz', 'Table'), files: { 'assets/questions.csv': 0 }, texts: { 'assets/questions.csv': QUIZ }, talk: ['The file questions.csv has 20 questions, each with three answers A, B and C. Right is the letter of the right one, and Why is a sentence about it. Make a quiz of it on the table: one question at a time, and people touch an answer with a finger. A right answer gives a point. Then the next question comes, until all 20 were asked, each of them once. At the end the table shows how many answers were right.'],
    points: { first: { say: 'I do not see a question with its three answers on the table.' }, next: { say: 'I touch an answer, and no other question comes.', needs: ['first'] }, all: { say: 'Not all 20 questions come, each once.', needs: ['next'] }, score: { say: 'The number of right answers at the end is wrong, or I do not see it.', needs: ['next'] } },
    async judge(j) {
      const r = await j.room(), had = new Set<string>(); let first = false;
      for (let i = 0; i < 20; i++) {
        const now = (l: Look) => QUESTIONS.find(q => !had.has(q[0]) && says(onTable(l), new RegExp(q[0].replace('?', '\\?'), 'i')));
        if (await r.until(l => !!now(l), 20_000, 200) === null) break;
        await r.wait(1500); const l = await r.look(), q = now(l); if (!q) break; had.add(q[0]);
        if (!i) first = q.slice(1, 4).every(a => says(onTable(l), new RegExp(`\\b${a}\\b`, 'i')));
        const right = 1 + 'ABC'.indexOf(q[4]); if (!await r.press(exact(q[i < 3 ? 1 + right % 3 : right] as string))) break;
      }
      j.is('first', first, [...had]); j.is('next', had.size > 1, had.size); j.is('all', had.size === 20, had.size); const s = await r.until(l => says(onTable(l), /(?:^|\D)17(?!\d)/), 20_000); j.is('score', s !== null, readable(await r.on('Table')).map(w => w.text));
    } },
  { id: 'n9-sort', group: 'N', level: 'hard', language: 'en', title: 'Things to pull where they belong', start: room('Sort', 'Table'), talk: ['A game on the table: the three large words Water, Land and Air, and six small words: Whale, Crab, Fox, Snail, Owl, Bee. People pull each small word with a finger onto the large word where it belongs: Whale and Crab to Water, Fox and Snail to Land, Owl and Bee to Air. When all six are right, "Well done" comes, not before.'],
    points: { words: { say: 'I do not see all nine words on the table.' }, done: { say: 'I have put all six where they belong, and "Well done" does not come.', needs: ['words'] }, careful: { say: 'One word lies in the wrong place, and "Well done" comes all the same.', needs: ['done'] } },
    async judge(j) {
      const THERE: Record<string, string> = { Whale: 'Water', Crab: 'Water', Snail: 'Land', Owl: 'Air', Bee: 'Air', Fox: 'Land' }, r = await j.room(), well = (l: Look) => says(onTable(l), /well done/i); await r.wait(2500); const l = await r.look();
      j.is('words', [...Object.keys(THERE), 'Water', 'Land', 'Air'].every(w => says(onTable(l), new RegExp(`\\b${w}\\b`, 'i'))), readable(onTable(l)).map(w => w.text));
      let ok = !well(l); for (const [w, to] of Object.entries(THERE)) { ok = await r.pull(exact(w), exact(w === 'Fox' ? 'Water' : to)) && ok; await r.wait(300); }
      const early = (await r.watch(4000)).some(well); await r.pull(exact('Fox'), exact('Land')); const late = await r.until(well, 8000); j.is('done', ok && late !== null, late); j.is('careful', !early);
    } },
  { id: 'n10-spring', group: 'N', level: 'medium', language: 'en', title: 'A circle on a spring', eye: true, start: room('Spring', 'Table', 'Wall'), talk: ['Wall shows a red circle in the middle. Around puck 1 add two buttons "Left" and "Right". The circle goes to that side of Wall as if it hung on a spring: it goes a little too far, swings back, and comes to rest.'],
    points: { middle: { say: 'The red circle should be in the middle at the start.' }, goes: { say: 'The circle does not go to the side whose button I touch.', needs: ['middle'] }, swings: { say: 'It should go too far and swing back, like on a spring.', needs: ['goes'] }, rests: { say: 'The circle never comes to rest.', needs: ['goes'] } },
    async judge(j) {
      const r = await j.room({ eye: true }); await r.place(1); await r.wait(1500); const from = await red(r); j.is('middle', from !== null && Math.abs(from - 0.5) < 0.04, from);
      const go = async (word: string) => { const ok = await r.press(word, { puck: 1 }), way: number[] = []; for (let i = 0; i < 40; i++) { way.push(await red(r) ?? -1); await r.wait(100); } await r.wait(6000); const end = await red(r) ?? -1; await r.wait(700); return { ok, way, end, still: Math.abs((await red(r) ?? -1) - end) < 0.006 }; };
      const a = await go('Left'), b = await go('Right'), seen = [a, b].map(x => ({ way: x.way.map(v => Math.round(v * 100)), end: x.end })); j.is('goes', a.ok && b.ok && a.end > 0 && a.end < 0.4 && b.end > 0.6, seen);
      j.is('swings', Math.min(...a.way.filter(v => v >= 0)) < a.end - 0.012 && Math.max(...b.way) > b.end + 0.012, seen); j.is('rests', a.still && b.still);
    } },
  { id: 'n11-typing', group: 'N', level: 'medium', language: 'en', title: 'Letter by letter', start: room('Typing', 'Table', 'Wall'), talk: [`Each time puck 1 is put on the table, Wall writes this sentence letter by letter, as on a typewriter: "${SENTENCE}" It takes about 4 seconds. Then the whole sentence stays.`],
    points: { grows: { say: 'The sentence does not come letter by letter.' }, whole: { say: 'After about 4 seconds the whole sentence should be there, and stay.', needs: ['grows'] }, again: { say: 'I lift the puck and put it down again, and the sentence is not written anew.', needs: ['whole'] } },
    async judge(j) {
      const r = await j.room(); await r.wait(1000); const write = async () => { await r.place(1); const all = (await r.watch(9000, 200)).map(typed), long = [...new Set(all.map(t => t.length))], full = all.findIndex(t => t === SENTENCE); return { all, full: full < 0 ? null : 0.4 + full * 0.2, stays: full >= 0 && all.slice(full).every(t => t === SENTENCE), grows: long.length >= 8 && all.every((t, i) => SENTENCE.startsWith(t) && (!i || t.length >= all[i - 1]!.length)) }; };
      const a = await write(); await r.lift(1); await r.wait(3000); const b = await write(), seen = [a, b].map(x => ({ full: x.full, some: x.all.filter((_, i) => i % 5 === 0) })), right = (x: typeof a) => x.full !== null && x.full > 2.5 && x.full < 6 && x.stays; j.is('grows', a.grows, seen); j.is('whole', right(a), seen); j.is('again', b.grows && right(b), seen);
    } },
  { id: 'n12-pictures', group: 'N', level: 'medium', language: 'en', title: 'Pictures by puck', start: room('Pictures', 'Table', 'Wall'), files: Object.fromEntries(DAY.map(f => [f, 0])), talk: ['The folder day has five pictures. Wall shows one of them, the first one at the start. A quarter turn of puck 1 to the right shows the next one, a quarter turn to the left the one before. After the last comes the first again.'],
    points: { first: { say: 'Wall should show the first picture of the folder at the start.' }, next: { say: 'A quarter turn to the right does not show the next picture.', needs: ['first'] }, round: { say: 'After the last picture the first one does not come again.', needs: ['next'] }, back: { say: 'A quarter turn to the left does not show the picture before.', needs: ['next'] } },
    async judge(j) {
      // A little more than a quarter first: then it does not matter whether one counts from the middle or from the end of a quarter.
      const r = await j.room(), at = async () => { await r.wait(2500); return which(await r.look()); }; await r.place(1); const seen = [await at()]; for (const d of [100, 90, 90, 90, 90, -90, -90]) { await r.turn(1, d); seen.push(await at()); }
      j.is('first', seen[0] === 0, seen); j.is('next', [1, 2, 3].every(i => seen[i] === i), seen); j.is('round', seen[4] === 4 && seen[5] === 0, seen); j.is('back', seen[6] === (seen[5]! + 4) % 5 && seen[7] === (seen[5]! + 3) % 5, seen);
    } },
];
const FRENCH: Record<string, string> = {
  'n7-chart': 'Le fichier planets.csv contient les noms et les diamètres des planètes. Montre-les sur Wall dans un graphique : une barre rouge par planète, couchée, l\'une sous l\'autre dans l\'ordre du fichier, avec le nom en blanc à sa gauche. Plus le diamètre est grand, plus la barre est longue. Quand je change le fichier, le graphique doit changer aussi.',
  'n8-quiz': 'Le fichier questions.csv contient 20 questions, chacune avec trois réponses A, B et C. Right est la lettre de la bonne, et Why une phrase qui l\'explique. Fais-en un quiz sur la table : une question à la fois, et on touche une réponse avec le doigt. Une bonne réponse donne un point. Puis la question suivante arrive, jusqu\'à ce que les 20 soient passées, chacune une seule fois. À la fin, la table montre combien de réponses étaient bonnes.',
  'n9-sort': 'Un jeu sur la table : les trois grands mots Water, Land et Air, et six petits mots : Whale, Crab, Fox, Snail, Owl, Bee. On tire chaque petit mot avec le doigt sur le grand mot où il va : Whale et Crab vers Water, Fox et Snail vers Land, Owl et Bee vers Air. Quand les six sont bien placés, "Well done" apparaît, pas avant.',
  'n10-spring': 'Wall montre un cercle rouge au milieu. Ajoute autour du puck 1 deux boutons "Left" et "Right". Le cercle va de ce côté de Wall comme au bout d\'un ressort : il va un peu trop loin, revient, puis s\'arrête.',
  'n11-typing': `Chaque fois qu'on pose le puck 1 sur la table, Wall écrit cette phrase lettre par lettre, comme une machine à écrire : "${SENTENCE}" Cela dure environ 4 secondes. Ensuite la phrase entière reste.`,
  'n12-pictures': 'Le dossier day contient cinq images. Wall en montre une, la première au début. Un quart de tour du puck 1 vers la droite montre la suivante, un quart de tour vers la gauche la précédente. Après la dernière vient de nouveau la première.',
};
export const TASKS: Task[] = WAVE1B.flatMap(t => [t, inFrench(t, FRENCH[t.id]!)]);
