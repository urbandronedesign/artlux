// A puck UI finds its place by itself: its page goes to the Table. One that shows a page for each state of the Logic, such as *Menu*, also gets the state, and its words go to who waits for them.
// It only adds: what is wired, chosen or named stays, and what does not fit is said by `lacking`.
import { FIT, NEW_FADE, pageNamed } from '@artlux/ix-contracts';
import type { Arrow, Edit, Graph, GraphNode, Id, Machine, Part, PinsOf, Project, State, When } from '@artlux/ix-contracts';
import { applyEdits } from './apply.ts';
import { freshId } from './clip.ts';
import { cmp, get, playedBlockPart, playedNodes, sorted, splitUse, words } from './core.ts';
import { pinsOfNode } from './pins.ts';
import { sceneSpot } from './scene-text.ts';

/** Nobody chooses: back to the state that calls people. */
export const IDLE = 60_000;
const START = 'Start', BACK = 'Back', PAGE = 'Page', UI = 'Puck UI', TABLE = 'artlux/table@1', PUCK = 'artlux/puck@1';

interface Menu { id: Id; part: Part; /** Its events, and the pages where each can be said. */ says: Map<string, string[]>; /** Events whose words one can write: each leads to a state. */ choices: string[]; /** The page that a state of this name shows. */ page: (state: string) => string | undefined; /** The page of the choices. */ home?: string }
/** Null: it does not ask for a page, so how it goes together is for its author. */
export function menuOf(p: Project, id: Id): Menu | null {
  const [kind, partId] = splitUse(get(p.root.nodes, id)?.use ?? ''), part = kind === 'puck' ? get(p.pucks, partId) : undefined;
  if (!part || !part.inputs.some(i => i.name === PAGE && i.kind === 'text')) return null;
  const { nodes, wires } = part.graph, on = (n: Id) => { const v = get(nodes, n)?.set?.['On Page']; return typeof v === 'string' && v ? [v] : []; }, outs = Object.keys(nodes).filter(n => nodes[n]!.use === 'out');
  const says = new Map(part.outputs.filter(o => o.kind === 'event').map(o => [o.name, [...new Set(wires.filter(w => outs.includes(w.to[0]) && w.to[1] === o.name).flatMap(w => on(w.from[0])))]]));
  const choices = [...says.keys()].filter(o => part.inputs.some(i => i.name === o && i.kind === 'text')), home = choices.flatMap(c => says.get(c)!)[0];
  const other = Object.values(nodes).find(n => n.use === 'artlux/puck-page@1')?.set?.Otherwise, page = (state: string) => pageNamed(part.graph, state) ?? (typeof other === 'string' && other ? other : undefined);
  return { id, part, says, choices, page, ...(home !== undefined && { home }) };
}
export const menus = (p: Project): Menu[] => sorted(p.root.nodes).flatMap(id => menuOf(p, id) ?? []);
const partOf = (p: Project, id: Id): Part | undefined => { const [kind, part] = splitUse(get(p.root.nodes, id)?.use ?? ''); return kind === 'puck' ? get(p.pucks, part) : undefined; };
const pucksIn = (p: Project): Id[] => sorted(p.root.nodes).filter(id => splitUse(p.root.nodes[id]!.use)[0] === 'puck');
/** Its outputs that are a page for the Table: the one of that name, or else what its PuckPage goes to. */
function pagesOut(part: Part): string[] {
  const { nodes, wires } = part.graph, pictures = part.outputs.filter(o => o.kind === 'picture').map(o => o.name);
  return pictures.includes(UI) ? [UI] : pictures.filter(o => wires.some(w => w.to[1] === o && nodes[w.to[0]]?.use === 'out' && w.from[1] === UI && nodes[w.from[0]]?.use === 'artlux/puck-page@1'));
}
/** To turn the puck means something on its page already. */
const turnsItself = (part: Part | undefined): boolean => !!part && Object.values(part.graph.nodes).some(n => (n.use === 'artlux/dial@1' && n.set?.['Turned By'] === 'The puck') || n.use === 'artlux/step-ring@1' || n.use === 'artlux/time-ring@1' || n.use === 'artlux/carousel@1');
const wired = (g: Graph, to: Id, pin: string) => g.wires.some(w => w.to[0] === to && w.to[1] === pin), linked = (g: Graph, from: [Id, string], to: [Id, string]) => g.wires.some(w => w.from[0] === from[0] && w.from[1] === from[1] && w.to[0] === to[0] && w.to[1] === to[1]);
/** Nobody has said yet what stands on this input. */
export const isFree = (g: Graph, id: Id, pin: string): boolean => !wired(g, id, pin) && !get(g.nodes[id]!.in, pin);

/** The Logic this menu follows, or the one it could follow. */
function logicOf(p: Project, menu: Menu, wish?: Id): Id | undefined {
  const g = p.root, from = g.wires.find(w => w.to[0] === menu.id && w.to[1] === PAGE)?.from;
  if (from) return from[1] === 'State' && get(g.nodes, from[0])?.machine ? from[0] : undefined;
  if (!isFree(g, menu.id, PAGE)) return undefined;
  const plays = (id: Id) => Object.values(g.nodes[id]!.machine!.states).some(s => s.play !== undefined), at = (id: Id) => g.nodes[id]!.at;
  return wish ?? sorted(g.nodes).filter(id => g.nodes[id]!.machine && plays(id)).sort((a, b) => at(a)[1] - at(b)[1] || at(a)[0] - at(b)[0] || cmp(a, b))[0];
}

/** What a thing that was just put needs, in a project where it stands already. `state`: a new state of this Automata; else `menu` is new. */
export function joining(project: Project, put: { menu: Id } | { logic: Id; state: Id }, pins: PinsOf): Edit[] {
  const edits: Edit[] = [];
  let p = project;
  const go = (...more: Edit[]): boolean => { const r = applyEdits(p, more, pins); if (r.ok) { p = r.project; edits.push(...more); } return r.ok; };
  const list = 'menu' in put ? [menuOf(p, put.menu)] : menus(p);
  if ('menu' in put) seat(put.menu);
  for (const menu of list) {
    if (!menu) continue;
    // One that stood there before there was a Logic is as good as new.
    const wish = 'logic' in put ? put.logic : undefined, first = isFree(p.root, menu.id, PAGE), logic = logicOf(p, menu, wish);
    seat(menu.id);
    if (logic === undefined || (wish !== undefined && logic !== wish)) continue;
    if (first) go({ do: 'connect', graph: 'root', from: [logic, 'State'], to: [menu.id, PAGE] });
    follow(menu, logic, 'menu' in put || first ? null : put.state);
  }
  turn();
  return edits;

  /** Who takes the puck in the hand expects that it turns the thing. From a Puck node, never out of the puck UI: that one waits for the Logic, which would be a loop. */
  function turn() {
    const all = pucksIn(p), uis = all.filter(id => !turnsItself(partOf(p, id)));
    // With a second puck UI nothing is new: what was cut by hand stays cut.
    if (!uis.length || ('menu' in put && all.length > 1)) return;
    const played = 'menu' in put ? [...playedNodes(p.root)].sort(cmp) : [get(p.root.nodes[put.logic]!.machine!.states, put.state)?.play ?? []].flat(), which = String(uis.some(id => (p.root.nodes[id]!.puck ?? 1) === 1) ? 1 : uis.some(id => p.root.nodes[id]!.puck === 2) ? 2 : 3);
    for (const id of played) {
      if (!isFree(p.root, id, FIT.turns) || !pinsOfNode(p, 'root', id, pins)?.in.some(i => i.name === FIT.turns && i.kind === 'number')) continue;
      const there = sorted(p.root.nodes).find(n => { const x = p.root.nodes[n]!, w = x.set?.Which; return x.use === PUCK && (w === which || (which === '1' && (w === undefined || w === 'This one'))); }), wire = (from: Id): Edit => ({ do: 'connect', graph: 'root', from: [from, 'Turns'], to: [id, FIT.turns] });
      if (there !== undefined) { go(wire(there)); continue; }
      const node = freshId(Object.keys(p.root.nodes), 'puck'), one: GraphNode = { use: PUCK, at: [0, 0], set: { Which: which } }, [x, y] = p.root.nodes[id]!.at;
      go({ do: 'addNode', graph: 'root', id: node, node: { ...one, at: sceneSpot(p, 'root', { nodes: { [node]: one }, wires: [] }, [x - 264, y]) } }, wire(node));
    }
  }
  /** Its page, on the table. */
  function seat(id: Id) {
    const part = partOf(p, id), table = sorted(p.root.nodes).find(n => p.root.nodes[n]!.use === TABLE);
    if (part && table !== undefined) for (const out of pagesOut(part)) if (!p.root.wires.some(w => w.from[0] === id && w.from[1] === out)) go({ do: 'connect', graph: 'root', from: [id, out], to: [table, UI] });
  }
  /** `only`: this state is new. Null: the menu is, so all of them. */
  function follow(menu: Menu, logic: Id, only: Id | null) {
    const at = { graph: 'root', node: logic }, m = (): Machine => p.root.nodes[logic]!.machine!, state = (id: Id): State => m().states[id]!, node = (): GraphNode => p.root.nodes[menu.id]!, said = new Set<string>();
    const block = (id: Id) => playedBlockPart(p, p.root, state(id)), gives = (id: Id, name: string) => !!block(id)?.outputs.some(o => o.name === name && o.kind === 'event'), calls = (id: Id) => id !== home && gives(id, START);
    const arrow = (from: Id, to: Id, when: When): boolean => { const a: Arrow = { id: freshId(m().arrows.map(a => a.id), 'a'), from, to, when, fade: NEW_FADE }; if ('word' in when) said.add(when.word); return go({ do: 'addArrow', machine: at, arrow: a }); };
    const waits = (from: Id, word: string) => m().arrows.some(a => a.from === from && 'word' in a.when && a.when.word === word);
    const order = () => sorted(m().states).sort((a, b) => state(a).at[1] - state(b).at[1] || state(a).at[0] - state(b).at[0] || cmp(a, b)), all = order();
    let home = menu.home === undefined ? undefined : all.find(id => pageNamed(menu.part.graph, state(id).name) === menu.home);
    if (home === undefined && only === null && menu.home !== undefined && all.some(id => state(id).play !== undefined)) {
      const id = freshId(all, 'menu'), y = Math.max(...all.map(s => state(s).at[1])) + 104, x = Math.min(...all.map(s => state(s).at[0]));
      if (go({ do: 'addState', machine: at, id, state: { name: menu.home, at: [x, y] } })) home = id;
    }
    const some = (only === null ? all : [only]).filter(id => id !== home && state(id).play !== undefined);
    /** No words yet: nobody has written any, or this has emptied it. */
    const open = (c: string) => { const v = get(node().in, c); return !wired(p.root, menu.id, c) && (!v || ('value' in v && v.value === '')); };
    if (home !== undefined) {
      const back = home, before = m().first;
      for (const id of some.filter(calls)) {
        // What is on the wall behind the menu.
        if (state(back).play === undefined) go({ do: 'changeState', machine: at, id: back, change: { play: state(id).play! } });
        // A finger on the wall says it as well.
        if (!waits(id, START) && arrow(id, back, { word: START }) && !linked(p.root, [logic, START], [logic, START])) go({ do: 'connect', graph: 'root', from: [logic, START], to: [logic, START] });
        if (!m().arrows.some(a => a.from === back && calls(a.to))) arrow(back, id, { after: IDLE });
        // The piece begins with the one that calls, unless its author has made a way out of the first one.
        if (m().first === before && before !== id && !calls(before) && m().arrows.every(a => a.from !== before || a.to === back)) go({ do: 'setFirst', machine: at, id });
      }
      for (const id of some.filter(id => !calls(id))) {
        const there = m().arrows.find(a => a.from === back && a.to === id && 'word' in a.when && menu.choices.includes(a.when.word)), old = there && 'word' in there.when ? there.when.word : undefined;
        const word = old ?? (m().arrows.some(a => a.from === back && a.to === id) ? undefined : menu.choices.find(c => !waits(back, c) && open(c)));
        if (word !== undefined) {
          if (old === undefined) arrow(back, id, { word }); else said.add(old);
          if (open(word)) go({ do: 'setInput', graph: 'root', id: menu.id, name: word, input: { value: state(id).name } });
        }
        if (gives(id, 'finished') && !m().arrows.some(a => a.from === id && 'block' in a.when)) arrow(id, back, { block: 'finished' });
        const page = menu.page(state(id).name);
        if (page !== undefined && menu.says.get(BACK)?.includes(page) && !waits(id, BACK) && !block(id)!.inputs.some(i => i.name === BACK && i.kind === 'event')) arrow(id, back, { word: BACK });
      }
    }
    // A button without words is not seen: a choice that leads nowhere yet waits for its block.
    if (home !== undefined && only === null) for (const c of menu.choices) if (isFree(p.root, menu.id, c)) go({ do: 'setInput', graph: 'root', id: menu.id, name: c, input: { value: '' } });
    for (const word of words(m())) if (menu.says.has(word) && (only === null || said.has(word)) && !linked(p.root, [menu.id, word], [logic, word])) go({ do: 'connect', graph: 'root', from: [menu.id, word], to: [logic, word] });
    for (const id of new Set(some.map(s => state(s).play!))) for (const i of pinsOfNode(p, 'root', id, pins)?.in ?? []) if (i.kind === 'event' && menu.says.has(i.name) && !linked(p.root, [menu.id, i.name], [id, i.name])) go({ do: 'connect', graph: 'root', from: [menu.id, i.name], to: [id, i.name] });
  }
}

/** What a puck UI could not find, in a few words. Of one made by hand only the check speaks. */
export function unjoined(p: Project): { node: Id; text: string; pin?: string }[] {
  const g = p.root, pucks = pucksIn(p), of = (n?: number) => pucks.filter(id => g.nodes[id]!.puck === n), one = of(1), two = of(2), seated = new Set([one[0], two[0], ...(one.length && two.length ? [] : of().slice(0, 1))]), out: { node: Id; text: string; pin?: string }[] = [];
  for (const id of pucks) {
    const m = menuOf(p, id), part = partOf(p, id);
    if (!m && !part?.from) continue;
    if (!seated.has(id)) { out.push({ node: id, text: 'no puck is free for it' }); continue; }
    const far = () => { if (sorted(g.nodes).some(n => g.nodes[n]!.use === TABLE) && pagesOut(part!).some(o => !g.wires.some(w => w.from[0] === id && w.from[1] === o))) out.push({ node: id, text: 'it is not wired to the table' }); };
    if (!m) { far(); continue; }
    if (isFree(g, m.id, PAGE)) { out.push({ node: m.id, text: 'no Logic tells it the state', pin: PAGE }); continue; }
    const logic = logicOf(p, m), here = logic === undefined ? [] : Object.values(g.nodes[logic]!.machine!.states).flatMap(s => m.page(s.name) ?? []);
    far();
    const lost = [...m.says].filter(([o, on]) => !m.choices.includes(o) && on.some(x => here.includes(x)) && !g.wires.some(w => w.from[0] === m.id && w.from[1] === o)).map(([o]) => `"${o}"`);
    if (lost.length) out.push({ node: m.id, text: `nothing waits for ${lost.join(', ')}` });
  }
  return out;
}
