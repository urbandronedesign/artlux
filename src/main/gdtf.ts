import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { zipRead } from './mpcdi';
import { ensureUserDir, invalidateUserProfiles } from './fixtureLibrary';
import type {
  ChannelRole, FixtureProfile, ProfileChannel, ProfileGeoNode, ProfileMode, ProfileRange,
} from '../../shared/protocol';

// IMPORTING A .gdtf — the one source that carries a fixture's real GEOMETRY.
//
// The bundled library (Open Fixture Library) has excellent channel coverage and no meshes at all, so
// a profiled fixture is drawn as a procedural base/yoke/head. GDTF ships the actual model, split per
// moving part, plus the tree that says how those parts hinge — which is what turns "a box that
// rotates" into a fixture you can recognise and aim.
//
// A .gdtf is a ZIP of:
//   description.xml     the fixture: models, geometry tree, DMX modes
//   models/gltf/*.glb   ONE MESH PER GEOMETRY NODE — not a single model for the fixture
//   wheels/, thumbnail
//
// It carries complete DMX modes too, so an import produces a WHOLE profile (channels + modes +
// geometry) rather than geometry bolted onto an OFL one. That avoids having to reconcile two
// descriptions of the same fixture, which is a merge nobody could verify.

// ── A very small XML reader ──────────────────────────────────────────────────────────────────
// The geometry tree nests arbitrarily, so regex is not an option (mpcdi.ts gets away with it
// because its XML is flat). This is ~50 lines instead of a dependency: GDTF is machine-generated,
// attribute-quoted, and free of CDATA and exotic entities.

interface XNode {
  tag: string;
  attrs: Record<string, string>;
  children: XNode[];
}

function parseXml(xml: string): XNode | null {
  const root: XNode = { tag: '#root', attrs: {}, children: [] };
  const stack: XNode[] = [root];
  const re = /<(\/)?([A-Za-z_][\w.-]*)((?:\s+[\w.:-]+\s*=\s*"[^"]*")*)\s*(\/)?>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const [, closing, tag, rawAttrs, selfClose] = m;
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    const ar = /([\w.:-]+)\s*=\s*"([^"]*)"/g;
    let a: RegExpExecArray | null;
    while ((a = ar.exec(rawAttrs))) attrs[a[1]] = decode(a[2]);
    const node: XNode = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClose) stack.push(node);
  }
  return root.children[0] ?? null;
}

const decode = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const find = (n: XNode | undefined, tag: string): XNode | undefined =>
  n?.children.find((c) => c.tag === tag);
const all = (n: XNode | undefined, tag: string): XNode[] =>
  n?.children.filter((c) => c.tag === tag) ?? [];

// ── GDTF value formats ───────────────────────────────────────────────────────────────────────

/**
 * A GDTF DMX value is `value/bytes` — "255/1" is 8-bit full, "32768/2" is 16-bit half. Normalised
 * to 0..1 against the resolution it was WRITTEN at, which is the same trap the OFL converter hit:
 * dividing an 8-bit default by 65535 puts a head against its end stop.
 *
 * A trailing `s` is BYTE SHIFTING: "128/1s" on a 16-bit channel is 32768, not the mirrored 32896. Only
 * that form needs `width`, the bytes of the channel itself.
 */
function dmxValue01(raw: string | undefined, width = 1): number | undefined {
  if (!raw) return undefined;
  const m = /^(-?\d+)\s*\/\s*(\d+)(s)?$/.exec(raw.trim());
  if (!m) return undefined;
  const written = Math.max(1, Math.min(4, Number(m[2])));
  const bytes = m[3] ? Math.max(written, Math.min(4, width)) : written;
  const value = Number(m[1]) * 256 ** (bytes - written);
  const max = 256 ** bytes - 1;
  return max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
}

/** The DMX byte a value maps to, for a discrete range boundary. */
function dmxByte(raw: string | undefined, width = 1): number | undefined {
  const v = dmxValue01(raw, width);
  return v === undefined ? undefined : Math.round(v * 255);
}

/**
 * A GDTF transform: four brace groups of four numbers.
 *
 * CONFIRMED AGAINST THE SPEC, because guessing here decides whether every imported fixture renders
 * upright or lying on its side:
 *   · stored row-major, but mathematically column-major — so the TRANSLATION IS THE 4TH COLUMN,
 *     i.e. the fourth number of each of the first three rows (NOT the fourth brace group, which is
 *     always {0,0,0,1});
 *   · GDTF is Z-UP: X left→right, Y into the screen, Z bottom→top, origin at the centre of the base;
 *   · a device is described HANGING, and the beam "emits its light into negative Z" — downward.
 *
 * Sanity-checked on a real file: the sample PAR puts its Beam at Z −0.134 (13 cm below the body, at
 * the lens) and its Yoke at Z +0.161 (16 cm above, the bracket). Both correct for a hanging fixture.
 *
 * ⚠ THE MESHES ARE NOT IN THIS SPACE. glTF mandates Y-up, so an exporter converts the geometry while
 * the XML keeps GDTF coordinates — verified on the sample, whose Body.glb measures X = Length,
 * Y = Height, Z = Width while the spec maps Length→X, Width→Y, Height→Z. So only these offsets need
 * converting; the meshes arrive already Y-up.
 */
function parseTransform(raw: string | undefined): { x: number; y: number; z: number } {
  if (!raw) return { x: 0, y: 0, z: 0 };
  const rows = [...raw.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(',').map(Number));
  if (rows.length < 3 || rows[0].length < 4) return { x: 0, y: 0, z: 0 };
  const [gx, gy, gz] = [rows[0][3], rows[1][3], rows[2][3]];
  // GDTF (X right, Y into screen, Z up) → three.js (X right, Y up, Z out of screen).
  return { x: gx, y: gz, z: -gy };
}

// ── Attribute → role ─────────────────────────────────────────────────────────────────────────
// GDTF names attributes from a published vocabulary, so this is an exact table rather than the
// heuristics the OFL converter needs.
const ROLE_BY_ATTRIBUTE: Record<string, ChannelRole> = {
  Dimmer: 'dimmer',
  ColorAdd_R: 'red', ColorAdd_G: 'green', ColorAdd_B: 'blue', ColorAdd_W: 'white',
  ColorAdd_WW: 'warmWhite', ColorAdd_CW: 'coldWhite',
  ColorAdd_A: 'amber', ColorAdd_UV: 'uv', ColorAdd_L: 'lime', ColorAdd_C: 'cyan',
  ColorAdd_M: 'magenta', ColorAdd_Y: 'yellow',
  ColorSub_C: 'cyan', ColorSub_M: 'magenta', ColorSub_Y: 'yellow',
  CTO: 'colorTemp', CTC: 'colorTemp', CTB: 'colorTemp',
  Pan: 'pan', Tilt: 'tilt', PanTiltSpeed: 'panTiltSpeed',
  Zoom: 'zoom', Focus: 'focus', Iris: 'iris', Frost: 'frost',
  Shutter1: 'shutter', Shutter1Strobe: 'strobe', Shutter1StrobeRandom: 'strobe',
  Color1: 'colorWheel', Color2: 'colorWheel',
  Gobo1: 'goboWheel', Gobo2: 'goboWheel',
  Gobo1Pos: 'goboRotation', Gobo1PosRotate: 'goboRotation',
  Gobo2Pos: 'goboRotation', Gobo2PosRotate: 'goboRotation',
  Prism1: 'prism', Prism1Pos: 'prismRotation', Prism1PosRotate: 'prismRotation',
  Fog: 'fog', Haze: 'fog',
  Function: 'maintenance', Control1: 'maintenance',
};

const roleOf = (attribute: string | undefined): ChannelRole => {
  if (!attribute) return 'unknown';
  if (ROLE_BY_ATTRIBUTE[attribute]) return ROLE_BY_ATTRIBUTE[attribute];
  // Numbered variants (Gobo3, Shutter2, …) follow the same shape as their first sibling.
  const base = attribute.replace(/\d+$/, '1');
  return ROLE_BY_ATTRIBUTE[base] ?? 'unknown';
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';

/**
 * A slug for a NAME A PERSON WROTE. `slug` keeps a-z and digits only, so every maker and model written in another
 * script became the same 'x' and the second such fixture overwrote the first. Those get a number made from the name:
 * the same for the same file. A name with a Latin letter in it keeps exactly the slug it always had — ids are stored in projects.
 */
const nameSlug = (s: string): string => {
  const plain = slug(s);
  if (/[a-z]/i.test(s) || (plain !== 'x' && !/\p{L}/u.test(s))) return plain;
  let h = 0x811c9dc5;                                      // FNV-1a
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${plain}-${h.toString(16).padStart(8, '0')}`;
};

export interface GdtfImport {
  profile: FixtureProfile;
  /** Warnings worth showing the operator — an import that half-worked must say so. */
  notes: string[];
}

/**
 * Read a .gdtf into a complete FixtureProfile, extracting its meshes into userData.
 *
 * Throws only on a file that is not a GDTF at all; anything partial degrades to a usable profile
 * plus a note, because a fixture with no mesh is still far better than no fixture.
 */
export async function importGdtf(filePath: string): Promise<GdtfImport> {
  const bytes = await readFile(filePath);
  const entries = zipRead(bytes);
  const descBuf = entries.get('description.xml');
  if (!descBuf) throw new Error('not a GDTF: description.xml is missing');

  const root = parseXml(descBuf.toString('utf8'));
  const ft = find(root, 'FixtureType');
  if (!ft) throw new Error('not a GDTF: no <FixtureType>');

  const notes: string[] = [];
  const manufacturer = ft.attrs.Manufacturer || 'Unknown';
  const model = ft.attrs.LongName || ft.attrs.Name || 'Fixture';
  const id = `gdtf/${nameSlug(manufacturer)}-${nameSlug(model)}`;

  // ── models: name → file stem ───────────────────────────────────────────────────────────────
  const modelFile = new Map<string, string>();
  const modelSize = new Map<string, { w: number; h: number; d: number }>();
  for (const m of all(find(ft, 'Models'), 'Model')) {
    if (m.attrs.Name) {
      if (m.attrs.File) modelFile.set(m.attrs.Name, m.attrs.File);
      modelSize.set(m.attrs.Name, {
        w: Number(m.attrs.Width) || 0, h: Number(m.attrs.Height) || 0, d: Number(m.attrs.Length) || 0,
      });
    }
  }

  // ── geometry tree ──────────────────────────────────────────────────────────────────────────
  // <Geometry> nests <Axis> (a moving part) and <Beam> (where light leaves). The tag names the KIND;
  // which axis is pan and which is tilt is NOT here — it comes from the DMX channels below.
  const nodes: ProfileGeoNode[] = [];
  const nodeModel = new Map<string, string>();
  const walk = (n: XNode, parent?: string) => {
    for (const child of n.children) {
      const kind = child.tag === 'Axis' ? 'axis' : child.tag === 'Beam' ? 'beam'
        : child.tag === 'Geometry' || child.tag === 'GeometryReference' ? 'normal' : null;
      if (!kind || !child.attrs.Name) continue;
      const name = child.attrs.Name;
      const t = parseTransform(child.attrs.Position);
      nodes.push({ name, parent, kind, offset: t, model: child.attrs.Model || undefined });
      if (child.attrs.Model) nodeModel.set(name, child.attrs.Model);
      walk(child, name);
    }
  };
  walk(find(ft, 'Geometries') ?? { tag: 'x', attrs: {}, children: [] });

  // ── DMX modes ──────────────────────────────────────────────────────────────────────────────
  const channels: ProfileChannel[] = [];
  const byKey = new Map<string, ProfileChannel>();
  const banded = new Set<string>();                        // keys whose channel has several functions
  const variants = new Map<string, Map<string, string>>(); // key → what the channel is → the key it got
  const modes: ProfileMode[] = [];
  // Which geometry each axis-driving attribute targets — this is how an <Axis> learns it is Pan.
  const axisRole = new Map<string, 'pan' | 'tilt'>();

  for (const mode of all(find(ft, 'DMXModes'), 'DMXMode')) {
    // offset (0-based) → slot
    const slots: Array<{ channelKey: string; byte: 0 | 1 | 2 } | null> = [];
    const put = (index: number, slot: { channelKey: string; byte: 0 | 1 | 2 } | null) => {
      while (slots.length <= index) slots.push(null);
      slots[index] = slot;
    };

    for (const ch of all(find(mode, 'DMXChannels'), 'DMXChannel')) {
      const offsets = (ch.attrs.Offset ?? '').split(',').map((s) => Number(s.trim())).filter((n) => n > 0);
      if (!offsets.length) continue;                       // a virtual channel occupies no DMX
      const logical = find(ch, 'LogicalChannel');
      const fn = find(logical, 'ChannelFunction');
      const attribute = logical?.attrs.Attribute ?? fn?.attrs.Attribute;
      const width = Math.min(3, offsets.length) as 1 | 2 | 3;
      const { fns, initial } = functionsOf(ch, width);
      const multi = fns.length > 1;                        // one left may be another than the first: see ModeMaster
      const role = multi ? roleOfAll(attribute, fns) : roleOf(attribute);

      // THE AXIS RESOLUTION. A Pan channel whose Geometry is "Yoke" is what makes the Yoke the pan
      // axis; GDTF never states it directly. Get this backwards and the head yaws while the yoke
      // tilts — visibly wrong, and only visible in 3D.
      if ((role === 'pan' || role === 'tilt') && ch.attrs.Geometry) axisRole.set(ch.attrs.Geometry, role);

      const label = fn?.attrs.Name || attribute || `Ch ${offsets[0]}`;
      let key = slug(`${nameSlug(label)}-${role}`);
      if (byKey.has(key) && byKey.get(key)!.label !== label) key = slug(`${nameSlug(label)}-${offsets[0]}`);

      // THE REST VALUE. `InitialFunction` names the function a console starts in, and its Default is where the channel
      // rests. Before GDTF 1.1 the Default stood on the DMXChannel, and there was no InitialFunction.
      const rest = dmxValue01(initial?.node.attrs.Default, width) ?? dmxValue01(ch.attrs.Default, width)
        ?? (multi && initial && !HAZARD.test(bandLabel(undefined, initial)) ? initial.from : 0);
      const bands = multi ? functionRanges(fns, role) : channelSets(fns[0]?.node);
      // Two control channels may both begin with a function called "No function". Sharing one key would give the second
      // one the bands of the first — and hide a Reset. Same name, same bands is the same channel in another mode.
      const known = variants.get(key) ?? new Map<string, string>();
      const what = JSON.stringify([role, Math.round(rest * 255), bands]);
      variants.set(key, known);
      if (multi) banded.add(key);
      if (banded.has(key) && known.size) {
        const base = key;
        key = known.get(what) ?? '';
        for (let n = known.size + 1; !key || (byKey.has(key) && !known.has(what)); n++) key = `${base}-${n}`;
      }
      if (!known.has(what)) known.set(what, key);

      let channel = byKey.get(key);
      if (!channel) {
        channel = { key, label, role, resolution: width, default: rest };
        const highlight = dmxValue01(ch.attrs.Highlight, width);
        if (highlight !== undefined) channel.highlight = highlight;

        // PhysicalFrom/To are the real-world range — degrees for pan/tilt, which is exactly what a
        // take stores and what the 3D scene aims with.
        const [from, to, aim] = multi ? wholeRange(fns, role, width)
          : [Number(fns[0]?.node.attrs.PhysicalFrom), Number(fns[0]?.node.attrs.PhysicalTo)];
        if (Number.isFinite(from) && Number.isFinite(to) && (role === 'pan' || role === 'tilt' || role === 'zoom')) {
          channel.min = from; channel.max = to; channel.unit = 'deg';
          if (aim && role !== 'zoom') channel.aim = aim;
        }
        if (bands) channel.ranges = bands;
        if (ch.attrs.Geometry) channel.geometry = ch.attrs.Geometry;

        channels.push(channel);
        byKey.set(key, channel);
      }
      offsets.forEach((off, i) => put(off - 1, { channelKey: key, byte: Math.min(2, i) as 0 | 1 | 2 }));
    }

    if (!slots.length) continue;
    modes.push({
      key: nameSlug(mode.attrs.Name || 'default'),
      name: mode.attrs.Name || 'Default',
      footprint: slots.length,
      slots,
    });
  }

  if (!modes.length) throw new Error('GDTF has no usable DMX mode');

  // Stamp the resolved axes onto the geometry nodes.
  let axes = 0;
  for (const n of nodes) {
    const r = axisRole.get(n.name);
    if (n.kind === 'axis' && r) { n.axis = r; axes++; }
  }
  if (nodes.some((n) => n.kind === 'axis') && axes === 0) {
    notes.push('No DMX channel drives an axis, so nothing will articulate — the mesh is static.');
  }

  // ── meshes ─────────────────────────────────────────────────────────────────────────────────
  // Prefer the low-LOD set: a high-detail mover is 50k+ triangles and a rig is dozens of them.
  const dir = join(await ensureUserDir(), 'models', slug(id));
  await mkdir(dir, { recursive: true });
  let written = 0;
  for (const [nodeName, mdl] of nodeModel) {
    const stem = modelFile.get(mdl);
    if (!stem) continue;
    const candidates = [
      `models/gltf_low/${stem}.glb`, `models/gltf/${stem}.glb`, `models/gltf_high/${stem}.glb`,
      `models/gltf_low/${stem}.gltf`, `models/gltf/${stem}.gltf`,
    ];
    const hit = candidates.map((c) => entries.get(c)).find(Boolean);
    if (!hit) continue;
    const out = join(dir, `${slug(stem)}.glb`);
    await writeFile(out, hit);
    written++;
    const node = nodes.find((n) => n.name === nodeName);
    if (node) node.modelPath = out;
  }
  if (!written) notes.push('No glTF meshes in this GDTF — the fixture will use the procedural body.');

  const profile: FixtureProfile = {
    id,
    manufacturer,
    model,
    aliases: [model, `${manufacturer} ${model}`, ft.attrs.ShortName || ''].filter(Boolean),
    channels,
    modes,
    geometry: written ? { modelPath: dir, nodes } : undefined,
    physical: physicalOf(ft, modelSize),
    source: { origin: 'gdtf', ref: filePath, rev: ft.attrs.FixtureTypeID, importedAt: new Date().toISOString() },
    // A GDTF is the MANUFACTURER'S OWN description, not something extracted from a PDF or guessed —
    // it is as authoritative as the shipped library.
    verified: true,
  };

  await writeFile(join(await ensureUserDir(), `${slug(id)}.json`), `${JSON.stringify(profile, null, 1)}\n`, 'utf8');
  invalidateUserProfiles();
  return { profile, notes };
}

// ── A CHANNEL WITH SEVERAL FUNCTIONS ─────────────────────────────────────────────────────────
// A shutter is usually not one function with sets, but three functions on one channel: Closed 0–9, Open 10–19, Strobe
// 20–255. Reading only the first said "a shutter, resting at 0" and nothing about where it opens, so an imported head
// stayed dark. Each function runs from its DMXFrom to the next one's (DIN SPEC 15800, "Channel Function"); it states no
// end. All logical channels of one DMX channel share that one scale, so their functions are read together.

interface Fn {
  node: XNode;
  attribute: string;
  from: number;                                            // 0..1 over the whole channel
  byte: number;
  group: string;                                           // '' or the condition it holds under (ModeMaster)
}

/** What must never be hidden behind the label of a neighbour: it moves, resets or switches off the real fixture. */
const HAZARD = /reset|lamp|shut ?down|calib/i;

function functionsOf(ch: XNode, width: number): { fns: Fn[]; initial: Fn | undefined } {
  const list: Fn[] = [];
  let initial: Fn | undefined;
  // "Head_Shutter1.Shutter1.Open": DMX channel, logical channel, function. A name cannot contain a dot.
  const [wantLogical, wantName] = (ch.attrs.InitialFunction ?? '').split('.').slice(-2);
  for (const logical of all(ch, 'LogicalChannel')) {
    all(logical, 'ChannelFunction').forEach((node, i) => {
      const attribute = node.attrs.Attribute ?? logical.attrs.Attribute ?? '';
      const a = node.attrs;
      const f: Fn = {
        node, attribute, from: dmxValue01(a.DMXFrom, width) ?? 0, byte: dmxByte(a.DMXFrom, width) ?? 0,
        group: a.ModeMaster ? `${a.ModeMaster}|${a.ModeFrom ?? ''}|${a.ModeTo ?? ''}` : '',
      };
      list.push(f);
      if (!initial && wantName && (logical.attrs.Attribute ?? '') === wantLogical
        && (a.Name || `${attribute} ${i + 1}`) === wantName) initial = f;
    });
  }
  initial ??= list[0];
  // ModeMaster: a function that counts only while ANOTHER channel stands somewhere (gobo index OR gobo rotation on one
  // scale). A profile has one list of bands, so it describes the state the fixture starts in.
  const fns = list
    .filter((f) => !f.group || f.group === initial?.group || HAZARD.test(`${f.attribute} ${f.node.attrs.Name ?? ''}`))
    .sort((x, y) => x.from - y.from);
  return { fns, initial };
}

/**
 * The role of a channel with several functions. The first logical channel decides, as it always did — but not when it
 * says "NoFeature", and brightness wins over the shutter it shares a channel with (the same order as the library's).
 */
function roleOfAll(attribute: string | undefined, fns: Fn[]): ChannelRole {
  const role = roleOf(attribute);
  const roles = fns.map((f) => roleOf(f.attribute));
  if ((role === 'shutter' || role === 'strobe') && roles.includes('dimmer')) return 'dimmer';
  if (role === 'unknown' && (!attribute || attribute === 'NoFeature')) return roles.find((r) => r !== 'unknown') ?? role;
  return role;
}

/**
 * The words the rest of the app reads a band by. A maker may call a strobe "slow to fast" and leave its meaning to the
 * attribute; without the word it would look like a place where the light is simply on.
 */
function bandLabel(name: string | undefined, f: Fn, set?: XNode): string {
  const from = Number(set?.attrs.PhysicalFrom ?? f.node.attrs.PhysicalFrom ?? NaN);
  const to = Number(set?.attrs.PhysicalTo ?? f.node.attrs.PhysicalTo ?? NaN);
  const word = /Strobe/.test(f.attribute) ? 'Strobe' : /Reset$/.test(f.attribute) ? 'Reset'
    : /^LampOff/.test(f.attribute) ? 'Lamp off' : f.attribute === 'Dimmer' ? 'Dimmer'
      // The physical value of a shutter is its opening: 0 closed, 1 open.
      : /^Shutter\d*$/.test(f.attribute) && from === to ? (from === 0 ? 'Closed' : from === 1 ? 'Open' : '') : '';
  const label = name || f.node.attrs.Name || f.attribute || 'No function';
  return word && !label.toLowerCase().includes(word.toLowerCase()) ? `${word} ${label}` : label;
}

/** Every band of a channel with several functions, none over another. */
function functionRanges(fns: Fn[], role: ChannelRole): ProfileRange[] | undefined {
  // A head is aimed in degrees. Bands would turn its Pan into a list of names.
  if (role === 'pan' || role === 'tilt') return undefined;
  const marks: Array<{ from: number; label: string }> = [];
  fns.forEach((f, i) => {
    const end = i + 1 < fns.length ? fns[i + 1].byte : 256;
    if (end <= f.byte) return;                             // less than one byte wide: nothing 8 bits can select
    const inside: typeof marks = [{ from: f.byte, label: bandLabel(undefined, f) }];
    // The brightness part of a channel stays ONE band, whatever its maker named inside it ("closed", "open").
    if (f.attribute !== 'Dimmer') {
      for (const s of all(f.node, 'ChannelSet')) {
        const from = Math.max(f.byte, dmxByte(s.attrs.DMXFrom) ?? 0);
        if (from >= end) continue;
        // A set without a name ends the one before it; there the function speaks for itself. What a name leaves out of a
        // Reset or a Lamp off ("Fixture", "after 5 s") the function has to say too.
        const own = s.attrs.Name;
        const label = own && HAZARD.test(bandLabel(undefined, f)) && !HAZARD.test(own)
          ? `${bandLabel(undefined, f)}: ${own}` : bandLabel(own, f, s);
        const at = inside.findIndex((m) => m.from === from);
        if (at >= 0) inside[at] = { from, label }; else inside.push({ from, label });
      }
      inside.sort((x, y) => x.from - y.from);
    }
    marks.push(...inside);
  });
  const joined = marks.filter((m, i) => i === 0 || m.label !== marks[i - 1].label);
  return joined.length > 1
    ? joined.map((m, i) => ({ from: m.from, to: (joined[i + 1]?.from ?? 256) - 1, label: m.label })) : undefined;
}

/**
 * The physical range of the WHOLE channel. PhysicalFrom/To belong to one function, and that one may end where the next
 * begins; stretching its line to both ends of the channel keeps every angle inside it true.
 */
function wholeRange(fns: Fn[], role: ChannelRole, width: number): [number, number, [number, number]?] {
  const i = fns.findIndex((f) => roleOf(f.attribute) === role);
  const f = fns[i];
  const from = Number(f?.node.attrs.PhysicalFrom), to = Number(f?.node.attrs.PhysicalTo);
  const next = fns.find((o) => o.from > (f?.from ?? 1))?.from;
  const end = next === undefined ? 1 : next - 1 / (256 ** width - 1);
  if (!f || !Number.isFinite(from) || !Number.isFinite(to) || end <= f.from) return [NaN, NaN];
  const slope = (to - from) / (end - f.from), start = from - slope * f.from;
  if (next === undefined && f.from === 0) return [from, to];
  // One 8-bit step before the next function: a mode that sends only the coarse byte must not round into it.
  const last = next === undefined ? 1 : next - 1 / 255;
  return last > f.from ? [start, start + slope, [f.from, last]] : [NaN, NaN];
}

/** Discrete slots from a channel function's ChannelSets. */
function channelSets(fn: XNode | undefined): ProfileRange[] | undefined {
  const sets = all(fn, 'ChannelSet').filter((s) => s.attrs.Name);
  if (sets.length < 2) return undefined;
  const out: ProfileRange[] = [];
  for (let i = 0; i < sets.length; i++) {
    const from = dmxByte(sets[i].attrs.DMXFrom) ?? 0;
    // A ChannelSet has no end — it runs to the start of the next one.
    const next = i + 1 < sets.length ? (dmxByte(sets[i + 1].attrs.DMXFrom) ?? 256) : 256;
    out.push({ from, to: Math.max(from, next - 1), label: sets[i].attrs.Name });
  }
  return out;
}

function findBeamXml(ft: XNode): XNode | undefined {
  const stack = [...(find(ft, 'Geometries')?.children ?? [])];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.tag === 'Beam') return n;
    stack.push(...n.children);
  }
  return undefined;
}

function physicalOf(
  ft: XNode,
  modelSize: Map<string, { w: number; h: number; d: number }>,
): FixtureProfile['physical'] {
  const out: NonNullable<FixtureProfile['physical']> = {};
  const beam = findBeamXml(ft);
  const angle = Number(beam?.attrs.BeamAngle);
  if (Number.isFinite(angle) && angle > 0) { out.lensDegMin = angle; out.lensDegMax = angle; }
  // Q1 — the rest of the optics the 3D view draws a beam from: the field angle, the lens radius (GDTF: metres), the kind.
  const field = Number(beam?.attrs.FieldAngle);
  if (Number.isFinite(field) && field > 0) out.fieldDeg = field;
  const radius = Number(beam?.attrs.BeamRadius);
  if (Number.isFinite(radius) && radius > 0) out.beamRadiusMm = radius * 1000;
  if (beam?.attrs.BeamType) out.beamType = String(beam.attrs.BeamType);
  const power = Number(beam?.attrs.PowerConsumption);
  if (Number.isFinite(power) && power > 0) out.powerW = power;
  const weight = Number(find(find(ft, 'PhysicalDescriptions'), 'Properties')?.children
    .find((c) => c.tag === 'Weight')?.attrs.Value);
  if (Number.isFinite(weight) && weight > 0) out.weightKg = weight;
  // Overall size from the ROOT geometry's model, in metres — GDTF is metric throughout.
  const first = [...modelSize.values()][0];
  if (first && first.w > 0) out.dimsMm = [first.w * 1000, first.h * 1000, first.d * 1000];
  return Object.keys(out).length ? out : undefined;
}
