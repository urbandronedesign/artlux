// A saved mapping as one file outside of the project, with its calibration files in it. What comes in is made by a stranger: it is read as text, checked whole, and only then its files go into the project.
import { lstat, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type { Done, SavedMapping } from '@artlux/ix-contracts';
import { savedFrom, savedText, withFiles } from '@artlux/ix-project';
import { readCalibration } from '@artlux/ix-map/calibration';
import { Said, Stopped } from './bring.ts';
import { why, writeSafe } from './files.ts';
import { bringLine, lineAt } from './lines.ts';

export const SAVED_END = 'ixmap';
/** A calibration has some MB for each projector. More than this is no mapping. */
const MOST = 100e6;
const reason = (e: unknown) => (e instanceof Said ? e.message : e instanceof Error && !('code' in e) ? e.message : why(e));

/** `root` null: the project has no folder yet, and then no screen can name a file of it. */
export async function mappingOut(root: string | null, m: SavedMapping, to: string): Promise<Done> {
  try {
    const files: Record<string, string> = {};
    let all = 0;
    for (const s of Object.values(m.screens)) {
      const file = typeof s.calibrated === 'object' ? s.calibrated.file : null;
      if (file === null || Object.hasOwn(files, file)) continue;
      if (root === null) throw new Said('Save the project first: its calibration files are not in it yet');
      const at = lineAt(root, file);
      if ((all += (await stat(at)).size) > MOST) throw new Said('Its calibration files are too large to be sent in one file');
      files[file] = (await readFile(at)).toString('base64');
    }
    await writeSafe(to, savedText(m, files));
    return { ok: true };
  } catch (e) { return { ok: false, reason: `"${m.name}" was not exported: ${reason(e)}.` }; }
}
/** The mapping with the names that its calibration files have in this project. Nothing in the project is written over; when it fails, a file that was copied before that stays, as one that nobody uses. */
export async function mappingIn(root: string | null, from: string, signal?: AbortSignal): Promise<Done<{ mapping: SavedMapping }>> {
  let dir: string | null = null;
  try {
    const is = await lstat(from);
    if (!is.isFile()) throw new Said('this is not a file');
    if (is.size > MOST * 1.4) throw new Said('it is too large to be a mapping');
    const r = savedFrom(basename(from), await readFile(from, 'utf8'));
    if (!r.ok) return r;
    const by: Record<string, string> = {}, all = Object.entries(r.files);
    if (all.length && root === null) throw new Said('save the project first, so that its calibration file has a place');
    if (all.length) dir = await mkdtemp(join(tmpdir(), 'artlux-mapping-'));
    // All are read before the first one goes into the project.
    const ready: [string, string][] = [];
    for (const [i, [file, text]] of all.entries()) {
      // The name comes from the stranger: only what is harmless in a name on every system stays of it.
      const name = basename(file).slice(0, -6).replace(/[^\p{L}\p{N} ._-]+/gu, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80), at = join(dir!, `${!name || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? `Calibration ${i + 1}` : name}.mpcdi`);
      await writeFile(at, Buffer.from(text, 'base64'));
      const c = readCalibration(at);
      if (!c.ok) throw new Said(c.reason);
      const lacks = Object.values(r.mapping.screens).find(s => typeof s.calibrated === 'object' && s.calibrated.file === file && !c.regions.some(x => typeof s.calibrated === 'object' && x.id === s.calibrated.region));
      if (lacks) throw new Said(`there is no projector for "${lacks.name}" in its calibration file`);
      ready.push([file, at]);
    }
    for (const [file, at] of ready) { const b = await bringLine(root!, at, signal); if (!b.ok) { if (!b.reason) throw new Stopped(); throw new Said(b.reason.replace(/\.$/, '')); } by[file] = b.file; }
    return { ok: true, mapping: withFiles(r.mapping, by) };
  } catch (e) { return { ok: false, reason: e instanceof Stopped ? '' : `"${basename(from)}" cannot be used: ${reason(e)}.` }; } finally { if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
