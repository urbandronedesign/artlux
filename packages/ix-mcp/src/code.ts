// The nodes with code (ThreeJS, Shader, ShaderMaterial) for an assistant: the code as plain text, tried in a closed page first, then proposed. Nothing is said about the code that the page did not prove.
import { codeScene, freshSet, LIBRARY, layerPins, libraryPins, MAX_CODE, OWN_SIZE, SCREEN, SHADER, shaderPins, SPACES, THREE_CODE, SHADER_MATERIAL } from '@artlux/ix-contracts';
import type { CodeScene, GraphNode, PinSpec, Project, Space, Folders, Tables, Value } from '@artlux/ix-contracts';
import { pinsIn } from '@artlux/ix-code/note';
import { pinsOfNode } from '@artlux/ix-project';
import { CODES, digest, hasCode } from './outline.ts';
import type { Eye } from './eyes.ts';
import { find } from './say.ts';
import type { Listed } from './drawn.ts';
import type { Move } from './simulate.ts';
import { id, line, middle, only, plural, quote, refuse, some, value } from './text.ts';

/** What the page is given: the scene, and its pins as they were read. Each input has its first value. */
export interface TryScene extends CodeScene { /** The node it is for: `artlux/three@1`, `artlux/shader@1` or `artlux/shader-material@1`. `space` says nothing about the two shaders. */ use: string; inputs: PinSpec[]; outputs: PinSpec[]; events: string[] }
export interface Tried { /** It started and drew for the whole time of the test, without a fault. */ ok: boolean; problems: { text: string; line?: number }[]; /** A small picture of it, as the bytes of a PNG. */ png?: Uint8Array; /** What its outputs held at the end. */ outputs?: Record<string, Value> }
/** From whoever has such a page. It plays the scene for 2 s with the first values, then each input at its two ends: the answer says so. It ends by itself, also when the code never does. */
/** What a page that draws has seen of a visit on a copy. Its words are data: code of the piece runs in it. */
export interface Seen { /** As `simulate` says it. */ text: string; /** Each picture in numbers. */ says: string[]; /** Faults of code, and what could not be drawn. */ problems: string[]; /** All pictures on one sheet, or the one that was asked for. */ png?: Uint8Array; width?: number; height?: number; /** Counted up to a second before the end, by the page that draws the 3D scenes and pictures: all renderers and shadows together. */ drawn?: Drawn; refused?: string; /** With `things`: what lay on the table at each look. */ listed?: Listed[] }
export interface Drawn { calls: number; triangles: number; /** On the graphics card, all of it. */ bytes?: number }
export type See = (visit: { project: Project; script: Move[]; maxMs: number; /** One output, large or close. Absent: all of them, small. */ eye?: Eye; /** No pictures, only the things on the table (drawn.ts). */ things?: boolean; /** Fewer images between the moves: for the rehearsal, which asks only if something is there. */ quick?: boolean; /** The sheets of the project, for *TableFile*. */ tables?: Tables; folders?: Folders }, signal?: AbortSignal) => Promise<Seen>;
export type TryCode = (scene: TryScene, signal?: AbortSignal) => Promise<Tried>;

export interface CodeArgs { /** A key of CODES. Left out: seen from the code. */ as?: string; code: string; inputs?: unknown[]; outputs?: unknown[]; events?: unknown[]; space?: string; width?: number; height?: number }
export interface WriteArgs extends CodeArgs { node?: string; name?: string; graph?: string; to?: string; why?: string; /** Others in the same change. */ more?: WriteArgs[]; /** Only this one, though others have the same code; or a list of those that stay as they are. */ only?: boolean | string[] }
const MAX_PNG = 1_500_000, KINDS = ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list', 'picture'];

/** All ways to begin a shader that the page takes. */
const GLSL = /\b(void\s+main|mainImage|vec4\s+pixel)\s*\(/;
/** Models put code between fences, as they do in a chat. */
export function clean(code: string, use: string = THREE_CODE): string {
  const m = /^\s*```[^\n]*\n([^]*?\n?)```\s*$/.exec(code), text = m ? m[1]! : code;
  if (use !== THREE_CODE) {
    if (!text.trim()) refuse('"code" is empty. Send the whole GLSL: your uniforms, then void main() { fragColour = vec4(…); }. Call find with "Shader" for one that works.');
    if (!GLSL.test(text)) refuse('The shader has no "void main() { … fragColour = …; }". uv, time and resolution are given. Nothing was changed. Correct it and send it again.');
  } else if (!text.trim()) refuse('"code" is empty. Send the whole code: export default function make({ THREE, stage }) { return { layer() { … return { group, update({ t, since, inputs, out }) { … } } } }. Look at a ThreeJS node, or call find with "ThreeJS", for one that works.');
  if (text.length > MAX_CODE) refuse(`"code" has ${text.length} letters: ${MAX_CODE} at most.`);
  if (use === THREE_CODE && !/\bexport\s+default\b/.test(text)) refuse('The code has no "export default". It must begin like: export default function make({ THREE, stage }) { return { layer() { … } }; }  Nothing was changed. Correct it and send it again.');
  if (use === THREE_CODE && !/\blayer\b/.test(text)) refuse('The code has no "layer". make({ THREE, stage }) gives back { layer({ random }) { … return { group, camera, update({ t, since, inputs }) { … } }; } }: the things are made in layer. Nothing was changed. Correct it and send it again.');
  return text;
}
/** Which node: as it is said, as the node is, or as the code looks. Half of the models forget to say it, and GLSL is never JavaScript. */
export function useOf(a: CodeArgs, is?: string): string {
  if (a.as !== undefined) return CODES[(Object.keys(CODES) as (keyof typeof CODES)[]).find(k => k.toLowerCase() === a.as!.toLowerCase().replace(/[^a-z]/g, '')) ?? (/^(three|3d|2d|java)/i.test(a.as) ? 'ThreeJS' : /^(glsl|frag)/i.test(a.as) ? 'Shader' : refuse(`"as" can be ${Object.keys(CODES).join(', ')}.`))];
  return is ?? (!/\bexport\s+default\b/.test(a.code) && GLSL.test(a.code) ? CODES.Shader : THREE_CODE);
}
/** Said in both places, one of them often says less: what is given beside the code goes first, and the comment fills in. */
const both = (l: unknown[] | undefined, head: unknown[] = []): unknown[] => l?.map(x => { const n = (x as { name?: unknown } | null)?.name ?? x, h = head.find(y => typeof y === 'object' && y !== null && (y as { name?: unknown }).name === n); return h ? { ...h, ...(typeof x === 'object' ? x : {}) } : x; }) ?? head;
/** The code without its fences and its pins, and the call as if they had been given beside it. `have`: the setting Pins of the node, for the lists that the comment leaves out: they stay, as in the page Code. */
function taken<A extends CodeArgs>(a: A, use: string, have = ''): A {
  const code = clean(a.code, use), h = use === THREE_CODE ? pinsIn(code, have) : null;
  if (h && 'line' in h) refuse(`The comment /* pins … */, line ${h.line}: ${line(h.text, 300)}. Nothing was changed. Correct it and send the whole code again.`);
  if (!h || 'line' in h) return { ...a, code };
  // The pins are a setting of the node, so the comment is taken out: twice, one of the two would grow old.
  const pins = JSON.parse(h.pins || '{}') as { inputs?: unknown[]; outputs?: unknown[]; events?: unknown[] };
  // What is given beside it goes first.
  return { ...a, code: h.code, inputs: both(a.inputs, pins.inputs), outputs: both(a.outputs, pins.outputs), events: a.events ?? pins.events ?? [], ...(a.space === undefined && h.space && { space: h.space }), ...(a.width === undefined && h.width && { width: h.width }), ...(a.height === undefined && h.height && { height: h.height }) };
}
const pinOf = (x: unknown): unknown => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return x;
  const y = { kind: 'number', ...x } as Record<string, unknown>;
  if (y.kind === 'color') y.kind = 'colour';
  // "#ff8000", as on a web page.
  const h = y.kind === 'colour' && typeof y.value === 'string' ? /^(?:#|0x)([0-9a-f]{6})$/i.exec(y.value)?.[1] : undefined, part = (i: number) => Math.round(parseInt(h!.slice(i, i + 2), 16) / 2.55) / 100;
  return h ? { ...y, value: { r: part(0), g: part(2), b: part(4) } } : y;
};
function pinsOf(a: CodeArgs, use: string, was: { inputs: unknown[]; outputs: unknown[]; events: unknown[] }) {
  if (use !== THREE_CODE) {
    // They are in the code, and only there. One that is asked for and is not there would be missed later.
    const own = shaderPins(a.code), lost = (a.inputs ?? []).map(x => String((x as { name?: unknown } | null)?.name ?? x)).filter(n => only(n, own.map(x => ({ id: x.name }))) === undefined);
    if (lost.length || a.outputs?.length || a.events?.length) refuse(`${lost.length ? `The code has no uniform for ${lost.slice(0, 5).map(n => quote(n, 60)).join(', ')}` : 'A shader has no outputs and no events'}. The inputs of a shader are its uniforms, each on a line of its own: uniform float Size; // 1, 0 to 5   Leave "inputs", "outputs" and "events" out. Nothing was changed.`);
    return { text: undefined, read: { in: own, out: [], events: [] } };
  }
  const all = { inputs: a.inputs?.map(pinOf) ?? was.inputs, outputs: a.outputs?.map(pinOf) ?? was.outputs, events: a.events ?? was.events }, text = JSON.stringify(all), read = layerPins(text);
  if (read.wrong) refuse(`${read.wrong}. An input is written {"name": "Size", "kind": "number", "value": 1, "min": 0, "max": 3}; kinds: ${KINDS.join(', ')}. An event is only its name: ["Tapped"]. Nothing was changed.`);
  return { text, read };
}
const NONE = { inputs: [], outputs: [], events: [] };
const old = (n: GraphNode | undefined) => { try { const j = JSON.parse(String(n?.set?.Pins || '{}')); return { inputs: Array.isArray(j.inputs) ? j.inputs : [], outputs: Array.isArray(j.outputs) ? j.outputs : [], events: Array.isArray(j.events) ? j.events : [] }; } catch { return NONE; } };
const space = (v: string | undefined, or: Space): Space => (v === undefined ? or : SPACES.find(s => s.toLowerCase() === v.trim().toLowerCase()) ?? refuse(`"space" can be ${SPACES.join(', ')}.`));

/** The same code with the same pins, in the same place: only then a test says something about it. */
export const markOf = (s: TryScene): string => digest([s.use, s.use === THREE_CODE ? s.space : '', s.code, s.width, s.height, s.inputs, s.outputs, s.events]);
export function sceneOf(a: CodeArgs): TryScene {
  const use = useOf(a), all = taken(a, use), code = all.code, { read } = pinsOf(all, use, NONE);
  return { use, space: use === THREE_CODE ? space(all.space, '3D') : '3D', code, width: all.width ?? 1920, height: all.height ?? 1080, inputs: read.in, outputs: read.out, events: read.events };
}

/** "to" as a screen of the room: the Screen node that shows it, or one to make. Undefined: "to" is a node, or names no screen. */
function screenOfRoom(p: Project, a: WriteArgs): { to: string; output: string; make?: { id: string; output: string } } | undefined {
  if (a.to === undefined || (a.graph ?? 'root') !== 'root') return undefined;
  const dot = a.to.indexOf('.'), word = (dot < 0 ? a.to : a.to.slice(0, dot)).replace(/^root\//, ''), pinned = dot < 0 ? '' : a.to.slice(dot);
  const nodes = Object.entries(p.root.nodes).map(([id, n]) => ({ id, name: n.name ?? LIBRARY[n.use]?.name }));
  if (only(word, nodes) !== undefined) return undefined;
  const id = only(word, Object.entries(p.room.outputs).flatMap(([k, o]) => (o.kind === 'screen' ? [{ id: k, name: o.name }] : [])));
  if (id === undefined) return undefined;
  const output = p.room.outputs[id]!.name, on = Object.keys(p.root.nodes).filter(k => p.root.nodes[k]!.use === SCREEN && p.root.nodes[k]!.set?.Output === id);
  // A screen that shows something already: to replace it and to lay the code over it could both be meant.
  const fed = on.filter(k => p.root.wires.some(w => w.to[0] === k && w.to[1] === 'Picture'));
  if (on.length > 1 || fed.length) refuse(`The screen ${quote(output)} shows something already, through ${some((fed.length ? fed : on).map(k => `root/${k}`), 4)}: write "to": "${(fed[0] ?? on[0])!}" to replace what it shows, or leave "to" out and wire the node yourself. Nothing was changed.`);
  if (on.length) return { to: on[0]! + pinned, output };
  let node = id, n = 2; while (Object.hasOwn(p.root.nodes, node)) node = `${id}${n++}`;
  return { to: node, output, make: { id: node, output: id } };
}
/** The edits for it: a new node, or other settings of one that is there. */
export function writing(p: Project, a: WriteArgs): { /** The screen of the room that "to" named. */ on?: string; edits: object[]; at: string; fresh: boolean; scene: TryScene; /** Other nodes with the same code, changed with it. */ also: string[] } {
  // Small models fill in every field: an empty one says nothing, and "node": "table" beside a new name is where the picture goes.
  a = Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== '' || k === 'code')) as unknown as WriteArgs;
  const last = (s: string | undefined) => s?.split('.')[0]!.split('/').at(-1)!.toLowerCase(), goal = (s: string | undefined) => (/^(the )?(touch ?)?table$/.test(last(s) ?? '') ? 'table' : /^(the )?(screen|wall)$/.test(last(s) ?? '') ? 'screen' : undefined);
  if (a.node !== undefined && a.name !== undefined && goal(a.node) && !hasCode(p.root.nodes[last(a.node)!]?.use ?? '')) { const { node, ...rest } = a; a = { ...rest, to: a.to ?? node }; }
  // A thing for the table is seen nowhere else.
  if (a.node === undefined && a.to === undefined && (a.graph ?? 'root') === 'root' && !Object.values(p.root.nodes).some(n => n.name === a.name) && useOf(a) === THREE_CODE && space(taken(a, THREE_CODE).space, '3D') === 'Table') a = { ...a, to: 'table' };
  // "to": "floor", an output of the room: nothing else can be meant than a Screen on it. A node of that id or name wins.
  const spot = screenOfRoom(p, a);
  if (spot) a = { ...a, to: spot.to };
  const aim = !spot && (a.graph ?? 'root') === 'root' && !Object.hasOwn(p.root.nodes, last(a.to) ?? '') ? goal(a.to) : undefined;
  if (aim) {
    const use = `artlux/${aim}@1`, there = Object.keys(p.root.nodes).filter(k => p.root.nodes[k]!.use === use), pinned = a.to!.includes('.') ? a.to!.slice(a.to!.indexOf('.')) : '';
    if (there.length === 1) a = { ...a, to: there[0]! + pinned };
    // The first thing in an empty piece brings the table or the screen with it, as a recipe does.
    else if (!there.length && !Object.hasOwn(p.root.nodes, aim)) { const node = { use }, w = writing({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, [aim]: node as GraphNode } } }, { ...a, to: aim + pinned }); return { ...w, edits: [{ do: 'addNode', graph: 'root', id: aim, node }, ...w.edits] }; }
  }
  const where = find(p, a.graph ?? 'root');
  if (where.id !== undefined) refuse(`"graph" is a node here: ${id(a.graph!)}. Write "root" or "block:<id>".`);
  const named = Object.keys(where.graph.nodes).filter(k => hasCode(where.graph.nodes[k]!.use)).map(k => ({ id: k, name: where.graph.nodes[k]!.name ?? LIBRARY[where.graph.nodes[k]!.use]!.name }));
  if (a.node === undefined && a.name === undefined) refuse(`Say "name" for a new node, or "node" for one that is there${named.length ? `: ${named.slice(0, 8).map(n => id(`${where.path}/${n.id}`)).join(', ')}` : ''}. Nothing was changed.`);
  const again = a.node === undefined ? only(a.name!, named) : undefined, f = a.node !== undefined ? find(p, a.node) : again === undefined ? null : { ...where, id: again, node: where.graph.nodes[again]! };
  if (f && !hasCode(f.node?.use ?? '')) refuse(`${quote(a.node)} is no node with code. Leave "node" out and give "name" to make a new one. Nothing was changed.`);
  const use = useOf(a, f?.node?.use);
  if (f && use !== f.node!.use) refuse(`${quote(`${f.path}/${f.id}`)} is a ${LIBRARY[f.node!.use]!.name}, not a ${LIBRARY[use]!.name}. Give another "name" to make a new node. Nothing was changed.`);
  const all = taken(a, use, String(f?.node?.set?.Pins ?? '')), code = all.code, { text, read } = pinsOf(all, use, old(f?.node)), was = f?.node?.set ?? {}, size = use === SHADER_MATERIAL ? {} : { ...(use === SHADER && (all.width !== undefined || all.height !== undefined ? { Size: OWN_SIZE } : !f && freshSet(use))), ...(all.width !== undefined && { Width: all.width }), ...(all.height !== undefined && { Height: all.height }) };
  const set: Record<string, Value> = { ...(use === THREE_CODE && { Space: space(all.space, (was.Space as Space | undefined) ?? '3D') }), ...size, ...(text !== undefined && { Pins: text }), Code: code };
  const g = f?.graph ?? where.graph, path = f?.path ?? where.path;
  let me = f?.id;
  const edits: object[] = [], also: string[] = [];
  if (me !== undefined) {
    for (const [name, v] of Object.entries(set)) if (was[name] !== v) edits.push({ do: 'setSetting', graph: path, id: me, name, value: v });
    // The same node, used several times: its code is one thing for the author.
    const apart = Array.isArray(a.only) ? a.only : []; if (a.only !== true && was.Code) for (const [at, y] of [['root', p.root] as const, ...Object.entries(p.blocks).map(([k, b]) => [`block:${k}`, b.graph] as const), ...Object.entries(p.pucks).map(([k, b]) => [`puck:${k}`, b.graph] as const)]) for (const [k, n] of Object.entries(y.nodes)) {
      if (n === f!.node || apart.includes(`${at}/${k}`) || apart.includes(k) || n.use !== use || n.set?.Code !== was.Code || n.set?.Pins !== was.Pins) continue;
      const l = Object.entries(set).filter(([name, v]) => was[name] !== v && n.set?.[name] === was[name]).map(([name, v]) => ({ do: 'setSetting', graph: at, id: k, name, value: v })); if (l.length) { edits.push(...l); also.push(`${at}/${k}`); }
    }
    if (a.name !== undefined && a.node !== undefined && a.name !== f!.node!.name) edits.push({ do: 'renameNode', graph: path, id: me, name: a.name });
  } else {
    const word = a.name!.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^[^A-Za-z]+|-+$/g, '').toLowerCase().slice(0, 30) || 'code';
    let n = 1;
    while (Object.hasOwn(g.nodes, n > 1 ? `${word}${n}` : word) || ['in', 'out'].includes(word) && n < 2) n++;
    me = n > 1 ? `${word}${n}` : word;
    edits.push({ do: 'addNode', graph: path, id: me, node: { use, name: a.name, set } });
  }
  if (spot?.make) {
    const gives = libraryPins(use, set)!.out[0]!;
    if (gives.kind !== 'picture') refuse(`"to": ${quote(spot.output)} is a screen, which takes a picture, and this code gives a ${gives.kind}. Use "space": "3D", or give "to" a node. Nothing was changed.`);
    edits.push({ do: 'addNode', graph: 'root', id: spot.make.id, node: { use: SCREEN, name: spot.output, set: { Output: spot.make.output } } }, { do: 'connect', graph: 'root', from: [me, gives.name], to: [spot.make.id, 'Picture'] });
  } else if (a.to !== undefined) {
    const [first, name] = a.to.includes('.') ? [a.to.slice(0, a.to.indexOf('.')), a.to.slice(a.to.indexOf('.') + 1)] : [a.to, undefined], t = find(p, first.includes('/') ? first : `${path}/${first}`);
    if (t.path !== path || !t.node) refuse(`"to" must be a node in ${path}, where the node with the code stands, such as "wall" or "wall.Picture". Nothing was changed.`);
    // What comes out depends on the space: a picture, or a thing for the scene of the table.
    const gives = libraryPins(use, set)!.out[0]!, have = (pinsOfNode(p, path, t.id!, libraryPins)?.in ?? []).filter(x => x.kind === gives.kind || x.also?.includes(gives.kind)), pin = name !== undefined ? only(name, have.map(x => ({ id: x.name })))
      : have.length === 1 ? have[0]!.name : t.node!.use === 'artlux/table@1' ? 'Background' : undefined;
    // A 2D sheet takes layers: a code's picture gets there through DrawPicture, and nobody guesses that.
    if (pin === undefined && !have.length && gives.kind === 'picture' && (pinsOfNode(p, path, t.id!, libraryPins)?.in ?? []).some(x => x.kind === 'layer')) refuse(`"to": ${id(t.id!)} takes layers, not a picture. Send write_code without "to", then edit: {"do":"addNode","id":"drawn","use":"draw-picture","in":{"Height":1000}}, and connect "${me}.Picture" to "drawn.Picture" and "drawn.Layer" to "${t.id}.Layers". Nothing was changed.`);
    if (pin === undefined) refuse(`"to": ${id(t.id!)} has ${have.length ? `these inputs for it: ${have.map(x => quote(x.name, 60)).join(', ')}. Write "${id(t.id!)}.<input>"` : `no input for ${gives.kind === 'picture' ? `a picture. Use a node such as a ${LIBRARY[SCREEN]!.name} or the Table` : gives.kind === 'material' ? 'a material. Use a shape, such as a Box' : 'things of a 3D scene. Use a Renderer [3D] or the Table, or space 3D for a picture'}`}. Nothing was changed.`);
    edits.push({ do: 'connect', graph: path, from: [me, gives.name], to: [t.id!, pin] });
  }
  return { ...(spot && { on: spot.output }), edits, at: `${path}/${me}`, fresh: !f, scene: { use, ...codeScene({ ...was, ...set }), inputs: read.in, outputs: read.out, events: read.events }, also };
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Null: no picture that we give on. A large one comes as JPEG. */
export const mimeOf = (b: Uint8Array): 'image/png' | 'image/jpeg' | null => (PNG.every((x, i) => b[i] === x) ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : null);
export const pngOf = (b: Uint8Array | undefined): Uint8Array | undefined => (b && b.length <= MAX_PNG && mimeOf(b) ? b : undefined);
export function saidOf(scene: TryScene, r: Tried): { text: string; png?: Uint8Array } {
  const png = pngOf(r.png), code = scene.code.split('\n');
  const faults = r.problems.slice(0, 10).map(x => `- ${x.line !== undefined ? `line ${x.line}: ` : ''}${line(x.text, 400)}${x.line !== undefined && code[x.line - 1]?.trim() ? `\n  that line is: ${quote(code[x.line - 1]!.trim(), 160)}` : ''}`), more = r.problems.length > 10 ? [`… ${r.problems.length - 10} more`] : [];
  const outs = Object.entries(r.outputs ?? {}).slice(0, 20).map(([k, v]) => `${quote(k, 60)} = ${value(v, 60)}`);
  const text = middle([r.ok ? `${r.problems.some(x => /^The picture is empty/.test(x.text)) ? 'IT RUNS, BUT ONE SEES NOTHING: correct it before you write it' : 'IT RUNS: no fault in the test page'}${r.problems.length ? `, but ${plural(r.problems.length, 'thing')} to look at:` : '.'}` : `IT DOES NOT RUN. ${plural(r.problems.length, 'fault')}${r.problems.length ? ':' : ', and the page did not say why.'}`, ...faults, ...more,
    ...(outs.length ? [`Outputs at the end: ${outs.join(', ')}.`] : []),
    png ? 'The picture shows what it draws. Look at it: that it runs does not say that it looks right.' : 'No picture came back, so nobody has seen what it draws.',
    `Tried for 2 s with the first value of each input, then with each input at its two ends; nobody touched it. ${r.ok ? 'Nothing is in the piece yet: call write_code with the same code to propose it.' : 'Correct the code and call try_code again. Nothing is in the piece.'}`], 6000).join('\n');
  return { text, ...(png && { png }) };
}
