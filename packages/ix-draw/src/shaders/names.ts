// The author's words inside a program of three.js, which has a thousand names of its own: `PI`, `rand`, `saturate`, `luminance`…
// So every name that is not GLSL's gets another one there, and nothing of theirs can meet anything of three.js, in either direction: a `#define t …` would change all that follows.
// Pure. The lines stay where they are, so a fault of the real program can be said with its line.
import { bare } from './code.ts';
import { BASE, LIBRARY } from './lib.ts';

const KEEP = new Set(`attribute const uniform varying layout centroid flat smooth break continue do for while switch case default if else in out inout float int void bool true false invariant discard return
mat2 mat3 mat4 mat2x2 mat2x3 mat2x4 mat3x2 mat3x3 mat3x4 mat4x2 mat4x3 mat4x4 vec2 vec3 vec4 ivec2 ivec3 ivec4 bvec2 bvec3 bvec4 uint uvec2 uvec3 uvec4 lowp mediump highp precision struct
sampler2D sampler3D samplerCube sampler2DShadow samplerCubeShadow sampler2DArray sampler2DArrayShadow isampler2D isampler3D isamplerCube isampler2DArray usampler2D usampler3D usamplerCube usampler2DArray defined GL_ES __LINE__ __FILE__ __VERSION__`.split(/\s+/));
const CALLS = new Set(`radians degrees sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh pow exp log exp2 log2 sqrt inversesqrt abs sign floor trunc round roundEven ceil fract mod modf min max clamp mix step smoothstep isnan isinf
floatBitsToInt floatBitsToUint intBitsToFloat uintBitsToFloat packSnorm2x16 unpackSnorm2x16 packUnorm2x16 unpackUnorm2x16 packHalf2x16 unpackHalf2x16 length distance dot cross normalize faceforward reflect refract matrixCompMult outerProduct transpose determinant inverse
lessThan lessThanEqual greaterThan greaterThanEqual equal notEqual any all not textureSize texture textureProj textureLod textureOffset texelFetch texelFetchOffset textureProjOffset textureLodOffset textureProjLod textureProjLodOffset textureGrad textureGradOffset textureProjGrad textureProjGradOffset dFdx dFdy fwidth`.split(/\s+/));
/** Our own names. Another `ix…` is the author's. */
const OURS = new Set([...`${BASE}${LIBRARY.map(h => h.code).join('\n')}`.matchAll(/\b(?:ix|IX_)\w+/g)].map(m => m[0]).concat('ixMain', 'ixTexture', 'ixTextureLod', 'ixTexelFetch'));
/** three.js has these too (`normal` is an attribute and a local, `opacity` a uniform). */
const GIVEN = new Set(['uv', 'at', 'normal', 'colour', 'glow', 'roughness', 'metalness', 'opacity', 'copy', 'time', 'resolution']);
/** A place is pushed before there are pixels: what asks for the neighbours, or throws a pixel away, says nothing there. */
const BEFORE: Record<string, string> = { dFdx: 'ixFlat', dFdy: 'ixFlat', fwidth: 'ixFlat', discard: 'ixNever = 0', gl_FragCoord: 'vec4(0.0)', gl_PointCoord: 'vec2(0.0)', gl_FrontFacing: 'true' };
const SWIZZLE = /^(?:[xyzw]{1,4}|[rgba]{1,4}|[stpq]{1,4})$/;

/** three.js writes numbers for `NUM_DIR_LIGHTS` and the like, also where they are only a part of a word. */
const apart = (word: string) => word.replace(/(NUM|UNION|UNROLLED)_/g, '$1ix_'), mine = (word: string) => `ixa${apart(word)}`;
/** A uniform of the author, in the program and for three.js. */
export const inputName = (id: string): string => `ixu_${apart(id)}`;

export function hidden(code: string, uniforms: readonly string[] = [], vertex = false): string {
  const text = bare(code);
  const inputs = new Set(uniforms), made = new Set([...text.matchAll(/#[ \t]*define[ \t]+(\w+)/g)].map(m => m[1]!));
  // `float step = 0.1;` is allowed, and would take the function away from three.js.
  const taken = new Set([...text.matchAll(/\b([A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*(?=[=;,)[])/g)].filter(m => CALLS.has(m[2]!) && m[1] !== 'return').map(m => m[2]!));
  let last = '', directive = '', deep = 0, struct = 0, square = 0;
  return text.replace(/(\n)|\d[\w.]*|\.\d\w*|([A-Za-z_]\w*)|[^\s\w]/g, (all: string, line: string | undefined, word: string | undefined, at: number) => {
    if (line) { if (text[at - 1] !== '\\') directive = ''; return all; }
    const before = last; last = all;
    if (!word) {
      if (all === '#') directive = '#';
      else if (all === '{') { deep++; if (struct === -1) struct = deep; } else if (all === '}') { if (struct === deep) struct = 0; deep--; }
      else if (all === ';' && struct === -1) struct = 0; else if (all === '[') square++; else if (all === ']') square--;
      return all;
    }
    if (directive === '#') { directive = word; return word; }
    if (/^(pragma|extension|line|version|error)$/.test(directive)) return word;
    if (word === 'struct') struct = -1;
    const next = /\S/.exec(text.slice(at + word.length, at + word.length + 40))?.[0];
    // A part of a struct, where it is used and where it is made. x, rg and the like stay, for they are also those of a vector.
    if (before === '.') return SWIZZLE.test(word) || word === 'length' && next === '(' ? word : mine(word);
    if (struct > 0 && !square && (before === ',' || before === ']' || /^[A-Za-z_]/.test(before) && !/^(lowp|mediump|highp)$/.test(before))) return SWIZZLE.test(word) ? word : mine(word);
    if (made.has(word) && !OURS.has(word)) return mine(word);
    if (vertex && Object.hasOwn(BEFORE, word)) return BEFORE[word]!;
    if (KEEP.has(word) || OURS.has(word) || word.startsWith('gl_') || CALLS.has(word) && (next === '(' || !taken.has(word))) return word;
    return inputs.has(word) ? inputName(word) : GIVEN.has(word) ? `ixm_${word}` : mine(word);
  });
}
/** The driver's words, with the names that the author knows. */
export const shown = (log: string): string => log.replace(/\bix(?:a|m_|u_)(\w+)/g, (_, w: string) => w.replaceAll('ix_', '_'));
