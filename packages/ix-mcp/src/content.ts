// The files of the piece as an assistant reads them: what each one is, who shows it, what is named and not there. Only read here: bringing, renaming, replacing and removing files is the hand of the author.
import { foldersOf, PICTURE_FOLDER } from '@artlux/ix-contracts';
import type { ContentItem, Project, TableLook } from '@artlux/ix-contracts';
import { missing, nodeFor, sameFile, useInstead, usesByFile, usesFor, usesOf } from '@artlux/ix-content/uses';
import type { Use } from '@artlux/ix-content/uses';
import { id, json, line, plural, quote, some } from './text.ts';

/** `facts`: what stands inside is known too. Without them there are only names, and a 3D scene comes as its single files. */
export interface Content { items: (Partial<ContentItem> & { file: string })[]; facts: boolean; more: boolean }

const where = (u: Use): string => `${u.channel !== undefined ? `channel:${id(u.channel)}` : `${u.graph}/${id(u.node)}`}${u.state !== undefined ? `, state ${id(u.state)}` : u.arrow !== undefined ? `, arrow ${id(u.arrow)}` : ''}${u.clips ? ` (${plural(u.clips, 'clip')})` : ''}`;
const usedBy = (l: readonly Use[], max = 6): string => (l.length ? `used by ${some(l.map(where), max)}` : 'not used');
const bytes = (n: number): string => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${+(n / 1e6).toFixed(1)} MB` : `${+(n / 1e9).toFixed(1)} GB`);
function facts(i: Content['items'][number]): string {
  const l = [i.kind, ...(i.ms !== undefined ? [`${+(i.ms / 1000).toFixed(2)} s`] : []), ...(i.width && i.height ? [`${i.width} x ${i.height}`] : []), ...(i.fps ? [`${+i.fps.toFixed(2)} images/s`] : []), ...(i.inside ? [line(i.inside, 80)] : []), ...(i.table ? [`columns ${some(i.table.columns.map(c => quote(c, 60)), 6)}`] : []), ...(i.sound === undefined ? [] : [i.sound === null ? 'no sound' : i.sound.wrong ? 'its sound cannot be played' : `sound ${line(i.sound.inside ?? '', 80)}`]), ...(i.size !== undefined ? [bytes(i.size)] : [])].filter(x => x !== undefined);
  // A film whose length is not there yet: silence would read as "it has none".
  return `${l.join(', ')}${i.kind === 'film' && i.ms === undefined && !i.wrong ? ', still being read: look again in a moment' : ''}`;
}
/** The folders that hold them count as there: a 3D scene is named by its folder, and a plain list has only its files. */
const withFolders = (c: Content) => (c.facts ? c.items : c.items.flatMap(i => i.file.split('/').map((_, n, l) => ({ file: l.slice(0, n + 1).join('/') }))));
/** A list that was cut proves nothing about what it does not hold. */
const gone = (p: Project, c: Content) => (c.more ? [] : missing(usesOf(p), withFolders(c)));
const itemLine = (i: Content['items'][number], by: Map<string, Use[]>): string => {
  const f = sameFile(i.file), l = usesFor(by, f), over = l.length || i.kind ? l : [...by].filter(([k]) => f.startsWith(`${k}/`)).flatMap(([, u]) => u), is = facts(i);
  return `${quote(i.file, 200)}${is ? ` ${is}` : ''}; ${usedBy(over)}${i.wrong ? `; WRONG: ${quote(i.wrong, 300)}` : ''}`;
};

/** All of it: what is there, then what is named and not there. */
export function contentLines(p: Project, c: Content | null): string[] {
  if (!c) return ['## files in assets/', 'not known here'];
  const by = usesByFile(usesOf(p)), lost = gone(p, c);
  return ['## files in assets/', ...(c.items.length ? c.items.map(i => itemLine(i, by)) : ['none']), ...(c.more ? [`… there are more than these ${c.items.length}: the list stops here`] : []),
    ...(lost.length ? ['## named in the piece, but not there', ...lost.map(f => `${quote(f, 200)}; ${usedBy(by.get(sameFile(f)) ?? [])}`)] : []),
    'Look at one of them, such as "assets/sea.mp4", for the edits that use it. Files are brought, renamed, replaced and removed only by the author, on the page Content.'];
}
/** What somebody needs to choose columns. The cells are data of the author. */
const sheet = (t: TableLook): string[] => [`its columns, each one a line in Columns of a TableFile and the name of an output: ${some(t.columns.map(c => quote(c, 80)), 32)}`, `the first of its ${plural(t.count, 'row')}, as data:`, ...t.rows.slice(0, 5).map(r => `  ${r.slice(0, 12).map(c => quote(c, 60)).join(' | ')}`)];
/** One file: every place that names it, and edits that are ready to send. */
export function fileLines(p: Project, file: string, c: Content | null): string[] {
  const uses = usesOf(p), item = c?.items.find(i => sameFile(i.file) === sameFile(file)), by = usesByFile(uses), l = by.get(sameFile(file)) ?? [], pictures = !item && c ? foldersOf(c.items.map(i => i.file))[sameFile(file)]?.length ?? 0 : 0, folder = !item && !!c && (pictures > 0 || withFolders(c).some(i => sameFile(i.file) === sameFile(file)));
  const there = item ? facts(item) || 'there' : folder ? `a folder that is there${pictures ? `, with ${plural(pictures, 'picture')}` : ''}` : !c ? 'not known here if it is there' : c.more ? 'not in the list, which is cut: check says if it is missing' : 'NOT THERE';
  const all = [`## file ${quote(item?.file ?? file, 200)}: ${there}`, ...(item?.wrong ? [`WRONG: ${quote(item.wrong, 300)}`] : []), ...(item?.parts?.length ? [`its parts, for ${item.kind === 'drawing' ? 'Part Name of an SVGFile' : 'Select and Words of a ModelParts'}: ${some(item.parts.map(n => quote(n, 200)), 60)}`] : []), ...(item?.table ? sheet(item.table) : []), usedBy(usesFor(by, file), 40)];
  if (pictures && !/^assets$/i.test(file)) all.push(`to use it: ${json({ do: 'addNode', graph: 'root', id: 'choose an id', node: { use: PICTURE_FOLDER, set: { Folder: file } } })}. Index chooses the picture`);
  if (item?.kind) all.push(`to use it: ${json({ do: 'addNode', graph: 'root', id: 'choose an id', node: nodeFor({ file: item.file, kind: item.kind, ...(item.table && { columns: item.table.columns.slice(0, 12).join('\n') }) }) })}`);
  // Only another name in the document. What the wires bring stays.
  if (l.length) { const edits = useInstead(p, l[0]!.file, 'assets/THE OTHER ONE'); all.push('to show another file in all these places, put its name for "assets/THE OTHER ONE":', ...edits.slice(0, 40).map(e => `  ${json(e)}`), ...(edits.length > 40 ? [`  … ${edits.length - 40} more: do these first, then look again`] : [])); }
  return all;
}
