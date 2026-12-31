// The author's GLSL: which form it has, what is put around it, what is certainly wrong with it, and the driver's words in plain ones.
// Pure: no graphics card is needed here. The form is written down in ix-contracts/src/draw.ts, above SHADER_STARTERS.
// Taken over from ArtLux Show, plugins/shader/src: the idea of wrapper.ts and the check of loops in shaderGuard.ts.
import { MOST_IN_LIST, MOST_IN_LISTS, SHADER_GIVEN } from '@artlux/ix-contracts';
import { LIBRARY } from './lib.ts';

export type For = 'shader' | 'material';
export interface Fault { line: number; text: string }
export interface Uniform { id: string; /** Its name on the node. */ pin: string; type: 'float' | 'int' | 'bool' | 'vec2' | 'vec3' | 'sampler2D'; /** A list with so many places. */ size?: number; /** `uniform int <id>Count` is there: how many of the places hold something. */ count?: boolean }
/** The names of these in the program. */
export const namesIn = (uniforms: readonly Uniform[]): string[] => uniforms.flatMap(u => (u.count ? [u.id, `${u.id}Count`] : [u.id]));
export interface Built { fault: Fault | null; /** Between the head and the end: the library that is used, then the author's text from its line 1. */ body: string; end: string; uniforms: Uniform[]; /** Its picture changes by itself. */ moves: boolean; main: boolean; /** The surface is pushed. `uv`: from the place on the picture, so the new normal can only be seen from outside. */ push: false | 'at' | 'uv'; sets: Set<string> }

const blank = (s: string) => s.replace(/[^\n]/g, ' ');
/** Without its notes; every line and column stays where it was. */
export const bare = (code: string): string => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, blank);
const lineOf = (s: string, at: number) => s.slice(0, at).split('\n').length;
const uses = (s: string, name: string) => new RegExp(`\\b${name}\\b`).test(s);
const defines = (s: string, name: string) => new RegExp(`\\b(?:float|int|bool|vec[234]|ivec[234]|mat[234]|void)\\s+${name}\\s*\\(|\\bstruct\\s+${name}\\b|#\\s*define\\s+${name}\\b`).test(s);

const TYPE = '(?:float|int|uint|bool|[iub]?vec[234]|mat[234](?:x[234])?|void)';
/** Is the name made by the author: a variable (also further down a list of them), a parameter, a function or a #define. */
function declares(s: string, name: string): boolean {
  if (new RegExp(`(?:\\b${TYPE}|#[ \\t]*define)[ \\t\\n]+${name}\\b`).test(s)) return true;
  // What stands in brackets says nothing about `int a = min(1, 2), name;`.
  let flat = s; for (let was = ''; was !== flat;) { was = flat; flat = flat.replace(/\([^()]*\)/g, ' '); }
  return new RegExp(`\\b${TYPE}\\s+(?:[A-Za-z_]\\w*\\s*(?:\\[[^\\]]*\\])?\\s*(?:=[^,;{}()]*)?,\\s*)+${name}\\b`).test(flat);
}
/** Rounds that one pixel would make in loops inside each other. More than this and the graphics card stands still for seconds. */
export const MOST_ROUNDS = 200_000;

/** The end of the thing that begins at `at`: a block, or one statement. */
function bodyEnd(s: string, at: number): number {
  let i = at; while (/\s/.test(s[i] ?? '')) i++;
  let deep = 0;
  for (let round = 0; i < s.length; i++) { const c = s[i]!; if ('({'.includes(c)) { deep++; if (c === '{') round++; } else if (c === ')') deep--; else if (c === '}') { if (--deep === 0 && round) return i + 1; } else if (c === ';' && deep === 0) return i + 1; }
  return s.length;
}
const closing = (s: string, open: number): number => { let d = 0; for (let i = open; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i; } return -1; };
const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`;

/** Loops that never end, or that are far too long. What cannot be told from the text is left to the measurement. */
export function loops(code: string): Fault | null {
  const s = bare(code), fixed = new Map([...s.matchAll(new RegExp(`(?:#define\\s+(\\w+)\\s+\\(?|\\bconst\\s+(?:int|float|uint)\\s+(\\w+)\\s*=\\s*)(${NUMBER})u?f?\\)?\\s*(?:;|\\n|$)`, 'gi'))].map(m => [m[1] ?? m[2]!, Number(m[3])]));
  const value = (t: string): number => { const x = t.trim().replace(/^(?:int|float)\((.*)\)$/, '$1').trim(); return fixed.get(x) ?? (new RegExp(`^${NUMBER}[uf]?$`, 'i').test(x) ? Number(x.replace(/[uf]$/i, '')) : NaN); };
  const found: { from: number; to: number; times: number }[] = [];
  for (const m of s.matchAll(/\b(for|while)\s*\(/g)) {
    const open = m.index + m[0].length - 1, close = closing(s, open);
    if (close < 0) continue;
    // `do { } while (x);` has its body before it.
    const tail = m[1] === 'while' && /^\s*;/.test(s.slice(close + 1)), end = tail ? close : bodyEnd(s, close + 1), inside = s.slice(open + 1, close), line = lineOf(s, m.index);
    const body = tail ? s.slice(0, m.index) : s.slice(close + 1, end), out = /\b(break|return|discard)\b/.test(body);
    if (m[1] === 'while') {
      if (/^\s*(true|1|!false)\s*$/.test(inside) && !out) return { line, text: 'This loop never ends: there is no break in it. It would stop the graphics card' };
      // Its words never change in the body: the answer is always the same.
      const names = inside.match(/[A-Za-z_]\w*(?!\s*\()/g) ?? [];
      if (!tail && !out && names.length && !/\w\s*\(/.test(inside) && !names.some(n => new RegExp(`\\b${n}\\b(?:\\.\\w+|\\[[^\\]]*\\])?\\s*(?:[-+*/%]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)\\s*${n}\\b|\\(([^()]*,)?\\s*${n}\\s*[,)]`).test(body))) return { line, text: `This loop never ends: nothing in it changes ${names[0]}` };
      continue;
    }
    const [start = '', test = '', next = ''] = inside.split(';');
    if (!test.trim() && !out) return { line, text: 'This loop never ends: it has no limit. Write for (int i = 0; i < 10; i++)' };
    const i = /(\w+)\s*=\s*([^,=]+)$/.exec(start.trim()), t = i && new RegExp(`^\\s*${i[1]}\\s*(<=?|>=?|!=)\\s*(.+)$`).exec(test);
    if (test.trim() && !next.trim() && !out && i && !new RegExp(`\\b${i[1]}\\s*(?:[-+*/]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)\\s*${i[1]}\\b`).test(body)) return { line, text: `This loop never ends: ${i[1]} never changes. Write ${i[1]}++ at its end` };
    if (!i || !t) continue;
    const a = value(i[2]!), b = value(t[2]!), n = next.replace(/\s/g, ''), by = /\+\+|--/.test(n) ? 1 : value(/[-+]=(.+)$/.exec(n)?.[1] ?? ''), up = /\+/.test(n);
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    if (!/[*/]=/.test(n) && a !== b && (t[1]![0] === '<') !== up && (t[1]![0] === '<' ? a < b : a > b) && !out) return { line, text: `This loop never ends: ${i[1]} goes away from ${t[2]!.trim()}` };
    if (by > 0) found.push({ from: m.index, to: end, times: Math.abs(b - a) / by });
  }
  for (const f of found) {
    const all = found.filter(o => o.from <= f.from && o.to >= f.to).reduce((x, o) => x * Math.max(1, o.times), 1);
    if (all > MOST_ROUNDS) return { line: lineOf(s, f.from), text: `${Math.round(all).toString().replace(/\B(?=(\d{3})+$)/g, ' ')} rounds for each pixel are far too many: the graphics card would stop. ${MOST_ROUNDS.toString().replace(/\B(?=(\d{3})+$)/g, ' ')} is the most` };
  }
  return null;
}

function brackets(s: string): Fault | null {
  const open: [string, number][] = [], pair: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (pair[c]) open.push([c, i]);
    else if (')}]'.includes(c)) { const o = open.pop(); if (!o) return { line: lineOf(s, i), text: `This ${c} closes nothing` }; if (pair[o[0]] !== c) return { line: lineOf(s, o[1]), text: `This ${o[0]} is not closed before the ${c} in line ${lineOf(s, i)}` }; }
  }
  const last = open.at(-1);
  return last ? { line: lineOf(s, last[1]), text: `This ${last[0]} is never closed` } : null;
}

const TYPES = ['float', 'int', 'bool', 'vec2', 'vec3', 'sampler2D'];
const GIVEN: Record<For, string[]> = { shader: ['uv', 'time', 'resolution', 'fragColour'], material: ['uv', 'time', 'at', 'normal', 'copy', 'colour', 'glow', 'roughness', 'metalness', 'opacity'] };
/** Shadertoy's own names. */
const TOY = '#define iTime time\n#define iResolution vec3(resolution, 1.0)\n#define iMouse vec4(0.0)\n#define iFrame int(time * 60.0)\n#define iTimeDelta 0.0166667\n#define iDate vec4(0.0, 0.0, 0.0, time)\n';

export function build(code: string, kind: For = 'shader'): Built {
  const s = bare(code), none: Built = { fault: null, body: '', end: '', uniforms: [], moves: false, main: false, push: false, sets: new Set() }, bad = (line: number, text: string): Built => ({ ...none, fault: { line, text } });
  if (!s.trim()) return none;
  const main = /\bvoid\s+main\s*\(/.test(s), toy = !main && /\bvoid\s+mainImage\s*\(/.test(s), pixel = /\b(vec[34])\s+pixel\s*\(\s*(?:in\s+)?vec2\b/.exec(s);
  if (/\b(export\s+default|const\s+\w+\s*=\s*\(|function\s+\w+\s*\(|=>)/.test(s)) return bad(1, 'This is JavaScript. A shader is written in GLSL. For JavaScript take the node ThreeJS');
  if (/@fragment\b|\bfn\s+\w+\s*\(/.test(s)) return bad(1, 'This is WGSL. A shader is written in GLSL here');
  const odd = /[^\x00-\x7f]/.exec(s);
  if (odd) return bad(lineOf(s, odd.index), `The sign ${odd[0]} is not allowed in the code. In a note behind // it is`);
  const b = brackets(s) ?? loops(code);
  if (b) return { ...none, fault: b };

  // Uniforms: those that become pins, those that we give, and those that cannot be one.
  const uniforms: Uniform[] = [], at = new Map<string, number>();
  let text = s;
  for (const m of s.matchAll(/\buniform\b([^;]*);/g)) {
    const line = lineOf(s, m.index), u = /^\s+(?:(?:low|medium|high)p\s+)?(\w+)\s+([A-Za-z_]\w*)\s*(?:\[([^\]]*)\]\s*)?$/.exec(m[1]!);
    if (!u) return bad(line, m[1]!.includes(',') ? 'One uniform on each line, please: each is an input of its own' : m[1]!.includes('[') ? 'Write a list like this, with the number behind the name: uniform vec2 People[32];' : 'Write it like this: uniform float Speed; // 1, 0 to 5');
    const [, type, id, many] = u as unknown as [string, string, string, string?];
    if (SHADER_GIVEN.has(id) && many === undefined) { text = text.slice(0, m.index) + blank(m[0]) + text.slice(m.index + m[0].length); continue; }
    if (GIVEN[kind].includes(id) || SHADER_GIVEN.has(id)) return bad(line, `The name ${id} is taken: it is given already. Take another one, as ${id[0]!.toUpperCase()}${id.slice(1)}`);
    if (!TYPES.includes(type)) return bad(line, type === 'vec4' ? 'A vec4 cannot be an input. Take a vec3 for a colour, and a float for how much it covers' : `A ${type} cannot be an input. There are float, int, bool, vec2, vec3 and sampler2D`);
    if (!/^[A-Za-z]/.test(id)) return bad(line, `A name begins with a letter: ${id}`);
    if (s.slice(s.lastIndexOf('\n', m.index) + 1, m.index).trim()) return bad(line, 'Each uniform needs a line of its own');
    if (/\n/.test(m[0])) return bad(line, 'A uniform must stand in one line');
    if (uniforms.some(x => x.id === id)) return bad(line, `${id} is there twice`);
    let size: number | undefined;
    if (many !== undefined) {
      if (type !== 'float' && type !== 'vec2' && type !== 'vec3') return bad(line, `A list is made of float (numbers), vec2 (points) or vec3 (colours), not of ${type}`);
      size = /^\s*\d+\s*$/.test(many) ? Number(many) : 0;
      if (size < 1 || size > MOST_IN_LIST) return bad(line, `Write in the brackets how many ${id} can hold, from 1 to ${MOST_IN_LIST}: ${id}[32]`);
    }
    at.set(id, line); uniforms.push({ id, pin: id.replaceAll('_', ' '), type: type as Uniform['type'], ...(size && { size }) });
  }
  // How many there are in a list: the node writes it, so it is no input.
  for (const l of uniforms.filter(u => u.size)) {
    const i = uniforms.findIndex(u => u.id === `${l.id}Count`), c = uniforms[i];
    if (!c) continue;
    if (c.type !== 'int' || c.size) return bad(at.get(c.id)!, `${c.id} is how many there are in ${l.id}, and the node writes it: uniform int ${c.id};`);
    uniforms.splice(i, 1); l.count = true;
  }
  // A count that the code reads and nobody made: only the count of that list can be meant, and the node writes it. Its line goes before the author's
  // first one, so the text stays as written and its lines keep their numbers.
  let counted = '';
  for (const l of uniforms.filter(u => u.size && !u.count)) { const n = `${l.id}Count`; if (uses(s, n) && !declares(s, n)) { l.count = true; counted += `uniform int ${n};\n`; } }
  const places = uniforms.reduce((n, u) => n + (u.size ?? 0), 0);
  if (places > MOST_IN_LISTS) return bad(1, `The lists hold ${places} together: ${MOST_IN_LISTS} is the most that every graphics card takes`);
  if (uniforms.length > 64) return bad(1, 'More than 64 uniforms');
  if (uniforms.filter(u => u.type === 'sampler2D').length > 12) return bad(1, 'More than 12 pictures');
  if (kind === 'shader' ? !main && !toy && !pixel : !main && !/\bvec3\s+push\s*\(/.test(s)) return bad(1, kind === 'shader' ? 'There is no main. Write void main() { fragColour = vec4(uv, 0.0, 1.0); }' : 'There is no main. Write void main() { colour = vec3(uv, 0.0); }');

  const cut = (re: RegExp) => { text = text.replace(re, blank); };
  cut(/^[ \t]*#\s*(version|extension|ifdef\s+GL_ES\s*\n\s*precision[^\n]*\n\s*#\s*endif)[^\n]*/gm); cut(/\bprecision\s+\w+\s+\w+\s*;/g);
  // What other programs call the finished colour, and the place.
  let before = /\b(?!return\b|else\b)[A-Za-z_]\w*[ \t]+texture2D\b/.test(text) ? '' : '#define texture2D texture\n'; // unless they made it themselves
  before += counted;
  if (kind === 'shader') {
    text = text.replace(/\bgl_FragColor\b/g, 'fragColour').replace(/^([ \t]*)(?:layout\s*\([^)]*\)\s*)?out\s+(?:\w+p\s+)?vec4\s+(\w+)\s*;/gm, (all, _, n: string) => { if (n !== 'fragColour') before += `#define ${n} fragColour\n`; return blank(all); });
    text = text.replace(/^([ \t]*)(?:varying|in)\s+(?:\w+p\s+)?vec2\s+(\w+)\s*;/gm, (all, _, n: string) => { if (n !== 'uv') before += `#define ${n} uv\n`; return blank(all); });
  }
  if (toy) before += TOY; else for (const l of TOY.split('\n')) if (l && uses(text, l.split(' ')[1]!) && !defines(text, l.split(' ')[1]!)) before += `${l}\n`;
  for (const [n, v] of [['PI', '3.14159265'], ['TAU', '6.28318531']]) if (uses(text, n!) && !new RegExp(`(?:#\\s*define\\s+|\\bfloat\\s+(?:[^;]*,\\s*)?)${n}\\b`).test(text)) before += `#define ${n} ${v}\n`;
  // A helper that reads a list is written once for each size of a list of points that the code has: GLSL takes a list of one size only.
  const sizes = [...new Set(uniforms.flatMap(u => (u.size && u.type === 'vec2' ? [u.size] : [])))];
  const library = LIBRARY.filter(h => new RegExp(`\\b${h.name}\\s*\\(`).test(text) && !defines(text, h.name)).map(h => (h.list ? sizes.map(h.list).join('\n') : h.code)).join('\n');
  // `#line`: the driver counts from here as the author does, and says 1 for this text.
  const body = `${library}\n${before}#define texture ixTexture\n#define textureLod ixTextureLod\n#define texelFetch ixTexelFetch\n#define main ixMain\n#line 1 1\n${text}\n#line 1 2\n#undef main\n#undef texture\n#undef textureLod\n#undef texelFetch\n`;
  const end = kind === 'material' ? '' : `void main() { ${pixel && !main ? (pixel[1] === 'vec3' ? 'vec4 c = vec4(pixel(uv), 1.0);' : 'vec4 c = pixel(uv);') : toy ? 'vec4 c = vec4(0.0); mainImage(c, uv * resolution); c.a = 1.0;' : 'ixMain(); vec4 c = fragColour;'} ixGive(ixSent(c)); }`;
  return { fault: null, body, end, uniforms, moves: /\b(time|iTime|iDate|iFrame)\b/.test(s), main, push: pushed(s), sets: new Set(GIVEN.material.filter(n => new RegExp(`\\b${n}\\b\\s*(?:\\.\\w+\\s*)?[-+*/]?=(?!=)`).test(s))) };
}
const pushed = (s: string): Built['push'] => { const m = /\bvec3\s+push\s*\([^)]*\)/.exec(s); return !m ? false : uses(s.slice(m.index, bodyEnd(s, m.index + m[0].length)), 'uv') ? 'uv' : 'at'; };
/** What can be said without a graphics card. */
export const check = (code: string, kind: For = 'shader'): Fault | null => build(code, kind).fault;

/** Reads a picture as the author sees it. */
export const TEXTURES = `
vec4 ixTexture(sampler2D t, vec2 p) { return ixSeen(texture(t, p)); }
vec4 ixTextureLod(sampler2D t, vec2 p, float l) { return ixSeen(textureLod(t, p, l)); }
vec4 ixTexelFetch(sampler2D t, ivec2 p, int l) { return ixSeen(texelFetch(t, p, l)); }
`;

/** Only where pixels are drawn: a surface that is pushed has no neighbours to compare with. */
export const BIAS = 'vec4 ixTexture(sampler2D t, vec2 p, float bias) { return ixSeen(texture(t, p, bias)); }\n';

// ── The driver's words ──
const BUILT_IN = 'sin cos tan asin acos atan pow exp log exp2 log2 sqrt inversesqrt abs sign floor ceil fract mod min max clamp mix step smoothstep length distance dot cross normalize reflect refract texture dFdx dFdy fwidth float int bool vec2 vec3 vec4 mat2 mat3 mat4 return if else for while break continue const true false round trunc'.split(' ');
const far = (a: string, b: string): number => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : a[i - 1]!.toLowerCase() === b[j - 1]!.toLowerCase() ? 0.4 : 1))); row = next; } return row[b.length]!; };
const letters = (w: string) => [...w].sort().join('');
/** The word that was perhaps meant. */
export function near(word: string, code: string, kind: For = 'shader'): string | null {
  const own = [...bare(code).matchAll(/\b(?:float|int|bool|vec[234]|mat[234]|sampler2D|void)\s+(\w+)/g)].map(m => m[1]!);
  const best = [...new Set([...own, ...GIVEN[kind], ...LIBRARY.map(h => h.name), ...BUILT_IN])].filter(w => w !== word).map(w => [letters(w) === letters(word) ? 0.5 : far(word, w), w] as const).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(1, word.length / 3) ? best[1] : null;
}
const ELSEWHERE: Record<string, string> = { lerp: 'mix', frac: 'fract', saturate: 'clamp(x, 0.0, 1.0)', float2: 'vec2', float3: 'vec3', float4: 'vec4', atan2: 'atan(y, x)', tex2D: 'texture', fmod: 'mod', ddx: 'dFdx', ddy: 'dFdy', rsqrt: 'inversesqrt', gl_FragCoord: 'uv * resolution', vUv: 'uv', color: 'colour', fragColor: 'fragColour' };

/** The first fault that the driver names, for a person who writes their first shader. Null: it says nothing about the author's text. */
export function explain(log: string, code: string, kind: For = 'shader'): Fault {
  const m = /ERROR:\s*(\d+):(\d+):\s*(?:'([^']*)'\s*:\s*)?(.*)/.exec(log.replaceAll('\0', ''));
  if (/too many uniforms|MAX_\w*UNIFORM_VECTORS|uniform (?:vectors|registers)/i.test(log)) return { line: 1, text: 'Too many inputs for this graphics card: make the lists smaller' };
  if (/TEXTURE_IMAGE_UNITS|too many (?:texture|sampler)|maximum.*sampler/i.test(log)) return { line: 1, text: 'Too many pictures at once. 16 is the most, and lamps with a picture or a shadow need some of them too' };
  if (!m) return { line: 1, text: `The graphics card does not take this shader${/instruction|unroll|loop/i.test(log) ? ': a loop is too long or too large for it' : ''}. It says: ${log.trim().split('\n')[0]?.slice(0, 200) || 'nothing'}` };
  const [, part, at, word = '', said = ''] = m, lines = code.split('\n'), plain = bare(code).split('\n');
  let line = Math.min(Number(at), lines.length);
  if (part !== '1') return { line: 1, text: `This does not fit together: ${word ? `${word}, ` : ''}${said}. Is main written as void main()?` };
  const say = (text: string): Fault => ({ line, text }), w = word.replace(/^ix(Main|Texture|TextureLod|TexelFetch)$/, (_, x: string) => x[0]!.toLowerCase() + x.slice(1));
  if (/syntax error/.test(said)) {
    // A missing ; is only noticed at the next word, often one line later.
    let i = line - 1; const now = plain[i] ?? '', head = now.slice(0, Math.max(0, now.indexOf(word))).trim();
    if (!head) { while (i > 0 && !plain[i - 1]!.trim()) i--; const last = plain[i - 1]?.trim() ?? ''; if (last && !/[;{}(,+\-*/=<>&|?:]$/.test(last) && !last.startsWith('#')) { line = i; return say('There is no ; at the end of this line'); } }
    return say(w ? `Something is wrong just before ${w}: often a missing ; or )` : 'Something is wrong here: often a missing ; or )');
  }
  if (/undeclared identifier|no matching overloaded function/.test(said)) {
    const f = LIBRARY.find(h => h.name === w), other = ELSEWHERE[w], like = near(w, code, kind);
    if (f?.list && !defines(bare(code), w)) return say(`${w} reads a list of points and how many there are, as ${f.sign}. The list is an input: uniform vec2 People[32]; uniform int PeopleCount;`);
    if (/no matching/.test(said) && (f || BUILT_IN.includes(w) || defines(bare(code), w))) return say(`${w} does not take these values${f ? `. It is ${f.sign}` : '. Are they all numbers with a point, as 1.0, and all the same size?'}`);
    if (w.startsWith('gl_')) return say(`${w} cannot be used here`);
    if (/^iChannel\d$/.test(w)) return say(`${w} is a picture from outside. Write at the top: uniform sampler2D ${w};`);
    // The count of a list is written by the node, but the line that asks for it is the author's.
    if (w.endsWith('Count') && new RegExp(`\\buniform\\b[^;]*\\b${w.slice(0, -5)}\\s*\\[`).test(bare(code))) return say(`${w} needs its line at the top: uniform int ${w};`);
    return say(other ? `${w} is ${other} here` : like ? `${w} is not known. Is it ${like}?` : `${w} is not known here. A value from outside needs a line at the top: uniform float ${w};`);
  }
  if (/wrong operand types|cannot convert|dimension mismatch|incompatible types|assigning|initializer/i.test(said) || w === 'constructor') {
    if (/\bint\b/.test(said) && /float|vec/.test(said)) return say('A whole number stands where one with a point is needed: write 1.0, not 1');
    if (w === 'constructor') return say(/not enough/.test(said) ? 'Too few numbers in the brackets: a vec2 takes 2, a vec3 takes 3, a vec4 takes 4, or one for all' : 'Too many numbers in the brackets: a vec2 takes 2, a vec3 takes 3, a vec4 takes 4');
    // Which kinds do not fit is often said in the next line of the log.
    const here = log.split('\n').filter(l => l.startsWith(`ERROR: 1:${at}:`)).join(' ');
    const t = [...here.matchAll(/'(?:const |in |uniform |mediump |highp |lowp )*(?:(\d)-component vector of float|(float|int|bool|\w*sampler2D))/g)].map(x => (x[1] ? `vec${x[1]}` : x[2]!));
    const v = t.length > 1 ? t : [...here.matchAll(/\b(vec[234]|(\d)-component vector|float|bool|int|mat[234])\b/g)].map(x => (x[2] ? `vec${x[2]}` : x[1]!));
    return say(v.length > 1 && v[0] !== v[1] ? `A ${v[0]} and a ${v[1]} do not go together here` : 'The two sides are not of the same kind: a vec3 needs a vec3, a float needs a float');
  }
  if (/redefinition/.test(said)) return say(`${w} is there twice`);
  if (/already has a body/.test(said)) return say(`The function ${w} is there twice`);
  if (/function does not return a value|missing return/i.test(said)) return say(`${w} gives nothing back: a return is missing`);
  if (/l-value|can't modify|read.only/i.test(said)) { const n = /"(\w+)"/.exec(said)?.[1] ?? 'This'; return say(`${n} cannot be changed: it comes from outside. Make one of your own first, as float x = …;`); }
  if (/reserved/i.test(said)) return say(`The name ${w} belongs to GLSL. Take another one`);
  if (/field selection|illegal vector/i.test(said)) return say(`${w} does not have such a part: a vec2 has x and y, a vec3 also z, a vec4 also w`);
  if (/boolean expression expected|bool/i.test(said)) return say('A question is needed here, as x > 0.5');
  return say(`${w ? `${w}: ` : ''}${said}`);
}
