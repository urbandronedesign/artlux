// A block of a library as text files, and back. The folders themselves are read and written by ix-files, which knows nothing of what is in them.
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { BlockCard, LibraryBlock, LibraryKind, LibraryView, Part, PinsOf, Project } from '@artlux/ix-contracts';
import { get, sorted } from './core.ts';
import { read, Refusal, text, tidyPart, UPGRADES } from './files.ts';
import { hasCode, isExamplePath, takeBlock, unsound } from './blocks.ts';

const EMPTY: Project = { format: FORMAT, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } };

/** `block.json` and `patches/<id>.json`. The same block always gives the same bytes. */
export function saveBlock({ card, patches }: LibraryBlock): Record<string, string> {
  const files: Record<string, string> = { 'block.json': text(card) };
  for (const p of [...Object.values(patches.blocks), ...Object.values(patches.pucks)]) {
    if (Object.hasOwn(files, `patches/${p.id}.json`)) throw new Error(`Two patches have the id "${p.id}"`);
    files[`patches/${p.id}.json`] = text(tidyPart(p));
  }
  return files;
}
/** It is tried in an empty project too: a block that nobody could take is told here, not at the drop. */
export function openBlock(files: Record<string, string>, pins: PinsOf = libraryPins): { ok: true; block: LibraryBlock } | { ok: false; reason: string } {
  try {
    if (!Object.hasOwn(files, 'block.json')) return { ok: false, reason: 'block.json: this file is missing' };
    const card = read('block.json', files['block.json']!, 'card', UPGRADES) as unknown as BlockCard, patches: LibraryBlock['patches'] = { blocks: {}, pucks: {} }, seen = new Set<string>();
    for (const path of sorted(files)) {
      const id = /^patches\/([^/]*)\.json$/.exec(path)?.[1];
      if (id === undefined) continue;
      // A puck UI stands in nothing, so there is one at most, and it is the block itself.
      const kind = card.main.as === 'puck' && card.main.id === id ? 'puck' : 'block', part = read(path, files[path]!, kind, UPGRADES) as unknown as Part;
      if (part.id !== id) return { ok: false, reason: `${path}: the file is named "${id}" but its id says "${part.id}"` };
      if (seen.has(id.toLowerCase())) return { ok: false, reason: `${path}: another patch has the same name with other capitals` };
      seen.add(id.toLowerCase()); patches[kind === 'puck' ? 'pucks' : 'blocks'][id] = part;
    }
    const block: LibraryBlock = { card, patches, code: hasCode(patches) }, wrong = unsound(block);
    if (wrong) return { ok: false, reason: wrong };
    const bad = patches[card.main.as === 'puck' ? 'pucks' : 'blocks'][card.main.id]!.inputs.find(i => { const v = get(card.example, i.name); return (i.kind === 'content' || i.kind === 'picture') && typeof v === 'string' && !isExamplePath(v); });
    if (bad) return { ok: false, reason: `the example for "${bad.name}" is not a file in examples/` };
    const taken = takeBlock(EMPTY, block, 'x', { graph: 'root', at: [0, 0] }, pins);
    return 'reason' in taken ? { ok: false, reason: taken.reason } : { ok: true, block };
  } catch (e) { return { ok: false, reason: e instanceof Refusal ? e.message : `it cannot be read (${(e as Error).message})` }; }
}

/** What `readLibrary` of ix-files gives. */
export interface LibraryOnDisk { id: string | null; name: string; blocks: { folder: string; files: Record<string, string>; look?: string }[]; broken: { folder: string; why: string }[]; reading?: { done: number; all: number }; away?: string }
/** A slow library comes in parts, and a block that is there already need not be checked again. Its texts never change in place. */
const opened = new WeakMap<Record<string, string>, ReturnType<typeof openBlock>>();
const openOnce = (files: Record<string, string>, pins: PinsOf) => { if (pins !== libraryPins) return openBlock(files, pins); let r = opened.get(files); if (!r) opened.set(files, r = openBlock(files)); return r; };
/**
 * What the window gets, and the folder of each block by its id, which stays in the main process. `look` makes the address of a moving picture.
 * Two folders with one block (a copy made by hand): the higher version is the block, then the folder that is named as it. The other one is told, or a Keep could go into a copy.
 * `last`: id and name as they were known, for a folder that cannot be reached now. One broken block never hides another one.
 */
export function openLibrary(disk: LibraryOnDisk, how: { kind: LibraryKind; canWrite: boolean; look?: (folder: string, file: string) => string; last?: { id: string; name: string }; pins?: PinsOf }): { view: LibraryView; folders: Record<string, string> } {
  const broken: LibraryView['broken'] = [...disk.broken], good = disk.blocks.flatMap(({ folder, files, look }) => { const r = openOnce(files, how.pins ?? libraryPins); if (r.ok) return [{ folder, look, block: r.block, id: r.block.card.id.toLowerCase() }]; broken.push({ folder, why: r.reason }); return []; }), won = new Map<string, typeof good[number]>();
  const named = (x: typeof good[number]) => Number(x.folder.toLowerCase() === x.id);
  for (const x of good) { const y = won.get(x.id); if (!y || x.block.card.version > y.block.card.version || (x.block.card.version === y.block.card.version && named(x) > named(y))) won.set(x.id, x); }
  for (const x of good) { const y = won.get(x.id)!; if (y !== x) broken.push({ folder: x.folder, why: `it has the same id as the block in "${y.folder}", ${y.block.card.version > x.block.card.version ? `which is newer (version ${y.block.card.version}, here ${x.block.card.version})` : `and both are version ${x.block.card.version}`}` }); }
  const blocks: LibraryView['blocks'] = [...won.values()].map(({ folder, look, block }) => ({ ...block, ...(look !== undefined && how.look && { look: how.look(folder, look) }) }));
  return { view: { id: disk.id ?? how.last?.id ?? '', name: disk.id === null ? how.last?.name ?? disk.name : disk.name, kind: how.kind, canWrite: how.canWrite && how.kind !== 'artlux' && disk.away === undefined, blocks, broken, ...(disk.reading && { reading: disk.reading }), ...(disk.away !== undefined && { away: disk.away }) },
    folders: Object.fromEntries([...won.values()].map(x => [x.block.card.id, x.folder])) };
}
