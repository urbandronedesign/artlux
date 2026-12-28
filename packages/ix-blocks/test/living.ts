// The patches of docs/INTERACTIVE-LIVING-SCENES.md, read from the page as a person reads them, and built with the edits of the app.
import { readFileSync } from 'node:fs';
import { FORMAT, freshSet, LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Edit, Id, Project, Value } from '@artlux/ix-contracts';
import { takeBlock } from '@artlux/ix-project';
import { BUILT } from '../src/index.ts';
import { rgb } from '../src/make.ts';
import { blockOf, change, connect, empty } from './stage.ts';

const page = readFileSync(new URL('../../../docs/INTERACTIVE-LIVING-SCENES.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** The patches under each heading, without the example that explains how they are written. */
export const patches: Record<string, string[]> = {};
for (const part of page.split(/^(?=###? )/m)) { const l = [...part.matchAll(/^```text\n([^]*?)^```$/gm)].map(m => m[1]!).filter(t => !t.startsWith('Name: Node')); if (l.length) patches[/^#+ (.*)/.exec(part)![1]!.replace(/^\d+\. /, '')] = l; }

const titles = new Map<string, string>(); for (const use of Object.keys(LIBRARY)) { const s = LIBRARY[use]!, t = s.name; titles.set(`${t} [${s.category}]`, use); titles.set(t, titles.has(t) && titles.get(t) !== use ? 'two' : use); }
const named = (title: string): string => { const u = titles.get(title); if (!u || u === 'two') throw new Error(u ? `two nodes are called ${title}` : `no node is called ${title}`); return u; };
const read = (kind: string, s: string): Value => {
  if (kind === 'number') { const v = Number(s); if (!s.trim() || Number.isNaN(v)) throw new Error(`${s} is no number`); return v; }
  if (kind === 'switch') { if (s !== 'on' && s !== 'off') throw new Error(`${s} is not on or off`); return s === 'on'; }
  if (kind === 'colour') { if (!/^#[\da-f]{6}$/.test(s)) throw new Error(`${s} is no colour`); return rgb(s.slice(1)); }
  return s.replace(/^"([^]*)"$/, '$1');
};
/** `Radius 40, Text "a, b"`: each value to its input or its setting. */
function values(p: Project, id: Id, text: string): Project {
  for (const one of text.match(/(?:"[^"]*"|[^,"])+/g) ?? []) {
    const s = one.trim(), node = p.root.nodes[id]!, block = node.use.includes(':') ? (p.blocks[node.use.split(':')[1]!] ?? p.pucks[node.use.split(':')[1]!])! : null, pins = block ? { in: block.inputs, set: [] } : libraryPins(node.use, node.set ?? {})!;
    const found = (['in', 'set'] as const).flatMap(where => (pins[where] ?? []).map(pin => ({ where, pin }))).filter(f => s.startsWith(`${f.pin.name} `)).sort((a, b) => b.pin.name.length - a.pin.name.length)[0]; if (!found) throw new Error(`${node.name} has no "${s}"`);
    const v = read(found.pin.kind, s.slice(found.pin.name.length + 1)), choices = (found.pin as { choices?: string[] }).choices; if (choices && !choices.includes(v as string)) throw new Error(`${node.name}: ${s} is no choice of ${choices.join(', ')}`);
    p = change(p, [found.where === 'set' ? { do: 'setSetting', graph: 'root', id, name: found.pin.name, value: found.pin.name === 'Output' ? String(v).toLowerCase() : v } : { do: 'setInput', graph: 'root', id, name: found.pin.name, input: { value: v } }]);
  }
  return p;
}
export const bare = (): Project => { const p = empty(); return { ...p, format: FORMAT, root: { nodes: {}, wires: [] } }; };
/** One patch more on a project. `on`: the puck that a puck UI belongs to, as the page tells to choose it. */
export function build(p: Project, text: string, on?: 1): Project {
  const long = /^(\w+)\.(.+) =\n([^]*)$/.exec(text); if (long) return change(p, [{ do: 'setSetting', graph: 'root', id: long[1]!.toLowerCase(), name: long[2]!, value: long[3]!.trim() }]);
  for (const line of text.split('\n').filter(l => l.trim())) {
    if (line.includes('→')) { const [a, b] = line.split('→').map(s => s.trim()) as [string, string], low = (s: string) => s.replace(/^\w+/, w => w.toLowerCase()); p = change(p, [connect(low(a), low(b))]); continue; }
    const m = /^(\w+): (.+?)(?:\s{2,}(.+))?$/.exec(line.trim()); if (!m) throw new Error(`Not a line of a patch: ${line}`);
    const id = m[1]!.toLowerCase(), at: [number, number] = [0, Object.keys(p.root.nodes).length * 200], title = m[2]!.trim(); if (p.root.nodes[id]) throw new Error(`${m[1]} is there already`);
    if (title.endsWith(' (block)')) {
      const b = BUILT.find(b => b.card.name === title.slice(0, -8)); if (!b) throw new Error(`no block is called ${title}`);
      const t = takeBlock(p, blockOf(b.card.id), 'artlux', { graph: 'root', at }); if ('reason' in t) throw new Error(t.reason);
      p = change(p, t.edits.slice(0, t.edits.findIndex(e => e.do === 'addNode') + 1).map((e): Edit => (e.do === 'addNode' ? { ...e, id, node: { ...e.node, name: m[1]!, ...(b.card.main.as === 'puck' && on && { puck: on }) } } as Edit : e)));
    } else { const use = named(title), set = freshSet(use); p = change(p, [{ do: 'addNode', graph: 'root', id, node: { use, name: m[1]!, at, ...(set && { set }) } }]); }
    p = values(p, id, m[3] ?? '');
  }
  return p;
}
const stage = () => build(bare(), patches['The stage']![0]!), sheet = (p: Project) => build(p, patches['The sheet']![0]!);
export const VILLAGE = ['The place', 'Four houses', 'The names', 'The puck asks', 'The streams', 'The messenger', 'Evening'];
/** Each small patch, on what the page says that it stands on. */
export const small = (): Record<string, Project> => {
  const on = (h: string, k = 0, s = false) => build(s ? sheet(stage()) : stage(), patches[h]![k]!), day = change(stage(), [{ do: 'removeNode', graph: 'root', id: 'sun' }, { do: 'removeNode', graph: 'root', id: 'air' }] as Edit[]);
  return { stage: stage(), snow: on('Snow, dust and streams'), stream: on('Snow, dust and streams', 1), word: on('A word that stays on its thing', 0, true), lookup: on('From a name to its place'), nearest: on('On which thing the puck stands', 0, true), relations: on('Who has to do with whom'), actor: on('Somebody who goes and comes back'), decompose: on('The numbers in a place'), separate: on('One text, many words', 0, true), flock: on('Birds, fish and one fly'), sea: on('Water and the sky'), foam: on('Water and the sky', 1), clear: on('A clear thing that stays sharp'), things: build(bare(), patches['Things and actions']![0]!), point: on('Point at it', 0, true), day: build(day, patches['Day and night']![0]!), scales: on('Way through scales') };
};
/** The village after each step. */
export const village = (): Project[] => { let p = bare(); return VILLAGE.map(h => (p = patches[h]!.reduce((q, t) => build(q, t, 1), p))); };
