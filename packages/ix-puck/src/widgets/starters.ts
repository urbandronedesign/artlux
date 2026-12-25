// Starters: whole pages that work at once, already wired. The nodes are ordinary ones, laid out as an author would, so that one learns from them and changes them.
import { NEW_FADE } from '@artlux/ix-contracts';
import type { Arrow, Edit, GraphNode, Id, InputValue, Part, Project, State, Value } from '@artlux/ix-contracts';
import { freshId, freshName, pagesOf, pathOf, right, showing } from '../design.ts';
import { thingsOf } from '../layout.ts';
import { below } from './add.ts';

interface Node { key: string; use: string; name?: string; set?: Record<string, Value>; in?: Record<string, InputValue> }
interface Leaf { name: string; things: Node[] }
/** `go`: from which page, on which event, to which page. `more`: nodes that nobody sees. */
interface Starter { channel?: { id: string; name: string; start: Value; kind: 'number' | 'text'; min?: number; max?: number; unit?: string }; pages: Leaf[]; go?: [from: number, node: string, pin: string, to: number][]; more?: Node[]; wires?: [string, string, string, string][] }

const n = (key: string, use: string, name?: string, set?: Record<string, Value>, input?: Record<string, Value>): Node => ({ key, use, ...(name && { name }), ...(set && { set }), ...(input && { in: Object.fromEntries(Object.entries(input).map(([k, value]) => [k, { value }])) }) });
const CARD = (key: string, name: string, Text: string) => n(key, 'card', name, {}, { Text }), back = (key: string, name = 'Back') => n(key, 'button', name);
export const STARTERS: Record<string, { name: string; about: string; tags: string[]; make: Starter }> = {
  menu: { name: 'Menu', about: 'A ring that leads to three pages', tags: ['pages', 'radial', 'navigation'], make: {
    pages: [{ name: 'Menu', things: [n('menu', 'radial-menu', 'Choose', { Items: 'Story\nFilms\nMusic' })] }, { name: 'Story', things: [CARD('story', 'Story', 'Here comes your story.'), back('back1')] }, { name: 'Films', things: [CARD('films', 'Films', 'Here come your films.'), back('back2')] }, { name: 'Music', things: [CARD('music', 'Music', 'Here comes your music.'), back('back3')] }],
    go: [[0, 'menu', 'Story', 1], [0, 'menu', 'Films', 2], [0, 'menu', 'Music', 3], [1, 'back1', 'Pressed', 0], [2, 'back2', 'Pressed', 0], [3, 'back3', 'Pressed', 0]] } },
  quiz: { name: 'Quiz', about: 'A question, four answers, right or wrong', tags: ['question', 'answers', 'game', 'test'], make: {
    pages: [{ name: 'Question', things: [CARD('question', 'Which animal is the largest?', 'Choose one of the four.'), n('answers', 'radial-menu', 'Answers', { Items: 'Horse\nMouse\nWhale\nLion' })] }, { name: 'Right', things: [CARD('right', 'Yes!', 'A blue whale is as long as three buses.'), back('again1', 'Once more')] }, { name: 'Wrong', things: [CARD('wrong', 'Not quite', 'There is a larger one.'), back('again2', 'Try again')] }],
    go: [[0, 'answers', 'Whale', 1], [0, 'answers', 'Horse', 2], [0, 'answers', 'Mouse', 2], [0, 'answers', 'Lion', 2], [1, 'again1', 'Pressed', 0], [2, 'again2', 'Pressed', 0]] } },
  hour: { name: 'Hour of the day', about: 'An arc sets the hour, a gauge shows its light', tags: ['time', 'sun', 'light', 'clock', 'value'], make: {
    channel: { id: 'hour', name: 'hour', kind: 'number', start: 9, min: 0, max: 24, unit: 'h' }, pages: [{ name: 'Hour', things: [n('hour', 'arc-slider', 'Hour', { Channel: '@', Middle: 0, Span: 200 }), n('light', 'gauge', 'Daylight', { Look: 'Round' })] }],
    more: [{ key: 'tovalue', use: 'hour-to-value', in: { Hour: { channel: '@' } } }], wires: [['tovalue', 'Value', 'light', 'Value']] } },
  timer: { name: 'Timer', about: 'Half a minute, then the next page', tags: ['countdown', 'time', 'clock', 'wait'], make: {
    pages: [{ name: 'Timer', things: [n('left', 'countdown', 'Time left', { Seconds: 30 }), n('start', 'button', 'Start')] }, { name: 'Time is up', things: [CARD('up', 'Time is up', 'What did you find?'), back('again', 'Once more')] }],
    more: [{ key: 'clock', use: 'animator', name: 'Clock', set: { Seconds: 30 } }], wires: [['start', 'Pressed', 'clock', 'Play'], ['clock', 'Value', 'left', 'Done']], go: [[0, 'clock', 'Finished', 1], [1, 'again', 'Pressed', 0]] } },
  story: { name: 'Story', about: 'Three cards, one after the other', tags: ['cards', 'text', 'read', 'pages', 'next'], make: {
    pages: [1, 2, 3].map(i => ({ name: `Card ${i}`, things: [CARD(`card${i}`, ['It begins', 'It goes on', 'It ends'][i - 1]!, ['Write the first part here.', 'Then the second part.', 'And how it ends.'][i - 1]!), ...(i > 1 ? [back(`back${i}`)] : []), n(`next${i}`, 'button', i < 3 ? 'Next' : 'Again')] })),
    go: [[0, 'next1', 'Pressed', 1], [1, 'next2', 'Pressed', 2], [2, 'next3', 'Pressed', 0], [1, 'back2', 'Pressed', 0], [2, 'back3', 'Pressed', 1]] } },
  gallery: { name: 'Picture gallery', about: 'Turn the puck, the next picture comes', tags: ['photos', 'images', 'carousel', 'turn', 'browse'], make: {
    channel: { id: 'picture', name: 'picture', kind: 'text', start: 'Photo 1' }, pages: [{ name: 'Gallery', things: [n('gallery', 'carousel', 'Pictures', { Items: 'Photo 1\nPhoto 2\nPhoto 3\nPhoto 4\nPhoto 5', Channel: '@' }), n('hint', 'arc-label', 'Turn the puck', { Side: 'Bottom' })] }] } },
};

/**
 * On an empty page it takes that page. On one that is not empty it makes its own, with a button that leads there and one that comes back:
 * what was there stays. All of it is one step to undo.
 */
export function addStarter(project: Project, part: Part, page: string, which: string): { edits: Edit[]; ids: Id[]; page: string } | null {
  const make = STARTERS[which]?.make;
  if (!make) return null;
  const { graph } = part, path = pathOf(part.id), p = pagesOf(graph), empty = !thingsOf(project, graph, page).length, taken: Record<string, unknown> = { ...graph.nodes }, edits: Edit[] = [], id = new Map<string, Id>(), at0 = below(graph), names = Object.values(graph.nodes).map(n => n.name ?? '');
  const fresh = (base: string) => { const i = freshId(taken, base); taken[i] = 0; return i; };
  // ── pages ──
  const home = page || p.names[0] || (empty ? '' : 'Page 1'), known = [...p.names.filter(Boolean), home].filter(Boolean), pages: string[] = [];
  make.pages.forEach((leaf, i) => { const name = i === 0 && empty && page ? page : freshName([...known, ...pages], leaf.name); pages.push(name); });
  const door = empty ? null : { name: freshName(names, STARTERS[which]!.name), id: fresh(which) }, exit = door ? fresh('leave') : null;
  // ── a channel ──
  let channel = '';
  if (make.channel) { const { id: want, name, kind, start, ...more } = make.channel; channel = freshId(project.channels, want); edits.push({ do: 'setChannel', id: channel, channel: { name: freshName(Object.values(project.channels).map(c => c.name), name), kind, start, ...more, of: 'table', write: 'all' } }); }
  // ── nodes: each page a column, in the order in which one sees them ──
  const put = (x: Node, at: [number, number], on: string | null) => {
    const i = fresh(x.key.replace(/\d+$/, '')), set: Record<string, Value> = { ...(on !== null && { 'On Page': on }), ...x.set }, inputs = x.in && Object.fromEntries(Object.entries(x.in).map(([k, v]) => [k, 'channel' in v ? { ...v, channel } : v]));
    if (set.Channel === '@') set.Channel = channel;
    id.set(x.key, i);
    edits.push({ do: 'addNode', graph: path, id: i, node: { use: `artlux/${x.use}@1`, ...(x.name && { name: x.name }), at, ...(Object.keys(set).length && { set }), ...(inputs && { in: inputs }) } satisfies GraphNode });
  };
  const button = (i: Id, name: string, at: [number, number], on: string) => edits.push({ do: 'addNode', graph: path, id: i, node: { use: 'artlux/button@1', name, at, set: { 'On Page': on } } });
  if (door) button(door.id, door.name, at0, home);
  const top = at0[1] + (door ? 192 : 0);
  make.pages.forEach((leaf, k) => leaf.things.forEach((x, i) => put(x, [at0[0] + k * 240, top + i * 240], pages[k]!)));
  if (exit) button(exit, 'Back', [at0[0], top + make.pages[0]!.things.length * 240], pages[0]!);
  const low = top + Math.max(...make.pages.map(l => l.things.length)) * 240 + 96;
  (make.more ?? []).forEach((x, i) => put(x, [at0[0] + i * 240, low], null));
  for (const [a, out, b, inp] of make.wires ?? []) edits.push({ do: 'connect', graph: path, from: [id.get(a)!, out], to: [id.get(b)!, inp] });
  // ── what leads from page to page ──
  const go: { from: string; node: Id; pin: string; to: string; word: string }[] = (make.go ?? []).map(([from, node, pin, to]) => ({ from: pages[from]!, node: id.get(node)!, pin, to: pages[to]!, word: pin === 'Pressed' || pin === 'Finished' ? node : pin }));
  if (door) go.unshift({ from: home, node: door.id, pin: 'Pressed', to: pages[0]!, word: which }, { from: pages[0]!, node: exit!, pin: 'Pressed', to: home, word: 'back' });
  const pageId = p.page ?? fresh('page');
  if (!p.page) edits.push(...showing(part, pageId, [Math.max(right(graph), at0[0] + pages.length * 240) + 240, 0]));
  if (go.length) {
    const m = p.machine?.machine, node = p.machine?.node ?? fresh('pages'), machine = { graph: path, node }, states = new Map(Object.entries(m?.states ?? {}).map(([k, s]) => [s.name, k])), all: Record<string, unknown> = { ...m?.states }, made: Record<Id, State> = {}, x = m ? Math.max(...Object.values(m.states).map(s => s.at[0])) + 208 : 0;
    [...(door ? [home] : []), ...pages].filter(s => !states.has(s)).forEach((name, i) => { const k = freshId(all, name); all[k] = 0; states.set(name, k); made[k] = { name, at: [x + i * 208, 48] }; });
    const ids: Record<string, unknown> = Object.fromEntries((m?.arrows ?? []).map(a => [a.id, 0])), heard: Record<string, unknown> = Object.fromEntries((m?.arrows ?? []).flatMap(a => ('word' in a.when ? [[a.when.word, 0]] : []))), arrows: Arrow[] = [];
    for (const g of go) { const k = freshId(ids, 'to'), word = freshId({ ...heard, finished: 0 }, g.word); ids[k] = 0; heard[word] = 0; g.word = word; arrows.push({ id: k, from: states.get(g.from)!, to: states.get(g.to)!, when: { word }, fade: NEW_FADE }); }
    if (m) edits.push(...Object.entries(made).map(([k, state]): Edit => ({ do: 'addState', machine, id: k, state })), ...arrows.map((arrow): Edit => ({ do: 'addArrow', machine, arrow })));
    else {
      const at = p.page === undefined ? null : graph.nodes[p.page]!.at;
      edits.push({ do: 'addNode', graph: path, id: node, node: { use: 'automata', name: freshName(names, 'Pages'), at: [at ? at[0] - 240 : Math.max(right(graph), at0[0] + pages.length * 240) - 192, low], machine: { first: Object.keys(made)[0]!, states: made, arrows } } }, { do: 'connect', graph: path, from: [node, 'State'], to: [pageId, 'Page'] });
    }
    for (const g of go) edits.push({ do: 'connect', graph: path, from: [g.node, g.pin], to: [node, g.word] });
  } else if (!p.page || (!page && !p.machine)) edits.push({ do: 'setInput', graph: path, id: pageId, name: 'Page', input: { value: pages[0]! } });
  return { edits, ids: make.pages[0]!.things.map(x => id.get(x.key)!), page: pages[0]! };
}
