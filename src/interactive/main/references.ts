// The sketches of a project: pictures that somebody builds from. They lie in `assets/.references`, and that place is the only mark: the project travels with them, an older app does not list them, and nothing here writes a document.
// They are no content. Whoever shows something asks assets.ts, which gives none of them; only the page Content, and the closed page in which an assistant looks, come here.
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { isReference, REFERENCES } from '@artlux/ix-contracts';
import type { Done } from '@artlux/ix-contracts';
import { listReferences } from '@artlux/ix-files';
import { bringIn } from './bring.ts';
import type { Bring } from './bring.ts';
import { found, pathOf, remove } from './content.ts';
import type { Trash } from './content.ts';
import { why } from './files.ts';

/** Read whole, into the memory of a page. */
const BIG = 100e6, MOST = 100;
export { listReferences };
/** Copies pictures and SVG drawings there. The same one twice is one. */
export async function bringReferences({ root, paths, signal, progress, free }: { root: string; paths: readonly string[] } & Pick<Bring, 'signal' | 'progress' | 'free'>): Promise<Done<{ files: string[]; said?: string }>> {
  const files: string[] = [], bad: string[] = [];
  try {
    const l = await found(paths, REFERENCES, () => { if (signal.aborted) throw new Error('stopped'); }), some = l.all.filter(f => f.kind === 'image' || f.kind === 'drawing'), had = (await listReferences(root)).length;
    if (l.no.length || some.length < l.all.length) bad.push('Only pictures and SVG drawings can be a sketch.');
    if (had + some.length > MOST) return { ok: false, reason: `A project has ${MOST} sketches at most. Remove some first.` };
    for (const f of some) {
      if (signal.aborted) break;
      if ((await stat(f.from)).size > BIG) { bad.push(`"${basename(f.from)}" is larger than ${BIG / 1e6} MB.`); continue; }
      const r = await bringIn({ root, from: f.from, kind: f.kind, to: REFERENCES, signal, progress, ...(free && { free }) });
      if (r.ok) { if (!files.includes(r.file)) files.push(r.file); } else if (r.reason) bad.push(r.reason);
    }
  } catch (e) { if (!signal.aborted) bad.push(`This cannot be brought: ${why(e)}.`); }
  const said = [...new Set(bad)].slice(0, 3).join(' ');
  return files.length ? { ok: true, files, ...(said && { said }) } : { ok: false, reason: signal.aborted ? '' : said || 'There is no picture in it.' };
}
/** To the recycle bin. Nothing but a sketch. */
export const removeReferences = (root: string, files: readonly string[], trash: Trash): Promise<Done> => (files.every(f => isReference(String(f))) ? remove(root, files, trash) : Promise.resolve({ ok: false, reason: 'This is no sketch.' }));
/** `root` null: the project has no folder. */
export async function readReference(root: string | null, file: string): Promise<Uint8Array> {
  if (root === null || !isReference(file)) throw new Error(`"${basename(file)}" is not there.`);
  const p = await pathOf(root, file); if ((await stat(p)).size > BIG) throw new Error(`"${basename(file)}" is too large.`);
  return readFile(p);
}
