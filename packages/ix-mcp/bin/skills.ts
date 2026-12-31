// The skills of ix-code are the one truth about code for the nodes with code. The app is one bundle without loose files, so their text is copied into src/skills.ts:
//   node packages/ix-mcp/bin/skills.ts       after each change of a SKILL.md; a test says when it was forgotten.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LIBRARY } from '@artlux/ix-contracts';

const FROM = new URL('../../ix-code/skill/', import.meta.url), TO = new URL('../src/skills.ts', import.meta.url);
const RECIPE_FILES = readdirSync(new URL('node-scenes/', FROM)).filter(f => /^recipes-.*\.md$/.test(f)).sort();
/** A colour is written "#ff8800" there, also in a list. */
const value = (v: unknown): unknown => (typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? Object.fromEntries(['r', 'g', 'b'].map((k, i) => [k, Math.round(parseInt(v.slice(1 + 2 * i, 3 + 2 * i), 16) / 2.55) / 100])) : Array.isArray(v) ? v.map(value) : v);
interface Written { id?: string; graph?: string; use: string; name?: string; machine?: unknown; in?: Record<string, unknown>; set?: Record<string, unknown> }
/** One part of a file of recipes: its search words, its text, and the JSON that the test tries. A node says its settings among its values, as in a scene that is pasted. */
function recipe(part: string): { name: string; tags: string[]; about: string; add: Record<string, unknown>[] } {
  const name = /^## (.+)/.exec(part)![1]!, tags = /^Words: (.+)$/m.exec(part)?.[1]!.split(' ') ?? [], about = part.replace(/```json\n[^]*?```/g, '').split('\n').slice(1).filter(l => l && !/^(Words:|First, with the app|Then the scene)/.test(l)).join(' ');
  const pin = (s: string) => { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; };
  const node = (id: string, n: Written) => {
    if (n.machine) return { do: 'addNode', graph: n.graph ?? 'root', id, node: { use: n.use, ...(n.name && { name: n.name }), machine: n.machine } };
    const use = n.use.startsWith('artlux/') ? n.use : `artlux/${n.use}@1`, l = LIBRARY[use]; if (!l) throw new Error(`${name}: there is no node ${use}`);
    const all = Object.entries({ ...n.set, ...n.in }), isSet = (k: string) => !l.in.some(p => p.name === k), set = all.filter(([k]) => isSet(k)), into = all.filter(([k]) => !isSet(k));
    return { do: 'addNode', graph: n.graph ?? 'root', id, node: { use, ...(n.name && { name: n.name }), ...(set.length && { set: Object.fromEntries(set.map(([k, v]) => [k, value(v)])) }), ...(into.length && { in: Object.fromEntries(into.map(([k, v]) => [k, v && typeof v === 'object' && ('channel' in v || 'states' in v) ? v : { value: value(v) }])) }) } };
  };
  const add = [...part.matchAll(/```json\n([^]*?)```/g)].flatMap(m => {
    const j = JSON.parse(m[1]!) as Record<string, any> | Record<string, any>[];
    if (Array.isArray(j)) return j.map(e => (e.do === 'addNode' ? node(e.id, e as Written) : e.do === 'connect' ? { graph: 'root', ...e, from: pin(e.from), to: pin(e.to) } : e));
    return [...Object.entries(j.nodes as Record<string, Written>).map(([id, n]) => node(id, n)), ...(j.wires as string[]).map(w => { const [a, b] = w.split(' -> '); return { do: 'connect', graph: 'root', from: pin(a!), to: pin(b!) }; })];
  });
  return { name, tags, about, add };
}
export function made(): string {
  // Only those that the tools give out.
  const all = ['shader-node', 'threejs-node'], text = (f: string) => readFileSync(new URL(f, FROM), 'utf8').replace(/\r\n/g, '\n');
  // Of the scenes only what `find` does not know: how one thinks. No table, no example in the form that is pasted, nothing about pasting.
  const cut = (s: string, head: string) => new RegExp(`^## ${head}\\n[^]*?(?=^## |$(?![^]))`, 'm').exec(s)?.[0] ?? (() => { throw new Error(`"${head}" is gone from the skill node-scenes`); })();
  const scenes = `${cut(text('node-scenes/SKILL.md'), 'The ideas').replace('In the table, pins with `*` take a list. ', '')}${text('node-scenes/more.md').split(/^(?=## )/m).slice(1).filter(p => !/^## (More examples|Your own code)/.test(p)).join('').replace(/```json\n[^]*?```\n\n?/g, '').replace(/^(The fish swim by themselves|- The JSON that is pasted).*\n+/gm, '')}${text('node-scenes/ready-blocks.md').split(/^(?=## )/m).slice(1).join('').trimEnd()}\n\n${text('node-scenes/from-picture.md').split(/^(?=## )/m).slice(1).join('').trimEnd()}\n\n${text('node-scenes/assets.md').split(/^(?=## )/m).slice(1).join('')}`;
  const recipes = RECIPE_FILES.flatMap(f => text(`node-scenes/${f}`).split(/^(?=## )/m).slice(1).map(recipe));
  return `// Made by bin/skills.ts from packages/ix-code/skill. Do not edit: change the SKILL.md there.\nexport const SKILLS: Record<string, string> = {\n${all.map(n => `  ${JSON.stringify(n)}: ${JSON.stringify(text(`${n}/SKILL.md`))},\n`).join('')}  "node-scenes": ${JSON.stringify(scenes)},\n  "experience": ${JSON.stringify(text('node-scenes/experience.md'))},\n  "readable": ${JSON.stringify(text('node-scenes/readable.md'))},\n  "formula": ${JSON.stringify(text('node-scenes/formula.md'))},\n};\n/** The recipes of the skill node-scenes, as edits. */\nexport const SCENES: { name: string; tags: string[]; about: string; add: Record<string, unknown>[] }[] = [\n${recipes.map(r => `  ${JSON.stringify(r)},\n`).join('')}];\n`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(TO, made());
