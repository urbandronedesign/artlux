// The skills of ix-code are the one truth about code for the nodes with code. The app is one bundle without loose files, so their text is copied into src/skills.ts:
//   node packages/ix-mcp/bin/skills.ts       after each change of a SKILL.md; a test says when it was forgotten.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FROM = new URL('../../ix-code/skill/', import.meta.url), TO = new URL('../src/skills.ts', import.meta.url);
export function made(): string {
  // Only those that the tools give out.
  const all = ['shader-node', 'threejs-node'], text = (f: string) => readFileSync(new URL(f, FROM), 'utf8').replace(/\r\n/g, '\n');
  // Of the scenes only what `find` does not know: how one thinks. No table, no example in the form that is pasted, nothing about pasting.
  const cut = (s: string, head: string) => new RegExp(`^## ${head}\\n[^]*?(?=^## |$(?![^]))`, 'm').exec(s)?.[0] ?? (() => { throw new Error(`"${head}" is gone from the skill node-scenes`); })();
  const scenes = `${cut(text('node-scenes/SKILL.md'), 'The ideas').replace('In the table, pins with `*` take a list. ', '')}${text('node-scenes/more.md').split(/^(?=## )/m).slice(1).filter(p => !/^## (More examples|Your own code)/.test(p)).join('').replace(/```json\n[^]*?```\n\n?/g, '').replace(/^(The fish swim by themselves|- The JSON that is pasted).*\n+/gm, '')}`;
  return `// Made by bin/skills.ts from packages/ix-code/skill. Do not edit: change the SKILL.md there.\nexport const SKILLS: Record<string, string> = {\n${all.map(n => `  ${JSON.stringify(n)}: ${JSON.stringify(text(`${n}/SKILL.md`))},\n`).join('')}  "node-scenes": ${JSON.stringify(scenes)},\n};\n`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(TO, made());
