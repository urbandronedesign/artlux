// What the editor offers while one writes: the pins of this node, THREE, and what the app gives.
import { snippetCompletion } from '@codemirror/autocomplete';
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { valueText } from './pins.ts';
import type { PinSet } from './pins.ts';
import { idOf } from './glsl.ts';
import { plain, quoted } from './read.ts';

/** A ready word of the shader language: what `LIBRARY` of ix-draw gives. */
export interface Word { name: string; sign: string; about: string }
export interface Knows { pins: () => PinSet; three: () => readonly string[]; shader?: 'shader' | 'material' | undefined; words: () => readonly Word[] }
const o = (label: string, detail = '', type = 'property'): Completion => ({ label, type, ...(detail && { detail }) });
const GIVEN: Record<string, Completion[]> = {
  stage: [o('width', 'of the picture, in pixels'), o('height', 'of the picture, in pixels'), o('space', '3D, 2D or Table'), snippetCompletion('paper()', { label: 'paper', detail: 'a sheet to draw on', type: 'method' })],
  table: [o('width', 'of the table, in mm'), o('height', 'of the table, in mm')],
  assets: [snippetCompletion("texture('${}')", { label: 'texture', detail: 'an image, in make', type: 'method' }), snippetCompletion("gltf('${}')", { label: 'gltf', detail: 'a model, in make', type: 'method' }), snippetCompletion("film('${}')", { label: 'film', detail: 'a film, in make', type: 'method' }), snippetCompletion('copy(${})', { label: 'copy', detail: 'a copy of a model, in layer', type: 'method' }), snippetCompletion("font('${}')", { label: 'font', detail: 'letters for textShape, in make', type: 'method' }), snippetCompletion("json('${}')", { label: 'json', detail: 'numbers from a file', type: 'method' }), snippetCompletion("text('${}')", { label: 'text', detail: 'words from a file', type: 'method' })],
  finger: [o('kind', "'down', 'move', 'up' or 'cancel'"), o('id', 'which finger'), o('x', 'pixels, or mm on the table'), o('y', 'pixels, or mm on the table'), o('hit', 'what is under it, or null'), o('point', 'where it is in the scene'), snippetCompletion('under(${thing})', { label: 'under', detail: 'where it meets this thing, or null', type: 'method' })],
  hit: [o('object', 'the thing'), o('instance', 'which one, of an InstancedMesh'), o('point', 'where on it, in the scene'), o('x', 'pixels, or mm on the table'), o('y', 'pixels, or mm on the table')],
  MathUtils: ['clamp', 'lerp', 'inverseLerp', 'mapLinear', 'smoothstep', 'smootherstep', 'degToRad', 'radToDeg', 'euclideanModulo', 'pingpong'].map(n => o(n, '', 'method')),
};
/** What `make` is asked for: `make({ THREE, noise })`. */
const HELP = [["noise", 'noise(${x}, ${y})', 'soft chance, 0 to 1'], ['clouds', 'clouds(${x}, ${y})', 'noise in five layers, 0 to 1'], ['cells', 'cells(${x}, ${y})', 'far from the cell: .x, its edge: .y'], ['orbit', 'orbit({ distance: ${5} })', 'a camera that fingers turn'], ['roundedBox', 'roundedBox(${1}, ${1}, ${1}, ${0.1})', 'a box with soft edges'], ['mergeShapes', 'mergeShapes([${}])', 'several shapes as one'], ['textShape', "textShape('${Hello}', { size: ${1} })", 'letters that stand in the scene']].map(([label, put, detail]) => snippetCompletion(put!, { label: label!, detail: `${detail}. From make({ … })`, type: 'function' }));
const WORDS = [...HELP, snippetCompletion("out('${Name}', ${value});", { label: 'out', detail: 'gives a value to an output', type: 'function' }), snippetCompletion("emit('${Name}');", { label: 'emit', detail: 'fires an event', type: 'function' }), o('inputs', 'what arrives at the pins', 'variable'), o('THREE', 'three.js', 'namespace'), snippetCompletion('for (let ${i} = 0; ${i} < ${count}; ${i}++) {\n  ${}\n}', { label: 'for', detail: 'so many times', type: 'keyword' }), ...['const', 'let', 'if', 'else', 'return', 'true', 'false', 'null', 'new'].map(w => o(w, '', 'keyword'))];

/** What fits at the cursor. */
export function completions(knows: Knows) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const m = ctx.matchBefore(/(?:\b[\w$]+\??\.|\binputs\s*\[\s*['"`]|\b(?:out|emit)\(\s*['"`])[^'"`\n.()[\]]*$/);
    if (!m) { const w = ctx.matchBefore(/[\w$]+$/), before = w && ctx.state.sliceDoc(Math.max(0, w.from - 1), w.from); return w && before !== '.' && !/['"`]/.test(before!) ? { from: w.from, options: WORDS, validFor: /^[\w$]*$/ } : null; }
    const p = knows.pins(), t = m.text, validFor = /^[^'"`\n.()[\]]*$/, quote = /^(inputs\s*\[|out\(|emit\()\s*['"`]/.exec(t);
    if (quote) return { from: m.from + quote[0].length, validFor, options: t.startsWith('emit') ? p.events.map(n => o(n, 'event')) : (t.startsWith('out') ? p.outputs : p.inputs).map(x => o(x.name, x.kind)) };
    const dot = t.indexOf('.') + 1, who = t.slice(0, dot).replace(/\??\.$/, ''), from = m.from + dot;
    if (!plain(t.slice(dot)) && t.length > dot) return null;
    if (who === 'THREE') return { from, validFor: /^\w*$/, options: [...knows.three().map(n => ({ label: n, type: /[a-z]/.test(n.slice(1)) ? 'class' : 'constant', ...(/^(Mesh|Group|Vector3|Color|BoxGeometry|SphereGeometry|PlaneGeometry|MeshStandardMaterial|MeshBasicMaterial|PerspectiveCamera|DirectionalLight|SRGBColorSpace|InstancedMesh|ShaderMaterial)$/.test(n) && { boost: 2 }) }))] };
    // A name of several words cannot stand after a dot.
    if (who === 'inputs') return { from, validFor, options: p.inputs.map(x => ({ ...o(x.name, `${x.kind}${x.value === undefined || x.value === null ? '' : ` · ${valueText(x.value)}`}`), ...(!plain(x.name) && { apply: (v: EditorView, _c: Completion, a: number, b: number) => { const put = `[${quoted(x.name)}]`, at = a - (t.includes('?.') ? 0 : 1); v.dispatch({ changes: { from: at, to: b, insert: put }, selection: { anchor: at + put.length } }); } }) })) };
    return GIVEN[who] ? { from, validFor: /^\w*$/, options: GIVEN[who] } : null;
  };
}

export const SHADER_WORDS: Record<'shader' | 'material', Word[]> = {
  shader: [{ name: 'uv', sign: 'vec2 uv', about: 'This pixel, 0 to 1. 0, 0 is the bottom left corner.' }, { name: 'time', sign: 'float time', about: 'Seconds since the block began.' }, { name: 'resolution', sign: 'vec2 resolution', about: 'Size of the picture, in pixels.' }, { name: 'fragColour', sign: 'vec4 fragColour', about: 'The colour you give: red, green, blue, and how much it covers.' }],
  material: [{ name: 'at', sign: 'vec3 at', about: 'The place on the shape, before it is pushed.' }, { name: 'normal', sign: 'vec3 normal', about: 'Shows outwards from the surface.' }, { name: 'uv', sign: 'vec2 uv', about: 'The place on the skin of the shape, 0 to 1.' }, { name: 'time', sign: 'float time', about: 'Seconds since the block began.' }, { name: 'copy', sign: 'int copy', about: 'Which copy this is, from 0.' }, { name: 'push', sign: 'vec3 push(vec3 at, vec3 normal)', about: 'Your function: where this point of the surface goes.' }, { name: 'colour', sign: 'vec3 colour', about: 'You set it. White at first.' }, { name: 'glow', sign: 'vec3 glow', about: 'Light of its own. You set it. Black at first.' }, { name: 'roughness', sign: 'float roughness', about: 'You set it: 0 is a mirror, 1 is dull.' }, { name: 'metalness', sign: 'float metalness', about: 'You set it: 0 or 1.' }, { name: 'opacity', sign: 'float opacity', about: 'You set it: 0 is not there, 1 is solid.' }],
};
const GLSL = 'float int bool vec2 vec3 vec4 mat2 mat3 uniform void if else for return const true false texture abs acos asin atan ceil clamp cos cross degrees distance dot exp exp2 floor fract inversesqrt length log max min mix mod normalize pow radians reflect refract round sign sin smoothstep sqrt step tan'.split(' ').map(n => o(n, '', 'keyword'));
export function shaderWords(knows: Knows) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const w = ctx.matchBefore(/[\w]+$/);
    if (!w || /[\w.]/.test(ctx.state.sliceDoc(Math.max(0, w.from - 1), w.from)) || /\/\/.*$/.test(ctx.state.doc.lineAt(ctx.pos).text.slice(0, w.from - ctx.state.doc.lineAt(ctx.pos).from))) return null;
    const ready = [...SHADER_WORDS[knows.shader!], ...knows.words()], names = new Set(ready.map(x => x.name));
    return { from: w.from, validFor: /^\w*$/, options: [...knows.pins().inputs.map(p => ({ ...o(idOf(p.name), p.kind), boost: 3 })), ...ready.map(x => ({ ...o(x.name, x.sign.replace(/^(\w+) \w+/, '$1'), 'function'), info: x.about, boost: 1 })), ...GLSL.filter(x => !names.has(x.label))] };
  };
}
