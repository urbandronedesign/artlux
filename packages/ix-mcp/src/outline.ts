// The piece as a page of text: names beside ids, one line for one thing, the inside of a part only when asked.
import { DEVICE_KINDS, LIBRARY, libraryPins, lightMode, lightPlan, lightRow, REGION_NAMES, SHADER, SHADER_MATERIAL, THREE_CODE, TIMELINE } from '@artlux/ix-contracts';
import type { Channel, Graph, GraphNode, HelpPatch, LightOut, Machine, Output, Part, PinSpec, Problem, Project, Wire } from '@artlux/ix-contracts';
import { graphAt, graphs, nodeName, pinsOfNode, playedNodes, regionOf, splitUse } from '@artlux/ix-project';
import { arrowText, channelAt, channelNames, deviceNames, find, nodeNames, outputNames, sentBy, uses } from './say.ts';
import { contentLines, fileLines } from './content.ts';
import type { Content } from './content.ts';
import { trackCount, trackLines, withoutTracks } from './tracks.ts';
import { among, id, json, only, line, MAX_ANSWER, pin, plural, quote, refuse, sentence, some, value } from './text.ts';
import { pageLines } from './pucks.ts';
import { pageSize, pinNames, stands } from './parts.ts';
import { stateWord } from './states.ts';
import { AREAS_SAID, areaWords, watched } from './floor.ts';

/** The nodes that hold code, by the name an assistant gives them. */
export const CODES = { ThreeJS: THREE_CODE, Shader: SHADER, ShaderMaterial: SHADER_MATERIAL } as const;
export const hasCode = (use: string): boolean => (Object.values(CODES) as string[]).includes(use);

/** A number for "this version": what it means, not where things stand, so an author who tidies the canvas does not stop the assistant. */
const revs = new WeakMap<Project, string>();
export function rev(p: Project): string {
  let r = revs.get(p);
  if (r === undefined) revs.set(p, r = digest(p, true));
  return r;
}
/** The order of keys and of wires means nothing, and a file has them in another one than the project in memory. */
export function digest(v: unknown, withoutPlaces = false): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const eat = (s: string) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b ^= b >>> 13; } };
  const walk = (x: unknown) => {
    if (typeof x !== 'object' || x === null) return eat(`${JSON.stringify(x)};`);
    if (Array.isArray(x)) { eat('['); x.forEach(walk); return eat(']'); }
    eat('{');
    for (const k of Object.keys(x).sort()) { const y = (x as Record<string, unknown>)[k]; if (y === undefined || (withoutPlaces && k === 'at' && Array.isArray(y))) continue; eat(JSON.stringify(k)); walk(k === 'wires' && Array.isArray(y) ? y.map(w => JSON.stringify([w?.from, w?.to])).sort() : y); }
    eat('}');
  };
  walk(v);
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** What else a choice can be: a word that is not in the list is refused. */
export const others = (s: PinSpec): string => { const l = s.kind === 'choice' ? s.choices?.filter(c => c !== s.value) ?? [] : []; return l.length ? ` (or ${l.slice(0, 40).map(c => quote(c, 40).slice(1, -1)).join(', ')}${l.length > 40 ? ` … ${l.length - 40} more` : ''})` : ''; };
export const pinText = (s: PinSpec): string => `${pin(s.name)}${s.optional ? ' (optional)' : ''} ${s.kind}${s.many ? ' or list' : ''}${s.value !== undefined && s.value !== null && s.value !== '' ? ` = ${value(s.value, 40)}` : ''}${s.unit ? ` ${quote(s.unit, 20).slice(1, -1)}` : ''}${s.min !== undefined || s.max !== undefined ? ` (${s.min ?? ''}..${s.max ?? ''})` : ''}${others(s)}`;
/** Groups first by their name, then the pins without one. */
const grouped = (l: PinSpec[]): string => (l.some(x => x.group !== undefined) ? ` Groups: ${pinNames(l.filter(x => x.group !== undefined), 20)}.` : '');
const pinList = (l: PinSpec[], max = 12) => (l.length > max ? [...l.slice(0, max).map(pinText), `${l.length - max} more`] : l.map(pinText)).join(', ') || 'none';

/** What the edge of a frame does with each pin. */
const edgeOf = (part: Part): string[] => { const l = (e: string) => part.inputs.filter(x => x.edge === e).map(x => pin(x.name)); return [...(l('split').length ? [`one item for each run: ${some(l('split'), 12)}`] : []), ...(l('carry').length ? [`from round to round: ${some(l('carry'), 12)}`] : [])]; };
/** Many wires to one node are one thing: a cable where the pins have a group, else the first names and how many. The node itself, looked at, tells each. */
function wiresOf(p: Project, path: string, g: Graph): Map<string, string[]> {
  const by = new Map<string, Wire[]>(), from = new Map<string, string[]>(); for (const w of g.wires) { const k = JSON.stringify([w.from[0], w.to[0]]), l = by.get(k); if (l) l.push(w); else by.set(k, [w]); }
  for (const l of by.values()) {
    const [a, b] = [l[0]!.from[0], l[0]!.to[0]], add = (s: string) => { const x = from.get(a); if (x) x.push(s); else from.set(a, [s]); }; if (l.length < 4 || !g.nodes[b]) { for (const w of l) add(`.${pin(w.from[1])} > ${id(b)}.${pin(w.to[1])}`); continue; }
    const outs = g.nodes[a] ? pinsOfNode(p, path, a, libraryPins)?.out ?? [] : [], ins = pinsOfNode(p, path, b, libraryPins)?.in ?? [], of = (list: PinSpec[], n: string): { name: string; group?: string | undefined } => list.find(x => x.name === n) ?? { name: n };
    add(`${l.length} wires (${pinNames(l.map(w => of(outs, w.from[1])), 4)}) > ${id(b)} (${pinNames(l.map(w => of(ins, w.to[1])), 4)})`);
  }
  return from;
}
function nodeLines(p: Project, path: string, g: Graph, deep = 0, chosen?: ReadonlySet<string>): string[] {
  const played = playedNodes(g), from = wiresOf(p, path, g), out: string[] = [];
  for (const i of Object.keys(g.nodes).sort()) {
    if (chosen && !chosen.has(i)) continue;
    const n = g.nodes[i]!, name = nodeName(p, n, i), more: string[] = [];
    if (n.puck) more.push(`puck ${n.puck} only`);
    if (n.during !== undefined) more.push(`only while ${id(n.during)} plays`);
    if (n.states) more.push(`only while ${n.states.map(s => stateWord(s, path)).join(' or ')}`);
    for (const [k, v] of Object.entries(n.set ?? {}).sort()) if (n.use !== THREE_CODE || k !== 'Pins') more.push(`${pin(k)}=${k === 'Tracks' && n.use === TIMELINE ? trackCount(v) : k === 'Code' && hasCode(n.use) ? `(${plural(String(v).split('\n').length, 'line')})` : value(v, 60)}`);
    for (const [k, v] of Object.entries(n.in ?? {}).sort()) more.push('channel' in v ? `${pin(k)}=channel ${id(v.channel)}${v.puck ? ` of puck ${v.puck}` : ''}` : 'states' in v ? `${pin(k)}=while ${v.states.map(s => stateWord(s, path)).join(' or ')}` : `${pin(k)}=${value(v.value, 60)}`);
    if (played.has(i)) more.push('(played by a state)');
    if (n.use === 'in') more.push(regionOf(p, path) ? 'also gives Index, Count and the event start' : 'also gives the event start, when it begins');
    const frame = regionOf(p, n.use); if (frame) more.push(`(${REGION_NAMES[frame.region!.kind]}${edgeOf(frame).map(x => `; ${x}`).join('')})`);
    const wires = (from.get(i) ?? []).sort();
    out.push(`${id(i)}: ${line(n.use, 80)}${['in', 'out'].includes(n.use) ? '' : ` ${quote(name, 60)}`}${more.length ? ` ${some(more, 12)}` : ''}${wires.length ? ` | ${some(wires, 12)}` : ''}`);
    if (n.machine) out.push(...machineLines(n.machine, '  '));
    if (frame && deep < 4) out.push(...nodeLines(p, n.use, graphAt(p, n.use)!, deep + 1).map(l => `  | ${l}`));
  }
  return out;
}
/** A help patch in few words: the graph with its idea, without its notes. Written by us, so nothing in it is of the author's project. */
export function example(h: HelpPatch): string {
  const all = graphs(h.project), { path, graph } = all.find(g => Object.values(g.graph.nodes).some(n => n.use === h.use)) ?? all.find(g => g.path === 'root')!, nodes = Object.fromEntries(Object.entries(graph.nodes).filter(([, n]) => !['artlux/note@1', 'in', 'out'].includes(n.use)));
  return `${quote(h.title)} ${nodeLines(h.project, path, { ...graph, nodes }).map(l => l.trim().replace(/ Pins="[^"]*"/, '')).join(' / ')}`;
}
export function machineLines(m: Machine, pad: string, depth = 0): string[] {
  const out: string[] = [], ids = Object.keys(m.states).sort((a, b) => Number(b === m.first) - Number(a === m.first) || (a < b ? -1 : 1));
  if (!ids.length) return [`${pad}no state yet`];
  for (const i of ids) {
    const s = m.states[i]!, more = [i === m.first ? 'first' : '', s.end ? 'end' : '', s.play ? `plays ${id(s.play)}` : '', ...(s.sets ?? []).map(x => `sets ${id(x.channel)} ${'add' in x ? `+ ${value(x.add)}` : `= ${value(x.to, 40)}`}`)].filter(Boolean);
    out.push(`${pad}state ${id(i)} ${quote(s.name, 60)}${more.length ? ` (${some(more, 10)})` : ''}`);
    // In the order that counts: of two that could leave, the first wins.
    for (const a of m.arrows) if (a.from === i) out.push(`${pad}  ${id(a.id)} -> ${id(a.to)}: ${line(arrowText(a), 1000)}`);
    if (s.inside) out.push(...(depth < 6 ? machineLines(s.inside, `${pad}    `, depth + 1) : [`${pad}    more states inside`]));
  }
  return out;
}
const partLine = (path: string, part: Part, used: number) => {
  const pins = (l: Part['inputs']) => (l.some(x => x.group !== undefined) ? pinNames(l) : some(l.map(x => `${pin(x.name)} ${x.kind}`), 12)), n = Object.keys(part.graph.nodes).length, autos = Object.keys(part.graph.nodes).filter(i => part.graph.nodes[i]!.machine);
  return `${path} ${quote(part.name, 60)}${part.region ? ` (${[REGION_NAMES[part.region.kind], ...edgeOf(part)].join('; ')})` : ''}: in ${pins(part.inputs)}; out ${pins(part.outputs)}; ${plural(n, 'node')}${autos.length ? `, automata ${some(autos.map(id), 6)}` : ''}, used ${plural(used, 'time')}`;
};
const channelLine = (k: string, c: Channel) => `${id(k)} ${quote(c.name, 60)}: ${c.kind}, starts at ${value(c.start, 60)}${c.min !== undefined || c.max !== undefined ? `, ${c.min ?? ''}..${c.max ?? ''}` : ''}${c.unit ? ` ${quote(c.unit, 20)}` : ''}${c.choices ? `, one of ${some(c.choices.map(x => quote(x, 40)), 12)}` : ''}${c.of === 'puck' ? ', one per puck' : ''}${c.write === 'logic' ? ', written only by states' : ''}${c.keep ? ', kept between visits' : ''}`;
/** What the lamp can do is what its node takes. Where it is sent is not said: nobody but the author changes that. */
function lampLine(o: LightOut): string {
  const mode = lightMode(o), { count } = lightRow(o), range = (x: PinSpec) => (x.choices ? ` one of ${some(x.choices.map(c => quote(c, 30)), 5)}` : x.kind === 'number' ? ` ${value(x.min ?? 0)}..${value(x.max ?? 1)}${x.unit ? ` ${x.unit}` : ''}` : '');
  return `${quote(`${o.profile.manufacturer} ${o.profile.model}`, 60)}${count > 1 ? `, ${count} equal ones: a list on an input gives each its own value` : ''}; its node takes ${mode ? some(lightPlan(o.profile, mode).pins.map(x => `${pin(x.name)} ${x.kind}${range(x)}`), 14) : 'nothing: its mode is not there'}`;
}
function outputLine(k: string, o: Output): string {
  if (o.kind === 'light') return `${id(k)} ${quote(o.name, 60)}: DMX light, ${lampLine(o)}`;
  if (o.kind === 'sender') return `${id(k)} ${quote(o.name, 60)}: ${sentBy(o.by)} sender, a picture for other programs, ${o.width} x ${o.height}`;
  const size = o.kind === 'table' ? `${o.widthMm} x ${o.heightMm} mm` : o.kind === 'screen' ? `${o.width} x ${o.height}${o.picture ? `, its pictures ${o.picture.width} x ${o.picture.height}` : ''}${o.ndi ? ', "ndi": true' : ''}` : `${o.count} lights, ${o.order}, ${o.protocol} ${quote(o.host, 60)} universe ${o.universe} channel ${o.channel}`;
  return `${id(k)} ${quote(o.name, 60)}: ${o.kind}, ${size}`;
}

/** Whom the nodes OSCReceiver, WebSocketSender and so on can name in Device. Without an address: that is between the author and the room. */
const deviceLines = (p: Project): string[] => Object.entries(p.room.devices ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, d]) => `${id(k)} ${quote(d.name, 60)}: ${DEVICE_KINDS[d.kind]}${d.kind === 'osc' ? `, ${[d.listen === undefined ? '' : 'can be heard', d.host && d.port ? 'can be sent to' : ''].filter(Boolean).join(' and ') || 'has no address yet'}` : d.way === 'out' && !d.url ? ', has no address yet' : ''}`);
const objectLines = (p: Project): string[] => Object.entries(p.room.objects ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, o]) => `${id(k)} ${quote(o.name, 60)}: ${o.width} x ${o.depth} mm`);
/** The first levels of a project; what is long is cut and says where to look. */
export function overview(p: Project, problems: Problem[]): string[] {
  const used = new Map<string, number>(), lines: string[] = [], errors = problems.filter(x => x.level === 'error').length;
  for (const { graph } of graphs(p)) for (const n of Object.values(graph.nodes)) used.set(n.use, (used.get(n.use) ?? 0) + 1);
  const section = (title: string, list: string[], max: number, where: string) => {
    lines.push(`## ${title}`);
    let n = 0, size = 0;
    while (n < list.length && (n === 0 || size + list[n]!.length < max)) size += list[n++]!.length + 1;
    lines.push(...list.slice(0, n), ...(n < list.length ? [`… ${list.length - n} more lines: look at ${where}`] : []), ...(list.length ? [] : ['none']));
  };
  const parts = graphs(p).filter(g => g.kind !== 'root').map(g => partLine(g.path, (g.kind === 'block' ? p.blocks : p.pucks)[g.id]!, used.get(g.path) ?? 0));
  // A large page: first what it is made of. A small model drowns in two hundred lines of small maths, and saw only those that begin with an a.
  const main = pageSize(p.root) > 40 ? stands(p.root) : undefined, rest = main ? Object.values(p.root.nodes).filter((_, i) => !main.has(Object.keys(p.root.nodes)[i]!)) : [], sorts = new Map<string, number>(); for (const n of rest) { const k = LIBRARY[n.use]?.name ?? n.use; sorts.set(k, (sorts.get(k) ?? 0) + 1); }
  section(`root: the project, ${Object.keys(p.root.nodes).length} nodes${rest.length ? `. Here its parts; ${rest.length} small ones are only counted` : ''}`, [...(rest.length ? [`small nodes (look at "root" for each): ${some([...sorts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`), 12)}`] : []), ...nodeLines(p, 'root', p.root, 0, main)], 4000, '"root"');
  section('blocks and puck UIs (look at "block:<id>" or "puck:<id>" for the inside)', parts, 2500, '"parts"');
  section('channels', Object.keys(p.channels).sort().map(k => channelLine(k, p.channels[k]!)), 1800, '"channels"');
  section('room outputs', Object.keys(p.room.outputs).sort().map(k => outputLine(k, p.room.outputs[k]!) + areaWords(p, k)), 1000, '"room"');
  if (deviceNames(p).length) section('devices', deviceLines(p), 600, '"room"');
  if (objectLines(p).length) section('objects on the table (TableObject)', objectLines(p), 600, '"room"');
  lines.push(`## check: ${plural(errors, 'error')}, ${plural(problems.length - errors, 'warning')}${problems.length ? ' (tool check)' : ''}`);
  return lines;
}

const exact = (v: unknown, where: string) => { const s = json(v); return s.length > MAX_ANSWER - 4000 ? `${s.slice(0, MAX_ANSWER - 4000)}… cut: too long to show whole. Look at ${where}` : s; };

/** The code of a node, as plain text. It is somebody's text, so it stands between two marks that nothing inside it can know. */
function codeLines(n: GraphNode): string[] {
  if (!hasCode(n.use)) return [];
  const code = String(n.set?.Code ?? ''), mark = `==== ${digest(code)} ====`;
  return code ? [`code, between the two marks (write_code changes it; send it whole, without the marks):`, mark, ...code.split('\n').map(l => line(l.replaceAll('\t', '  ').replace(/\r$/, ''), 2000)), mark] : ['code: none yet. write_code writes it'];
}
const withoutCode = (n: GraphNode): GraphNode => { if (!hasCode(n.use) || !n.set) return n; const { Code: _c, Pins: _p, ...set } = n.set; return { ...n, set }; };

/** One place, in full: what `edit` needs to change it. */
export function detail(p: Project, at: string, content: Content | null): string[] {
  if (at === 'channels') return [`## channels`, ...Object.keys(p.channels).sort().map(k => channelLine(k, p.channels[k]!))];
  if (at === 'room') return ['## room outputs', ...Object.keys(p.room.outputs).sort().map(k => outputLine(k, p.room.outputs[k]!) + areaWords(p, k)), ...(watched(p) ? [AREAS_SAID] : []), '## devices (only the author adds or changes one)', ...(deviceLines(p).length ? deviceLines(p) : ['none']), /* In a sensor room without a table nothing can be put down, so nothing speaks of it. */ ...(watched(p) && !objectLines(p).length && !Object.values(p.room.outputs).some(o => o.kind === 'table') ? [] : ['## objects on the table (setObject)', ...(objectLines(p).length ? objectLines(p) : ['none'])])];
  if (at === 'parts') return ['## blocks and puck UIs', ...graphs(p).filter(g => g.kind !== 'root').map(g => partLine(g.path, (g.kind === 'block' ? p.blocks : p.pucks)[g.id]!, graphs(p).reduce((n, x) => n + Object.values(x.graph.nodes).filter(y => y.use === g.path).length, 0)))];
  if (at === 'assets') return contentLines(p, content);
  if (at.startsWith('assets/')) return fileLines(p, at, content);
  if (at.startsWith('channel:')) {
    const k = only(at.slice(8), channelNames(p)) ?? at.slice(8), c = channelAt(p, k), u = uses(p, k);
    return [`## ${channelLine(k, c)}`, `exact: ${exact(c, '"channels"')}`, `read by: ${some(u.reads, 30)}`, `changed by: ${some(u.writes, 30)}`];
  }
  if (at.startsWith('output:')) {
    const k = only(at.slice(7), outputNames(p)) ?? at.slice(7), o = Object.hasOwn(p.room.outputs, k) ? p.room.outputs[k]! : refuse(`There is no output ${quote(k)}. ${among('output', k, outputNames(p))}`);
    return [`## ${outputLine(k, o)}${areaWords(p, k)}`, ...(areaWords(p, k) ? [AREAS_SAID] : []), `exact: ${exact(o, '"room"')}`];
  }
  // The bare id or name of a channel or an output, when no graph is called so.
  if (!/[:/]/.test(at) && at !== 'root') for (const [kind, known] of [['channel', channelNames(p)], ['output', outputNames(p)]] as const) if (known.some(k => k.id === at) && !graphs(p).some(g => only(at, nodeNames(p, g.graph)))) return detail(p, `${kind}:${at}`, content);
  const f = find(p, at);
  if (f.node) at = [f.path, f.id!, ...f.chain].join('/');
  if (!f.node) {
    const [kind, k] = splitUse(f.path), part = kind === 'block' ? p.blocks[k] : kind === 'puck' ? p.pucks[k] : undefined;
    return [`## ${f.path}${part ? ` ${quote(part.name)}: in ${pinList(part.inputs)}; out ${pinList(part.outputs)}.${grouped([...part.inputs, ...part.outputs])}` : ': the project'}`, ...(kind === 'puck' ? pageLines(p, k) : []), ...nodeLines(p, f.path, f.graph)];
  }
  if (f.state) {
    const arrows = f.machine!.arrows.filter(a => a.from === f.chain.at(-1) || a.to === f.chain.at(-1));
    return [`## state ${line(at, 300)} ${quote(f.state.name)}`, `exact: ${exact(f.state, 'its states one by one')}`, ...(arrows.length ? ['arrows from it and to it, in the order that counts:', ...arrows.map(a => exact(a, 'it'))] : ['no arrow'])];
  }
  const pins = pinsOfNode(p, f.path, f.id!, libraryPins), g = f.graph, me = f.id!;
  const feeds = (name: string): string => { const w = g.wires.filter(x => x.to[0] === me && x.to[1] === name).map(x => `${id(x.from[0])}.${pin(x.from[1])}`); return w.length ? ` < ${some(w, 8)}` : ''; };
  const goes = (name: string): string => { const w = g.wires.filter(x => x.from[0] === me && x.from[1] === name).map(x => `${id(x.to[0])}.${pin(x.to[1])}`); return w.length ? ` > ${some(w, 8)}` : ''; };
  // The value of this node, where it has one: the start value of its kind alone was read as what is written there.
  const n = f.node, one = (s: PinSpec, side?: 'in' | 'set', wired?: boolean): string => {
    const x = side === 'in' ? n.in?.[s.name] : undefined, own = wired ? '' : x ? ('channel' in x ? `channel ${id(x.channel)}${x.puck ? ` of puck ${x.puck}` : ''}` : 'states' in x ? `while ${x.states.map(t => stateWord(t, f.path)).join(' or ')}` : value(x.value, 60))
      : side === 'set' && n.set && Object.hasOwn(n.set, s.name) ? (s.name === 'Code' && hasCode(n.use) ? 'in "code" below' : s.name === 'Tracks' && n.use === TIMELINE ? String(trackCount(n.set[s.name]!)) : value(n.set[s.name]!, 60)) : undefined;
    if (own === undefined) return pinText(s);
    const start = s.value !== undefined && s.value !== null && s.value !== '' ? value(s.value, 40) : '';
    return `${pinText({ ...s, value: null })}${own ? ` = ${own}${start && start !== own ? ` (a new node: ${start})` : ''}` : ''}`;
  };
  const shown = (l: PinSpec[] | undefined, tail: (name: string) => string, side?: 'in' | 'set') => [...(l ?? []).slice(0, 60).map(s => `  ${one(s, side, side === 'in' && !!tail(s.name))}${tail(s.name)}`), ...((l?.length ?? 0) > 60 ? [`  … ${l!.length - 60} more: look at "parts", or at the states`] : [])];
  return [`## node ${line(at, 300)} ${quote(nodeName(p, f.node, me))}`, `exact: ${exact(withoutCode(withoutTracks(f.node)), 'its states, such as "root/logic/rest"')}`, ...trackLines(f.node),
    ...(pins ? ['inputs:', ...shown(pins.in, feeds, 'in'), 'outputs:', ...shown(pins.out, goes), ...(pins.set?.length ? ['settings:', ...shown(pins.set, () => '', 'set')] : [])] : ['its pins are not known: the part or the library node is missing']),
    ...(f.node.machine ? ['states:', ...machineLines(f.node.machine, '  ')] : []), ...codeLines(f.node)];
}

const where = (x: Problem) => [x.part ?? '', x.node ?? '', x.state ?? ''].filter(Boolean).join('/') + (x.arrow ? ` arrow ${x.arrow}` : '') || (x.channel ? `channel:${x.channel}` : x.output ? `output:${x.output}` : 'project');
/** A channel that is closed to nodes: the edit that opens it, whole, as setChannel takes a channel only so. */
const opened = (p: Project, x: Problem): string => (x.channel && /only the logic may change/.test(x.text) && Object.hasOwn(p.channels, x.channel) ? `. To let it be written: ${JSON.stringify({ do: 'setChannel', id: x.channel, channel: { ...p.channels[x.channel]!, write: 'all' } })}` : '');
export const problemLine = (p: Project) => (x: Problem): string => `${x.level} at ${line(where(x), 200)}: ${sentence(p, x.text)}${opened(p, x)}`;
