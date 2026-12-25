// The calibration files of the projectors: copies in the project, so a project that is carried to another PC still lies on the real thing.
// An older project only says `calibrated: true`, and state.json of the PC where it was chosen knows the file; it is brought in when that project is saved (projects.ts).
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Id, Line, Project } from '@artlux/ix-contracts';
import { bringIn } from './bring.ts';
import { find } from './keep.ts';

export const LINES = 'assets/calibration';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Where a calibration file of the project is on the disk. No step on the way there may be a link: it would lead out of the project, or stay behind when the folder is carried away. Throws in words. */
export function lineAt(root: string, file: string): string {
  let at = realpathSync(root);
  for (const step of file.split('/')) {
    if (!step || step === '.' || step === '..' || /[\\:\0]/.test(step)) throw new Error(`"${file}" is not in the assets of this project`);
    // Linux keeps `Left` and `left` apart, and a piece made on Windows may name either.
    const here = (n: string) => lstatSync(join(at, n), { throwIfNoEntry: false }), name = here(step) ? step : readdirSync(at).find(n => n.toLowerCase() === step.toLowerCase()), is = name === undefined ? undefined : here(name);
    if (!is) throw new Error(`The calibration file ${basename(file)} is not in the folder of the project`);
    if (is.isSymbolicLink()) throw new Error(`The calibration file ${basename(file)} lies behind a link to another place. Put the file itself into the project`);
    at = join(at, name!);
  }
  return at;
}
/** What this PC still knows of a project from before its files were in it. */
export function oldLines(kept: Record<string, unknown>, path: string | null): Record<Id, Line> {
  const k = path === null ? null : find(kept, path), all: Record<Id, Line> = {};
  if (isObj(k)) for (const [id, v] of Object.entries(k)) if (isObj(v) && typeof v.file === 'string' && typeof v.region === 'string') all[id] = { file: v.file, region: v.region };
  return all;
}
/** The same bytes are there once, whatever their name; nothing is written over. */
export const bringLine = (root: string, from: string, signal = new AbortController().signal, progress: (done: number, total: number) => void = () => {}) => bringIn({ root, from, kind: 'calibration', to: LINES, signal, progress });
/** The files that an older project names only on this PC, brought into `root`. A file that cannot be read stays as it was: named here, and said on its screen. Null: there was nothing to do. */
export async function takeLines(root: string, project: Project, old: Record<Id, Line>): Promise<Record<Id, Line> | null> {
  const got: Record<Id, Line> = {};
  // A saved mapping names the file of the screen it was taken from, by the same id.
  const asks = (id: Id) => { const o = project.room.outputs[id]; return (o?.kind === 'screen' && o.calibrated === true) || Object.values(project.mappings ?? {}).some(m => Object.hasOwn(m.screens, id) && m.screens[id]!.calibrated === true); };
  for (const id of new Set([...Object.keys(project.room.outputs), ...Object.values(project.mappings ?? {}).flatMap(m => Object.keys(m.screens))])) {
    const l = Object.hasOwn(old, id) ? old[id] : undefined;
    if (!l || !asks(id)) continue;
    const r = await bringLine(root, l.file);
    if (r.ok) got[id] = { file: r.file, region: l.region }; else console.warn('[calibration]', r.reason);
  }
  return Object.keys(got).length ? got : null;
}
