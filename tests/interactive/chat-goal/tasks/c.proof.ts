import type { Id, Project } from '@artlux/ix-contracts';
import { BLACK, BLUE, but, cut, GREEN, Make, machine, PICTURE, pin, poster, RED, WHITE } from '../kit/make.ts';
import type { ArrowSpec, StateSpec } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { nothing as none, slider } from './a.proof.ts';
import { C } from './c.ts';

const nothing = (id: string) => none(id, C);
/** One block with a text for each page, and the nodes that play them. */
export const pages = (m: Make, texts: Record<Id, string>, size = 150): Make => { for (const [id, text] of Object.entries(texts)) m.block(id, `Page ${id}`, { out: [PICTURE] }, d => { const lines = text.split('\n'); lines.forEach((t, i) => d.add(`t${i}`, 'text-2d', { Text: t, Size: i ? size * 0.6 : size, At: { x: 0, y: (i - (lines.length - 1) / 2) * size * 1.1 } })); d.add('r', 'renderer-2d', { Transparent: false }).wire(`${lines.map((_, i) => `t${i}.Layer > r.Layers`).join('; ')}; r.Picture > out.Picture`); }).add(id, `block:${id}`); return m; };
/** A puck with buttons: on the page `''` those that are always there. Each gives an event of its name. */
export const buttons = (m: Make, id: string, name: string, puck: 1 | 2, on: Record<string, string[]>, page?: string): Make => { const all = Object.entries(on).flatMap(([p, l]) => l.map((b, i) => ({ p, b, id: `b${p.replace(/\W/g, '')}${i}` }))), names = [...new Set(all.map(x => x.b))];
  return m.puckUI(id, name, { ...(page && { in: [pin('Page', 'text', page)] }), out: names.map(n => pin(n, 'event')) }, d => { for (const x of all) d.add(x.id, 'button', { Text: x.b, ...(x.p && { 'On Page': x.p }) }, { name: x.b }); d.add('p', 'puck-page', { Otherwise: 'Page' }).wire(`${all.map(x => `${x.id}.Pressed > out.${x.b}`).join('; ')}; p.Puck UI > out.Puck UI${page ? '; in.Page > p.Page' : ''}`); }).add(`${id}ui`, `puck:${id}`, {}, { puck }).wire(`${id}ui.Puck UI > table.Puck UI`); };
const plays = (o: Record<Id, string>): Record<Id, StateSpec> => Object.fromEntries(Object.entries(o).map(([id, name]) => [id, [name, id]]));

// ── c1 ──
const P1 = { begin: 'Touch to begin', morning: 'Morning', noon: 'Noon', evening: 'Evening', bye: 'Goodbye' };
const c1 = (arrows: ArrowSpec[], menu: Record<string, string[]> = { Begin: ['Start'], Page: ['Next'] }) => { const m = pages(new Make('Pages').table().screen('Wall'), P1); buttons(m, 'menu', 'Menu', 1, menu, 'Page').logic('logic', 'Logic', machine({ ...plays(P1), begin: ['Begin', 'begin'] }, arrows)); return m.wire(`logic.Picture > wall.Picture; logic.State > menuui.Page; ${[...new Set(Object.values(menu).flat())].filter(w => arrows.some(a => a[2] === w)).map(w => `menuui.${w} > logic.${w}`).join('; ')}`).project; };
const GO1: ArrowSpec[] = [['begin', 'morning', 'Start', 0.3], ['morning', 'noon', 4, 0.3], ['noon', 'evening', 4, 0.3], ['evening', 'bye', 4, 0.3], ['bye', 'begin', 3, 0.3], ['morning', 'noon', 'Next', 0.3], ['noon', 'evening', 'Next', 0.3], ['evening', 'bye', 'Next', 0.3]];

// ── c2 ──
const c2 = (f: { lift?: boolean; zero?: boolean } = {}) => { const { lift = true, zero = true } = f, m = new Make('Two pucks').table().screen('Wall').strip('Left').strip('Right').channel('colour', 'colour', BLACK).channel('light', 'number', 0, { min: 0, max: 1 }).channel('says', 'text', 'Choose a colour');
  m.puckUI('choose', 'Colours', { out: ['Red', 'Green', 'Blue'].map(n => pin(n, 'event')) }, d => d.add('menu', 'radial-menu', { Items: 'Red\nGreen\nBlue' }).add('p', 'puck-page', { Otherwise: 'Page' }).wire('menu.Red > out.Red; menu.Green > out.Green; menu.Blue > out.Blue; p.Puck UI > out.Puck UI')).add('chooseui', 'puck:choose', {}, { puck: 1 }).wire('chooseui.Puck UI > table.Puck UI');
  slider(m, 'dim', 'light', 'Light', 2); const set = (to: typeof RED, says: string) => ({ sets: [{ channel: 'colour', to }, { channel: 'says', to: says }] }), all = ['none', 'red', 'green', 'blue'];
  m.add('p1', 'puck', { Which: '1' }).add('p2', 'puck', { Which: '2' }).logic('one', 'Colour', machine({ none: ['None', undefined, set(BLACK, 'Choose a colour')], red: ['Red', undefined, set(RED, 'Red')], green: ['Green', undefined, set(GREEN, 'Green')], blue: ['Blue', undefined, set(BLUE, 'Blue')] }, [...['Red', 'Green', 'Blue'].flatMap(w => all.filter(s => s !== w.toLowerCase()).map((s): ArrowSpec => [s, w.toLowerCase(), w])), ...(lift ? all.slice(1).map((s): ArrowSpec => [s, 'none', 'Lifted']) : [])]));
  m.logic('two', 'Light', machine({ away: ['Away', undefined, zero ? { sets: [{ channel: 'light', to: 0 }] } : {}], here: 'Here' }, [['away', 'here', 'Placed'], ['here', 'away', 'Lifted']])).add('white', 'value-to-colour', { Colours: 2, Value: { channel: 'light' } });
  poster(m, 'w', '').wire('chooseui.Red > one.Red; chooseui.Green > one.Green; chooseui.Blue > one.Blue; p2.Placed > two.Placed; p2.Lifted > two.Lifted; white.Colour > right.Colour; wr.Picture > wall.Picture'); if (lift) m.wire('p1.Lifted > one.Lifted'); const n = m.project.root.nodes; n.wt!.in = { Text: { channel: 'says' }, Size: { value: 150 } }; n.left!.in = { Colour: { channel: 'colour' } }; return m.project; };

// ── c3 ──
const P3 = { quiz: 'Quiz', q1: 'How many legs has a spider?\nA: 6\nB: 8\nC: 10', q2: 'Which planet is the largest?\nA: Mars\nB: Venus\nC: Jupiter', q3: 'What do bees make?\nA: Honey\nB: Milk\nC: Silk' };
const c3 = ({ limit = 10, reset = true, nested = false, add = 1 } = {}) => { const m = pages(new Make('Quiz').table().screen('Wall').channel('points', 'number', 0), P3, 90); buttons(m, 'keys', 'Keys', 1, { Quiz: ['Start'], Page: ['A', 'B', 'C'] }, 'Page');
  m.block('end', 'End', { in: [pin('Points', 'number', 0)], out: [PICTURE] }, d => poster(d, 'a', '').add('f', 'format-number', { After: ' of 3' }).wire('in.Points > f.Value; f.Text > at.Text; ar.Picture > out.Picture')).add('end', 'block:end', { }); m.project.root.nodes.end!.in = { Points: { channel: 'points' } };
  const plus = { sets: [{ channel: 'points', add }] }, right = { q1: 'B', q2: 'C', q3: 'A' } as Record<string, string>, next = ['q1', 'q2', 'q3', 'end'], states: Record<Id, StateSpec> = { quiz: ['Quiz', 'quiz', reset ? { sets: [{ channel: 'points', to: 0 }] } : {}], q1: ['Question 1', 'q1'], q2: ['Question 2', 'q2'], q3: ['Question 3', 'q3'], end: ['End', 'end'], ...Object.fromEntries(['q1', 'q2', 'q3'].map(q => [`${q}y`, [`Right ${q}`, undefined, plus] as StateSpec])) };
  const ask: ArrowSpec[] = ['q1', 'q2', 'q3'].flatMap((q, i): ArrowSpec[] => [...['A', 'B', 'C'].map((k): ArrowSpec => [q, k === right[q] ? `${q}y` : next[i + 1]!, k]), [`${q}y`, next[i + 1]!, 0.05], ...(limit ? [[q, next[i + 1]!, limit] as ArrowSpec] : [])]);
  if (!nested) m.logic('logic', 'Logic', machine(states, [['quiz', 'q1', 'Start'], ...ask, ['end', 'quiz', 6]]));
  // The other way: one state "Game" with the questions inside it.
  else { const { quiz, end, ...game } = states; m.logic('logic', 'Logic', machine({ quiz: quiz!, game: ['Game', undefined, { inside: machine({ ...game, over: ['Over', undefined, { end: true }] }, ask.map(([a, b, w]): ArrowSpec => [a, b === 'end' ? 'over' : b, w])) }], end: end! }, [['quiz', 'game', 'Start'], ['game', 'end', 'inside'], ['end', 'quiz', 6]])); }
  return m.wire('logic.Picture > wall.Picture; logic.State > keysui.Page; keysui.Start > logic.Start; keysui.A > logic.A; keysui.B > logic.B; keysui.C > logic.C').project; };

// ── c4 ──
const c4 = ({ one = false, white = true } = {}) => { const P = { day: 'Day', night: 'Night' }, m = pages(new Make('Lamp').table().screen('Wall').strip('Lamp').channel('lamp', 'colour', BLUE), P); buttons(m, 'menu', 'Menu', 1, { '': ['Change'] }).add('p2', 'puck', { Which: '2' });
  const lamp = (to: typeof BLUE) => ({ sets: [{ channel: 'lamp', to }] });
  if (one) m.logic('logic', 'All', machine({ day: ['Day', 'day', lamp(BLUE)], day2: ['Day 2', 'day', lamp(RED)], night: ['Night', 'night', lamp(BLUE)], night2: ['Night 2', 'night', lamp(RED)], w: ['White', 'day', lamp(WHITE)] }, [['day', 'day2', 3], ['day2', 'day', 3], ['night', 'night2', 3], ['night2', 'night', 3], ...['day', 'day2'].map((s): ArrowSpec => [s, 'night', 'Change']), ...['night', 'night2'].map((s): ArrowSpec => [s, 'day', 'Change']), ...['day', 'day2', 'night', 'night2'].map((s): ArrowSpec => [s, 'w', 'Placed']), ['w', 'day', 'Lifted']])).wire('p2.Placed > logic.Placed; p2.Lifted > logic.Lifted');
  else { m.logic('logic', 'Day', machine(plays(P), [['day', 'night', 'Change', 0.3], ['night', 'day', 'Change', 0.3]])).logic('light', 'Lamp', machine({ blue: ['Blue', undefined, lamp(BLUE)], red: ['Red', undefined, lamp(RED)], ...(white && { white: ['White', undefined, lamp(WHITE)] as StateSpec }) }, [['blue', 'red', 3], ['red', 'blue', 3], ...(white ? [['blue', 'white', 'Placed'], ['red', 'white', 'Placed'], ['white', 'blue', 'Lifted']] as ArrowSpec[] : [])])); if (white) m.wire('p2.Placed > light.Placed; p2.Lifted > light.Lifted'); }
  m.wire('menuui.Change > logic.Change; logic.Picture > wall.Picture'); m.project.root.nodes.lamp!.in = { Colour: { channel: 'lamp' } }; return m.project; };

// ── c5 ──
const c5 = ({ anew = true, count = true, deaf = true } = {}) => { const m = pages(new Make('Lock').table().screen('Wall').channel('mistakes', 'number', 0), { closed: 'Closed', open: 'Open', wrong: 'Wrong', wait: 'Wait' }); buttons(m, 'keys', 'Keys', 1, { '': ['A', 'B', 'C'] });
  const many = { value: { all: [{ channel: 'mistakes', op: 'above' as const, value: 2 }] }, already: true as const };
  m.logic('logic', 'Lock', machine({ closed: ['Closed', 'closed'], one: ['One right', 'closed'], two: ['Two right', 'closed'], open: ['Open', 'open', { sets: [{ channel: 'mistakes', to: 0 }] }], wrong: ['Wrong', 'wrong', { sets: [{ channel: 'mistakes', add: 1 }] }], wait: ['Wait', 'wait'], fresh: ['Fresh', undefined, { sets: [{ channel: 'mistakes', to: 0 }] }] },
    [['closed', 'one', 'B'], ['closed', 'wrong', 'A'], ['closed', 'wrong', 'C'], ['one', 'two', 'A'], ['one', 'wrong', 'B'], ['one', 'wrong', 'C'], ['two', 'open', 'C'], ['two', 'wrong', 'A'], ['two', 'wrong', 'B'], ['open', 'closed', 5], ...(count ? [['wrong', 'wait', 2, 0, { all: many.value.all }] as ArrowSpec] : []), ['wrong', anew ? 'closed' : 'one', 2], ['wait', 'fresh', 10], ['fresh', 'closed', 0.01], ...(deaf ? [] : [['wait', 'one', 'B'] as ArrowSpec])]));
  return m.wire('keysui.A > logic.A; keysui.B > logic.B; keysui.C > logic.C; logic.Picture > wall.Picture').project; };

const made = (project: Project) => ({ project });
export const PROOF_C: Record<string, () => Proof> = {
  'c1-pages': () => ({ right: { states: made(c1(GO1)) }, wrong: [...nothing('c1-pages'),
    { why: 'the button goes nowhere', made: made(cut(c1(GO1), 'menuui.Start', 'logic')), misses: ['start', 'order', 'times', 'end', 'buttons', 'next', 'twice'] },
    { why: 'it does not wait for the button', made: made(c1([['begin', 'morning', 2, 0.3], ...GO1])), misses: ['begin', 'start', 'order', 'times', 'end', 'buttons', 'next', 'twice', 'sound'] },
    { why: 'each page stays 2 seconds', made: made(c1(GO1.map(([a, b, w, f]): ArrowSpec => [a, b, w === 4 ? 2 : w!, f]))), misses: ['times'] },
    { why: 'Next is there and does nothing', made: made(c1(GO1.filter(a => a[2] !== 'Next'))), misses: ['next'] },
    { why: 'it stays at Goodbye', made: made(c1(GO1.filter(a => a[0] !== 'bye'))), misses: ['end', 'buttons', 'next', 'twice'] },
    { why: 'both buttons are always there', made: made(c1(GO1, { '': ['Start', 'Next'] })), misses: ['buttons', 'next'] }] }),
  'c2-two': () => ({ right: { states: made(c2()) }, wrong: [...nothing('c2-two'),
    { why: 'the colour stays when the puck is gone', made: made(c2({ lift: false })), misses: ['off1', 'fresh1'] }, { why: 'the light stays when puck 2 is gone', made: made(c2({ zero: false })), misses: ['off2'] },
    { why: 'the slider writes nothing', made: made(but(c2(), p => { p.root.nodes.white!.in = { Value: { value: 0 } }; })), misses: ['right', 'both', 'off1', 'fresh1', 'off2'] },
    { why: 'every puck has the menu', made: made(but(c2(), p => { delete p.root.nodes.dimui; p.root.wires = p.root.wires.filter(w => w.from[0] !== 'dimui'); delete p.root.nodes.chooseui!.puck; })), misses: ['slider', 'right', 'different', 'both', 'off1', 'fresh1', 'off2'] },
    { why: 'the menu is there and not wired', made: made(but(c2(), p => { p.root.wires = p.root.wires.filter(w => !(w.from[0] === 'chooseui' && w.to[0] === 'one')); })), misses: ['left', 'both', 'off1', 'fresh1', 'words'] }] }),
  'c3-quiz': () => ({ right: { 'a state for each question': made(c3()), 'states inside a state': made(c3({ nested: true })) }, wrong: [...nothing('c3-quiz'),
    { why: 'no time limit', made: made(c3({ limit: 0 })), misses: ['limit'] }, { why: 'the points are never set back', made: made(c3({ reset: false })), misses: ['zero', 'mixed', 'limit'] }, { why: 'nothing is counted', made: made(c3({ add: 0 })), misses: ['three', 'zero', 'mixed', 'limit', 'back'] },
    { why: 'the answers are not wired', made: made(but(c3(), p => { p.root.wires = p.root.wires.filter(w => !/^[ABC]$/.test(w.from[1])); })), misses: ['questions', 'answers', 'three', 'zero', 'mixed', 'limit', 'back'] }] }),
  'c4-lamp': () => ({ right: { 'two machines': made(c4()) }, wrong: [...nothing('c4-lamp'),
    { why: 'one machine for both: the button starts the lamp again', made: made(c4({ one: true })), misses: ['apart'] }, { why: 'puck 2 does nothing', made: made(c4({ white: false })), misses: ['white', 'anew'] },
    { why: 'the lamp is always blue', made: made(but(c4(), p => { p.root.nodes.lamp!.in = { Colour: { value: BLUE } }; })), misses: ['rhythm', 'apart', 'white', 'anew'] }] }),
  'c5-lock': () => ({ right: { states: made(c5()) }, wrong: [...nothing('c5-lock'),
    { why: 'after a mistake the first one still counts', made: made(c5({ anew: false })), misses: ['anew', 'after'] }, { why: 'it never waits', made: made(c5({ count: false })), misses: ['wait', 'deaf', 'after'] }, { why: 'the buttons work while it waits', made: made(c5({ deaf: false })), misses: ['deaf'] },
    { why: 'the words are there, no button is wired', made: made(cut(c5(), 'keysui', 'logic')), misses: ['open', 'shut', 'wrong', 'anew', 'wait', 'deaf', 'after'] }] }),
};
