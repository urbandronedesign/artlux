// Where the files of the piece are used, and what changes when one gets another name. Pure: the page, the app and Claude ask the same functions.
import type { Arrow, Cond, ContentItem, ContentKind, ContentUse, Edit, GraphNode, GraphPath, Id, LiveItem, Machine, PcFace, Project, SavedScreen, Value } from '@artlux/ix-contracts';
import { foldersOf, isFontPin, libraryPins, PICTURE_FOLDER, TIMELINE } from '@artlux/ix-contracts';
import { graphAt, graphs, machines, pinsOfNode, tracksOf } from '@artlux/ix-project';
import type { GraphRef } from '@artlux/ix-project';

/** What a tile gives when it is dragged: `dataTransfer.setData(DRAG, JSON.stringify({ items }))`. */
export const DRAG = 'application/artlux-ix-content';
/** `columns`: of a table, those that its node begins with. */
export type Thing = { file: string; kind: ContentKind; columns?: string } | LiveItem;
export interface Dragged { items: Thing[] }
/** Null: it is not ours, or it is broken. A page that is not this one could have made it. */
export function readDrag(text: string): Thing[] | null {
  let j: unknown;
  try { j = JSON.parse(text); } catch { return null; }
  const l = (j as Partial<Dragged> | null)?.items;
  const good = (x: unknown): x is Thing => { const t = x as Record<string, unknown> | null; return !!t && typeof t === 'object' && (typeof t.file === 'string' && t.file.startsWith('assets/') ? ['film', 'image', 'drawing', 'model', 'scene', 'font', 'sound', 'sky', 'table'].includes(t.kind as string) : typeof t.source === 'string' && !!t.source && (t.from === 'ndi' || t.from === 'spout')); };
  return Array.isArray(l) && l.length > 0 && l.every(good) ? l : null;
}
/** A use the contract has no place for yet: the first value of a channel, or what a state writes or an arrow compares. Then `node` is '' for a channel, and for an output that a calibration file bends. */
export interface Use extends ContentUse { channel?: Id; output?: Id; /** A saved mapping. */ mapping?: Id; state?: Id; arrow?: Id }

/** For Windows `Sea.mp4` and `sea.mp4` are one file, so a document that writes it otherwise still plays, and must follow a new name too. */
export const sameFile = (file: string): string => file.toLowerCase();
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = <T>(rec: Record<string, T> | undefined, k: string): T | undefined => (rec && Object.hasOwn(rec, k) ? rec[k] : undefined);

// ── another name ────────────────────────────────────────────────────
/** Every text in any plain data that is this file, or lies in this folder. The SAME object comes back when nothing changed: also for a visit. */
export function renameValue<T>(v: T, from: string, to: string): T {
  const f = sameFile(from), below = `${f}/`;
  const go = (x: unknown): unknown => {
    if (typeof x === 'string') { const l = sameFile(x); return l === f ? to : l.startsWith(below) ? to + x.slice(from.length) : x; }
    if (Array.isArray(x)) { const n = x.map(go); return n.every((y, i) => y === x[i]) ? x : n; }
    if (!isObj(x)) return x;
    let n: Record<string, unknown> | null = null;
    for (const k of Object.keys(x)) { const y = go(x[k]); if (y !== x[k]) (n ??= { ...x })[k] = y; }
    return n ?? x;
  };
  return go(v) as T;
}
/** `Tracks` and `Pins` are JSON in a text. */
function renameSet(set: Record<string, Value>, from: string, to: string): Record<string, Value> {
  let next = renameValue(set, from, to);
  for (const k of ['Tracks', 'Pins']) {
    const text = own(next, k);
    if (typeof text !== 'string' || !text) continue;
    let was: unknown;
    try { was = JSON.parse(text); } catch { continue; }
    const now = renameValue(was, from, to);
    if (now !== was) next = { ...next, [k]: JSON.stringify(now) };
  }
  return next;
}
const each = <T>(rec: Record<string, T>, f: (v: T) => T): Record<string, T> => { let n: Record<string, T> | null = null; for (const k of Object.keys(rec)) { const y = f(rec[k]!); if (y !== rec[k]) (n ??= { ...rec })[k] = y; } return n ?? rec; };
const list = <T>(l: T[], f: (v: T) => T): T[] => { const n = l.map(f); return n.every((x, i) => x === l[i]) ? l : n; };
/** Only the values: the name of a state or a word of an arrow is never a file. */
function renameMachine(m: Machine, from: string, to: string): Machine {
  const cond = (c: Cond): Cond => { const [k, l] = 'all' in c ? ['all', c.all] as const : ['any', c.any] as const, n = list(l, x => { const value = renameValue(x.value, from, to); return value === x.value ? x : { ...x, value }; }); return n === l ? c : { [k]: n } as Cond; };
  const states = each(m.states, s => {
    const sets = s.sets && list(s.sets, x => { if (!('to' in x)) return x; const v = renameValue(x.to, from, to); return v === x.to ? x : { ...x, to: v }; }), inside = s.inside && renameMachine(s.inside, from, to);
    return sets === s.sets && inside === s.inside ? s : { ...s, ...(sets && { sets }), ...(inside && { inside }) };
  });
  const arrows = list(m.arrows, (a): Arrow => {
    const iff = a.if && cond(a.if), when = 'value' in a.when ? ((v: Cond) => (v === (a.when as { value: Cond }).value ? a.when : { ...a.when, value: v }))(cond(a.when.value)) : a.when;
    return iff === a.if && when === a.when ? a : { ...a, when: when as Arrow['when'], ...(iff && { if: iff }) };
  });
  return states === m.states && arrows === m.arrows ? m : { ...m, states, arrows };
}
const renameNode = (n: GraphNode, from: string, to: string): GraphNode => {
  const set = n.set && renameSet(n.set, from, to), inp = n.in && renameValue(n.in, from, to), machine = n.machine && renameMachine(n.machine, from, to);
  return set === n.set && inp === n.in && machine === n.machine ? n : { ...n, ...(set && { set }), ...(inp && { in: inp }), ...(machine && { machine }) };
};
/**
 * The whole document with another name for one file, or for a folder and all that lies in it (`assets/a` never touches `assets/ab`).
 * The SAME object comes back when nothing in it changed, and all that did not change is shared.
 * No edits: it must also work on every step of the undo and on a project that is not quite right, where an edit could be refused.
 */
export function renameContent(project: Project, from: string, to: string): Project {
  const graph = (g: Project['root']) => { const nodes = each(g.nodes, n => renameNode(n, from, to)); return nodes === g.nodes ? g : { ...g, nodes }; };
  const parts = (r: Project['blocks']) => each(r, p => { const g = graph(p.graph); return g === p.graph ? p : { ...p, graph: g }; });
  const root = graph(project.root), blocks = parts(project.blocks), pucks = parts(project.pucks);
  const channels = each(project.channels, c => { const start = renameValue(c.start, from, to); return start === c.start ? c : { ...c, start }; });
  const lines = <T extends Pick<SavedScreen, 'calibrated'>>(o: T): T => { if (typeof o.calibrated !== 'object') return o; const file = renameValue(o.calibrated.file, from, to); return file === o.calibrated.file ? o : { ...o, calibrated: { ...o.calibrated, file } }; };
  const mappings = project.mappings && each(project.mappings, m => { const screens = each(m.screens, lines); return screens === m.screens ? m : { ...m, screens }; });
  const outputs = each(project.room.outputs, o => (o.kind === 'screen' ? lines(o) : o)), room = outputs === project.room.outputs ? project.room : { ...project.room, outputs };
  return room === project.room && root === project.root && blocks === project.blocks && pucks === project.pucks && channels === project.channels && mappings === project.mappings ? project : { ...project, root, blocks, pucks, channels, room, ...mappings && { mappings } };
}

// ── where ───────────────────────────────────────────────────────────
/** The clips that show what comes out here, through wires, the edges of blocks, and the nodes that only pass a picture on. */
function clipsFrom(p: Project, all: GraphRef[]): (graph: GraphPath, node: Id, pin: string) => number {
  const key = (...k: string[]) => JSON.stringify(k), wires = new Map<string, [Id, string][]>(), stand = new Map<string, [GraphPath, Id][]>();
  for (const { path, graph } of all) {
    for (const w of graph.wires) { const k = key(path, ...w.from), l = wires.get(k); if (l) l.push(w.to); else wires.set(k, [w.to]); }
    for (const id of Object.keys(graph.nodes)) {
      const n = graph.nodes[id]!, played = n.machine ? machines(n.machine).flatMap(m => Object.values(m.machine.states).flatMap(s => own(graph.nodes, s.play ?? '')?.use ?? [])) : [];
      // What a played block gives comes out of the Automata.
      for (const use of new Set([n.use, ...played])) if (use.startsWith('block:') || use.startsWith('puck:')) { const l = stand.get(use); if (l) l.push([path, id]); else stand.set(use, [[path, id]]); }
    }
  }
  return (graph, node, pin) => {
    const seen = new Set<string>();
    let clips = 0;
    const into = (path: GraphPath, id: Id, inp: string): void => {
      const k = key('in', path, id, inp), n = own(graphAt(p, path)?.nodes, id);
      if (!n || seen.has(k)) return;
      seen.add(k);
      if (n.use === TIMELINE) { for (const t of tracksOf(p, path, id).tracks?.tracks ?? []) if (t.kind === 'pictures') clips += t.clips.filter(c => c.in === inp).length; return; }
      if (n.use.startsWith('block:') || n.use.startsWith('puck:')) { const g = graphAt(p, n.use); for (const x of Object.keys(g?.nodes ?? {})) if (g!.nodes[x]!.use === 'in') out(n.use, x, inp); return; }
      if (n.use === 'out') { for (const [g, x] of stand.get(path) ?? []) out(g, x, inp); return; }
      const pins = pinsOfNode(p, path, id, libraryPins);
      if (pins?.in.some(i => i.name === inp && i.kind === 'picture')) for (const o of pins.out) if (o.kind === 'picture') out(path, id, o.name);
    };
    const out = (path: GraphPath, id: Id, o: string): void => { for (const [n, i] of wires.get(key(path, id, o)) ?? []) into(path, n, i); };
    if (pin.startsWith('>')) into(graph, node, pin.slice(1)); else out(graph, node, pin);
    return clips;
  };
}
const texts = (v: unknown): string[] => (typeof v === 'string' ? (v ? [v] : []) : Array.isArray(v) ? v.flatMap(texts) : []);
const named = (v: unknown): string[] => texts(v).filter(s => s.startsWith('assets/'));
/** Files that a code names, each once: a whole text that begins with `assets/`, or what is asked of `assets` itself, where that word is not needed. A line that is switched off counts too: better one use too many than a file that is thrown away. */
export function codeFiles(code: string): string[] {
  const out = new Set<string>();
  for (const m of code.matchAll(/(['"`])(assets\/[^'"`\n\\$]+)\1/g)) out.add(m[2]!);
  for (const m of code.matchAll(/\bassets\s*\.\s*\w+\s*\(\s*(['"`])([^'"`\n\\$]+)\1/g)) out.add(m[2]!.startsWith('assets/') ? m[2]! : `assets/${m[2]}`);
  return [...out];
}
const known = new WeakMap<Project, Use[]>();
/** Every use of every file, in the order of the graphs. What an older version left on a node counts too: it still names the file. The answer is kept for a document, which never changes in place. */
export function usesOf(p: Project): Use[] {
  const had = known.get(p);
  if (had) return had;
  const all = graphs(p), clips = clipsFrom(p, all), uses: Use[] = [];
  for (const id of Object.keys(p.channels).sort()) for (const file of p.channels[id]!.kind === 'content' ? texts(p.channels[id]!.start) : []) uses.push({ file, graph: 'root', node: '', channel: id });
  for (const id of Object.keys(p.room.outputs).sort()) { const o = p.room.outputs[id]!; if (o.kind === 'screen' && typeof o.calibrated === 'object') uses.push({ file: o.calibrated.file, graph: 'root', node: '', output: id }); }
  for (const id of Object.keys(p.mappings ?? {}).sort()) for (const file of new Set(Object.values(p.mappings![id]!.screens).flatMap(s => (typeof s.calibrated === 'object' ? [s.calibrated.file] : [])))) uses.push({ file, graph: 'root', node: '', mapping: id });
  for (const { path, graph } of all) for (const id of Object.keys(graph.nodes).sort()) {
    const n = graph.nodes[id]!, pins = pinsOfNode(p, path, id, libraryPins);
    /** On a pin for content every text is a file; on one that nobody knows, only what looks like one. */
    const files = (l: { name: string; kind: string }[] | undefined, pin: string, v: unknown) => { const spec = l?.find(s => s.name === pin); return !spec ? named(v) : spec.kind === 'content' ? texts(v) : isFontPin(n.use, pin) ? named(v) : []; };
    const count = (c: number) => (c ? { clips: c } : {});
    for (const [set, v] of Object.entries(n.set ?? {})) for (const file of files(pins?.set, set, v)) uses.push({ file, graph: path, node: id, set, ...(n.use === PICTURE_FOLDER && { folder: true as const }), ...count((pins?.out ?? []).filter(o => o.kind === 'content' || o.kind === 'picture').reduce((k, o) => k + clips(path, id, o.name), 0)) });
    for (const [inp, v] of Object.entries(n.in ?? {})) if ('value' in v && !graph.wires.some(w => w.to[0] === id && w.to[1] === inp)) for (const file of files(pins?.in, inp, v.value)) uses.push({ file, graph: path, node: id, in: inp, ...((n.use === PICTURE_FOLDER || /^Folder/.test(inp)) && { folder: true as const }), ...count(clips(path, id, `>${inp}`)) });
    if (n.use === 'artlux/three@1' && typeof n.set?.Code === 'string') for (const file of codeFiles(n.set.Code)) uses.push({ file, graph: path, node: id, set: 'Code', code: true });
    const lines = (c: Cond | undefined) => (!c ? [] : 'all' in c ? c.all : c.any), content = (ch: Id) => own(p.channels, ch)?.kind === 'content';
    for (const { machine } of n.machine ? machines(n.machine) : []) {
      for (const state of Object.keys(machine.states).sort()) for (const s of machine.states[state]!.sets ?? []) if ('to' in s && content(s.channel)) for (const file of texts(s.to)) uses.push({ file, graph: path, node: id, state });
      for (const a of machine.arrows) for (const l of [...lines(a.if), ...lines('value' in a.when ? a.when.value : undefined)]) if (content(l.channel)) for (const file of texts(l.value)) uses.push({ file, graph: path, node: id, arrow: a.id });
    }
  }
  known.set(p, uses);
  return uses;
}
/** By file, for a list: a file on the disk is looked up with `sameFile`. */
export function usesByFile(uses: readonly Use[]): Map<string, Use[]> { const m = new Map<string, Use[]>(); for (const u of uses) { const k = sameFile(u.file), l = m.get(k); if (l) l.push(u); else m.set(k, [u]); } return m; }
/** Who names this file, and who names the folder in which it lies as a picture. */
export function usesFor(by: ReadonlyMap<string, Use[]>, file: string): readonly Use[] {
  const k = sameFile(file), l = by.get(k) ?? NOBODY, dir = by.get(k.slice(0, k.lastIndexOf('/')))?.filter(u => u.folder && foldersOf([k])[sameFile(u.file)]);
  return dir?.length ? [...l, ...dir] : l;
}
const NOBODY: readonly Use[] = [];
/** Files that are named and not there, each once, as the document writes them. Not those of a code, which only the author can change, nor a calibration file, which is no content, nor a folder: their nodes and screens say it themselves. */
export function missing(uses: readonly Use[], items: readonly Pick<ContentItem, 'file'>[]): string[] {
  const there = new Set(items.map(i => sameFile(i.file))), out = new Map<string, string>();
  for (const u of uses) { if (u.code || u.output || u.mapping || u.folder) continue; const k = sameFile(u.file); if (!there.has(k) && !out.has(k)) out.set(k, u.file); }
  return [...out.values()];
}

// ── edits ───────────────────────────────────────────────────────────
/**
 * *Find it*, or another file in the place of this one: every use follows, as one step that can be undone. For a file that got another NAME on the disk it is `renameContent`,
 * which also changes the steps of the undo.
 */
export function useInstead(p: Project, from: string, to: string): Edit[] {
  const next = renameContent(p, from, to), edits: Edit[] = [];
  if (next === p) return edits;
  for (const id of Object.keys(next.channels)) if (next.channels[id] !== p.channels[id]) edits.push({ do: 'setChannel', id, channel: next.channels[id]! });
  for (const { path, graph } of graphs(next)) {
    const was = graphAt(p, path)!;
    if (graph === was) continue;
    for (const id of Object.keys(graph.nodes)) {
      const n = graph.nodes[id]!, o = was.nodes[id]!;
      if (n === o) continue;
      const pins = pinsOfNode(p, path, id, libraryPins);
      // What hangs on a pin that is not there any more cannot be set. It is used nowhere, so nobody misses it.
      for (const [name, value] of Object.entries(n.set ?? {})) if (value !== o.set![name] && pins?.set?.some(s => s.name === name)) edits.push({ do: 'setSetting', graph: path, id, name, value });
      for (const [name, input] of Object.entries(n.in ?? {})) if (input !== o.in![name] && pins?.in.some(s => s.name === name)) edits.push({ do: 'setInput', graph: path, id, name, input });
      if (n.machine && n.machine !== o.machine) for (const { machine, chain } of machines(n.machine)) {
        const at = { graph: path, node: id, ...(chain.length && { inside: chain }) }, old = machines(o.machine!).find(x => x.chain.join('/') === chain.join('/'))!.machine;
        for (const s of Object.keys(machine.states)) if (machine.states[s]!.sets !== old.states[s]!.sets) edits.push({ do: 'changeState', machine: at, id: s, change: { sets: machine.states[s]!.sets! } });
        machine.arrows.forEach((a, i) => { const b = old.arrows[i]!; if (a !== b) edits.push({ do: 'changeArrow', machine: at, id: a.id, change: { ...(a.when !== b.when && { when: a.when }), ...(a.if !== b.if && { if: a.if! }) } }); });
      }
    }
  }
  return edits;
}

// ── fonts of this PC ────────────────────────────────────────────────
/** A font that the project names and does not hold: on another PC the words look different. */
export interface PcFontUse { name: string; bold: boolean; italic: boolean; at: { graph: GraphPath; node: Id }[] }
/** Each once, with where it is used. A thick one is another file than the plain one, so it stands for itself. */
export function pcFonts(p: Project): PcFontUse[] {
  const out = new Map<string, PcFontUse>();
  for (const { path, graph } of graphs(p)) for (const id of Object.keys(graph.nodes).sort()) {
    const n = graph.nodes[id]!, name = isFontPin(n.use, 'Font') && typeof n.set?.Font === 'string' ? n.set.Font.trim() : '';
    if (!name || FONT.test(name)) continue;
    const bold = n.set!.Bold === true, italic = n.set!.Italic === true, k = `${name.toLowerCase()}|${bold}|${italic}`, had = out.get(k);
    if (had) had.at.push({ graph: path, node: id }); else out.set(k, { name, bold, italic, at: [{ graph: path, node: id }] });
  }
  return [...out.values()].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}
const FONT = /\.(ttf|otf|ttc|woff2?)$/i;
/** All that used it take the file. Read from the project as it is by then: a node that got another font meanwhile keeps it. */
export function useFontFile(p: Project, was: Pick<PcFontUse, 'name' | 'bold' | 'italic'>, got: PcFace): Edit[] {
  const f = pcFonts(p).find(x => x.name.toLowerCase() === was.name.toLowerCase() && x.bold === was.bold && x.italic === was.italic);
  return (f?.at ?? []).flatMap(({ graph, node }): Edit[] => { const put = (name: string, value: Value): Edit => ({ do: 'setSetting', graph, id: node, name, value }); return [put('Font', got.file), ...(got.bold ? [put('Bold', false)] : []), ...(got.italic ? [put('Italic', false)] : [])]; });
}

const NODES = { film: 'artlux/video-file@1', image: 'artlux/image-file@1', drawing: 'artlux/svg-file@1', model: 'artlux/model-file@1', scene: 'artlux/scene-file@1', font: 'artlux/text-2d@1', sound: 'artlux/audio-player@1', sky: 'artlux/skybox-light@1', table: 'artlux/table-file@1', ndi: 'artlux/ndi-receiver@1', spout: 'artlux/spout-receiver@1' } as const;
/** The node that brings this content: its `use` and its setting. */
export const nodeFor = (t: Thing): { use: string; set: Record<string, Value> } => ('file' in t ? { use: NODES[t.kind], set: { [t.kind === 'font' ? 'Font' : 'File']: t.file, ...(t.kind === 'table' && typeof t.columns === 'string' && { Columns: t.columns }) } } : { use: NODES[t.from], set: { Source: t.source } });
/** The place of one node of a file below the one before it. */
const STEP = 80;
/** On the canvas, the first at `at`, the others below it. `ids`: to select them. */
export function place(p: Project, graph: GraphPath, things: readonly Thing[], at: [number, number]): { edits: Edit[]; ids: Id[] } {
  const taken = new Set(Object.keys(graphAt(p, graph)?.nodes ?? {}).map(k => k.toLowerCase())), ids: Id[] = [];
  const edits = things.map((t, i): Edit => {
    const base = 'file' in t ? (t.kind === 'font' ? 'text' : t.kind) : 'live';
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}${n}`;
    taken.add(id); ids.push(id);
    return { do: 'addNode', graph, id, node: { ...nodeFor(t), at: [at[0], at[1] + i * STEP] } };
  });
  return { edits, ids };
}
