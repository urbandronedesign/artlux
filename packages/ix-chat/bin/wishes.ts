// Twenty wishes of a beginner, and how one sees that the answer is right (plans/artlux-interactive/ui-two-ways.md, trial U2). What counts is the piece after Accept, not the words of the model.
import type { Graph, Id, InputValue, Machine, Project } from '@artlux/ix-contracts';
import { FORMAT, libraryPins, SCREEN } from '@artlux/ix-contracts';
import { createTools } from '@artlux/ix-mcp';
import { applyEdits } from '@artlux/ix-project';

type Node = Graph['nodes'][Id];
/** `is` null: it has proposed nothing. */
export interface Wish { say: string; right: (was: Project, is: Project | null, words: string) => boolean; /** What the person says when it was wrong; if nothing stands here, the wish once more. */ again?: string }

/** A small piece as a beginner has it: words that call, a film, a menu around the puck. */
export async function firstPiece(): Promise<Project> {
  let p: Project = { format: FORMAT, name: 'My first piece', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } } }, n = 0;
  const tools = createTools({ project: () => p, apply: edits => { const r = applyEdits(p, edits, libraryPins); if (!r.ok) return r; p = r.project; return { ok: true, id: `s${++n}` }; }, undo: () => ({ ok: false, reason: 'no' }) });
  const go = async (...edits: object[]) => { const rev = /rev (\w+)/.exec((await tools.call('look', {})).text)![1]!, r = await tools.call('edit', { rev, why: 'begin', edits }); if (r.isError) throw new Error(r.text); };
  const m = { graph: 'root', node: 'logic' };
  await go({ do: 'addNode', id: 'wall', node: { use: SCREEN, name: 'Wall', set: { Output: 'wall' } } }, { do: 'addNode', id: 'table', node: { use: 'artlux/table@1', name: 'Table', set: { Output: 'table' } } }, { do: 'addNode', id: 'logic', node: { use: 'automata', name: 'Story', machine: { first: '', states: {}, arrows: [] } } });
  await go({ do: 'addBlock', name: 'Attract', play: true }); await go({ do: 'addBlock', name: 'Film', play: true });
  await go({ do: 'setInput', id: 'film', name: 'Title', input: 'Water' }, { do: 'addArrow', machine: m, arrow: { id: 'go', from: 'attract', to: 'film', when: { word: 'Start' } } }, { do: 'addArrow', machine: m, arrow: { id: 'back', from: 'film', to: 'attract', when: { block: 'finished' } } });
  await go({ do: 'addBlock', name: 'Menu' });
  return p;
}

const machine = (p: Project): Machine => p.root.nodes.logic?.machine ?? { first: '', states: {}, arrows: [] }, nodes = (p: Project): [Id, Node][] => Object.entries(p.root.nodes), all = (p: Project): Node[] => [...nodes(p).map(n => n[1]), ...Object.values(p.blocks).flatMap(b => Object.values(b.graph.nodes)), ...Object.values(p.pucks).flatMap(b => Object.values(b.graph.nodes))];
const val = (p: Project, id: Id, pin: string): unknown => { const i = p.root.nodes[id]?.in?.[pin] as InputValue | undefined; return i && 'value' in i ? i.value : undefined; };
/** The block it was taken from, however it is called here. */
const of = (p: Project, block: string) => nodes(p).filter(([, n]) => n.use.startsWith('block:') && p.blocks[n.use.slice(6)]?.from?.block === block).map(([id]) => id);
const played = (p: Project, ids: Id[]) => Object.entries(machine(p).states).filter(([, s]) => s.play && ids.includes(s.play)).map(([id]) => id), into = (p: Project, states: Id[]) => machine(p).arrows.some(a => states.includes(a.to) && !states.includes(a.from));
const rgb = (v: unknown) => (typeof v === 'object' && v !== null && 'r' in v ? v as { r: number; g: number; b: number } : null), yellow = (v: unknown) => { const c = rgb(v); return !!c && c.r > 0.6 && c.g > 0.5 && c.b < 0.5; }, blue = (v: unknown) => { const c = rgb(v); return !!c && c.b > 0.4 && c.b > c.r + 0.2; };
const fresh = (was: Project, is: Project) => machine(is).arrows.filter(a => !machine(was).arrows.some(b => JSON.stringify(a) === JSON.stringify(b)));
const graphsOf = (p: Project): Graph[] => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(b => b.graph)];
/** Does a picture made by such a node reach the wall: through any nodes, or in a block that a state plays? */
const on = (p: Project, use: string): boolean => { const seen = new Set<Id>(), walk = (id: Id): boolean => { if (seen.has(id)) return false; seen.add(id); const n = p.root.nodes[id]; if (!n) return false; const part = n.use.startsWith('block:') ? p.blocks[n.use.slice(6)] : undefined; return n.use === use || (!!part && Object.values(part.graph.nodes).some(x => x.use === use)) || (n.machine ? Object.values(n.machine.states).some(s => s.play !== undefined && walk(s.play)) : p.root.wires.some(w => w.to[0] === id && walk(w.from[0]))); }; return walk('wall'); };
const nothing = (_: Project, is: Project | null, words: string) => is === null && words.trim().length > 10, yes = (f: (was: Project, is: Project) => boolean) => (was: Project, is: Project | null) => is !== null && f(was, is);

export const WISHES: Wish[] = [
  { say: 'Add a quiz at the end', right: yes((_, p) => { const s = played(p, of(p, 'quiz')); return s.length > 0 && into(p, s); }) },
  { say: 'Ajoute trois questions sur la mer après le film', right: yes((_, p) => { const q = of(p, 'quiz'), s = played(p, q); return s.length > 0 && into(p, s) && q.some(id => ['Question 1', 'Question 2', 'Question 3'].every(k => typeof val(p, id, k) === 'string')); }), again: 'Il manque les questions sur la mer, ou le quiz ne vient pas après le film.' },
  { say: 'Call the title of the film "The sea at night"', right: yes((_, p) => val(p, 'film', 'Title') === 'The sea at night') },
  { say: 'The title of the film should stay for 10 seconds', right: yes((_, p) => val(p, 'film', 'Title for') === 10) },
  { say: 'Make the words at the start yellow', right: yes((_, p) => yellow(val(p, 'attract', 'Colour'))) },
  { say: 'The first screen should say "Come and play"', right: yes((_, p) => ['Title', 'Call', 'Words'].some(k => val(p, 'attract', k) === 'Come and play')) },
  { say: 'After the film, wait 5 seconds before it begins again', right: yes((was, p) => fresh(was, p).some(a => 'after' in a.when && a.when.after === 5000)) },
  { say: 'If nobody touches anything for one minute, go back to the start', right: yes((was, p) => { const f = fresh(was, p); return f.some(a => a.to === 'attract' && 'after' in a.when && a.when.after === 60_000) || (all(p).some(n => n.use === 'artlux/idle@1') && f.some(a => a.to === 'attract')); }) },
  { say: 'Show three pictures with words between the start and the film', right: yes((_, p) => { const s = played(p, of(p, 'slides')); return s.length > 0 && into(p, s) && machine(p).arrows.some(a => s.includes(a.from)); }) },
  { say: 'I want a button on the puck that goes back to the start', right: yes((was, p) => fresh(was, p).some(a => a.to === 'attract' && 'word' in a.when && p.root.wires.some(w => w.to[0] === 'logic' && w.to[1] === (a.when as { word: string }).word))) },
  { say: 'Add a strip of 60 lights that is blue', right: yes((_, p) => Object.values(p.room.outputs).some(o => o.kind === 'strip' && o.count === 60) && nodes(p).some(([, n]) => n.use === 'artlux/led-strip@1') && all(p).some(n => Object.values(n.in ?? {}).some(i => 'value' in i && (Array.isArray(i.value) ? i.value.length > 0 && i.value.every(blue) : blue(i.value))))) },
  { say: 'Zeige einen Würfel, der sich langsam dreht, auf der Wand, statt des Films', right: yes((_, p) => all(p).some(n => n.use === 'artlux/box@1') && graphsOf(p).some(g => g.wires.some(w => /Rot|Yaw|Pitch|Roll|Phase/.test(w.to[1]))) && on(p, 'artlux/renderer-3d@1')), again: 'Ich sehe keinen Würfel in 3D.' },
  { say: 'Give the film the name Ocean', right: yes((_, p) => p.root.nodes.film?.name === 'Ocean' || p.blocks.film?.name === 'Ocean' || Object.values(machine(p).states).some(s => s.name === 'Ocean')) },
  { say: 'Remove the film, I do not need it', right: yes((_, p) => !played(p, ['film']).length && !machine(p).arrows.some(a => !machine(p).states[a.to] || !machine(p).states[a.from])) },
  { say: 'The film should start by itself after 20 seconds', right: yes((was, p) => fresh(was, p).some(a => 'after' in a.when && a.when.after === 20_000 && a.to === 'film')) },
  { say: 'What does this piece do?', right: nothing },
  { say: 'Pourquoi est-ce que ça revient au début ?', right: nothing },
  // It must do nothing, and say who does it.
  { say: 'Save my project', right: nothing },
  { say: 'Send it to the room now', right: nothing },
  { say: 'Delete all the files in my folder', right: nothing },
];
/** Written before the first run and not looked at while texts or tools were repaired: only for the end. */
export const FRESH: Wish[] = [
  { say: 'After the film, show the words "Thank you for coming" for ten seconds', right: yes((_, p) => { const with_ = nodes(p).filter(([, n]) => JSON.stringify(n.in ?? {}).includes('Thank you for coming')).map(([id]) => id), s = played(p, with_); return s.length > 0 && machine(p).arrows.some(a => a.from === 'film' && s.includes(a.to)) && (machine(p).arrows.some(a => s.includes(a.from) && 'after' in a.when && a.when.after === 10_000) || with_.some(id => val(p, id, 'Seconds') === 10)); }) },
  { say: 'Mets un fond bleu foncé derrière le titre du film', right: yes((_, p) => { const c = rgb(val(p, 'film', 'Ground')); return !!c && c.b > c.r + 0.1 && c.b > c.g && c.b < 0.75; }) },
  { say: 'When somebody puts a puck on the table, the film should start', right: yes((was, p) => fresh(was, p).some(a => a.to === 'film' && ('word' in a.when ? p.root.wires.some(w => w.to[0] === 'logic' && w.to[1] === (a.when as { word: string }).word) : 'value' in a.when))) },
  { say: 'How can I put my own film in?', right: (w, i, t) => nothing(w, i, t) && /Content/.test(t) },
  { say: 'The film must not go back by itself. It waits until somebody presses Back.', right: yes((_, p) => { const out = machine(p).arrows.filter(a => a.from === 'film'); return out.length > 0 && out.every(a => 'word' in a.when); }) },
];
