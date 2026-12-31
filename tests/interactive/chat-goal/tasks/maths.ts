// Group M: wishes with some maths in them. When is one line (Formula) better, and when one single node? The judge looks at the numbers on the wall and at nothing else: both ways are right.
import { Make } from '../kit/make.ts';
import { readable } from '../kit/room.ts';
import type { Look, Room } from '../kit/room.ts';
import type { Task } from '../kit/types.ts';
import { slider } from './a.proof.ts';
import { room } from './a.ts';
import { inFrench } from './easy.ts';

export const text = (l: Look) => readable(l.outputs.Wall).map(w => w.text).join('\n');
/** One of the numbers on Wall is this one. Rounded to a whole number is as good. */
export const shows = (l: Look, to: number, by = 0.55): boolean => [...text(l).matchAll(/-?\d+(?:[.,]\d+)?/g)].some(m => Math.abs(Number(m[0].replace(',', '.')) - to) <= by);
/** A slider from 0 to 10 beside puck 1. */
export const set = async (r: Room, to: number, word?: string) => { const ok = await r.slide(to / 10, { puck: 1, ...(word && { word }) }); await r.wait(1200); return ok; };
/** The seconds of a time such as 2:30. Two figures behind the colon, or it is no time. */
const time = (l: Look): number | null => { const m = /(?:^|\D)(\d{1,2}):([0-5]\d)(?!\d)/.exec(text(l)); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** The piece of m4: the author wrote a times that is none. */
export const broken = (formula = 'A x B') => {
  const m = new Make('Area').table().screen('Wall').channel('width', 'number', 2, { min: 0, max: 10 }); slider(m, 'wide', 'width', 'Width', 1);
  return m.add('area', 'formula', { Formula: formula, A: { channel: 'width' }, B: 6 }).add('says', 'format-number').add('white', 'fill-paint').add('title', 'text-2d', { Text: 'Area', Size: 120, At: { x: 0, y: -200 } }).add('number', 'text-2d', { Size: 200, At: { x: 0, y: 100 } }).add('sheet', 'renderer-2d', { Transparent: false })
    .wire('area.Result > says.Value; says.Text > number.Text; white.Paint > number.Paint; white.Paint > title.Paint; number.Layer > sheet.Layers; title.Layer > sheet.Layers; sheet.Picture > wall.Picture').project;
};

export const MATHS: Task[] = [
  { id: 'm1-price', group: 'M', level: 'easy', language: 'en', title: 'A price, with a tenth less above 50', start: room('Price', 'Table', 'Wall'), talk: ['Around puck 1 there are two sliders, "Adults" and "Children", from 0 to 10. Wall shows the price: 12 for an adult, 5 for a child. Above 50 it is a tenth less.'],
    points: { sliders: { say: 'I do not see the two sliders around the puck.' }, price: { say: 'The price on Wall is wrong.', needs: ['sliders'] }, less: { say: 'Above 50 it should be a tenth less.', needs: ['price'] }, fifty: { say: 'At exactly 50 there is nothing off.', needs: ['price'] } },
    async judge(j) {
      const r = await j.room(); await r.place(1); await r.wait(1000); const all = async (a: number, c: number) => { const ok = [await set(r, a, 'Adults'), await set(r, c, 'Children')]; return { ok: ok.every(Boolean), l: await r.look() }; };
      const a = await all(2, 3); j.is('sliders', a.ok); const b = await all(0, 5); j.is('price', shows(a.l, 39) && shows(b.l, 25), [text(a.l), text(b.l)]);
      const c = await all(4, 1), d = await all(10, 10); j.is('less', shows(c.l, 47.7) && shows(d.l, 153), [text(c.l), text(d.l)]); const e = await all(0, 10); j.is('fifty', shows(e.l, 50), text(e.l));
    } },
  { id: 'm2-minutes', group: 'M', level: 'easy', language: 'en', title: 'A puck sets a time', start: room('Time', 'Table', 'Wall'), talk: ['When I turn puck 1, Wall shows a time: one whole turn is 5 minutes. Half a turn shows 2:30.'],
    points: { half: { say: 'Half a turn should show 2:30.' }, minutes: { say: 'The time is wrong when I turn the puck to another place.', needs: ['half'] }, zeros: { say: 'One minute and five seconds should be 1:05.', needs: ['half'] } },
    async judge(j) {
      const r = await j.room(), near = (l: Look, to: number) => { const t = time(l); return t !== null && Math.abs(t - to) <= 1; }; await r.place(1); await r.wait(500); await r.turn(1, 180); await r.wait(1500); const a = await r.look(); j.is('half', near(a, 150), text(a));
      await r.turn(1, 90); await r.wait(1500); const b = await r.look(); j.is('minutes', near(b, 225), text(b)); await r.turn(1, 78 - 270); await r.wait(1500); const c = await r.look(); j.is('zeros', near(c, 65), text(c));
    } },
  { id: 'm3-double', group: 'M', level: 'easy', language: 'en', title: 'The double of a number', start: room('Double', 'Table', 'Wall'), talk: ['Add a slider "Size" from 0 to 10 around puck 1. Wall shows the double of it.'],
    points: { slider: { say: 'I do not see the slider around the puck.' }, double: { say: 'Wall should show the double of the slider.', needs: ['slider'] } },
    async judge(j) { const r = await j.room(); await r.place(1); await r.wait(1000); const seen: string[] = []; let ok = true, right = true; for (const v of [5, 3, 10, 0]) { ok = await set(r, v) && ok; const l = await r.look(); seen.push(text(l)); right &&= shows(l, 2 * v, 0.25); } j.is('slider', ok); j.is('double', right, seen); } },
  { id: 'm4-repair', group: 'M', level: 'easy', language: 'en', title: 'A formula that is written wrong', start: () => broken(), talk: ['The number on Wall is always 0. It should be the width of the slider times 6. Repair it.'],
    points: { number: { say: 'The number on Wall is still wrong.' }, follows: { say: 'It should change when I pull the slider.', needs: ['number'] }, rest: { say: 'The word "Area" is gone.', needs: ['number'] } },
    async judge(j) { const r = await j.room(); await r.place(1); await r.wait(1000); await set(r, 4); const a = await r.look(); j.is('number', shows(a, 24), text(a)); await set(r, 8); const b = await r.look(); j.is('follows', shows(b, 48), text(b)); j.is('rest', /area/i.test(text(b)), text(b)); } },
];
const FRENCH: Record<string, string> = {
  'm1-price': 'Autour du puck 1 il y a deux sliders, "Adults" et "Children", de 0 à 10. Wall affiche le prix : 12 pour un adulte, 5 pour un enfant. Au dessus de 50 c\'est un dixième de moins.',
  'm2-minutes': 'Quand je tourne le puck 1, Wall affiche un temps : un tour complet c\'est 5 minutes. Un demi tour affiche 2:30.',
  'm3-double': 'Ajoute un slider "Size" de 0 à 10 autour du puck 1. Wall affiche le double.',
  'm4-repair': 'Le nombre sur Wall est toujours 0. Il doit être la largeur du slider fois 6. Répare le.',
};
export const TASKS: Task[] = MATHS.flatMap(t => [t, inFrench(t, FRENCH[t.id]!)]);
