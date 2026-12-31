// A project as text files. The same project always gives the same bytes, so a one-node change is a small diff.
import { FORMAT, libraryPins, PART_FORMAT } from '@artlux/ix-contracts';
import type { Graph, Part, PinsOf, Problem, Project, SavedMapping } from '@artlux/ix-contracts';
import { cmp, isId, isObj, jsonBad, MAX_STATES, sorted, tooNested } from './core.ts';
import * as shape from './shape.ts';
import { checkProject } from './check.ts';

export type FileKind = 'project' | 'channels' | 'room' | 'block' | 'puck' | 'card' | 'mapping';
type Data = Record<string, unknown>;
/** `UPGRADES[n]` turns one file of format n into format n + 1. Empty while there is only one format. */
export type Upgrades = Record<number, (kind: FileKind, data: Data) => Data>;
export const UPGRADES: Upgrades = {};

export type Opened = { ok: true; project: Project; problems: Problem[] } | { ok: false; reason: string };

/** Fields of the project that other files fill; `channelsExtra` holds what a newer version adds beside `channels`. */
const TAKEN = ['blocks', 'pucks', 'channels', 'room', 'channelsExtra', 'mappings', 'mappingsUnread'];
const SHAPES = { project: shape.projectFile, channels: shape.channelsFile, room: shape.roomFile, block: shape.part, puck: shape.part, card: shape.card, mapping: shape.savedMapping };

export class Refusal extends Error {}

export function read(path: string, text: string, kind: FileKind, upgrades: Upgrades): Data {
  const refuse = (why: string): never => { throw new Refusal(`${path}: ${why}`); };
  let data: unknown;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) {
    // The place first, in words; the parser's own text after it, for whoever repairs the file by hand.
    const detail = (e as Error).message, line = /line (\d+)/.exec(detail)?.[1];
    return refuse(/^(<{7}|>{7})( |\r?$)/m.test(text) ? 'this file has an unresolved git conflict' : `this file is damaged${line ? ` near line ${line}` : ''}. Detail: ${detail}`);
  }
  if (!isObj(data)) return refuse('it must be an object');
  const format = data.format;
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 0) return refuse('format is missing or is not a whole number');
  // Only a patch has a format 2, for the frames ForEach and Repeat.
  const newest = kind === 'block' || kind === 'puck' ? PART_FORMAT : FORMAT;
  if (format > newest) return refuse(`it was made by a newer version (format ${format}, this one reads up to ${newest}). It is left as it is.`);
  // Before the upgrades: an upgrade copies keys, and must never meet `__proto__`.
  const unsafe = jsonBad(data);
  if (unsafe) return refuse(unsafe);
  let out: Data = data;
  for (let n = format; n < FORMAT; n++) {
    const up = Object.hasOwn(upgrades, n) ? upgrades[n] : undefined;
    if (!up) return refuse(`format ${n} is too old and cannot be upgraded`);
    out = { ...up(kind, out), format: n + 1 };
  }
  const wrong = SHAPES[kind](out, '');
  return wrong ? refuse(wrong) : out;
}

export function openProject(files: Record<string, string>, options: { upgrades?: Upgrades; pins?: PinsOf } = {}): Opened {
  const upgrades = options.upgrades ?? UPGRADES;
  try {
    const found = new Map(Object.keys(files).map(k => [k.replace(/\\/g, '/'), files[k]!]));
    const need = (path: string, kind: FileKind): Data => {
      const text = found.get(path);
      if (text === undefined) throw new Refusal(`${path}: this file is missing`);
      return read(path, text, kind, upgrades);
    };
    const main = need('project.json', 'project'), channels = need('channels.json', 'channels'), room = need('room.json', 'room');
    const taken = TAKEN.find(k => Object.hasOwn(main, k));
    if (taken) return { ok: false, reason: `project.json: "${taken}" does not belong in this file` };

    const parts = { block: {} as Record<string, Part>, puck: {} as Record<string, Part> };
    const seen = new Set<string>();
    for (const path of [...found.keys()].sort()) {
      const m = /^(block|puck)s\/([^/]*)\.json$/.exec(path);
      if (!m) continue;
      const kind = m[1] as 'block' | 'puck', part = read(path, found.get(path)!, kind, upgrades) as unknown as Part;
      if (part.id !== m[2]) return { ok: false, reason: `${path}: the file is named "${m[2]}" but its id says "${part.id}"` };
      const key = `${kind}/${part.id.toLowerCase()}`;
      if (seen.has(key)) return { ok: false, reason: `${path}: another file has the same name with other capitals; Windows would keep only one` };
      seen.add(key);
      parts[kind][part.id] = part;
    }

    // A mapping that is damaged, or of a newer version, is said and left as it is: the project opens without it.
    const mappings: Record<string, SavedMapping> = {}, unread: NonNullable<Project['mappingsUnread']> = {};
    for (const path of [...found.keys()].sort()) {
      const id = /^mappings\/([^/]*)\.json$/.exec(path)?.[1], text = found.get(path)!;
      if (!isId(id)) continue;
      try {
        // What ix-files gives instead of a text that it does not read.
        const large = /^too large for a mapping: (\d+ MB)/.exec(text)?.[1]; if (large) throw new Refusal(`${path} is too large to be a mapping: ${large}`);
        const m = read(path, text, 'mapping', upgrades) as unknown as SavedMapping;
        if (m.id !== id) throw new Refusal(`${path}: the file is named "${id}" but its id says "${m.id}"`);
        mappings[id] = m;
      } catch (e) { if (!(e instanceof Refusal)) throw e; unread[id] = { text, why: e.message }; }
    }

    const { format: _c, channels: list, ...channelsExtra } = channels;
    const project = {
      ...main, blocks: parts.block, pucks: parts.puck, channels: list, room,
      ...(Object.keys(channelsExtra).length ? { channelsExtra } : {}), ...(Object.keys(mappings).length ? { mappings } : {}), ...(Object.keys(unread).length ? { mappingsUnread: unread } : {}),
    } as unknown as Project;
    return { ok: true, project, problems: checkProject(project, options.pins ?? libraryPins) };
  } catch (e) {
    return { ok: false, reason: e instanceof Refusal ? e.message : `the project cannot be read (${(e as Error).message})` };
  }
}

/** THE RULE FOR EVERY SAVE. Of the files that were read, those that this project holds: only they are ours to change, or to remove when somebody removed that part.
 *  `left`: read, but not taken in, for whatever reason. They must never be in the `base` of a write, for what is there and not in the project any more is removed. */
export function takenIn(files: Record<string, string>, project: Project): { files: Record<string, string>; left: string[] } {
  const parts = { blocks: [project.blocks], pucks: [project.pucks], mappings: [project.mappings, project.mappingsUnread] }, holds = (path: string) => { const m = /^(blocks|pucks|mappings)\/(.*)\.json$/.exec(path); return m ? parts[m[1] as keyof typeof parts].some(o => o && Object.hasOwn(o, m[2]!)) : ['project.json', 'channels.json', 'room.json'].includes(path); };
  return { files: Object.fromEntries(Object.entries(files).filter(([p]) => holds(p))), left: Object.keys(files).filter(p => !holds(p)).sort() };
}

// Known keys first, in the order a person reads them; all others, and all ids, by character.
const FIRST = ['format', 'id', 'name', 'use', 'kind', 'first', 'from', 'to', 'when', 'at', 'channel', 'op', 'value'];
const rank = (k: string) => { const i = FIRST.indexOf(k); return i < 0 ? FIRST.length : i; };
const order = (o: object) => sorted(o).sort((a, b) => rank(a) - rank(b) || cmp(a, b));
/** The keys of these objects are ids, so none goes first: a node called `name` must not jump. */
const RECORDS = new Set(['nodes', 'states', 'blocks', 'pucks', 'channels', 'outputs', 'devices', 'objects', 'areas', 'in', 'set', 'example', 'screens', 'on']);
const keysOf = (o: Data, key: string) => (RECORDS.has(key) ? sorted(o) : order(o));

function compact(v: unknown, key = ''): string {
  if (Array.isArray(v)) return `[${v.map(x => compact(x)).join(', ')}]`;
  if (!isObj(v)) return JSON.stringify(v);
  const keys = keysOf(v, key);
  return keys.length ? `{ ${keys.map(k => `${JSON.stringify(k)}: ${compact(v[k], k)}`).join(', ')} }` : '{}';
}

/** 2 spaces; a wire, an arrow, a place stay on one line, so that changing one changes one line. */
function print(v: unknown, pad: string, key: string, inList: boolean): string {
  const one = compact(v, key);
  const flat = Array.isArray(v) ? v.every(x => !isObj(x) && !Array.isArray(x)) : !isObj(v) || (inList && one.length <= 140) || one === '{}';
  if (flat) return one;
  const deeper = pad + '  ';
  if (Array.isArray(v)) return `[\n${v.map(x => deeper + print(x, deeper, '', true)).join(',\n')}\n${pad}]`;
  const o = v as Data;
  return `{\n${keysOf(o, key).map(k => `${deeper}${JSON.stringify(k)}: ${print(o[k], deeper, k, false)}`).join(',\n')}\n${pad}}`;
}
export const text = (v: unknown) => print(v, '', '', false) + '\n';

/** The order of wires means nothing, so they are written sorted: two people who each add one then rarely collide. */
function tidy(graph: Graph): Graph {
  const key = (w: Graph['wires'][number]) => [...w.from, ...w.to];
  return { ...graph, wires: [...graph.wires].sort((a, b) => {
    const x = key(a), y = key(b);
    for (let i = 0; i < 4; i++) { const c = cmp(x[i]!, y[i]!); if (c) return c; }
    return 0;
  }) };
}
export const tidyPart = (part: Part): Part => ({ ...part, ...(part.region && { format: Math.max(PART_FORMAT, part.format) }), graph: tidy(part.graph) });

export function saveProject(project: Project): Record<string, string> {
  // Such files would not open again, and printing them could overflow.
  if (tooNested(project)) throw new Error(`States stand inside each other on more than ${MAX_STATES} levels: this cannot be saved`);
  const { blocks, pucks, channels, room, channelsExtra, mappings, mappingsUnread, ...main } = project as Project & { channelsExtra?: Data };
  const files: Record<string, string> = {
    'project.json': text({ ...main, root: tidy(main.root) }),
    'channels.json': text({ ...channelsExtra, format: FORMAT, channels }),
    'room.json': text(room),
  };
  for (const id of sorted(blocks)) files[`blocks/${id}.json`] = text(tidyPart(blocks[id]!));
  for (const id of sorted(pucks)) files[`pucks/${id}.json`] = text(tidyPart(pucks[id]!));
  for (const id of sorted(mappings ?? {})) files[`mappings/${id}.json`] = text(mappings![id]!);
  for (const id of sorted(mappingsUnread ?? {})) files[`mappings/${id}.json`] = mappingsUnread![id]!.text;
  return files;
}
