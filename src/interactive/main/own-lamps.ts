// The person's own lamps: those they added in ArtLux Show on this PC, which are only read here, and those that came from a .gdtf file, which are kept in our own folder.
// All of it comes from a stranger in the end: a file is taken only when the room would take it, and what it cannot be is said in one sentence.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { FORMAT, keptProfile, libraryPins, lightPlan, packLight } from '@artlux/ix-contracts';
import type { LightOut, LightProfile, Project } from '@artlux/ix-contracts';
import { writeSafe } from '@artlux/ix-files';
import { applyEdits } from '@artlux/ix-project';
import type { LampRow } from '@artlux/ix-canvas/room';
import { importGdtf } from './show-gdtf.js';

export type OwnLamp = LightProfile & { aliases?: string[] };
const MB = 1 << 20, MOST = { files: 2000, profile: 4 * MB, gdtf: 100 * MB, text: 8 * MB, tags: 200_000, entries: 5000, slots: 4096 };
/** Why a file is not taken, as one sentence for the person. */
class No extends Error {}

/** ArtLux Show, then ArtLux Dev. Show has the name of its package, the Calibrator pins the other spelling (src/main/appPaths.ts): on Windows and most Macs they are one folder, on Linux two. */
export const showFolders = (appData: string): string[] => ['artlux', 'ArtLux', 'ArtLux Dev'].map(n => join(appData, n, 'fixture-profiles'));

const EMPTY: Project = { format: FORMAT, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } } as unknown as Project;
/** As the project would keep it, or null. The door is the one of the room itself; behind it, each mode has to give its bytes. */
export function soundLamp(v: unknown): OwnLamp | null {
  try {
    const raw = v as OwnLamp, name = (s: unknown) => typeof s === 'string' && s !== '' && !(s in Object.prototype);
    // Where the file was on the disk belongs to nobody else, and a project is given away.
    const p: OwnLamp = keptProfile({ ...raw, ...(raw.source && { source: { origin: String(raw.source.origin).slice(0, 40) } }) }), keys = new Set(p.channels.map(c => c.key));
    if (!/^[^/\s][^/]*\/[^/]+$/.test(p.id) || keys.size !== p.channels.length || !p.modes.length || ![...keys, ...p.modes.map(m => m.key), ...p.channels.map(c => c.role)].every(name)) return null;
    if (p.modes.some(m => m.slots.some(s => s && !keys.has(s.channelKey)))) return null;
    const o: LightOut = { kind: 'light', name: 'x', profile: p, mode: p.modes[0]!.key, host: '', universe: 0, channel: 1, protocol: 'artnet' };
    if (!applyEdits(EMPTY, [{ do: 'setOutput', id: 'x', output: o }], libraryPins).ok) return null;
    for (const m of p.modes) { lightPlan(p, m); if (packLight({ ...o, mode: m.key }, { Dimmer: 1 }, new Set(['Dimmer'])).bytes.length !== m.footprint) return null; }
    const also = Array.isArray(raw.aliases) ? raw.aliases.filter(a => typeof a === 'string' && a.length <= 200).slice(0, 20) : [];
    return { ...p, ...(also.length && { aliases: also }) };
  } catch { return null; }
}

// ── a .gdtf file ────────────────────────────────────────────────────
/** One text out of a zip. Its list of contents says where: nothing else is unpacked, and no name in it ever becomes a path. */
export function textInZip(b: Buffer, name: string): string | null {
  let end = b.length - 22; const least = Math.max(0, end - 0xffff);
  while (end >= least && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < least || end < 0) throw new No('This is no GDTF file, or it did not come whole.');
  const count = b.readUInt16LE(end + 10); let at = b.readUInt32LE(end + 16), found: { method: number; flags: number; size: number; whole: number; from: number } | null = null;
  if (count > MOST.entries || at === 0xffffffff) throw new No('This GDTF file has too much in it.');
  for (let i = 0; i < count; i++) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) throw new No('This GDTF file is damaged.');
    const n = b.readUInt16LE(at + 28); if (b.toString('utf8', at + 46, at + 46 + n) === name) found = { flags: b.readUInt16LE(at + 8), method: b.readUInt16LE(at + 10), size: b.readUInt32LE(at + 20), whole: b.readUInt32LE(at + 24), from: b.readUInt32LE(at + 42) };
    at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  if (!found) return null;
  const { method, flags, size, whole, from } = found; if (flags & 1) throw new No('This GDTF file is locked with a password.');
  if (whole > MOST.text) throw new No('This GDTF file has too much in it.');
  if (from + 30 > b.length || b.readUInt32LE(from) !== 0x04034b50) throw new No('This GDTF file is damaged.');
  const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), raw = b.subarray(start, start + size);
  if (raw.length !== size || (method !== 0 && method !== 8)) throw new No('This GDTF file is damaged.');
  // The size that it says of itself may be a lie: the limit holds while it is unpacked.
  try { const t = method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: MOST.text }); if (t.length > MOST.text) throw new No('This GDTF file has too much in it.'); return t.toString('utf8'); }
  catch (e) { throw e instanceof No ? e : new No((e as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE' ? 'This GDTF file has too much in it.' : 'This GDTF file is damaged.'); }
}
/** What Show's importer makes of it. What it would do without end is found before: it fills a list up to the highest channel, and keeps every tag. */
export async function lampInGdtf(b: Buffer): Promise<OwnLamp> {
  const xml = textInZip(b, 'description.xml'); if (xml === null) throw new No('This is no GDTF file: it does not describe a lamp.');
  if (/<!(DOCTYPE|ENTITY)/i.test(xml)) throw new No('This GDTF file is not made as it should be.');
  let tags = 0; for (let i = xml.indexOf('<'); i >= 0; i = xml.indexOf('<', i + 1)) if (++tags > MOST.tags) throw new No('This GDTF file has too much in it.');
  // Names and sixteen numbers. The importer looks through them again for each set and each brace, up to the end of the text.
  if (/\s(Position|\w*Name|Attribute|InitialFunction|ModeMaster|ModeFrom|ModeTo)\s*=\s*"[^"]{1000}/.test(xml)) throw new No('This GDTF file is not made as it should be.');
  // It looks ahead only: a value may itself read like the beginning of one, and must not hide the next.
  for (const [, list] of xml.matchAll(/\s(?=Offset\s*=\s*"([^"]*)")/g)) { const l = list!.split(','); if (l.length > 16 || l.some(n => Number(n) > MOST.slots)) throw new No('This lamp has more than 512 channels.'); }
  let got; try { got = (await importGdtf(new Map([['description.xml', Buffer.from(xml)]]))).profile; }
  catch (e) { throw new No(/no usable DMX mode/.test((e as Error).message) ? 'This GDTF file has no DMX mode, so nothing can drive the lamp.' : 'This is no GDTF file: it does not describe a lamp.'); }
  const modes = got.modes.filter(m => m.footprint <= 512), cut = (s: string) => s.slice(0, 200); if (!modes.length) throw new No('This lamp has more than 512 channels.');
  // Longer than a project takes: shortened, not refused.
  const p = soundLamp({ ...got, manufacturer: cut(got.manufacturer), model: cut(got.model), id: cut(got.id), modes: modes.slice(0, 100).map(m => ({ ...m, key: cut(m.key), name: cut(m.name) })),
    channels: got.channels.map(c => ({ ...c, label: cut(c.label), /* A name such as "constructor" is found in every object. */ role: typeof c.role === 'string' ? c.role : 'unknown', ...(c.ranges && { ranges: c.ranges.slice(0, 256).map(r => ({ ...r, label: cut(r.label) })) }) })) });
  if (!p || JSON.stringify(p).length > MOST.profile) throw new No('This lamp cannot be used here: its description does not fit together.');
  return p;
}

// ── the folders ─────────────────────────────────────────────────────
/** `show`: the folders of ArtLux Show, the first one wins. Nothing is ever written, made or renamed there. `mine`: ours, and it wins over them. */
export function createOwnLamps(show: readonly string[], mine: string, log: (t: string) => void = t => console.error(`[lamps] ${t}`)) {
  const known = new Map<string, { stamp: string; lamps: OwnLamp[] }>(), said = new Set<string>();
  const once = (key: string, text: string) => { if (!said.has(key)) { said.add(key); log(text); } };
  async function file(path: string): Promise<OwnLamp[]> {
    let stamp = '';
    try {
      const s = await stat(path); stamp = `${s.size} ${s.mtimeMs}`; const was = known.get(path); if (was?.stamp === stamp) return was.lamps;
      if (!s.isFile() || s.size > MOST.profile) { once(`${path} ${stamp}`, `${path} is left out: it is too large for a lamp`); known.set(path, { stamp, lamps: [] }); return []; }
      const v: unknown = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, '')), all = Array.isArray(v) ? v : [v], lamps = all.flatMap(x => soundLamp(x) ?? []);
      if (lamps.length < all.length) once(`${path} ${stamp}`, `${path}: ${all.length - lamps.length} of ${all.length} left out, not a lamp that can be used`);
      known.set(path, { stamp, lamps }); return lamps;
    // Not kept: it may be half written, or held by another program for a moment.
    } catch (e) { once(`${path} ${stamp}`, `${path} is left out: ${(e as Error).message.slice(0, 200)}`); return []; }
  }
  async function folder(dir: string): Promise<OwnLamp[]> {
    let names: string[]; try { names = (await readdir(dir)).filter(n => n.endsWith('.json')).sort(); } catch { return []; }
    if (names.length > MOST.files) once(dir, `${dir}: only the first ${MOST.files} files are read`);
    const out: OwnLamp[] = []; for (const n of names.slice(0, MOST.files)) out.push(...await file(join(dir, n))); return out;
  }
  /** By id, looked at again each time: a file that is not changed is not read again. */
  const all = async (): Promise<Map<string, OwnLamp>> => { const m = new Map<string, OwnLamp>(); for (const d of [...[...show].reverse(), mine]) for (const p of await folder(d)) m.set(p.id, p); return m; };
  return {
    all,
    /** The lamp of a .gdtf file, kept for the next project too. The same lamp again takes the place of the old one. */
    async bring(path: unknown): Promise<{ profile: LightProfile } | { why: string }> {
      try {
        if (typeof path !== 'string' || !/\.gdtf$/i.test(path)) throw new No('Choose a file whose name ends in .gdtf.');
        const s = await stat(path); if (!s.isFile()) throw new No('This is no GDTF file.'); if (s.size > MOST.gdtf) throw new No('This GDTF file is too large.');
        const p = await lampInGdtf(await readFile(path)); await mkdir(mine, { recursive: true });
        await writeSafe(join(mine, `${p.id.replace(/[^a-z0-9]+/gi, '-').slice(0, 80)}-${createHash('sha256').update(p.id).digest('hex').slice(0, 8)}.json`), `${JSON.stringify(p)}\n`);
        return { profile: keptProfile(p) };
      } catch (e) { if (e instanceof No) return { why: e.message }; log(`${typeof path === 'string' ? basename(path) : 'a file'} is not taken: ${(e as Error).message}`); return { why: 'This file cannot be read.' }; }
    },
  };
}
export const ownRow = (p: OwnLamp): LampRow => ({ id: p.id, manufacturer: p.manufacturer, model: p.model, ...(p.aliases && { aliases: p.aliases }), ...(p.categories && { categories: p.categories }), modes: p.modes.map(m => ({ name: m.name, footprint: m.footprint })), own: p.verified === false ? 'unchecked' : 'mine' });
