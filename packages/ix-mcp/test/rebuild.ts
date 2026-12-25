// The test project as a list of calls, as Claude would make it: parts first, then the project.
import type { Desk } from './help.ts';

const pic = (name: string) => ({ name, kind: 'picture' }), OUT = [pic('3D Scene'), { name: 'Strip', kind: 'number' }, pic('Wall'), { name: 'finished', kind: 'event' }];
const wires = (graph: string, list: string) => list.split('; ').map(l => { const [from, to] = l.split(' > ').map(x => { const i = x.indexOf('.'); return [x.slice(0, i), x.slice(i + 1)]; }); return { do: 'connect', graph, from, to }; });
const node = (graph: string, id: string, use: string, more: object = {}) => ({ do: 'addNode', graph, id, node: { use, ...more } });
const block = (id: string, name: string, inputs: object[] = []) => ({ do: 'addPart', as: 'block', part: { id, name, inputs, outputs: OUT } });
const channel = (id: string, name: string, start: number, min: number, max: number, more: object = {}) => ({ do: 'setChannel', id, channel: { name, kind: 'number', start, min, max, of: 'table', write: 'all', ...more } });

export const STEPS: [string, object[]][] = [
  ['Room and channels', [
    { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } }, { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setOutput', id: 'side', output: { kind: 'screen', name: 'SideScreen', width: 1920, height: 1080 } },
    { do: 'setOutput', id: 'strip', output: { kind: 'strip', name: 'Strip', count: 120, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } },
    channel('hour', 'light/hour', 10.9, 0, 24, { unit: 'h' }), channel('screen', 'room/screen', 0, 0, 1), channel('speed', 'sea/speed', 0.5, 0, 4), channel('score', 'game/score', 0, 0, 100, { write: 'logic' })]],
  ['Block Water', [block('water', 'Water'), node('block:water', 'lfo', 'artlux/lfo@1', { in: { Speed: { channel: 'speed' } } }), node('block:water', 'mul', 'artlux/multiply@1', { in: { B: { value: 1.5 } } }), ...wires('block:water', 'lfo.Wave > mul.A; mul.Result > out.Strip')]],
  ['Block Stones', [block('stones', 'Stones', [{ name: 'Film 1', kind: 'content' }, { name: 'Film 2', kind: 'content' }, { name: 'Time Of Day', kind: 'number' }]), node('block:stones', 'tl', 'artlux/timeline@1', { set: { Length: 10000 } }), node('block:stones', 'light', 'artlux/hour-to-value@1'),
    ...wires('block:stones', 'in.start > tl.Start; in.Film 1 > tl.Film 1; in.Film 2 > tl.Film 2; in.Time Of Day > light.Hour; light.Value > out.Strip; tl.Picture > out.Wall; tl.Finished > out.finished')]],
  ['Block Quiz', [block('quiz', 'Quiz'), node('block:quiz', 'square', 'artlux/button@1', { name: 'Square' }), node('block:quiz', 'circle', 'artlux/button@1', { name: 'Circle' }), node('block:quiz', 'au', 'automata', { name: 'QuizLogic' })]],
  // The states one by one, into a machine that is already there.
  ['Quiz: its states', [['ask', 'Ask'], ['ok', 'Right'], ['again', 'Again'], ['done', 'Done']].map(([id, name]) => ({ do: 'addState', machine: { graph: 'block:quiz', node: 'au' }, id, state: { name, ...(id === 'done' && { end: true }), ...(id === 'ok' && { sets: [{ channel: 'score', add: 1 }],
    inside: { first: 'p1', states: { p1: { name: 'Page 1' }, p2: { name: 'Page 2' }, end: { name: 'End', end: true } }, arrows: [{ id: 'r1', from: 'p1', to: 'p2', when: { after: 2000 } }, { id: 'r2', from: 'p2', to: 'end', when: { after: 2000 } }] } }) } }))],
  ['Quiz: its arrows', [...[{ id: 'q1', from: 'ask', to: 'ok', when: { word: 'right' } }, { id: 'q2', from: 'ask', to: 'again', when: { word: 'wrong' } }, { id: 'q3', from: 'again', to: 'ask', when: { after: 3000 } }, { id: 'q4', from: 'ok', to: 'done', when: { states: 'finished' } }].map(arrow => ({ do: 'addArrow', machine: { graph: 'block:quiz', node: 'au' }, arrow })),
    ...wires('block:quiz', 'square.Pressed > au.right; circle.Pressed > au.wrong; au.finished > out.finished')]],
  ['Puck UI', [{ do: 'addPart', as: 'puck', part: { id: 'menu', name: 'PuckUI', outputs: [{ name: 'Start', kind: 'event' }, pic('Puck UI')] } },
    ...[['start', 'Start', 'Menu'], ['light', 'Light', 'Menu'], ['back', 'Back', 'Light']].map(([id, name, page]) => node('puck:menu', id!, 'artlux/button@1', { name, set: { 'On Page': page } })), node('puck:menu', 'hour', 'artlux/dial@1', { name: 'Hour', set: { 'On Page': 'Light', Channel: 'hour' } }), node('puck:menu', 'page', 'artlux/puck-page@1'),
    node('puck:menu', 'pages', 'automata', { name: 'Pages', machine: { first: 'm', states: { m: { name: 'Menu' }, l: { name: 'Light' } }, arrows: [{ id: 'm1', from: 'm', to: 'l', when: { word: 'light' } }, { id: 'm2', from: 'l', to: 'm', when: { word: 'back' } }, { id: 'm3', from: 'l', to: 'm', when: { after: 20000 } }] } }),
    ...wires('puck:menu', 'start.Pressed > out.Start; light.Pressed > pages.light; back.Pressed > pages.back; pages.State > page.Page; page.Puck UI > out.Puck UI')]],
  ['The project', [...['dunes', 'sea', 'forest'].map(f => node('root', f, 'artlux/video-file@1', { name: `${f}.mp4`, set: { File: `assets/${f}.mp4` } })), node('root', 'puck', 'puck:menu'), node('root', 'water', 'block:water'), node('root', 'day', 'block:stones', { in: { 'Time Of Day': { channel: 'hour' } } }), node('root', 'eve', 'block:stones', { name: 'StonesEvening', in: { 'Time Of Day': { channel: 'hour' } } }), node('root', 'quiz', 'block:quiz'),
    node('root', 'logic', 'automata', { name: 'Logic', machine: { first: 'rest', states: { rest: { name: 'Rest', play: 'water' }, day: { name: 'Day', play: 'day' }, eve: { name: 'Evening', play: 'eve' }, quiz: { name: 'Quiz', play: 'quiz' } }, arrows: [
      { id: 'a1', from: 'rest', to: 'eve', when: { word: 'start' }, if: { all: [{ channel: 'hour', op: 'above', value: 17 }] } }, { id: 'a2', from: 'rest', to: 'day', when: { word: 'start' } }, { id: 'a3', from: 'day', to: 'quiz', when: { block: 'finished' } }, { id: 'a4', from: 'eve', to: 'quiz', when: { block: 'finished' } }, { id: 'a5', from: 'quiz', to: 'rest', when: { block: 'finished' } }] } }),
    node('root', 'table', 'artlux/table@1', { set: { Output: 'table' } }), node('root', 'strip', 'artlux/led-strip@1', { set: { Output: 'strip' } }), node('root', 'switch', 'artlux/switch@1', { in: { Which: { channel: 'screen' } } }), node('root', 'wall', 'artlux/screen@1', { name: 'Wall', set: { Output: 'wall' } }), node('root', 'side', 'artlux/screen@1', { name: 'SideScreen', set: { Output: 'side' } }),
    ...wires('root', 'puck.Start > logic.start; dunes.Film > day.Film 1; sea.Film > day.Film 2; forest.Film > eve.Film 1; sea.Film > eve.Film 2; logic.3D Scene > table.3D Scene; puck.Puck UI > table.Puck UI; logic.Strip > strip.Colour; logic.Wall > switch.In; switch.Left > wall.Picture; switch.Right > side.Picture')]],
];

export async function rebuild(d: Desk): Promise<void> {
  await d.edit([{ do: 'addNode', graph: 'root', id: 'x', node: { use: 'artlux/lfo@1' } }]); await d.ok('undo');
  for (const [why, edits] of STEPS) await d.edit(edits, why);
}
