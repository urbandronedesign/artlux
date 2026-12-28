// Made by src/interactive/main/show-gdtf.cjs from src/main/gdtf.ts of ArtLux Show. Do not change it here.
// door:node:fs/promises
var readFile = async (given) => given;
var writeFile = async () => {
};
var mkdir = async () => {
};

// door:node:path
var join = (...p) => p.join("/");

// door:./mpcdi
var zipRead = (given) => given;

// door:./fixtureLibrary
var ensureUserDir = async () => "";
var invalidateUserProfiles = () => {
};

// src/main/gdtf.ts
function parseXml(xml) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const re = /<(\/)?([A-Za-z_][\w.-]*)((?:\s+[\w.:-]+\s*=\s*"[^"]*")*)\s*(\/)?>/g;
  let m;
  while (m = re.exec(xml)) {
    const [, closing, tag, rawAttrs, selfClose] = m;
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs = {};
    const ar = /([\w.:-]+)\s*=\s*"([^"]*)"/g;
    let a;
    while (a = ar.exec(rawAttrs)) attrs[a[1]] = decode(a[2]);
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClose) stack.push(node);
  }
  return root.children[0] ?? null;
}
var decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
var find = (n, tag) => n?.children.find((c) => c.tag === tag);
var all = (n, tag) => n?.children.filter((c) => c.tag === tag) ?? [];
function dmxValue01(raw, width = 1) {
  if (!raw) return void 0;
  const m = /^(-?\d+)\s*\/\s*(\d+)(s)?$/.exec(raw.trim());
  if (!m) return void 0;
  const written = Math.max(1, Math.min(4, Number(m[2])));
  const bytes = m[3] ? Math.max(written, Math.min(4, width)) : written;
  const value = Number(m[1]) * 256 ** (bytes - written);
  const max = 256 ** bytes - 1;
  return max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
}
function dmxByte(raw, width = 1) {
  const v = dmxValue01(raw, width);
  return v === void 0 ? void 0 : Math.round(v * 255);
}
function parseTransform(raw) {
  if (!raw) return { x: 0, y: 0, z: 0 };
  const rows = [...raw.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(",").map(Number));
  if (rows.length < 3 || rows[0].length < 4) return { x: 0, y: 0, z: 0 };
  const [gx, gy, gz] = [rows[0][3], rows[1][3], rows[2][3]];
  return { x: gx, y: gz, z: -gy };
}
var ROLE_BY_ATTRIBUTE = {
  Dimmer: "dimmer",
  ColorAdd_R: "red",
  ColorAdd_G: "green",
  ColorAdd_B: "blue",
  ColorAdd_W: "white",
  ColorAdd_WW: "warmWhite",
  ColorAdd_CW: "coldWhite",
  ColorAdd_A: "amber",
  ColorAdd_UV: "uv",
  ColorAdd_L: "lime",
  ColorAdd_C: "cyan",
  ColorAdd_M: "magenta",
  ColorAdd_Y: "yellow",
  ColorSub_C: "cyan",
  ColorSub_M: "magenta",
  ColorSub_Y: "yellow",
  CTO: "colorTemp",
  CTC: "colorTemp",
  CTB: "colorTemp",
  Pan: "pan",
  Tilt: "tilt",
  PanTiltSpeed: "panTiltSpeed",
  Zoom: "zoom",
  Focus: "focus",
  Iris: "iris",
  Frost: "frost",
  Shutter1: "shutter",
  Shutter1Strobe: "strobe",
  Shutter1StrobeRandom: "strobe",
  Color1: "colorWheel",
  Color2: "colorWheel",
  Gobo1: "goboWheel",
  Gobo2: "goboWheel",
  Gobo1Pos: "goboRotation",
  Gobo1PosRotate: "goboRotation",
  Gobo2Pos: "goboRotation",
  Gobo2PosRotate: "goboRotation",
  Prism1: "prism",
  Prism1Pos: "prismRotation",
  Prism1PosRotate: "prismRotation",
  Fog: "fog",
  Haze: "fog",
  Function: "maintenance",
  Control1: "maintenance"
};
var roleOf = (attribute) => {
  if (!attribute) return "unknown";
  if (ROLE_BY_ATTRIBUTE[attribute]) return ROLE_BY_ATTRIBUTE[attribute];
  const base = attribute.replace(/\d+$/, "1");
  return ROLE_BY_ATTRIBUTE[base] ?? "unknown";
};
var slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
var nameSlug = (s) => {
  const plain = slug(s);
  if (/[a-z]/i.test(s) || plain !== "x" && !/\p{L}/u.test(s)) return plain;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return `${plain}-${h.toString(16).padStart(8, "0")}`;
};
async function importGdtf(filePath) {
  const bytes = await readFile(filePath);
  const entries = zipRead(bytes);
  const descBuf = entries.get("description.xml");
  if (!descBuf) throw new Error("not a GDTF: description.xml is missing");
  const root = parseXml(descBuf.toString("utf8"));
  const ft = find(root, "FixtureType");
  if (!ft) throw new Error("not a GDTF: no <FixtureType>");
  const notes = [];
  const manufacturer = ft.attrs.Manufacturer || "Unknown";
  const model = ft.attrs.LongName || ft.attrs.Name || "Fixture";
  const id = `gdtf/${nameSlug(manufacturer)}-${nameSlug(model)}`;
  const modelFile = /* @__PURE__ */ new Map();
  const modelSize = /* @__PURE__ */ new Map();
  for (const m of all(find(ft, "Models"), "Model")) {
    if (m.attrs.Name) {
      if (m.attrs.File) modelFile.set(m.attrs.Name, m.attrs.File);
      modelSize.set(m.attrs.Name, {
        w: Number(m.attrs.Width) || 0,
        h: Number(m.attrs.Height) || 0,
        d: Number(m.attrs.Length) || 0
      });
    }
  }
  const nodes = [];
  const nodeModel = /* @__PURE__ */ new Map();
  const walk = (n, parent) => {
    for (const child of n.children) {
      const kind = child.tag === "Axis" ? "axis" : child.tag === "Beam" ? "beam" : child.tag === "Geometry" || child.tag === "GeometryReference" ? "normal" : null;
      if (!kind || !child.attrs.Name) continue;
      const name = child.attrs.Name;
      const t = parseTransform(child.attrs.Position);
      nodes.push({ name, parent, kind, offset: t, model: child.attrs.Model || void 0 });
      if (child.attrs.Model) nodeModel.set(name, child.attrs.Model);
      walk(child, name);
    }
  };
  walk(find(ft, "Geometries") ?? { tag: "x", attrs: {}, children: [] });
  const channels = [];
  const byKey = /* @__PURE__ */ new Map();
  const banded = /* @__PURE__ */ new Set();
  const variants = /* @__PURE__ */ new Map();
  const modes = [];
  const axisRole = /* @__PURE__ */ new Map();
  for (const mode of all(find(ft, "DMXModes"), "DMXMode")) {
    const slots = [];
    const put = (index, slot) => {
      while (slots.length <= index) slots.push(null);
      slots[index] = slot;
    };
    for (const ch of all(find(mode, "DMXChannels"), "DMXChannel")) {
      const offsets = (ch.attrs.Offset ?? "").split(",").map((s) => Number(s.trim())).filter((n) => n > 0);
      if (!offsets.length) continue;
      const logical = find(ch, "LogicalChannel");
      const fn = find(logical, "ChannelFunction");
      const attribute = logical?.attrs.Attribute ?? fn?.attrs.Attribute;
      const width = Math.min(3, offsets.length);
      const { fns, initial } = functionsOf(ch, width);
      const multi = fns.length > 1;
      const role = multi ? roleOfAll(attribute, fns) : roleOf(attribute);
      if ((role === "pan" || role === "tilt") && ch.attrs.Geometry) axisRole.set(ch.attrs.Geometry, role);
      const label = fn?.attrs.Name || attribute || `Ch ${offsets[0]}`;
      let key = slug(`${nameSlug(label)}-${role}`);
      if (byKey.has(key) && byKey.get(key).label !== label) key = slug(`${nameSlug(label)}-${offsets[0]}`);
      const rest = dmxValue01(initial?.node.attrs.Default, width) ?? dmxValue01(ch.attrs.Default, width) ?? (multi && initial && !HAZARD.test(bandLabel(void 0, initial)) ? initial.from : 0);
      const bands = multi ? functionRanges(fns, role) : channelSets(fns[0]?.node);
      const known = variants.get(key) ?? /* @__PURE__ */ new Map();
      const what = JSON.stringify([role, Math.round(rest * 255), bands]);
      variants.set(key, known);
      if (multi) banded.add(key);
      if (banded.has(key) && known.size) {
        const base = key;
        key = known.get(what) ?? "";
        for (let n = known.size + 1; !key || byKey.has(key) && !known.has(what); n++) key = `${base}-${n}`;
      }
      if (!known.has(what)) known.set(what, key);
      let channel = byKey.get(key);
      if (!channel) {
        channel = { key, label, role, resolution: width, default: rest };
        const highlight = dmxValue01(ch.attrs.Highlight, width);
        if (highlight !== void 0) channel.highlight = highlight;
        const [from, to, aim] = multi ? wholeRange(fns, role, width) : [Number(fns[0]?.node.attrs.PhysicalFrom), Number(fns[0]?.node.attrs.PhysicalTo)];
        if (Number.isFinite(from) && Number.isFinite(to) && (role === "pan" || role === "tilt" || role === "zoom")) {
          channel.min = from;
          channel.max = to;
          channel.unit = "deg";
          if (aim && role !== "zoom") channel.aim = aim;
        }
        if (bands) channel.ranges = bands;
        if (ch.attrs.Geometry) channel.geometry = ch.attrs.Geometry;
        channels.push(channel);
        byKey.set(key, channel);
      }
      offsets.forEach((off, i) => put(off - 1, { channelKey: key, byte: Math.min(2, i) }));
    }
    if (!slots.length) continue;
    modes.push({
      key: nameSlug(mode.attrs.Name || "default"),
      name: mode.attrs.Name || "Default",
      footprint: slots.length,
      slots
    });
  }
  if (!modes.length) throw new Error("GDTF has no usable DMX mode");
  let axes = 0;
  for (const n of nodes) {
    const r = axisRole.get(n.name);
    if (n.kind === "axis" && r) {
      n.axis = r;
      axes++;
    }
  }
  if (nodes.some((n) => n.kind === "axis") && axes === 0) {
    notes.push("No DMX channel drives an axis, so nothing will articulate — the mesh is static.");
  }
  const dir = join(await ensureUserDir(), "models", slug(id));
  await mkdir(dir, { recursive: true });
  let written = 0;
  for (const [nodeName, mdl] of nodeModel) {
    const stem = modelFile.get(mdl);
    if (!stem) continue;
    const candidates = [
      `models/gltf_low/${stem}.glb`,
      `models/gltf/${stem}.glb`,
      `models/gltf_high/${stem}.glb`,
      `models/gltf_low/${stem}.gltf`,
      `models/gltf/${stem}.gltf`
    ];
    const hit = candidates.map((c) => entries.get(c)).find(Boolean);
    if (!hit) continue;
    const out = join(dir, `${slug(stem)}.glb`);
    await writeFile(out, hit);
    written++;
    const node = nodes.find((n) => n.name === nodeName);
    if (node) node.modelPath = out;
  }
  if (!written) notes.push("No glTF meshes in this GDTF — the fixture will use the procedural body.");
  const profile = {
    id,
    manufacturer,
    model,
    aliases: [model, `${manufacturer} ${model}`, ft.attrs.ShortName || ""].filter(Boolean),
    channels,
    modes,
    geometry: written ? { modelPath: dir, nodes } : void 0,
    physical: physicalOf(ft, modelSize),
    source: { origin: "gdtf", ref: filePath, rev: ft.attrs.FixtureTypeID, importedAt: (/* @__PURE__ */ new Date()).toISOString() },
    // A GDTF is the MANUFACTURER'S OWN description, not something extracted from a PDF or guessed —
    // it is as authoritative as the shipped library.
    verified: true
  };
  await writeFile(join(await ensureUserDir(), `${slug(id)}.json`), `${JSON.stringify(profile, null, 1)}
`, "utf8");
  invalidateUserProfiles();
  return { profile, notes };
}
var HAZARD = /reset|lamp|shut ?down|calib/i;
function functionsOf(ch, width) {
  const list = [];
  let initial;
  const [wantLogical, wantName] = (ch.attrs.InitialFunction ?? "").split(".").slice(-2);
  for (const logical of all(ch, "LogicalChannel")) {
    all(logical, "ChannelFunction").forEach((node, i) => {
      const attribute = node.attrs.Attribute ?? logical.attrs.Attribute ?? "";
      const a = node.attrs;
      const f = {
        node,
        attribute,
        from: dmxValue01(a.DMXFrom, width) ?? 0,
        byte: dmxByte(a.DMXFrom, width) ?? 0,
        group: a.ModeMaster ? `${a.ModeMaster}|${a.ModeFrom ?? ""}|${a.ModeTo ?? ""}` : ""
      };
      list.push(f);
      if (!initial && wantName && (logical.attrs.Attribute ?? "") === wantLogical && (a.Name || `${attribute} ${i + 1}`) === wantName) initial = f;
    });
  }
  initial ??= list[0];
  const fns = list.filter((f) => !f.group || f.group === initial?.group || HAZARD.test(`${f.attribute} ${f.node.attrs.Name ?? ""}`)).sort((x, y) => x.from - y.from);
  return { fns, initial };
}
function roleOfAll(attribute, fns) {
  const role = roleOf(attribute);
  const roles = fns.map((f) => roleOf(f.attribute));
  if ((role === "shutter" || role === "strobe") && roles.includes("dimmer")) return "dimmer";
  if (role === "unknown" && (!attribute || attribute === "NoFeature")) return roles.find((r) => r !== "unknown") ?? role;
  return role;
}
function bandLabel(name, f, set) {
  const from = Number(set?.attrs.PhysicalFrom ?? f.node.attrs.PhysicalFrom ?? NaN);
  const to = Number(set?.attrs.PhysicalTo ?? f.node.attrs.PhysicalTo ?? NaN);
  const word = /Strobe/.test(f.attribute) ? "Strobe" : /Reset$/.test(f.attribute) ? "Reset" : /^LampOff/.test(f.attribute) ? "Lamp off" : f.attribute === "Dimmer" ? "Dimmer" : /^Shutter\d*$/.test(f.attribute) && from === to ? from === 0 ? "Closed" : from === 1 ? "Open" : "" : "";
  const label = name || f.node.attrs.Name || f.attribute || "No function";
  return word && !label.toLowerCase().includes(word.toLowerCase()) ? `${word} ${label}` : label;
}
function functionRanges(fns, role) {
  if (role === "pan" || role === "tilt") return void 0;
  const marks = [];
  fns.forEach((f, i) => {
    const end = i + 1 < fns.length ? fns[i + 1].byte : 256;
    if (end <= f.byte) return;
    const inside = [{ from: f.byte, label: bandLabel(void 0, f) }];
    if (f.attribute !== "Dimmer") {
      for (const s of all(f.node, "ChannelSet")) {
        const from = Math.max(f.byte, dmxByte(s.attrs.DMXFrom) ?? 0);
        if (from >= end) continue;
        const own = s.attrs.Name;
        const label = own && HAZARD.test(bandLabel(void 0, f)) && !HAZARD.test(own) ? `${bandLabel(void 0, f)}: ${own}` : bandLabel(own, f, s);
        const at = inside.findIndex((m) => m.from === from);
        if (at >= 0) inside[at] = { from, label };
        else inside.push({ from, label });
      }
      inside.sort((x, y) => x.from - y.from);
    }
    marks.push(...inside);
  });
  const joined = marks.filter((m, i) => i === 0 || m.label !== marks[i - 1].label);
  return joined.length > 1 ? joined.map((m, i) => ({ from: m.from, to: (joined[i + 1]?.from ?? 256) - 1, label: m.label })) : void 0;
}
function wholeRange(fns, role, width) {
  const i = fns.findIndex((f2) => roleOf(f2.attribute) === role);
  const f = fns[i];
  const from = Number(f?.node.attrs.PhysicalFrom), to = Number(f?.node.attrs.PhysicalTo);
  const next = fns.find((o) => o.from > (f?.from ?? 1))?.from;
  const end = next === void 0 ? 1 : next - 1 / (256 ** width - 1);
  if (!f || !Number.isFinite(from) || !Number.isFinite(to) || end <= f.from) return [NaN, NaN];
  const slope = (to - from) / (end - f.from), start = from - slope * f.from;
  if (next === void 0 && f.from === 0) return [from, to];
  const last = next === void 0 ? 1 : next - 1 / 255;
  return last > f.from ? [start, start + slope, [f.from, last]] : [NaN, NaN];
}
function channelSets(fn) {
  const sets = all(fn, "ChannelSet").filter((s) => s.attrs.Name);
  if (sets.length < 2) return void 0;
  const out = [];
  for (let i = 0; i < sets.length; i++) {
    const from = dmxByte(sets[i].attrs.DMXFrom) ?? 0;
    const next = i + 1 < sets.length ? dmxByte(sets[i + 1].attrs.DMXFrom) ?? 256 : 256;
    out.push({ from, to: Math.max(from, next - 1), label: sets[i].attrs.Name });
  }
  return out;
}
function findBeamXml(ft) {
  const stack = [...find(ft, "Geometries")?.children ?? []];
  while (stack.length) {
    const n = stack.pop();
    if (n.tag === "Beam") return n;
    stack.push(...n.children);
  }
  return void 0;
}
function physicalOf(ft, modelSize) {
  const out = {};
  const beam = findBeamXml(ft);
  const angle = Number(beam?.attrs.BeamAngle);
  if (Number.isFinite(angle) && angle > 0) {
    out.lensDegMin = angle;
    out.lensDegMax = angle;
  }
  const field = Number(beam?.attrs.FieldAngle);
  if (Number.isFinite(field) && field > 0) out.fieldDeg = field;
  const radius = Number(beam?.attrs.BeamRadius);
  if (Number.isFinite(radius) && radius > 0) out.beamRadiusMm = radius * 1e3;
  if (beam?.attrs.BeamType) out.beamType = String(beam.attrs.BeamType);
  const power = Number(beam?.attrs.PowerConsumption);
  if (Number.isFinite(power) && power > 0) out.powerW = power;
  const weight = Number(find(find(ft, "PhysicalDescriptions"), "Properties")?.children.find((c) => c.tag === "Weight")?.attrs.Value);
  if (Number.isFinite(weight) && weight > 0) out.weightKg = weight;
  const first = [...modelSize.values()][0];
  if (first && first.w > 0) out.dimsMm = [first.w * 1e3, first.h * 1e3, first.d * 1e3];
  return Object.keys(out).length ? out : void 0;
}
export {
  importGdtf
};
