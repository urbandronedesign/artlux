// The one whole code in what was pasted from a chat, without what stands around it. Pure.
import { note } from './note.ts';
import { read } from './read.ts';
import { web } from './web.ts';

type Lang = 'three' | 'shader' | 'material';
const WHOLE = { three: /\bexport\s+(?:default\b|\{[^}]*\bas\s+default\b)/, shader: /\b(?:void\s+main|mainImage|vec[34]\s+pixel)\s*\(/, material: /\bvoid\s+main\s*\(|\bvec3\s+push\s*\(/ };
/** Headings in what *Copy for an assistant* gives. */
export const NOW = '# The node now', WISH = '# What I want:';
/** `said`: the words that stand before it. `short`: perhaps something was left out of it, "the rest as before". Only the author can tell for sure, so it is marked and never left out. */
export interface Found { code: string; said: string; short?: true }
/** The one that is meant, or null: the last that is surely whole. */
export const answer = (pasted: string, language: Lang): string | null => answers(pasted, language).findLast(x => !x.short)?.code ?? null;
/** Notes that may stand for code. Only a line that is nothing but a note: words behind a line of code explain it. Too many here cost one click, too few the code. */
const NOTES = /^[ \t]*(?:\/\/|\/\*+|\*(?!\/)|\{\s*\/\*)(.*)$|\/\*[ \t]*(?:\.{3}|\u2026)[^\n]*?\*\/|^[ \t]*(?:\.{3}|\u2026)[ \t]*$/gm;
const LEFT_OUT = [/^\W*(?:\.{3}|\u2026)/, /\b(?:omitted|brevity|unchanged|etc)\b/i, /^\W*(?:todo\W+)?(?:the )?(?:rest|remaining|remainder)\W*$/i, /\b(?:rest|remaining|remainder|everything else|existing|previous|original|same|other|your)\b.*\b(?:code|parts?|setup|version|logic|functions?|file)\b/i, /\b(?:rest|remaining|remainder|everything|all else|this part|leave|keep)\b.*\b(?:same|here|stays?|before|as (?:it )?(?:is|was)|as you had|\.{3}|\u2026)/i, /\b(?:same as|as) (?:before|above)\b/i, /\bno changes?\b/i];
const leftOut = (code: string) => [...code.matchAll(NOTES)].some(m => m[1] === undefined || LEFT_OUT.some(r => r.test(m[1]!)));
/** All the whole codes in it. "Before" stands before "after", so the last one is meant; so with the pins that are given in a block of their own. An empty list: only a piece, or nothing to do for us: it goes where the cursor is. */
export function answers(pasted: string, language: Lang): Found[] {
  let all = pasted.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  // The author pasted back what they had copied for the assistant.
  if (all.includes(NOW) && all.includes(WISH)) all = all.slice(all.lastIndexOf(NOW));
  const three = language === 'three', whole = (c: string) => WHOLE[language].test(c) || three && web(c) !== null, own = (c: string) => (three ? given(c) : c), short = (c: string) => leftOut(c) || three && web(c) === null && !/\blayer\b/.test(c);
  const blocks = [...all.matchAll(/^[ \t]*(`{3,}|~{3,})([^\n`]*)\n([^]*?)(?:^[ \t]*\1[ \t]*$|(?![^]))/gm)].map(m => ({ text: m[3]!, diff: /^\s*(?:diff|patch)\b/i.test(m[2]!), said: all.slice(0, m.index).trimEnd().split('\n').at(-1)!.replace(/^[\s#>*-]+|[*`~:]+/g, '').trim() }));
  if (blocks.length) {
    type Block = { text: string; said: string; diff?: boolean };
    const codes = blocks.filter(b => whole(b.text)), at = (b: Block) => blocks.indexOf(b as (typeof blocks)[number]), found: Found[] = [], used = new Set<Block>(), lists = (t: string) => new Set([...t.matchAll(/(?:^|[{,\s])["']?(inputs|outputs|events)["']?\s*:/g)].map(m => m[1]!));
    // Inputs in one block and outputs in the next are one set of pins.
    const pins: Block[] = [], end = new Map<Block, Block>();
    for (const b of three ? blocks.filter(b => !b.diff && !whole(b.text) && (note(b.text) || /^\s*\{[^]*["']?(?:inputs|outputs|events)["']?\s*:/.test(b.text))) : []) {
      const x: Block = { text: note(b.text) ? b.text.trim() : `/* pins\n${b.text.trim()}\n*/`, said: b.said }, was = pins.at(-1), names = lists(b.text);
      if (was && ![...lists(was.text)].some(n => names.has(n)) && (codes.length < 2 || !codes.some(k => at(k) > at(end.get(was)!) && at(k) < at(b)))) { was.text += `\n${x.text}`; end.set(was, b); } else { pins.push(x); end.set(x, b); }
    }
    const add = (b: Block, p?: Block, said = b.said || p?.said || '') => { const code = own(p ? `${p.text}\n${b.text}` : b.text), i = found.findIndex(f => f.code === code); if (i >= 0) found.splice(i, 1); found.push({ code, said, ...((b.diff || short(b.text)) && { short: true as const }) }); };
    codes.forEach((b, i) => {
      if (!pins.length || note(b.text)) { add(b); return; }
      if (i < codes.length - 1) { const from = i ? at(codes[i - 1]!) : -1, near = pins.findLast(p => at(end.get(p)!) > from && at(end.get(p)!) < at(b)); if (near) used.add(near); add(b, near ?? pins.at(-1)); return; }
      // The last code can go with each of the pins that no code before it has.
      const free = pins.filter(p => !used.has(p)); if (free.length < 2) add(b, free[0] ?? pins.at(-1)); else for (const p of free) add(b, p, p.said);
    });
    return found;
  }
  if (!whole(all) || three && web(all)) return [];
  // Words before and after, without a fence: lines that no code would have.
  const lines = all.split('\n'), code = /[;{}=]|^\s*(?:\/\/|\/\*|\*|#|import\b|export\b|uniform\b|[)\]])/;
  let a = 0, b = lines.length;
  while (a < b && !code.test(lines[a]!)) a++;
  while (b > a && !code.test(lines[b - 1]!)) b--;
  const cut = `${lines.slice(a, b).join('\n')}\n`;
  return [{ code: own(three && read(cut).fault && !read(all).fault ? all : cut), said: '', ...(short(cut) && { short: true as const }) }];
}
/** `import * as THREE from 'three'` over a make() that is given THREE: the one line that nearly every model adds. */
function given(code: string): string {
  const line = /^[ \t]*import\s+\*\s+as\s+THREE\s+from\s*['"]three['"][ \t]*;?[ \t]*(?:\n|$)/m, make = /(\bexport\s+default\s+(?:async\s+)?function\s*\w*\s*\(\s*)(?:\{([^{}]*)\}\s*)?\)/.exec(code);
  if (!line.test(code) || !make) return code;
  const has = make[2]?.trim().replace(/,$/, '') ?? '', to = /\bTHREE\b/.test(has) ? make[0] : `${make[1]}{ THREE${has && `, ${has}`} })`;
  return code.replace(make[0], () => to).replace(line, '');
}
