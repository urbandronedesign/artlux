// A saved mapping as one file, for another project or another PC. The calibration files are inside it. What comes in is a file of a stranger: everything in it is looked at before anything is used.
import { badArea } from '@artlux/ix-contracts';
import type { Id, Line, RoomArea, SavedMapping, SavedScreen } from '@artlux/ix-contracts';
import { UPGRADES, read, Refusal, text } from './files.ts';
import { isObj, sorted } from './core.ts';

const KIND = 'artlux-interactive-mapping';
const MOST_FILES = 32, MOST_SCREENS = 64, /** Without its files. 200 slices of any shape are 1 MB; a project with more than 32 MB in a file would not open again. */ MOST_TEXT = 4e6;
/** What the outputs take (pieces.rs), and what a projector can be. A place on the wall is 0 to 1; far outside of it is still a corner that somebody pulled out. */
const SHAPES = 32, POINTS = 256, WIDEST = 16384, FAR = 100;
function tooMuch({ name, width, height, mapping, pieces = [], picture }: SavedScreen): string | null {
  if ([width, height, picture?.width ?? 1, picture?.height ?? 1].some(v => !(v >= 1 && v <= WIDEST))) return `"${name}" has a size that no projector has`;
  for (const m of [...mapping ? [mapping] : [], ...pieces]) {
    const polys = m.projMask?.polys ?? [];
    if (polys.length > SHAPES || polys.some(s => s.length > POINTS)) return `a mask on "${name}" has too many points: ${SHAPES} shapes at most, each with ${POINTS}`;
    if ([...Object.values(m.cornerPin), ...m.warp?.points ?? [], ...polys.flat()].some(p => p.some(v => !(Math.abs(v) <= FAR)))) return `on "${name}" a point lies much too far outside`;
  }
  return null;
}
/** `files`: by the name in the project, as base64. A screen whose calibration file is known only to an older PC goes without it. */
export function savedText(m: SavedMapping, files: Record<string, string>): string {
  const screens = Object.fromEntries(Object.entries(m.screens).map(([id, { calibrated, ...s }]) => [id, { ...s, ...typeof calibrated === 'object' && Object.hasOwn(files, calibrated.file) && { calibrated } }]));
  // The files by themselves: they are some hundred MB of text, and need no order.
  return `${text({ kind: KIND, ...m, screens }).slice(0, -3)},\n  "files": ${JSON.stringify(files)}\n}\n`;
}
const names = (m: SavedMapping) => new Set(Object.values(m.screens).flatMap(s => (typeof s.calibrated === 'object' ? [s.calibrated.file] : [])));
/** The names of its screens whose calibration file only an older project knows: they go without it. */
export const withoutLine = (m: SavedMapping): string[] => Object.values(m.screens).filter(s => s.calibrated === true).map(s => s.name);
/** `files`: exactly those that its screens name. `name`: of the file, for the reason. */
export function savedFrom(name: string, content: string): { ok: true; mapping: SavedMapping; files: Record<string, string> } | { ok: false; reason: string } {
  try {
    let raw: unknown;
    try { raw = JSON.parse(content.replace(/^\uFEFF/, '')); } catch { throw new Refusal(`"${name}" is not a mapping, or it is damaged`); }
    if (!isObj(raw) || raw.kind !== KIND) throw new Refusal(`"${name}" is not a mapping of ArtLux Interactive`);
    const { kind: _k, files = {}, ...rest } = raw, plain = JSON.stringify(rest);
    if (plain.length > MOST_TEXT) throw new Refusal(`"${name}" is too large to be a mapping`);
    const m = read(`"${name}"`, plain, 'mapping', UPGRADES) as unknown as SavedMapping;
    if (Object.keys(m.screens).length > MOST_SCREENS) throw new Refusal(`"${name}" has more than ${MOST_SCREENS} screens`);
    // Of a screen only what belongs to it: a monitor or an address that somebody wrote in never gets into a project.
    const screens = Object.fromEntries(sorted(m.screens).map((id): [Id, SavedScreen] => { const { name, width, height, mapping, pieces, picture, calibrated } = m.screens[id]!; return [id, { name, width, height, ...mapping && { mapping }, ...pieces && { pieces }, ...picture && { picture }, ...typeof calibrated === 'object' && { calibrated: { file: calibrated.file, region: calibrated.region } } }]; }));
    for (const s of Object.values(screens)) { const no = tooMuch(s); if (no) throw new Refusal(`"${name}" cannot be used: ${no}`); }
    // An area too: only what belongs to it, only on screens of this file, and only what an edit would take.
    if (Object.keys(m.areas ?? {}).length > MOST_SCREENS) throw new Refusal(`"${name}" has more than ${MOST_SCREENS} areas`);
    const areas = sorted(m.areas ?? {}).flatMap((id): [Id, RoomArea][] => {
      const { name: called, from, kind, screens: on, place: p, join, smooth, ahead, edgeIn, edgeOut } = m.areas![id]!;
      const place: RoomArea['place'] = p.by === 'marks' ? { by: p.by, floor: p.floor, picture: p.picture } : { by: p.by, width: p.width, height: p.height, x: p.x, y: p.y, turn: p.turn, mirror: p.mirror };
      const a: RoomArea = { name: called, from, kind, screens: on, place, ...join !== undefined && { join }, ...smooth !== undefined && { smooth }, ...ahead !== undefined && { ahead }, ...edgeIn !== undefined && { edgeIn }, ...edgeOut !== undefined && { edgeOut } };
      const no = badArea(a); if (no) throw new Refusal(`"${name}" cannot be used: ${no.replace(/\.$/, '')}`);
      return on.every(s => Object.hasOwn(screens, s)) ? [[id, a]] : [];
    });
    const mapping: SavedMapping = { format: m.format, id: m.id, name: m.name.replace(/\s+/g, ' ').trim(), at: m.at, screens, ...areas.length && { areas: Object.fromEntries(areas) } }, asked = names(mapping), out: Record<string, string> = {};
    if (!isObj(files) || asked.size > MOST_FILES) throw new Refusal(`"${name}" is damaged: its calibration files cannot be read`);
    for (const f of asked) { const v = Object.hasOwn(files, f) ? files[f] : undefined; if (typeof v !== 'string' || !v || v.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) throw new Refusal(`"${name}" is damaged: the calibration file ${f.split('/').at(-1)} is missing in it`); out[f] = v; }
    return { ok: true, mapping, files: out };
  } catch (e) { if (e instanceof Refusal) return { ok: false, reason: `${e.message}.` }; throw e; }
}
/** The files have other names in this project. */
export const withFiles = (m: SavedMapping, by: Record<string, string>): SavedMapping => ({ ...m, screens: Object.fromEntries(Object.entries(m.screens).map(([id, s]) => { const c: Line | true | undefined = s.calibrated; return [id, typeof c === 'object' && Object.hasOwn(by, c.file) ? { ...s, calibrated: { ...c, file: by[c.file]! } } : s]; })) });
