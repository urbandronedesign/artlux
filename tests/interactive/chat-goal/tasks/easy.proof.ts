import type { Project } from '@artlux/ix-contracts';
import { BLACK, but, cut, Make, machine, poster, RED, WHITE } from '../kit/make.ts';
import type { ArrowSpec } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { nothing as none } from './a.proof.ts';
import { buttons, pages } from './c.proof.ts';
import { EASY, TASKS as BOTH, welcome } from './easy.ts';

export const TASKS = BOTH;
const nothing = (id: string) => none(id, EASY), made = (project: Project) => ({ project });
const word = (text: string) => poster(new Make('Word').screen('Wall'), 'w', text).wire('wr.Picture > wall.Picture') as Make;
const said = (id: string, text: string) => but(welcome(), p => { p.root.nodes[id]!.in = { ...p.root.nodes[id]!.in, Text: { value: text } }; });
/** The same strip, but it samples a picture of a sheet. */
const sheet = (colour: typeof RED) => new Make('Red').screen('Wall').strip('Lamp').add('v', 'renderer-2d', { Background: colour, Transparent: false }).wire('v.Picture > lamp.Picture').project;
const onSheet = (height: number) => new Make('Film').screen('Wall').add('f', 'video-file', { File: 'assets/waves.mp4' }).add('p', 'timeline', { Length: 8000, Loop: true }).add('d', 'draw-picture', { Height: height }).add('v', 'renderer-2d', { Background: BLACK, Transparent: false }).wire('f.Film > p.Film 1; p.Picture > d.Picture; d.Layer > v.Layers; v.Picture > wall.Picture').project;
const big = (o: Parameters<typeof poster>[3]) => (poster(new Make('Word').screen('Wall'), 'w', 'Hello', o).wire('wr.Picture > wall.Picture') as Make).project;
const strip = (colour: typeof RED) => but(new Make('Red').screen('Wall').strip('Lamp').project, p => { p.root.nodes.lamp!.in = { Colour: { value: colour } }; });
const film = (loop: boolean, file = 'assets/waves.mp4') => new Make('Film').screen('Wall').add('f', 'video-file', { File: file }).add('p', 'timeline', { Length: 8000, Loop: loop }).wire('f.Film > p.Film 1; p.Picture > wall.Picture').project;
const two = (a: string, b: string, arrows: ArrowSpec[], more?: (m: Make) => void) => { const m = pages(new Make('Two').table().screen('Wall'), { a, b }); more?.(m); return m.logic('logic', 'Logic', machine({ a: [a, 'a'], b: [b, 'b'] }, arrows)).wire('logic.Picture > wall.Picture'); };
const sw = (arrows: ArrowSpec[]) => two('Off', 'On', arrows, m => buttons(m, 'menu', 'Menu', 1, { '': ['Switch'] })).wire('menuui.Switch > logic.Switch').project;
const here = (arrows: ArrowSpec[]) => two('Where are you?', 'I see you', arrows, m => m.add('puck', 'puck', { Which: '1' })).wire('puck.Placed > logic.Placed; puck.Lifted > logic.Lifted').project;
const turn = (to: number) => new Make('Turn').table().strip('Lamp').add('puck', 'puck', { Which: '1' }).add('r', 'map-range', { 'Out Max': to }).add('c', 'value-to-colour', { Colours: 2 }).wire('puck.Turns > r.Input; r.Output > c.Value; c.Colour > lamp.Colour').project;

const glow = () => new Make('Turn').table().strip('Lamp').add('puck', 'puck', { Which: '1' }).add('r', 'map-range').add('c', 'value-to-colour', { Colours: 2 }).add('v', 'renderer-2d', { Transparent: false }).wire('puck.Turns > r.Input; r.Output > c.Value; c.Colour > v.Background; v.Picture > lamp.Picture').project;

const E: Record<string, () => Proof> = {
  'e1-word': () => ({ right: { text: made(word('Hello').project) }, wrong: [...nothing('e1-word'), { why: 'tiny', made: made(big({ size: 24 })), misses: ['large'] }, { why: 'black on black', made: made(big({ colour: BLACK, ground: BLACK })), misses: ['large'] }, { why: 'red', made: made(big({ colour: RED })), misses: ['large'] }, { why: 'another word', made: made(word('Hallo').project), misses: ['word', 'large', 'stays', 'sound'] }, { why: 'no wire to the screen', made: made(cut(word('Hello').project, 'wr', 'wall')), misses: ['word', 'large', 'stays', 'sound'] }] }),
  'e2-change': () => ({ right: { text: made(said('wt', 'Good morning')) }, wrong: [{ why: 'an empty project', made: made(new Make('New').project), misses: 'all' }, { why: 'the beginning, untouched', made: made(welcome()), misses: ['new', 'old', 'rest', 'sound'] },
    { why: 'the wrong text was changed', made: made(said('hours', 'Good morning')), misses: ['old', 'rest'] }, { why: 'all made anew, and the rest is lost', made: made(word('Good morning').project), misses: ['rest'] }] }),
  'e3-red': () => ({ right: { colour: made(strip(RED)), picture: made(sheet(RED)) }, wrong: [...nothing('e3-red'), { why: 'a white picture', made: made(sheet(WHITE)), misses: ['red', 'stays', 'sound'] }, { why: 'white', made: made(strip(WHITE)), misses: ['red', 'stays', 'sound'] }, { why: 'black', made: made(strip(BLACK)), misses: ['red', 'stays', 'sound'] }] }),
  'e4-film': () => ({ right: { film: made(film(true)), sheet: made(onSheet(1000)) }, wrong: [...nothing('e4-film'), { why: 'small on a sheet', made: made(onSheet(400)), misses: ['all'] }, { why: 'it plays once', made: made(film(false)), misses: ['again'] }, { why: 'another film', made: made(film(true, 'assets/embers.mp4')), misses: ['film', 'all', 'plays', 'again', 'sound'] }] }),
  'e5-button': () => ({ right: { states: made(sw([['a', 'b', 'Switch'], ['b', 'a', 'Switch']])) }, wrong: [...nothing('e5-button'), { why: 'it stays on', made: made(sw([['a', 'b', 'Switch']])), misses: ['again'] }, { why: 'the button is not wired', made: made(cut(sw([['a', 'b', 'Switch'], ['b', 'a', 'Switch']]), 'menuui.Switch', 'logic')), misses: ['on', 'again'] }] }),
  'e6-turn': () => ({ right: { turns: made(turn(1)), picture: made(glow()) }, wrong: [...nothing('e6-turn'), { why: 'only half as bright', made: made(turn(0.4)), misses: ['full'] }, { why: 'the puck is not wired', made: made(cut(turn(1), 'puck', 'r')), misses: 'all' }] }),
  'e7-times': () => ({ right: { states: made(two('Day', 'Night', [['a', 'b', 3], ['b', 'a', 3]]).project) }, wrong: [...nothing('e7-times'), { why: 'too quick', made: made(two('Day', 'Night', [['a', 'b', 1], ['b', 'a', 1]]).project), misses: ['three'] }, { why: 'it ends at Night', made: made(two('Day', 'Night', [['a', 'b', 3]]).project), misses: ['both', 'three', 'ever', 'sound'] }] }),
  'e8-here': () => ({ right: { states: made(here([['a', 'b', 'Placed'], ['b', 'a', 'Lifted']])) }, wrong: [...nothing('e8-here'), { why: 'it stays', made: made(here([['a', 'b', 'Placed'], ['a', 'b', 'Lifted']])), misses: ['gone', 'twice'] }] }),
};
// The judge is the same in both languages, so it is proven once.
export const PROOFS: Record<string, () => Proof> = { ...E, ...Object.fromEntries(Object.entries(E).map(([k, f]) => [`${k}-fr`, f])) };
