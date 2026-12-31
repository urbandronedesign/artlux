// Shaders: the pins ARE the uniforms in the text (`shaderPins`, ix-contracts). So a change of a pin is a change of its line, and nothing else moves. Pure.
import { SHADER_GIVEN, shaderPins } from '@artlux/ix-contracts';
import type { ValueKind } from '@artlux/ix-contracts';
import type { Changed, Pin, PinSet } from './pins.ts';
import { lineOf } from './read.ts';
import type { Fault, Read, Use } from './read.ts';

/** The same text, as long as before, with blanks where notes stand. */
const bare = (code: string) => code.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/g, m => m.replace(/[^\n]/g, ' '));
export const idOf = (name: string) => name.trim().replaceAll(' ', '_');
const nameOf = (id: string) => id.replaceAll('_', ' ');
const SHADER_KINDS: ValueKind[] = ['number', 'switch', 'colour', 'point', 'picture'];
export { SHADER_KINDS };
const TYPE: Partial<Record<ValueKind, string>> = { number: 'float', switch: 'bool', colour: 'vec3', point: 'vec2', picture: 'sampler2D' };
const TAKEN = /^(?:attribute|const|uniform|varying|layout|centroid|flat|smooth|break|continue|do|for|while|switch|case|default|if|else|in|out|inout|float|int|uint|void|bool|true|false|invariant|discard|return|struct|precision|lowp|mediump|highp|(?:[iub]?vec|mat)[234]|mat[234]x[234]|sampler\w+|texture\w*|main|pixel|push|colour|glow|roughness|metalness|opacity|at|normal|copy|gl_\w*|ix\w*)$/;

interface Line { pin: Pin; id: string; from: number; to: number; type: string; /** Of a list: what stands in its brackets. */ size?: string | undefined; note: string }
/** The lines that make the pins, in their order. */
function lines(code: string): Line[] {
  const text = bare(code), out: Line[] = [];
  for (const pin of shaderPins(code) as Pin[]) {
    const id = idOf(pin.name), m = [...text.matchAll(new RegExp(`^[ \\t]*uniform\\s+(?:\\w+p\\s+)?(\\w+)\\s+${id}\\s*(?:\\[[^\\]\\n]*\\])?\\s*;`, 'gm'))][0];
    if (!m) continue;
    const end = code.indexOf('\n', m.index + m[0].length), to = end < 0 ? code.length : end;
    out.push({ pin, id, from: m.index, to, type: m[1]!, size: /\[\s*([^\]]*?)\s*\]/.exec(m[0])?.[1], note: /\/\/\s*(.*?)\s*$/.exec(code.slice(m.index + m[0].length, to))?.[1] ?? '' });
  }
  return out;
}
export const shaderSet = (code: string): PinSet => ({ inputs: lines(code).map(l => l.pin), outputs: [], events: [] });

const N = '-?\\d+(?:\\.\\d+)?', HEAD: Partial<Record<ValueKind, RegExp>> = { number: new RegExp(`^(?:${N})?\\s*,?\\s*(?:${N}\\s*(?:to|\\.\\.)\\s*${N})?`), switch: /^(?:on|off|true|false|0|1)\b/i, colour: new RegExp(`^(?:colou?r)?\\s*(?:${N}[\\s,]+${N}[\\s,]+${N})?`, 'i'), point: new RegExp(`^(?:${N}[\\s,]+${N})?`) };
const num = (v: unknown) => String(+Number(v ?? 0).toFixed(4));
function line(p: Pin, was?: Line): string {
  // A list: its size and the words behind it are the author's.
  if (p.many) return `uniform ${was?.pin.kind === p.kind ? was.type : TYPE[p.kind]} ${idOf(p.name)}[${was?.size ?? 32}];${was?.note ? ` // ${was.note}` : ''}`;
  const v = p.value as never as { r: number; g: number; b: number; x: number; y: number }, same = was?.pin.kind === p.kind;
  const head = p.kind === 'number' ? `${num(p.value)}${p.min !== undefined && p.max !== undefined ? `, ${num(p.min)} to ${num(p.max)}` : ''}` : p.kind === 'switch' ? (p.value ? 'on' : 'off') : p.kind === 'colour' ? `colour ${num(v.r)} ${num(v.g)} ${num(v.b)}` : p.kind === 'point' ? `${num(v.x)} ${num(v.y)}` : '';
  // Words that the author wrote behind the numbers stay.
  const more = same ? was!.note.replace(HEAD[p.kind] ?? /^/, '').replace(/^[\s,.]+/, '') : '', begin = `uniform ${same ? was!.type : TYPE[p.kind]} ${idOf(p.name)};`, full = `${begin}${head || more ? ` // ${[head, more].filter(Boolean).join(', ')}` : ''}`;
  return more && JSON.stringify(shaderPins(full)[0]) !== JSON.stringify(shaderPins(`${begin}${head && ` // ${head}`}`)[0]) ? `${begin}${head && ` // ${head}`}` : full;
}
/** The code with these pins: a line that did not change is not touched, a new one comes after the last. */
export function withPins(code: string, next: PinSet): string {
  const old = lines(code), said = next.inputs.map(p => { const was = old.find(l => l.pin.name === p.name); return was && JSON.stringify(was.pin) === JSON.stringify(p) ? code.slice(was.from, was.to) : line(p, was); }), slots = [...old].sort((a, b) => a.from - b.from);
  if (!slots.length) {
    if (!said.length) return code;
    // After the notes at the top.
    const top = /^(?:[ \t]*(?:\/\/[^\n]*)?\n)*/.exec(code)![0].replace(/\n[ \t\n]*$/, '\n'), rest = code.slice(top.length);
    return `${top.trim() ? top : ''}${said.join('\n')}\n${rest.trim() ? `${/^\s*\n/.test(rest) ? '' : '\n'}${rest}` : ''}`;
  }
  let out = '', at = 0;
  slots.forEach((l, i) => {
    out += code.slice(at, l.from); at = l.to;
    if (i < said.length) out += i === slots.length - 1 ? said.slice(i).join('\n') : said[i]; else if (code[at] === '\n') at++;
  });
  return out + code.slice(at);
}
/** What can be an input of a shader, in words. One limit alone does not exist in the note, so the other one is chosen. */
export function asShader(pins: PinSet): Changed {
  const seen = new Set<string>(), list: Pin[] = [], bad = (wrong: string): Changed => ({ ok: false, wrong });
  for (const p of pins.inputs) {
    const id = idOf(p.name), v = typeof p.value === 'number' ? p.value : 0;
    if (!id) return bad('an input has no name');
    if (!/^[A-Za-z]\w*$/.test(id) || id.includes('__')) return bad(`"${p.name}" cannot be a name in a shader: letters without accents, numbers and spaces, with a letter first`);
    if (SHADER_GIVEN.has(id) || TAKEN.test(id)) return bad(`"${p.name}" has another meaning in a shader`);
    if (seen.has(id)) return bad(`"${p.name}" is there twice`);
    seen.add(id);
    if (p.many) { if (!['number', 'point', 'colour'].includes(p.kind)) return bad(`"${p.name}" is a list: it holds numbers, points or colours`); list.push({ ...p, name: nameOf(id), value: [] }); continue; }
    if (p.kind === 'number' && (p.min !== undefined || p.max !== undefined)) { const min = p.min ?? Math.min(0, v, p.max!), max = p.max ?? Math.max(1, v, p.min!); if (min > max) return bad(`the limits of "${p.name}" are not two numbers in order`); list.push({ ...p, name: nameOf(id), min, max, value: Math.min(max, Math.max(min, v)) }); } else list.push({ ...p, name: nameOf(id) });
  }
  return list.length > 64 ? bad('64 inputs are the most') : { ok: true, pins: { inputs: list, outputs: [], events: [] } };
}
/** The word in the whole code, also in the notes; never a part of another thing (`p.Size`). Of a list the number of its things goes along, or it would become an input. */
export function renameWord(code: string, from: string, to: string): string {
  const word = (s: string, a: string, b: string) => s.replace(new RegExp(`(?<![\\w.])${a}(?!\\w)`, 'g'), b), many = shaderPins(code).some(p => p.many && p.name === from), out = word(code, idOf(from), idOf(to));
  return many ? word(out, `${idOf(from)}Count`, `${idOf(to)}Count`) : out;
}

/** Where the inputs are used, and names with a capital that nobody made: most likely an input that is missing. */
export function readShader(code: string): Read {
  const text = bare(code), own = new Map(lines(code).map(l => [l.id, l])), uses: Use[] = [];
  const made = new Set([...text.matchAll(/(?:\b(?:float|int|uint|bool|[iub]?vec[234]|mat[234]\w*|struct|sampler\w+|void|[A-Z]\w*)\s+|#\s*define\s+|,\s*)([A-Za-z]\w*)(?=\s*(?:[=;,({[)]|\s\S))/g)].filter(m => m[0][0] !== ',').map(m => m[1]!));
  // `float A = 1.0, B = 2.0;`: the second one is made here too.
  for (const m of text.matchAll(/\b(?:float|int|uint|bool|[iub]?vec[234]|mat[234])\s+\w+[^;(){}]*;/g)) for (const x of m[0].matchAll(/,\s*([A-Za-z]\w*)\s*(?==|,|;)/g)) made.add(x[1]!);
  // The count of a list is no input: nobody is offered to make it one. What is wrong without its line, the check of the code says.
  const counts = new Set([...own.values()].flatMap(l => (l.pin.many ? [`${l.id}Count`] : [])));
  for (const m of text.matchAll(/(?<![\w.#])[A-Za-z]\w*/g)) {
    const id = m[0], l = own.get(id), from = m.index, to = from + id.length;
    if (counts.has(id)) continue;
    if (l ? from >= l.from && from <= l.to : !/^[A-Z]/.test(id) || /^[A-Z0-9_]+$/.test(id) && id.length > 1 || made.has(id) || /^\s*\(/.test(text.slice(to))) continue;
    const after = text.slice(to, to + 12), before = text.slice(Math.max(0, from - 16), from);
    const guess: ValueKind | null = /texture\w*\(\s*$/.test(before) ? 'picture' : /^\.(?:[rgb]+)\b/.test(after) ? 'colour' : /^\.[xy]+\b/.test(after) ? 'point' : /(?:\bif\s*\(|!)\s*$/.test(before) && /^\s*[)&|?]/.test(after) || /^\s*\?/.test(after) ? 'switch' : /^(?:colou?r|tint)/i.test(id) ? 'colour' : null;
    uses.push({ side: 'input', name: nameOf(id), from, to, at: [from, to], how: 'key', guess });
  }
  return { fault: brackets(code, text), uses, any: false };
}
function brackets(code: string, text: string): Fault | null {
  const open: number[] = [], pair: Record<string, string> = { ')': '(', ']': '[', '}': '{' }, say = (at: number, t: string): Fault => ({ line: lineOf(code, at), from: at, to: at + 1, text: t });
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if ('([{'.includes(c)) open.push(i);
    else if (pair[c]) { const o = open.pop(); if (o === undefined) return say(i, `This ${c} closes nothing`); if (text[o] !== pair[c]) return say(o, `This ${text[o]} is not closed before the ${c} in line ${lineOf(code, i)}`); }
  }
  const last = open.at(-1);
  return last === undefined ? null : say(last, `This ${text[last]} is never closed`);
}
