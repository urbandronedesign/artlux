// The skills of ix-code are the one truth about code for the nodes with code. The app is one bundle without loose files, so their text is copied into src/skills.ts:
//   node packages/ix-mcp/bin/skills.ts       after each change of a SKILL.md; a test says when it was forgotten.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FROM = new URL('../../ix-code/skill/', import.meta.url), TO = new URL('../src/skills.ts', import.meta.url);
export function made(): string {
  // Only those that the tools give out.
  const all = ['shader-node', 'threejs-node'];
  return `// Made by bin/skills.ts from packages/ix-code/skill. Do not edit: change the SKILL.md there.\nexport const SKILLS: Record<string, string> = {\n${all.map(n => `  ${JSON.stringify(n)}: ${JSON.stringify(readFileSync(new URL(`${n}/SKILL.md`, FROM), 'utf8').replace(/\r\n/g, '\n'))},\n`).join('')}};\n`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(TO, made());
