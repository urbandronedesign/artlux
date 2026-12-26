// Code that stands in the project itself, in a node *ThreeJS* (code-node.md): what a scene folder has in two files, here in one setting. Pure.
import { codeScene, layerPins, THREE_CODE } from '@artlux/ix-contracts';
import type { Drawn, Graph, GraphNode, Id, Project, Space, Value } from '@artlux/ix-contracts';
import { readCode } from './file.ts';
import type { SceneAbout } from './file.ts';

export interface CodeText { space: Space; code: string; pins: string; width: number; height: number }
/** It stands where a scene file has its folder. One for each node, not for each text: so a text that was changed is a file that was saved again, and the old one plays on until the new one is ready. */
export const codeKey = (part: string, node: Id): string => `code:${part}/code-${node}`;
export const isCode = (file: string): boolean => file.startsWith('code:');
export const codeText = (n: GraphNode): CodeText => { const s = codeScene(n.set); return { ...s, pins: typeof n.set?.Pins === 'string' ? n.set.Pins : '' }; };
/** The same for the same text and pins (and size, where it has one). Two pieces of code never share it by chance (cyrb53). */
export function signOf(c: CodeText): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  const s = JSON.stringify([c.space, c.code, c.pins, ...(c.space === 'Table' ? [] : [c.width, c.height])]);
  for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
export function aboutOf(pins: string): { about: SceneAbout | null; wrong: string[] } {
  const p = layerPins(pins);
  return p.wrong !== null ? { about: null, wrong: [p.wrong] } : { about: { scene: 1, name: '', inputs: p.in, outputs: p.out, events: p.events }, wrong: [] };
}

const partsOf = (p: Project): [string, Graph][] => [['root', p.root], ...Object.entries(p.blocks).map(([id, b]): [string, Graph] => [`block:${id}`, b.graph]), ...Object.entries(p.pucks).map(([id, b]): [string, Graph] => [`puck:${id}`, b.graph])];
/** All code nodes of the project, also of blocks that do not run: they are made ready before somebody needs them. */
export function codesOf(p: Project, table: boolean): Map<string, CodeText> {
  const out = new Map<string, CodeText>();
  for (const [part, g] of partsOf(p)) for (const [id, n] of Object.entries(g.nodes)) if (n.use === THREE_CODE) { const c = codeText(n); if ((c.space === 'Table') === table && c.code.trim() !== '') out.set(codeKey(part, id), c); }
  return out;
}

const hears = new Map<string, boolean>();
/** Of a *ThreeJS*: does its code hear a finger on its picture. */
export function codeHears(d: Pick<Drawn, 'set'>): boolean {
  const c = d.set.Space === 'Table' ? undefined : d.set.Code; if (typeof c !== 'string') return false;
  let yes = hears.get(c); if (yes === undefined) { if (hears.size > 200) hears.clear(); hears.set(c, yes = /\b(?:tap|finger)\b\s*[(:,}]|\borbit\s*\(/.test(readCode(c).code)); }
  return yes;
}

const read = new Map<string, ReturnType<typeof layerPins>>();
/** Asked in each image for each node, and the text seldom changes. */
export function pinsOf(set: Record<string, Value> | undefined): ReturnType<typeof layerPins> {
  const text = typeof set?.Pins === 'string' ? set.Pins : '';
  let p = read.get(text);
  if (!p) { if (read.size > 500) read.clear(); read.set(text, p = layerPins(text)); }
  return p;
}
/** Of the values of a node only what its code reads: its outputs stand beside them. */
export function inputsOf(n: GraphNode, values: Record<string, Value> | undefined): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const i of pinsOf(n.set).in) if (values && Object.hasOwn(values, i.name)) out[i.name] = values[i.name]!;
  return out;
}

/** `(code-abc/scene.js, line 12)` → `(line 12)`: the author wrote a node, no file. What it imports keeps its name. */
export function tidy(file: string, text: string): { text: string; line?: number } {
  if (!isCode(file)) return { text: `${file}: ${text}` };
  const dir = `${file.split('/').at(-1)!}/`, short = text.replaceAll(dir, ''), line = /(?<![\w/.-])scene\.js, line (\d+)/.exec(short)?.[1];
  return { text: short.replace(/(?<![\w/.-])scene\.js, line /g, 'line '), ...(line !== undefined && { line: Number(line) }) };
}
