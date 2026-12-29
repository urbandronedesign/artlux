// Group E: what a beginner asks first, in one message. For weaker models, for which the open tasks are far too long. A model that fails here helps nobody.
import { Make, poster } from '../kit/make.ts';
import { hueOf } from '../kit/pixels.ts';
import { mean, says, whole } from '../kit/room.ts';
import type { Look, Room } from '../kit/room.ts';
import type { Judge, Task } from '../kit/types.ts';
import { FILMS, room } from './a.ts';
import { near, times, wall } from './c.ts';

/** The same wish as a student writes it in French. What stands in quotes and the names of the room stay, so that one judge is right for both. */
export const inFrench = (t: Task, ...talk: string[]): Task => ({ ...t, id: `${t.id}-fr`, language: 'fr', once: true, title: `${t.title} (in French)`, talk });
/** A room, and how the strip Lamp shines in it. A strip that samples a picture is looked at with the eye. */
const lamp = async (j: Judge, begin: (r: Room) => Promise<unknown>): Promise<{ r: Room; now(): Promise<[number, number, number]> }> => {
  let r = await j.room(); await begin(r); const eye = (await r.look()).outputs.Lamp?.leds === null; if (eye) { r = await j.room({ eye: true }); await begin(r); }
  return { r, now: async () => (eye ? (await r.see('Lamp')).mean().map(v => v / 255) as [number, number, number] : mean((await r.look()).outputs.Lamp?.leds ?? [])) };
};
const most = (c: readonly number[]) => Math.max(0, ...c), red = (c: readonly number[]) => most(c) > 0.08 && hueOf(c, 'red');
/** A small piece that is there already. */
export const welcome = () => { const m = new Make('Welcome').table().screen('Wall').strip('Lamp'); poster(m, 'w', 'Welcome'); return m.add('hours', 'text-2d', { Text: 'Open until 6 pm', Size: 60, At: { x: 0, y: 300 } }).wire('hours.Layer > wr.Layers; wr.Picture > wall.Picture').project; };

export const EASY: Task[] = [
  { id: 'e1-word', group: 'E', level: 'easy', language: 'en', title: 'One word on a screen', eye: true, start: room('Word', 'Wall'), talk: ['Write "Hello" on the screen Wall, large and white.'],
    points: { word: { say: 'Wall does not say "Hello".' }, large: { say: '"Hello" should be large and white.', needs: ['word'] }, stays: { say: '"Hello" should stay there.', needs: ['word'] } },
    async judge(j) { const r = await j.room(); await r.wait(2000); const l = await r.look(); j.is('word', wall(/hello/i)(l), l.outputs.Wall?.words); j.is('stays', (await r.watch(8000, 500)).every(wall(/hello/i))); const e = await j.room({ eye: true }); await e.wait(2000); const b = (await e.see('Wall')).box('white'); j.is('large', b.h > 0.06 && b.w > 0.1 && b.share > 0.002 && b.share < 0.6, b); } },
  { id: 'e2-change', group: 'E', level: 'easy', language: 'en', title: 'One text is changed, and nothing else', start: welcome, talk: ['On Wall it says "Welcome". Change it to "Good morning". The rest stays as it is.'],
    points: { new: { say: 'Wall should say "Good morning".' }, old: { say: '"Welcome" is still there.', needs: ['new'] }, rest: { say: 'The opening time is gone.', needs: ['new'] } },
    async judge(j) { const r = await j.room(); await r.wait(1500); const l = await r.look(), w = l.outputs.Wall?.words; j.is('new', wall(/good morning/i)(l), w); j.is('old', !wall(/welcome/i)(l), w); j.is('rest', wall(/open until 6 pm/i)(l), w); } },
  { id: 'e3-red', group: 'E', level: 'easy', language: 'en', title: 'A light strip in one colour', start: room('Red', 'Wall', 'strip Lamp'), talk: ['The LED strip Lamp should shine red all the time.'],
    points: { red: { say: 'The strip Lamp is not red.' }, stays: { say: 'It should stay red.', needs: ['red'] } },
    async judge(j) { const { r, now } = await lamp(j, r => r.wait(1500)), a = await now(), l = [a]; j.is('red', red(a), a); for (let i = 0; i < 8; i++) { await r.wait(1000); l.push(await now()); } j.is('stays', l.every(red), l); } },
  { id: 'e4-film', group: 'E', level: 'easy', language: 'en', title: 'A film on a screen, again and again', eye: true, start: room('Film', 'Wall'), files: { ...FILMS }, talk: ['Play the film waves.mp4 on Wall, over the whole screen. When it ends it begins again.'],
    points: { film: { say: 'I do not see the film waves on Wall.' }, all: { say: 'The film should fill the whole screen.', needs: ['film'] }, plays: { say: 'The film stands still.', needs: ['film'] }, again: { say: 'After its end the film should begin again.', needs: ['plays'] } },
    async judge(j) { const r = await j.room(); await r.wait(1500); const is = (l: Look) => whole(l.outputs.Wall, /waves/), at = (l: Look) => l.outputs.Wall?.films.find(f => /waves/.test(f.file))?.time ?? -1, a = await r.look(); await r.wait(1500); const b = await r.look(); j.is('film', is(a) && is(b), a.outputs.Wall?.films); j.is('plays', is(b) && at(b) > at(a), [at(a), at(b)]); const l = await r.watch(18_000, 500), line = l.map(at); j.is('again', l.every(is) && line.filter((t, i) => i && t < line[i - 1]! - 0.5).length >= 2, line);
      // Drawn on a sheet or in a scene it may fill the screen too: then the picture says it.
      if (b.outputs.Wall?.films.some(f => /waves/.test(f.file) && f.whole)) j.is('all', true, 'by itself'); else if (is(b)) { const e = await j.room({ eye: true }); await e.wait(1500); const box = (await e.see('Wall')).box((r, g, b) => Math.max(r, g, b) > 24); j.is('all', box.w > 0.96 && box.h > 0.96, box); } } },
  { id: 'e5-button', group: 'E', level: 'easy', language: 'en', title: 'A button around the puck that changes a text', start: room('Button', 'Table', 'Wall'), talk: ['Wall says "Off". Around puck 1 there is a button Switch. When somebody touches it, Wall says "On", and with the next touch "Off" again.'],
    points: { off: { say: 'Wall should say "Off" at the start.' }, button: { say: 'There is no button Switch around the puck.' }, on: { say: 'I touch Switch and Wall does not say "On".', needs: ['off', 'button'] }, again: { say: 'With the next touch it should say "Off" again.', needs: ['on'] } },
    async judge(j) { const r = await j.room(), on = wall(/\bon\b/i), off = wall(/\boff\b/i); await r.place(1); await r.wait(600); const l = await r.look(); j.is('off', off(l) && !on(l), l.outputs.Wall?.words); j.is('button', !!l.pucks[1]?.words.some(w => /switch/i.test(w)), l.pucks[1]?.words); const p = await r.press('switch', { puck: 1 }); await r.wait(1200); const a = await r.look(); j.is('on', p && on(a) && !off(a), a.outputs.Wall?.words); const q = await r.press('switch', { puck: 1 }); await r.wait(1200); const b = await r.look(); j.is('again', q && off(b) && !on(b), b.outputs.Wall?.words); } },
  { id: 'e6-turn', group: 'E', level: 'easy', language: 'en', title: 'Turning the puck makes a light brighter', start: room('Turn', 'Table', 'strip Lamp'), talk: ['When I put down puck 1 the LED strip Lamp is dark. When I turn the puck to the right the strip gets brighter, and one whole turn makes it fully bright.'],
    points: { dark: { say: 'The strip should be dark when I put down the puck.', needs: ['more'] }, more: { say: 'I turn the puck and the strip does not get brighter.' }, full: { say: 'After nearly a whole turn it should be very bright.', needs: ['more'] }, back: { say: 'When I turn the puck back it should get darker again.', needs: ['more'] } },
    async judge(j) { const { r, now } = await lamp(j, async r => { await r.place(1); await r.wait(800); }), a = most(await now()); j.is('dark', a < 0.06, a); await r.turn(1, 180); await r.wait(1500); const b = most(await now()); await r.turn(1, 160); await r.wait(1500); const c = most(await now()); await r.turn(1, -240); await r.wait(1500); const d = most(await now()); j.is('more', b > 0.08 && c > b + 0.08, [b, c]); j.is('full', c > 0.75, c); j.is('back', d < b - 0.03, [b, d]); } },
  { id: 'e7-times', group: 'E', level: 'easy', language: 'en', title: 'Two texts that take turns', start: room('Times', 'Wall'), talk: ['Wall says "Day" for 3 seconds, then "Night" for 3 seconds, then "Day" again, and so on for ever.'],
    points: { both: { say: 'I do not see "Day" and "Night" one after the other.' }, three: { say: 'Each of them should stay 3 seconds.', needs: ['both'] }, ever: { say: 'After a while it does not go on.', needs: ['both'] } },
    async judge(j) { const r = await j.room(), day = wall(/\bday\b/i), night = wall(/\bnight\b/i); await r.wait(500); const l = await r.watch(24_000, 250), line = l.map(x => (day(x) === night(x) ? '-' : day(x) ? 'd' : 'n')).join(''), runs = [...line.replace(/-/g, '').matchAll(/d+|n+/g)].slice(1, -1).map(m => m[0].length / 4), first = await times(await j.room(), { day: /\bday\b/i }, 1000); j.is('both', first.day !== null && runs.length >= 2, line); j.is('three', runs.length > 0 && runs.every(s => near(s, 2.8, 0.8)), runs); j.is('ever', /d.*n.*d.*n/.test(line.slice(48)) || /n.*d.*n/.test(line.slice(48)), line); } },
  { id: 'e8-here', group: 'E', level: 'easy', language: 'en', title: 'It answers when the puck is there', start: room('Here', 'Table', 'Wall'), talk: ['While puck 1 lies on the table Wall says "I see you". While it is not there Wall says "Where are you?".'],
    points: { away: { say: 'Without the puck Wall should say "Where are you?".' }, here: { say: 'I put down the puck and Wall does not say "I see you".', needs: ['away'] }, gone: { say: 'I took the puck away and it still says "I see you".', needs: ['here'] }, twice: { say: 'The second time it does not work any more.', needs: ['gone'] } },
    async judge(j) { const r = await j.room(), here = (l: Look) => says(l.outputs.Wall, /i see you/i) && !says(l.outputs.Wall, /where are you/i), away = (l: Look) => says(l.outputs.Wall, /where are you/i) && !says(l.outputs.Wall, /i see you/i); await r.wait(1000); const a = await r.look(); j.is('away', away(a), a.outputs.Wall?.words); await r.place(1); await r.wait(1500); const b = await r.look(); j.is('here', here(b), b.outputs.Wall?.words); await r.lift(1); await r.wait(1500); j.is('gone', away(await r.look())); await r.place(1); await r.wait(1500); const c = here(await r.look()); await r.lift(1); await r.wait(1500); j.is('twice', c && away(await r.look())); } },
];
const FRENCH: Record<string, string> = {
  'e1-word': 'ecris "Hello" sur l\'écran Wall, en grand et en blanc',
  'e2-change': 'Sur Wall il y a écrit "Welcome". Change le en "Good morning". Le reste ne bouge pas.',
  'e3-red': 'Le ruban LED Lamp doit être rouge tout le temps',
  'e4-film': 'Mets le film waves.mp4 sur Wall en plein écran. Quand il est fini il recommence.',
  'e5-button': 'Sur Wall il y a écrit "Off". Autour du puck 1 il y a un bouton "Switch". Quand on appuie dessus Wall affiche "On", et si on appuie encore ça revient à "Off".',
  'e6-turn': 'Quand je pose le puck 1 le ruban LED Lamp est éteint. Quand je tourne le puck vers la droite le ruban devient de plus en plus lumineux, et un tour complet c\'est la lumière au maximum.',
  'e7-times': 'Wall affiche "Day" pendant 3 secondes, puis "Night" pendant 3 secondes, puis encore "Day", et ainsi de suite sans jamais s\'arrêter.',
  'e8-here': 'Tant que le puck 1 est posé sur la table, Wall affiche "I see you". Quand il n\'est pas là, Wall affiche "Where are you?".',
};
export const TASKS: Task[] = EASY.flatMap(t => [t, inFrench(t, FRENCH[t.id]!)]);
