// One small project that every package tests against. Neutral on purpose. Written by hand, in the real format.
import type { Arrow, Channel, Graph, GraphNode, Machine, Part, Pin, Project, State } from './document.ts';

const n = (use: string, x: number, y: number, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, y], ...more });
const st = (name: string, x: number, y: number, more: Partial<State> = {}): State => ({ name, at: [x, y], ...more });
const w = (list: string): Graph['wires'] => list.trim().split(/\s*;\s*/).map(l => {
  const pin = (p: string): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; };
  const i = l.indexOf(' > ');
  return { from: pin(l.slice(0, i)), to: pin(l.slice(i + 3)) };
});
const OUT: Pin[] = [{ name: '3D Scene', kind: 'picture' }, { name: 'Strip', kind: 'number' }, { name: 'Wall', kind: 'picture' }, { name: 'finished', kind: 'event' }];
const ar = (id: string, from: string, to: string, when: Arrow['when'], more: Partial<Arrow> = {}): Arrow => ({ id, from, to, when, ...more });

const water: Part = { format: 1, id: 'water', name: 'Water', inputs: [], outputs: OUT, graph: {
  nodes: { in: n('in', 0, 0), lfo: n('artlux/lfo@1', 0, 104, { in: { Speed: { channel: 'speed' } } }), mul: n('artlux/multiply@1', 216, 104, { in: { B: { value: 1.5 } } }), out: n('out', 432, 64) },
  wires: w('lfo.Wave > mul.A; mul.Result > out.Strip') } };

const stones: Part = { format: 1, id: 'stones', name: 'Stones',
  inputs: [{ name: 'Film 1', kind: 'content' }, { name: 'Film 2', kind: 'content' }, { name: 'Time Of Day', kind: 'number' }], outputs: OUT,
  graph: { nodes: { in: n('in', 0, 0), tl: n('artlux/timeline@1', 216, 0, { set: { Length: 10000 } }), light: n('artlux/hour-to-value@1', 216, 296), out: n('out', 648, 24) },
    wires: w('in.start > tl.Start; in.Film 1 > tl.Film 1; in.Film 2 > tl.Film 2; in.Time Of Day > light.Hour; light.Value > out.Strip; tl.Picture > out.Wall; tl.Finished > out.finished') } };

const right: Machine = { first: 'p1', states: { p1: st('Page 1', 0, 0), p2: st('Page 2', 208, 0), end: st('End', 416, 0, { end: true }) },
  arrows: [ar('r1', 'p1', 'p2', { after: 2000 }), ar('r2', 'p2', 'end', { after: 2000 })] };
const quiz: Part = { format: 1, id: 'quiz', name: 'Quiz', inputs: [], outputs: OUT, graph: {
  nodes: { in: n('in', 0, 0), square: n('artlux/button@1', 0, 112, { name: 'Square' }), circle: n('artlux/button@1', 0, 200, { name: 'Circle' }), out: n('out', 1072, 0),
    au: n('automata', 232, 0, { name: 'QuizLogic', machine: { first: 'ask',
      states: { ask: st('Ask', 0, 0), again: st('Again', 0, 144), ok: st('Right', 208, 0, { inside: right, sets: [{ channel: 'score', add: 1 }] }), done: st('Done', 424, 0, { end: true }) },
      arrows: [ar('q1', 'ask', 'ok', { word: 'right' }), ar('q2', 'ask', 'again', { word: 'wrong' }), ar('q3', 'again', 'ask', { after: 3000 }), ar('q4', 'ok', 'done', { states: 'finished' })] } }) },
  wires: w('square.Pressed > au.right; circle.Pressed > au.wrong; au.finished > out.finished') } };

const menu: Part = { format: 1, id: 'menu', name: 'PuckUI', inputs: [], outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: {
  nodes: { start: n('artlux/button@1', 0, 0, { name: 'Start', set: { 'On Page': 'Menu' } }), light: n('artlux/button@1', 0, 96, { name: 'Light', set: { 'On Page': 'Menu' } }), back: n('artlux/button@1', 0, 192, { name: 'Back', set: { 'On Page': 'Light' } }),
    hour: n('artlux/dial@1', 0, 288, { name: 'Hour', set: { 'On Page': 'Light', Channel: 'hour' } }), page: n('artlux/puck-page@1', 648, 104), out: n('out', 864, 24),
    pages: n('automata', 232, 104, { name: 'Pages', machine: { first: 'm', states: { m: st('Menu', 0, 48), l: st('Light', 208, 48) },
      arrows: [ar('m1', 'm', 'l', { word: 'light' }), ar('m2', 'l', 'm', { word: 'back' }), ar('m3', 'l', 'm', { after: 20000 })] } }) },
  wires: w('start.Pressed > out.Start; light.Pressed > pages.light; back.Pressed > pages.back; pages.State > page.Page; page.Puck UI > out.Puck UI') } };

const ch = (name: string, start: number, min: number, max: number, more: Partial<Channel> = {}): Channel => ({ name, kind: 'number', start, min, max, of: 'table', write: 'all', ...more });

/** Rest → Day or Evening → Quiz → Rest. The same block *Stones* is used twice, with other films. A fresh copy each time: a test may freeze or change it. */
export const autumn = (): Project => structuredClone<Project>({
  format: 1, name: 'Autumn table',
  channels: { hour: ch('light/hour', 10.9, 0, 24, { unit: 'h' }), screen: ch('room/screen', 0, 0, 1), speed: ch('sea/speed', 0.5, 0, 4), score: ch('game/score', 0, 0, 100, { write: 'logic' }) },
  blocks: { water, stones, quiz }, pucks: { menu },
  room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'SideScreen', width: 1920, height: 1080 },
    strip: { kind: 'strip', name: 'Strip', count: 120, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } } },
  root: { nodes: {
    dunes: n('artlux/video-file@1', 0, 250, { name: 'dunes.mp4', set: { File: 'assets/dunes.mp4' } }), sea: n('artlux/video-file@1', 0, 330, { name: 'sea.mp4', set: { File: 'assets/sea.mp4' } }), forest: n('artlux/video-file@1', 0, 410, { name: 'forest.mp4', set: { File: 'assets/forest.mp4' } }),
    puck: n('puck:menu', 208, 0), water: n('block:water', 208, 104), day: n('block:stones', 208, 184, { in: { 'Time Of Day': { channel: 'hour' } } }), eve: n('block:stones', 208, 336, { name: 'StonesEvening', in: { 'Time Of Day': { channel: 'hour' } } }), quiz: n('block:quiz', 208, 488),
    logic: n('automata', 432, 128, { name: 'Logic', machine: { first: 'rest',
      states: { rest: st('Rest', 0, 120, { play: 'water' }), day: st('Day', 224, 0, { play: 'day' }), eve: st('Evening', 224, 240, { play: 'eve' }), quiz: st('Quiz', 440, 120, { play: 'quiz' }) },
      arrows: [ar('a1', 'rest', 'eve', { word: 'start' }, { if: { all: [{ channel: 'hour', op: 'above', value: 17 }] } }), ar('a2', 'rest', 'day', { word: 'start' }), ar('a3', 'day', 'quiz', { block: 'finished' }), ar('a4', 'eve', 'quiz', { block: 'finished' }), ar('a5', 'quiz', 'rest', { block: 'finished' })] } }),
    table: n('artlux/table@1', 1288, 0, { set: { Output: 'table' } }), strip: n('artlux/led-strip@1', 1288, 112, { set: { Output: 'strip' } }), switch: n('artlux/switch@1', 1080, 232, { in: { Which: { channel: 'screen' } } }),
    wall: n('artlux/screen@1', 1288, 208, { name: 'Wall', set: { Output: 'wall' } }), side: n('artlux/screen@1', 1288, 312, { name: 'SideScreen', set: { Output: 'side' } }) },
    wires: w('puck.Start > logic.start; dunes.Film > day.Film 1; sea.Film > day.Film 2; forest.Film > eve.Film 1; sea.Film > eve.Film 2; logic.3D Scene > table.3D Scene; puck.Puck UI > table.Puck UI; logic.Strip > strip.Colour; logic.Wall > switch.In; switch.Left > wall.Picture; switch.Right > side.Picture') },
});
