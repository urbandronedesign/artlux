// Made by packages/ix-contracts/scripts/show-lights.cjs from src/renderer/services/{profilePack,colorEngine,fixtureSignal}.ts of ArtLux Show. Do not change it here.
// src/renderer/services/profilePack.ts
function modeOf(profile, key) {
  if (key) {
    const named = profile.modes.find((m) => m.key === key);
    if (named) return named;
  }
  return profile.modes[0];
}
function modeChannels(profile, mode) {
  const byKey = new Map(profile.channels.map((c) => [c.key, c]));
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  mode.slots.forEach((slot, offset) => {
    if (!slot || seen.has(slot.channelKey)) return;
    seen.add(slot.channelKey);
    const channel = byKey.get(slot.channelKey);
    if (channel) out.push({ channel, offset });
  });
  return out;
}
var planCache = /* @__PURE__ */ new WeakMap();
function modePlan(profile, mode) {
  const cached = planCache.get(mode);
  if (cached) return cached;
  const byKey = new Map(profile.channels.map((c) => [c.key, c]));
  const bytesPerChannel = /* @__PURE__ */ new Map();
  for (const slot of mode.slots) {
    if (!slot) continue;
    bytesPerChannel.set(slot.channelKey, (bytesPerChannel.get(slot.channelKey) ?? 0) + 1);
  }
  const plan = mode.slots.map((slot) => {
    if (!slot) return null;
    const channel = byKey.get(slot.channelKey);
    if (!channel) return null;
    return { channel, byte: slot.byte, bytes: bytesPerChannel.get(slot.channelKey) ?? 1 };
  });
  planCache.set(mode, plan);
  return plan;
}
function channelValue(f, channel, override, live) {
  const now = live?.(f, channel);
  if (now !== void 0) {
    const c = now < 0 ? 0 : now > 1 ? 1 : now;
    return channel.invert ? 1 - c : c;
  }
  const fromClip = override?.(f.id, channel);
  if (fromClip !== void 0) {
    const normalised = channel.min !== void 0 && channel.max !== void 0 ? valueFromPhysical(channel, fromClip) ?? fromClip : fromClip;
    const c = normalised < 0 ? 0 : normalised > 1 ? 1 : normalised;
    return channel.invert ? 1 - c : c;
  }
  const raw = f.dmx?.[channel.key];
  const v = typeof raw === "number" && Number.isFinite(raw) ? raw : channel.default;
  const clamped = v < 0 ? 0 : v > 1 ? 1 : v;
  return channel.invert ? 1 - clamped : clamped;
}
function packProfiled(f, profile, mode, writeCh, override, live) {
  const plan = modePlan(profile, mode);
  for (const slot of plan) {
    if (!slot) {
      writeCh(0);
      continue;
    }
    const value = channelValue(f, slot.channel, override, live);
    const max = 256 ** slot.bytes - 1;
    const raw = Math.round(value * max);
    const shift = 8 * (slot.bytes - 1 - slot.byte);
    writeCh(raw >> shift & 255);
  }
}
function selectedRange(channel, value) {
  if (!channel.ranges?.length) return null;
  const byte = Math.round(Math.max(0, Math.min(1, value)) * 255);
  return channel.ranges.find((r) => byte >= r.from && byte <= r.to) ?? null;
}
function valueForRange(range) {
  return Math.round((range.from + range.to) / 2) / 255;
}
function physicalValue(channel, value) {
  if (channel.min === void 0 || channel.max === void 0) return null;
  return channel.min + (channel.max - channel.min) * Math.max(0, Math.min(1, value));
}
function valueFromPhysical(channel, physical) {
  if (channel.min === void 0 || channel.max === void 0) return null;
  const span = channel.max - channel.min;
  if (span === 0) return 0;
  return Math.max(0, Math.min(1, (physical - channel.min) / span));
}

// src/renderer/services/fixtureSignal.ts
var EMITTERS = {
  red: [1, 0, 0],
  green: [0, 1, 0],
  blue: [0, 0, 1],
  white: [1, 1, 1],
  warmWhite: [1, 0.82, 0.62],
  coldWhite: [0.82, 0.9, 1],
  amber: [1, 0.65, 0.1],
  uv: [0.28, 0.05, 0.9],
  lime: [0.72, 1, 0.2],
  indigo: [0.3, 0.1, 1],
  cyan: [0, 1, 1],
  magenta: [1, 0, 1],
  yellow: [1, 1, 0]
};
var SUBTRACTIVE = { cyan: 0, magenta: 1, yellow: 2 };
var ADDITIVE_PRIMARIES = /* @__PURE__ */ new Set(["red", "green", "blue"]);
var colorModelCache = /* @__PURE__ */ new WeakMap();
function colorModel(profile, mode) {
  const cached = colorModelCache.get(mode);
  if (cached) return cached;
  const inMode = /* @__PURE__ */ new Set();
  for (const s of mode.slots) if (s) inMode.add(s.channelKey);
  let hasCmy = false;
  let hasPrimaries = false;
  for (const c of profile.channels) {
    if (!inMode.has(c.key)) continue;
    if (SUBTRACTIVE[c.role] !== void 0) hasCmy = true;
    else if (ADDITIVE_PRIMARIES.has(c.role)) hasPrimaries = true;
  }
  const model = { inMode, subtractive: hasCmy && !hasPrimaries };
  colorModelCache.set(mode, model);
  return model;
}
function resolveFixture(f, profile, override, live) {
  const mode = modeOf(profile, f.profileMode);
  const out = { id: f.id, intensity: 1, r: 0, g: 0, b: 0, pan: 0, tilt: 0, blackout: false };
  if (!mode) return out;
  const { inMode, subtractive } = colorModel(profile, mode);
  let dimmer = 1;
  let hasEmitter = false;
  let shutterOpen = true;
  const cmy = [0, 0, 0];
  for (const c of profile.channels) {
    if (!inMode.has(c.key)) continue;
    const v = channelValue(f, c, override, live);
    if (subtractive) {
      const axis = SUBTRACTIVE[c.role];
      if (axis !== void 0) {
        cmy[axis] = v;
        continue;
      }
    }
    const emitter = EMITTERS[c.role];
    if (emitter) {
      out.r += emitter[0] * v;
      out.g += emitter[1] * v;
      out.b += emitter[2] * v;
      hasEmitter = true;
      (out.emit ??= {})[c.role] = v;
      continue;
    }
    switch (c.role) {
      case "dimmer":
        dimmer = v;
        break;
      // A CCT fader is colour, not maintenance: it is the other way a tuneable-white fixture is
      // built. Nothing renders it yet (it is not an emitter — it retunes the ones there are), but it
      // is captured, so a take replays a warm scene warm. Raw, because a physical range in kelvin
      // would not survive being retargeted onto a fixture with a different CCT span.
      case "colorTemp":
        (out.emit ??= {}).colorTemp = v;
        break;
      case "pan":
        out.pan = physicalValue(c, v) ?? v * 540;
        break;
      case "tilt":
        out.tilt = physicalValue(c, v) ?? v * 270;
        break;
      case "zoom": {
        const z = physicalValue(c, v);
        if (z !== null) out.zoomDeg = z;
        break;
      }
      case "shutter":
      case "strobe": {
        const slot = selectedRange(c, v);
        if (slot && /closed|blackout/i.test(slot.label)) shutterOpen = false;
        break;
      }
      case "colorWheel": {
        const slot = selectedRange(c, v);
        if (slot?.color) {
          const col = hexToRgb(slot.color);
          if (col) {
            out.r = col[0];
            out.g = col[1];
            out.b = col[2];
            hasEmitter = true;
          }
        }
        break;
      }
      case "goboWheel": {
        const slot = selectedRange(c, v);
        if (slot?.goboKey) out.goboKey = slot.goboKey;
        break;
      }
      // D5a — a continuous channel through its physical range; a banded one through its band's numbers.
      case "iris":
      case "focus":
      case "frost": {
        const x = c.min !== void 0 ? physicalValue(c, v) : bandQuantity(c, v, "q");
        if (x !== null && x !== void 0) out[c.role] = x;
        break;
      }
      case "goboRotation":
      case "prismRotation": {
        const [spin, angle] = c.role === "goboRotation" ? ["goboSpin", "goboAngle"] : ["prismSpin", "prismAngle"];
        if (c.min !== void 0) {
          const x = physicalValue(c, v);
          if (x !== null) {
            if (c.unit === "deg") out[angle] = x;
            else out[spin] = x;
          }
        } else {
          const s = bandQuantity(c, v, "q"), a = bandQuantity(c, v, "a");
          if (s !== void 0) out[spin] = s;
          if (a !== void 0) out[angle] = a;
        }
        break;
      }
      case "prism":
        if (c.ranges?.length) out.prism = selectedRange(c, v)?.facets ?? 0;
        break;
      default:
        break;
    }
  }
  if (!hasEmitter) {
    out.r = 1;
    out.g = 1;
    out.b = 1;
  }
  if (subtractive) {
    out.r *= 1 - cmy[0];
    out.g *= 1 - cmy[1];
    out.b *= 1 - cmy[2];
  }
  const peak = Math.max(out.r, out.g, out.b);
  if (peak > 1) {
    out.r /= peak;
    out.g /= peak;
    out.b /= peak;
  }
  out.intensity = shutterOpen ? dimmer : 0;
  out.blackout = !shutterOpen || dimmer <= 0;
  return out;
}
function bandQuantity(c, v, k) {
  const slot = selectedRange(c, v);
  const q2 = slot?.[k];
  if (!slot || !q2) return void 0;
  const byte = Math.round(Math.max(0, Math.min(1, v)) * 255);
  const t = slot.to > slot.from ? (byte - slot.from) / (slot.to - slot.from) : 0;
  return q2[0] + (q2[1] - q2[0]) * t;
}
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

// src/renderer/services/colorEngine.ts
var capabilityCache = /* @__PURE__ */ new WeakMap();
function colorCapability(profile, mode) {
  const cached = capabilityCache.get(mode);
  if (cached) return cached;
  const { inMode, subtractive } = colorModel(profile, mode);
  const emitters = [];
  let cct;
  let wheel;
  for (const c of profile.channels) {
    if (!inMode.has(c.key)) continue;
    if (c.role === "colorTemp") {
      cct ??= c;
      continue;
    }
    if (c.role === "colorWheel") {
      wheel ??= c;
      continue;
    }
    if (subtractive && (c.role === "cyan" || c.role === "magenta" || c.role === "yellow")) continue;
    if (EMITTERS[c.role]) emitters.push({ role: c.role, channel: c });
  }
  const has = (r) => emitters.some((e) => e.role === r);
  const mixable = has("red") && has("green") && has("blue") || subtractive;
  const temperature = !mixable && (!!cct || has("coldWhite") && has("warmWhite"));
  const control = mixable ? "mix" : temperature ? "temperature" : wheel ? "wheel" : "none";
  const cap = { control, emitters, subtractive, cct, wheel };
  capabilityCache.set(mode, cap);
  return cap;
}
function fit(target, basis) {
  const n = basis.length;
  const w = new Array(n).fill(0);
  if (!n) return w;
  let lip = 0;
  for (const b of basis) lip += b[0] * b[0] + b[1] * b[1] + b[2] * b[2];
  const step = 1 / Math.max(1e-6, 2 * lip);
  for (let iter = 0; iter < 6e3; iter++) {
    let sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < n; i++) {
      sr += w[i] * basis[i][0];
      sg += w[i] * basis[i][1];
      sb += w[i] * basis[i][2];
    }
    const er = sr - target[0], eg = sg - target[1], eb = sb - target[2];
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const g = 2 * (er * basis[i][0] + eg * basis[i][1] + eb * basis[i][2]);
      const next = Math.min(1, Math.max(0, w[i] - step * g));
      moved = Math.max(moved, Math.abs(next - w[i]));
      w[i] = next;
    }
    if (moved < 1e-7) break;
  }
  return w;
}
var normalisePeak = (c) => {
  const peak = Math.max(c[0], c[1], c[2]);
  return peak > 1e-6 ? [c[0] / peak, c[1] / peak, c[2] / peak] : [0, 0, 0];
};
function solveEmitters(cap, target) {
  const want = normalisePeak(target);
  const basis = cap.emitters.map((e) => EMITTERS[e.role]);
  const w = fit(want, basis);
  const peak = Math.max(0, ...w);
  const scale = peak > 1e-6 ? 1 / peak : 0;
  const values = {};
  let ar = 0, ag = 0, ab = 0;
  cap.emitters.forEach((e, i) => {
    const v = Math.min(1, w[i] * scale);
    values[e.role] = v;
    const em = EMITTERS[e.role];
    ar += em[0] * v;
    ag += em[1] * v;
    ab += em[2] * v;
  });
  const achieved = normalisePeak([ar, ag, ab]);
  const error = Math.max(
    Math.abs(achieved[0] - want[0]),
    Math.abs(achieved[1] - want[1]),
    Math.abs(achieved[2] - want[2])
  );
  return { values, achieved, error };
}
var flagsForColor = (target) => {
  const c = normalisePeak(target);
  return { cyan: 1 - c[0], magenta: 1 - c[1], yellow: 1 - c[2] };
};
function solveTemperature(cap, t) {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  if (cap.cct) return { colorTemp: u };
  const cold = u, warm = 1 - u;
  const peak = Math.max(cold, warm) || 1;
  return { coldWhite: cold / peak, warmWhite: warm / peak };
}
function temperatureColor(t) {
  const warm = EMITTERS.warmWhite, cold = EMITTERS.coldWhite;
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return normalisePeak([
    warm[0] + (cold[0] - warm[0]) * u,
    warm[1] + (cold[1] - warm[1]) * u,
    warm[2] + (cold[2] - warm[2]) * u
  ]);
}
function nearestSlot(channel, target) {
  const want = normalisePeak(target);
  let best = null;
  let bestD = Infinity;
  for (const r of channel.ranges ?? []) {
    if (!r.color) continue;
    const m = /^#?([0-9a-f]{6})$/i.exec(r.color.trim());
    if (!m) continue;
    const n = parseInt(m[1], 16);
    const c = normalisePeak([(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]);
    const d = (c[0] - want[0]) ** 2 + (c[1] - want[1]) ** 2 + (c[2] - want[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}
var solveCache = /* @__PURE__ */ new WeakMap();
var q = (v) => Math.round(v * 255);
function realiseColor(profile, mode, value) {
  const cap = colorCapability(profile, mode);
  if (cap.control === "temperature") {
    return solveTemperature(cap, value.kind === "cct" ? value.t : temperatureOf(value.rgb));
  }
  const rgb = value.kind === "rgb" ? value.rgb : temperatureColor(value.t);
  if (cap.control === "mix") {
    if (cap.subtractive) return flagsForColor(rgb);
    return solveCached(profile, mode, rgb).values;
  }
  if (cap.control === "wheel" && cap.wheel) {
    const slot = nearestSlot(cap.wheel, rgb);
    if (slot) return { colorWheel: (slot.from + slot.to) / 2 / 255 };
  }
  return {};
}
function temperatureOf(rgb) {
  const warm = EMITTERS.warmWhite, cold = EMITTERS.coldWhite;
  let num = 0, den = 0;
  for (let i = 0; i < 3; i++) {
    const d = cold[i] - warm[i];
    num += (rgb[i] - warm[i]) * d;
    den += d * d;
  }
  const t = den > 1e-9 ? num / den : 0.5;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}
function solveCached(profile, mode, target) {
  let byColor = solveCache.get(mode);
  if (!byColor) {
    byColor = /* @__PURE__ */ new Map();
    solveCache.set(mode, byColor);
  }
  const key = `${q(target[0])},${q(target[1])},${q(target[2])}`;
  const hit = byColor.get(key);
  if (hit) return hit;
  const res = solveEmitters(colorCapability(profile, mode), [q(target[0]) / 255, q(target[1]) / 255, q(target[2]) / 255]);
  if (byColor.size > 512) byColor.clear();
  byColor.set(key, res);
  return res;
}
export {
  colorCapability,
  modeChannels,
  modeOf,
  packProfiled,
  physicalValue,
  realiseColor,
  resolveFixture,
  selectedRange,
  valueForRange,
  valueFromPhysical
};
