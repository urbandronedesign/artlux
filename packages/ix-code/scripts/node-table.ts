// The table of nodes in skill/node-scenes/SKILL.md, made from the library, so that it can never say a pin that is not there:
//   node packages/ix-code/scripts/node-table.ts      after each change of a node; a test says when it was forgotten.
// A small model reads all of it, so it is as short as it can be: what a scene does not need is not in it, and what all nodes of a group have is said once.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DRAW, LIBRARY, SHELVES } from '@artlux/ix-contracts';
import type { PinSpec, Shelf, Value } from '@artlux/ix-contracts';

export const SKILL = new URL('../skill/node-scenes/SKILL.md', import.meta.url);
export const FROM = '<!-- nodes: made by scripts/node-table.ts -->', TO = '<!-- end of nodes -->';
/** Shelves of the node browser that make no scene, and single nodes for which there is a simpler way or which need more than this form says. */
const NO_SHELF = ['Blocks', 'Logic', 'Interface', 'Channels', 'Help', 'Outputs'], NO = ['transition', 'hour-to-value', 'layer', 'scene-file', 'spout-receiver', 'touches', 'idle', 'touch-3d', 'touch-2d', 'axis-and-grid', /* they wait for an event or a finger, and a scene has none */ 'random', 'random-item', 'randomizer', 'hit-zone', 'touch-gesture', 'touch-orbit', 'touch-places', 'audio-player', 'model-parts', /* a machine, a camera or a microphone that has to be there */ 'ndi-receiver', 'video-in', 'audio-in', /* seldom needed */ 'distance', 'three', 'shader', 'shader-material',
  /* effects for a camera, or for one look only: the search of the app knows them */ 'frame-difference-fx', 'ascii-fx', 'dither-fx', 'crt-fx', 'emboss-fx', 'hexagonize-fx', 'lens-fx', 'bulge-fx', 'polar-fx', 'oil-paint-fx', 'reaction-diffusion-fx', 'tunnel-fx', 'halftone-fx', 'dilate-fx', 'shift-rgb-fx'];
/** What stands in the text of the skill, or is hardly ever changed. Of a node that draws, what is hidden on the canvas is left out too, but for these. */
const NO_PIN = new Set(['Enabled', 'Transform In', 'Tracks', 'Ends', 'Fixed', 'Reset']), YES_PIN = new Set(['Target X', 'Target Y', 'Target Z', 'Round', 'Repeat', 'Break']);
const EXTRA = ['preview', 'screen'];

const short = (use: string) => use.replace(/^artlux\/|@1$/g, '');
const hex = (v: Value) => { const c = v as { r: number; g: number; b: number }; return `#${[c.r, c.g, c.b].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`; };
const UNIT: Record<string, string> = { ms: ' ms', s: ' s', turns: ' turns', degrees: '°', 'per second': ' per second' };
function start(p: PinSpec): string {
  const v = p.value;
  if (p.kind === 'choice') { const first = p.fresh ?? v; return `=${[first, ...p.choices!.filter(c => c !== first && !/^(Lean|Push) Away$/.test(c) /* they want a finger, and a scene has none */)].join('/')}`; };
  if (p.kind === 'colour') return `=${hex(v!)}`;
  if (p.kind === 'point') { const q = v as { x: number; y: number }; return `=${q.x},${q.y}`; }
  if (p.kind === 'text') return `="${String(v ?? '')}"`;
  if (p.kind === 'number') return `=${v}${UNIT[p.unit ?? ''] ?? ''}`;
  if (p.kind === 'switch') return `=${v}`;
  return `<${p.kind === 'content' ? 'file' : p.many ? p.kind.replace(/y$/, 'ie') + 's' : p.kind}>`;
}
/** Only limits that one would not expect: 0 to 1, and "not below 0", are said by the name. */
const limits = (p: PinSpec): string => (p.kind === 'number' && p.max !== undefined && p.max !== 1 && p.unit !== 'px' && p.max < 100 ? ` (${p.min} to ${p.max})` : '');
const pin = (p: PinSpec): string => `${p.name}${p.also?.includes('list') ? '*' : ''}${start(p)}${limits(p)}`;
/** The first sentence, when it is short and says more than the name does. */
const about = (use: string): string => { const l = LIBRARY[use]!, one = (/^.*?[.](?= |$)/.exec(l.about)?.[0] ?? '').slice(0, -1); return one.length > (l.category === 'Shader' ? 40 : 75) /* the name of an effect says most of it */ || one.split(' ').length < 4 || (one.match(/[\w-]+/g) ?? []).every(w => l.name.toLowerCase().includes(w.toLowerCase()) || /^(a|an|the|of|by|to)$/i.test(w)) ? '' : one; };
const pinsOf = (use: string): string[] => { const l = LIBRARY[use]!; return [...l.in, ...l.set ?? []].filter(p => !NO_PIN.has(p.name) && p.unit !== 'px' && !(p.optional && DRAW[use] && !YES_PIN.has(p.name))).map(pin); };

export function nodeTable(): string {
  const out: string[] = [], outputs: Shelf = { name: 'Outputs', about: '', groups: [{ uses: EXTRA.map(n => `artlux/${n}@1`) }] };
  for (const s of [...SHELVES.filter(s => !NO_SHELF.includes(s.name)), outputs]) for (const g of s.groups) {
    const uses = g.uses.filter(u => LIBRARY[u] && (EXTRA.includes(short(u)) || !NO.includes(short(u))) && LIBRARY[u]!.place !== 'puck');
    if (!uses.length) continue;
    // What all of them have, and what all of them give, once.
    const all = uses.map(pinsOf), many = uses.length > 2, same = many ? all[0]!.filter(p => all.every(l => l.includes(p))) : [];
    const gives = uses.map(u => LIBRARY[u]!.out.filter(p => p.kind !== 'event').map(p => p.name + (p.kind === 'list' ? '[]' : '')).join(', ')), one = many && gives.every(x => x === gives[0]);
    out.push(`**${s.name}${g.name ? `, ${g.name}` : ''}**${one ? ` → ${gives[0]}` : ''}${same.length ? `. All have: ${same.join(', ')}` : ''}`);
    uses.forEach((u, i) => {
      const own = all[i]!.filter(p => !same.includes(p)), says = about(u);
      out.push(`- \`${short(u)}\`${own.length ? ` ${own.join(', ')}` : ''}${one ? '' : ` → ${gives[i] || 'nothing'}`}${says ? `. ${says}` : ''}`);
    });
    out.push('');
  }
  return out.join('\n').trimEnd();
}
/** The whole file with the table of today. */
export function skillNow(text = readFileSync(SKILL, 'utf8')): string {
  const t = text.replace(/\r\n/g, '\n'), a = t.indexOf(FROM), b = t.indexOf(TO);
  if (a < 0 || b < a) throw new Error('The marks of the table are gone from the skill');
  return `${t.slice(0, a + FROM.length)}\n${nodeTable()}\n${t.slice(b)}`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { const t = skillNow(); writeFileSync(SKILL, t); console.log(`${t.length} letters, of them ${nodeTable().length} in the table`); }
