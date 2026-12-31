// Group N: wishes for the nodes of wave 1, and wishes that easily bring a refusal (other words than the pins have, much in one edit, a second wish on what stands).
// The judges look at what one sees and at nothing else: any way of building it is right.
import { readable } from '../kit/room.ts';
import type { Look, Room } from '../kit/room.ts';
import type { Task } from '../kit/types.ts';
import { room } from './a.ts';
import { inFrench } from './easy.ts';
import { set, shows, text } from './maths.ts';

/** The three names in the one text that has them all, in its order. Where a 2D text stands cannot be read, so its place is not judged. */
const order = (l: Look, names: string[]): string => { const all = readable(l.outputs.Wall).map(w => w.text).find(t => names.every(n => new RegExp(n, 'i').test(t))) ?? ''; return names.map(n => [all.search(new RegExp(n, 'i')), n] as const).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' '); };
const sliding = async (r: Room, of: Record<string, number>): Promise<boolean> => { let ok = true; for (const [word, v] of Object.entries(of)) ok = await set(r, v, word) && ok; return ok; };
const lamp = async (r: Room): Promise<[number, number, number]> => { const leds = (await r.look()).outputs.Lamp?.leds ?? []; return [0, 1, 2].map(k => leds.reduce((a, c) => a + c[k]!, 0) / Math.max(1, leds.length)) as [number, number, number]; };

export const WAVE1: Task[] = [
  { id: 'n1-ranking', group: 'N', level: 'medium', language: 'en', title: 'Three names, the highest first', start: room('Ranking', 'Table', 'Wall'), talk: ['Around puck 1 add three sliders "Red", "Blue" and "Green" from 0 to 10. Wall shows one text with the three names in the order of their values, the highest first, such as "Blue > Green > Red".'],
    points: { sliders: { say: 'I do not see the three sliders around the puck.' }, order: { say: 'The names on Wall are not in the right order.', needs: ['sliders'] }, changes: { say: 'When I pull the sliders, the order stays as it was.', needs: ['order'] } },
    async judge(j) {
      const r = await j.room(), names = ['Red', 'Blue', 'Green']; await r.place(1); await r.wait(1000); j.is('sliders', await sliding(r, { Red: 2, Blue: 9, Green: 5 }));
      const a = order(await r.look(), names); j.is('order', a === 'Blue Green Red', a); await sliding(r, { Red: 10, Blue: 1, Green: 6 }); const b = order(await r.look(), names); j.is('changes', b === 'Red Green Blue', b);
    } },
  { id: 'n2-average', group: 'N', level: 'easy', language: 'en', title: 'The average and the highest of four', start: room('Marks', 'Table', 'Wall'), talk: ['Around puck 1 add four sliders "North", "East", "South" and "West" from 0 to 10. Wall shows their average and the highest of the four.'],
    points: { sliders: { say: 'I do not see the four sliders around the puck.' }, average: { say: 'The average on Wall is wrong.', needs: ['sliders'] }, highest: { say: 'The highest number on Wall is wrong.', needs: ['sliders'] } },
    async judge(j) {
      const r = await j.room(); await r.place(1); await r.wait(1000); j.is('sliders', await sliding(r, { North: 1, East: 2, South: 3, West: 10 })); const a = await r.look(); await sliding(r, { North: 7, East: 7, South: 7, West: 3 }); const b = await r.look(), seen = [text(a), text(b)];
      j.is('average', shows(a, 4, 0.05) && shows(b, 6, 0.05), seen); j.is('highest', shows(a, 10, 0.05) && shows(b, 7, 0.05), seen);
    } },
  { id: 'n3-fade', group: 'N', level: 'medium', language: 'en', title: 'A lamp that goes slowly to another colour', start: room('Fade', 'Table', 'strip Lamp'), talk: ['The LED strip Lamp is blue. Around puck 1 add a button "Day". When somebody touches it, the lamp turns orange slowly, over about 3 seconds, not at once.'],
    points: { blue: { say: 'The strip should be blue at the start.' }, button: { say: 'There is no button Day around the puck.' }, orange: { say: 'After the touch the strip does not become orange.', needs: ['button'] }, slowly: { say: 'The colour jumps, it should change slowly.', needs: ['orange'] } },
    async judge(j) {
      const r = await j.room(), blue = (c: number[]) => c[2]! > 0.25 && c[2]! > 2 * c[0]!, orange = (c: number[]) => c[0]! > 0.4 && c[0]! > 2 * c[2]! && c[1]! > 0.1 * c[0]! && c[1]! < 0.8 * c[0]!; await r.place(1); await r.wait(800); const a = await lamp(r); j.is('blue', blue(a), a);
      j.is('button', await r.press('Day', { puck: 1 })); await r.wait(300); const soon = await lamp(r); await r.wait(8000); const late = await lamp(r); j.is('orange', orange(late), late); j.is('slowly', !orange(soon) && soon[2] > 0.12, soon);
    } },
  { id: 'n4-last', group: 'N', level: 'medium', language: 'en', title: 'Five buttons: the last one, and how many touches', start: room('Five', 'Table', 'Wall'), talk: ['Around puck 1 add five buttons "One", "Two", "Three", "Four" and "Five". Wall shows the name of the one that was touched last, and under it how many touches there were in all.'],
    points: { buttons: { say: 'I do not see the five buttons around the puck.' }, last: { say: 'Wall does not show the button that I touched last.', needs: ['buttons'] }, count: { say: 'The number of touches is wrong.', needs: ['buttons'] } },
    async judge(j) {
      const r = await j.room(); await r.place(1); await r.wait(1000); let ok = true; const touch = async (w: string) => { ok = await r.press(w, { puck: 1 }) && ok; await r.wait(700); }; for (const w of ['Two', 'Five', 'Three']) await touch(w); const a = await r.look(); for (const w of ['One', 'Four', 'Four']) await touch(w); const b = await r.look();
      j.is('buttons', ok); const seen = [text(a), text(b)]; j.is('last', /three/i.test(text(a)) && !/five|two/i.test(text(a)) && /four/i.test(text(b)) && !/three|one/i.test(text(b)), seen); j.is('count', shows(a, 3, 0.05) && shows(b, 6, 0.05), seen);
    } },
  { id: 'n5-ring', group: 'N', level: 'medium', language: 'en', title: 'A ring whose diameter a slider says', eye: true, start: room('Ring', 'Table', 'Wall'), talk: ['Wall shows a red ring in the middle, only its outline. Around puck 1 add a slider "Diameter" from 100 to 900: it is the diameter of the ring, in the units of the picture. A small white number under the ring shows it.'],
    points: { slider: { say: 'I do not see the slider around the puck.' }, size: { say: 'The ring does not have the size that the slider says.', needs: ['slider'] }, ring: { say: 'I wanted a ring, not a full disc.', needs: ['size'] }, number: { say: 'The number under the ring is wrong.', needs: ['slider'] } },
    async judge(j) {
      const r = await j.room({ eye: true }); await r.place(1); await r.wait(1000); const at = async (d: number) => { const ok = await set(r, (d - 100) / 80, 'Diameter'); const p = await r.see('Wall'); return { ok, box: p.box('red'), middle: p.share('red', [0.47, 0.45, 0.06, 0.1]), l: await r.look() }; };
      const a = await at(300), b = await at(700), seen = { a: a.box, b: b.box }; j.is('slider', a.ok && b.ok); j.is('size', Math.abs(a.box.h - 0.3) < 0.09 && Math.abs(b.box.h - 0.7) < 0.09, seen); j.is('ring', a.middle < 0.2 && b.middle < 0.2, [a.middle, b.middle]); j.is('number', shows(a.l, 300, 4) && shows(b.l, 700, 4), [text(a.l), text(b.l)]);
    } },
  { id: 'n6-again', group: 'N', level: 'medium', language: 'en', title: 'A second wish on what stands', start: room('Again', 'Table', 'Wall'), talk: ['Around puck 1 add a slider "Count" from 0 to 10. Wall shows three times its value.', 'Now make it four times instead. And under the number, write "high" when the number is over 20, else "low".'],
    points: { slider: { say: 'I do not see the slider around the puck.' }, four: { say: 'Wall should show four times the slider now.', needs: ['slider'] }, word: { say: 'The word "high" or "low" under the number is wrong.', needs: ['slider'] } },
    async judge(j) {
      const r = await j.room(); await r.place(1); await r.wait(1000); const ok = await set(r, 2, 'Count'), a = await r.look(), ok2 = await set(r, 7, 'Count'), b = await r.look(), seen = [text(a), text(b)]; j.is('slider', ok && ok2); j.is('four', shows(a, 8, 0.05) && shows(b, 28, 0.05), seen);
      j.is('word', /\blow\b/i.test(text(a)) && !/\bhigh\b/i.test(text(a)) && /\bhigh\b/i.test(text(b)) && !/\blow\b/i.test(text(b)), seen);
    } },
];
const FRENCH: Record<string, string[]> = {
  'n1-ranking': ['Ajoute autour du puck 1 trois sliders "Red", "Blue" et "Green" de 0 à 10. Wall affiche un seul texte avec les trois noms dans l\'ordre de leurs valeurs, la plus grande en premier, comme "Blue > Green > Red".'],
  'n2-average': ['Ajoute autour du puck 1 quatre sliders "North", "East", "South" et "West" de 0 à 10. Wall affiche leur moyenne et la plus grande des quatre.'],
  'n3-fade': ['Le ruban LED Lamp est bleu. Ajoute autour du puck 1 un bouton "Day". Quand on le touche, la lumière devient orange lentement, en 3 secondes environ, pas d\'un coup.'],
  'n4-last': ['Ajoute autour du puck 1 cinq boutons "One", "Two", "Three", "Four" et "Five". Wall affiche le nom du dernier qu\'on a touché, et dessous combien de fois on a touché en tout.'],
  'n5-ring': ['Wall montre un anneau rouge au milieu, seulement son contour. Ajoute autour du puck 1 un slider "Diameter" de 100 à 900 : c\'est le diamètre de l\'anneau, dans les unités de l\'image. Un petit nombre blanc sous l\'anneau le montre.'],
  'n6-again': ['Ajoute autour du puck 1 un slider "Count" de 0 à 10. Wall affiche trois fois sa valeur.', 'Maintenant fais plutôt quatre fois. Et sous le nombre, écris "high" quand le nombre dépasse 20, sinon "low".'],
};
export const TASKS: Task[] = WAVE1.flatMap(t => [t, inFrench(t, ...FRENCH[t.id]!)]);
