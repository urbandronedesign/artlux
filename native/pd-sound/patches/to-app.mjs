// node native/pd-sound/patches/to-app.mjs: the ready sounds of PdSound, from the .pd files beside this one. A test says when it is forgotten.
import { readFileSync, writeFileSync } from 'node:fs';
const text = n => readFileSync(new URL(`${n}.pd`, import.meta.url), 'utf8').replace(/\r\n?/g, '\n').trim();
writeFileSync(new URL('../../../packages/ix-contracts/src/pd-ready.ts', import.meta.url), `// Made by native/pd-sound/patches/to-app.mjs. Do not edit: our own patches, by the word that stands in the setting Patch.\nexport const PD_READY = {\n${['Wind', 'Water', 'Turbine'].map(n => { const t = text(n.toLowerCase()); if (/\`|\$\{/.test(t)) throw new Error(n); return `  ${n}: String.raw\`${t}\n\`,\n`; }).join('')}} as const;\n`);
