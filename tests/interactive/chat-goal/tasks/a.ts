// Group A: nodes of one's own. Made of nodes, as three.js code, as a shader: their pins are wired and do something.
import type { Project } from '@artlux/ix-contracts';
import { Make } from '../kit/make.ts';
import { fed, ownNodes, used } from '../kit/own.ts';
import type { Pixels } from '../kit/pixels.ts';
import { lit, says } from '../kit/room.ts';
import type { Room } from '../kit/room.ts';
import type { Task } from '../kit/types.ts';

export const FILMS = { 'assets/waves.mp4': 8000, 'assets/embers.mp4': 8000, 'assets/count.mp4': 8000 }, IMAGES = { 'assets/hills.jpg': 0, 'assets/widgets-hill.png': 0, 'assets/widgets-moon.png': 0, 'assets/widgets-sea.png': 0 };
export const room = (name: string, ...outputs: string[]) => (): Project => { const m = new Make(name); for (const o of outputs) if (o === 'Table') m.table(); else if (o.startsWith('strip ')) m.strip(o.slice(6)); else m.screen(o); return m.project; };
/** `Level` is called `level` or `The Level` by some. */
export const has = (list: readonly { name: string; kind: string }[], re: RegExp, kind?: string) => list.find(p => re.test(p.name) && (!kind || p.kind === kind));
/** Touches the things that lie on the table, one after the other, where they are seen: those of nodes by their order, those of own code by their place in the picture. */
export async function touchThings(r: Room, picture: Pixels | null, n: number, after?: (i: number, at: { x: number; y: number }) => Promise<void>): Promise<number> {
  const spots = await r.spots(); if (spots.length) { for (let i = 0; i < Math.min(n, spots.length); i++) { await r.pressAt(i); await after?.(i, { x: spots[i]!.at[0] / 1660, y: spots[i]!.at[2] / 930 }); } return Math.min(n, spots.length); }
  let done = 0, now = picture; for (const b of (picture?.blobs() ?? []).filter(b => b.share < 0.1).slice(0, 40)) {
    if (done >= n) break; await r.heard(); await r.finger(b.x * 1660, b.y * 930); await r.wait(300); const next = await r.see('Table'), is = (p: Pixels) => [p.at(b.x, b.y), p.at(b.x + 0.01, b.y), p.at(b.x, b.y + 0.02)].flat();
    // Either its code said something, or one sees it.
    const other = !!now && is(now).some((v, i) => Math.abs(v - is(next)[i]!) > 25); now = next; if ((await r.heard()).some(h => h.startsWith('press')) || other) await after?.(done++, b); }
  return done;
}
const bar = (p: Pixels) => { const b = p.box('blue'); return b.share < 0.004 ? 0 : b.h; };

export const A: Task[] = [
  { id: 'a1-tide', group: 'A', level: 'medium', language: 'en', title: 'A node "Tide": a blue bar that a puck fills', eye: true, start: room('Tide', 'Table', 'Wall'),
    talk: ['Make me a new node of my own called Tide. It has one input, Level, a number from 0 to 1. It gives a picture: a blue bar on black that stands at the bottom of the screen and gets higher when Level gets higher. At 1 it fills the whole height. Show it on the screen Wall.',
      'Now I want to fill it with puck 1: when I put it down the bar is empty, and one whole turn to the right makes it full.', 'If I turn the puck back it must go down again. And when nobody has put a puck there it stays empty.'],
    points: { node: { say: 'I do not find a node of my own called Tide with an input Level.' }, wired: { say: 'My node Tide is there, but nothing moves its Level.', needs: ['node'] }, blue: { say: 'I do not see a blue bar on Wall when I turn the puck.' }, empty: { say: 'The bar must be empty before I turn.', needs: ['blue'] }, half: { say: 'After half a turn the bar should be half as high as the screen, and it should stand at the bottom.', needs: ['blue'] }, full: { say: 'After one whole turn the bar should fill the whole height.', needs: ['blue', 'half'] }, back: { say: 'When I turn back, the bar does not go down.', needs: ['blue', 'half'] } },
    async judge(j) {
      const own = ownNodes(j.project).find(o => has(o.inputs, /level/i, 'number')), pin = own && has(own.inputs, /level/i)!.name, r = await j.room({ eye: true });
      j.is('node', !!own, own?.inputs); j.is('wired', !!own?.uses.some(u => fed(u, pin!)));
      const none = bar(await r.see('Wall')); await r.place(1); const zero = bar(await r.see('Wall')); await r.turn(1, 180); const p = await r.see('Wall'), half = bar(p), b = p.box('blue'); await r.turn(1, 175); await r.wait(500); const full = bar(await r.see('Wall')); await r.turn(1, -180); await r.wait(500); const back = bar(await r.see('Wall'));
      const seen = { none, zero, half, full, back }; j.is('blue', half > 0 || full > 0, seen); j.is('empty', none < 0.06 && zero < 0.06, seen); j.is('half', Math.abs(half - 0.5) < 0.13 && b.y + b.h > 0.93, { ...seen, b }); j.is('full', full > 0.88, seen); j.is('back', back < full - 0.3, seen);
    } },
  { id: 'a2-snow', group: 'A', level: 'hard', language: 'en', title: 'A node "Snow" written in three.js, with Amount and Wind', eye: true, start: room('Snow', 'Table', 'Wall'),
    talk: ['Write a node of my own in three.js code. It is called Snow: white flakes fall down slowly on a dark blue ground. It has two inputs, Amount from 0 to 400 flakes and Wind from -1 (to the left) to 1 (to the right). Show it on Wall.',
      'Normally it snows only a little. As long as puck 1 lies on the table it snows a lot, at least four times as much.', 'Around puck 1 I want a slider for the wind: all the way down is wind to the left, all the way up is wind to the right.'],
    points: { code: { say: 'I wanted a node with three.js code and the inputs Amount and Wind.' }, wired: { say: 'Nothing changes the inputs of my node Snow.', needs: ['code'] }, snow: { say: 'I do not see white flakes on dark blue on Wall.' }, falls: { say: 'The flakes do not fall down.', needs: ['snow'] }, more: { say: 'With puck 1 on the table it should snow much more, and without it only a little.', needs: ['snow'] }, slider: { say: 'I do not find a slider for the wind around puck 1.' }, wind: { say: 'The slider for the wind does not push the flakes to the left and to the right.', needs: ['snow', 'slider'] } },
    async judge(j) {
      const own = ownNodes(j.project).find(o => o.kind === 'three' && has(o.inputs, /amount/i) && has(o.inputs, /wind/i)), r = await j.room({ eye: true }), white = (p: Pixels) => p.share((r, g, b) => Math.min(r, g, b) > 130);
      j.is('code', !!own, ownNodes(j.project).map(o => [o.kind, o.inputs])); j.is('wired', !!own?.uses.some(u => own.inputs.some(i => fed(u, i.name))));
      await r.wait(3000); const few = await r.see('Wall'), blue = few.mean(); await r.place(1); await r.wait(3000); const a = await r.see('Wall'); await r.wait(100); const b = await r.see('Wall'), down = a.moved(b);
      const n = [white(few), white(a)]; j.is('snow', n[1]! > 0.002 && n[1]! < 0.6 && blue[2]! > blue[0]! + 8 && blue[2]! < 170, { n, blue }); j.is('falls', down.y > 0 && down.sure > 0.15, down);
      // A little must be there too: none at all is another wish.
      j.is('more', n[1]! > n[0]! * 2.5 && n[0]! > 0, n);
      const way = async (to: number) => { if (!await r.slide(to, { puck: 1 })) return null; await r.wait(3000); const a = await r.see('Wall'); await r.wait(100); return a.moved(await r.see('Wall')); }, left = await way(0), right = await way(1);
      j.is('slider', !!left && !!right); j.is('wind', !!left && !!right && left.x < 0 && right.x > 0, { left, right });
    } },
  { id: 'a3-rings', group: 'A', level: 'hard', language: 'en', title: 'A shader "Rings" with two colours, also on a strip', eye: true, start: room('Rings', 'Table', 'Wall', 'strip Edge'),
    talk: ['Write me a shader of my own called Rings. Round rings run from the middle of the picture to the outside, in two colours that I can choose at two inputs. Begin with orange and dark blue. Show it on Wall.', 'The LED strip Edge takes its colours from the same picture.', 'As long as puck 2 lies on the table, the two colours are green and white. When it is gone they are orange and dark blue again.'],
    points: { code: { say: 'I wanted a shader with two inputs for the two colours.' }, colours: { say: 'I do not see orange and dark blue on Wall.' }, round: { say: 'These are no round rings around the middle.', needs: ['colours'] }, outside: { say: 'The rings do not run to the outside.', needs: ['round'] }, strip: { say: 'The strip Edge does not take its colours from the picture of my rings.', needs: ['colours'] }, other: { say: 'With puck 2 on the table the rings should be green and white.', needs: ['colours'] }, again: { say: 'When puck 2 is gone the first colours should come back.', needs: ['other'] } },
    async judge(j) {
      const own = ownNodes(j.project).filter(o => o.kind === 'shader').find(o => o.inputs.filter(i => i.kind === 'colour').length >= 2), r = await j.room({ eye: true }); j.is('code', !!own?.uses.some(u => used(u)), ownNodes(j.project).map(o => [o.kind, o.inputs]));
      const profile = (p: Pixels, a: number) => Array.from({ length: 60 }, (_, i) => { const far = 0.04 + i * 0.4 / 60, c = p.at(0.5 + Math.cos(a) * far * p.height / p.width, 0.5 + Math.sin(a) * far); return c[0] - c[2]; }), like = (a: number[], b: number[], by = 0) => { let s = 0, n = 0; for (let i = 0; i < a.length; i++) if (b[i + by] !== undefined) { s += Math.abs(a[i]! - b[i + by]!); n++; } return s / n; };
      const a = await r.see('Wall'), one = { warm: a.share('orange'), cold: a.share((r, g, b) => b > r + 12 && b < 180) }; j.is('colours', one.warm > 0.12 && one.cold > 0.12, one);
      const ways = [0.2, 1.4, 2.6, 3.9, 5.2].map(w => profile(a, w)), swing = Math.max(...ways[0]!) - Math.min(...ways[0]!), odd = Math.max(...ways.map(w => like(ways[0]!, w))); j.is('round', swing > 60 && odd < swing * 0.25, { swing, odd });
      await r.wait(70); const b = await r.see('Wall'), before = ways[0]!, now = profile(b, 0.2), best = Array.from({ length: 13 }, (_, i) => i - 6).map(by => ({ by, far: like(before, now, by) })).reduce((x, y) => (y.far < x.far ? y : x)); j.is('outside', best.by > 0, best);
      const s = await r.on('Edge'), px = s.leds === null ? await r.see('Edge') : null; j.is('strip', s.codes.length > 0 && !!px && !px.empty, { codes: s.codes });
      await r.place(2); await r.wait(1500); const c = await r.see('Wall'), two = { green: c.share('green'), white: c.share('white'), orange: c.share('orange') }; j.is('other', two.green > 0.1 && two.white > 0.1 && two.orange < 0.05, two);
      await r.lift(2); await r.wait(1500); const d = await r.see('Wall'); j.is('again', d.share('orange') > 0.12 && d.share('green') < 0.05, { orange: d.share('orange') });
    } },
  { id: 'a4-stones', group: 'A', level: 'hard', language: 'en', title: 'A node "Stones" for the table that glows and tells', eye: true, start: room('Stones', 'Table', 'Wall'),
    talk: ['I want a node of my own for the table. Ten grey round stones lie on the table, not on top of each other. When I touch a stone it becomes yellow and stays yellow.', 'The screen Wall says "Find three stones". When three stones are yellow, it says "Well done".', 'After 6 seconds all begins again: the stones are grey and Wall says "Find three stones".'],
    points: { stones: { say: 'I do not see ten stones on the table.' }, find: { say: 'Wall should say "Find three stones" at the start.' }, touch: { say: 'A stone that I touch does not become yellow.', needs: ['stones'] }, stays: { say: 'The first stone does not stay yellow when I touch the next one.', needs: ['touch'] }, two: { say: 'Two stones are not enough: Wall must not say "Well done" yet.', needs: ['done'] }, done: { say: 'I touched three stones and Wall does not say "Well done".', needs: ['find'] }, again: { say: 'After 6 seconds Wall should say "Find three stones" again, and all stones should be grey.', needs: ['done', 'touch'] } },
    async judge(j) {
      const r = await j.room({ eye: true }), yellow = (p: Pixels) => p.blobs().filter(b => b.colour[0] > b.colour[2] + 60 && b.colour[1] > b.colour[2] + 40).length, wall = async (re: RegExp) => says(await r.on('Wall'), re);
      const p = await r.see('Table'), n = p.blobs().filter(b => b.share < 0.1).length; j.is('stones', n >= 10 && n <= 12, n); j.is('find', await wall(/find three stones/i));
      const yellows: number[] = [yellow(p)], done: boolean[] = [], all = await touchThings(r, p, 3, async () => { await r.wait(700); yellows.push(yellow(await r.see('Table'))); done.push(await wall(/well done/i)); });
      j.is('touch', yellows[0] === 0 && (yellows[1] ?? 0) >= 1, { all, yellows }); j.is('stays', (yellows[2] ?? 0) >= 2, yellows); j.is('two', all >= 2 && !done[0] && !done[1], done); j.is('done', done[2] === true, done);
      const back = done[2] ? await r.until(l => says(l.outputs.Wall, /find three stones/i) && !says(l.outputs.Wall, /well done/i), 8000) : null; await r.wait(800); const left = yellow(await r.see('Table')); j.is('again', back !== null && back > 3 && back < 7.5 && left === 0, { back, left });
    } },
  { id: 'a5-card', group: 'A', level: 'medium', language: 'en', title: 'A node "Name card", used twice with other words and colours', eye: true, start: room('Cards', 'Left', 'Right'),
    talk: ['Make a node of my own, "Name card". It has two inputs, Title and Colour, and it shows the title large and white on a ground of that colour. Use it two times: the screen Left says "Sea" on blue, the screen Right says "Fire" on red.', 'Both titles should breathe: slowly get a little larger and smaller, all the time.'],
    points: { node: { say: 'I do not find a node of my own with the inputs Title and Colour.' }, twice: { say: 'I wanted to use the same node two times, not two different ones.', needs: ['node'] }, sea: { say: 'The screen Left should say "Sea".' }, fire: { say: 'The screen Right should say "Fire".' }, blue: { say: 'The ground of Left is not blue.', needs: ['sea'] }, red: { say: 'The ground of Right is not red.', needs: ['fire'] }, large: { say: 'The titles are too small, or they are cut off.', needs: ['sea', 'fire'] }, breathes: { say: 'The titles do not get larger and smaller.', needs: ['large'] } },
    async judge(j) {
      const own = ownNodes(j.project).filter(o => has(o.inputs, /title|text|name/i, 'text') && has(o.inputs, /colou?r/i, 'colour')), r = await j.room({ eye: true }); j.is('node', own.length > 0, ownNodes(j.project).map(o => [o.name, o.inputs])); j.is('twice', own.some(o => o.uses.filter(u => used(u)).length >= 2), own.map(o => o.uses.length));
      j.is('sea', says(await r.on('Left'), /\bsea\b/i) && !says(await r.on('Left'), /fire/i)); j.is('fire', says(await r.on('Right'), /\bfire\b/i) && !says(await r.on('Right'), /\bsea\b/i));
      const l: Pixels[] = [], q: Pixels[] = []; for (let i = 0; i < 9; i++) { l.push(await r.see('Left')); q.push(await r.see('Right')); await r.wait(i < 5 ? 700 : 1300); }
      j.is('blue', l[0]!.share('blue') > 0.6, l[0]!.share('blue')); j.is('red', q[0]!.share('red') > 0.6, q[0]!.share('red'));
      const sizes = [l, q].map(s => s.map(p => p.box('white'))); j.is('large', sizes.flat().every(b => b.h > 0.07 && b.x > 0.005 && b.y > 0.005 && b.x + b.w < 0.995 && b.y + b.h < 0.995), sizes.map(s => s[0]));
      const swing = sizes.map(s => { const w = s.map(b => b.w); let turns = 0; for (let i = 2; i < w.length; i++) if (Math.sign(w[i]! - w[i - 1]!) * Math.sign(w[i - 1]! - w[i - 2]!) < 0) turns++; return { by: Math.max(...w) / Math.max(0.001, Math.min(...w)), turns }; }); j.is('breathes', swing.every(s => s.by > 1.02 && s.by < 2.5 && s.turns >= 1), swing);
    } },
];
void lit;
