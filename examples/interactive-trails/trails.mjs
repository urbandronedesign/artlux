// Trails of light: the code of the ThreeJS node inside the block *Trails*. make-project.mts puts this text into the project; the test imports the sums from
// this same file, so there is no copy that could drift.
//
// The particles are a ring of fixed size. Each is written once, when it is born: place, way, time, colour. The graphics card moves it from its age alone,
// so the processor has almost nothing to do, and nothing is made anew in each image.
//
// Units are those of a picture: 1000 high, from its middle, y down.

// ── the sums ────────────────────────────────────────────────────────
/** The number of a person into a place of one walk around the colour circle: the floor (shift 0) takes the even ones, the wall (shift 1) the odd ones. */
export const stepOf = (id, shift) => 2 * id + shift;
/** Around the circle by the golden ratio: each next step is far from the ones before. */
export const hueOf = step => (((step * 0.6180339887498949 + 0.02) % 1) + 1) % 1 * 360;

/** OKLCH to sRGB, 0 to 1: every hue as light and as strong as the others, as far as a screen can show it (chroma is taken back until it fits). */
export function colourOf(step, L = 0.74, chroma = 0.18) {
  const h = hueOf(step) * Math.PI / 180;
  for (let C = chroma; ; C -= 0.005) {
    const a = C * Math.cos(h), b = C * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (C <= 0 || rgb.every(v => v >= -0.0005 && v <= 1.0005)) return rgb.map(v => { const x = Math.min(1, Math.max(0, v)); return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; });
  }
}

/**
 * How many are born in one image: one for each `spacing` of the way, and `rate` a second also for who stands. What is left over is carried into the next
 * image, so the same way gives the same trail at 30 and at 60 images a second. `e.first` and `e.each` say where on this image's way (0 to 1) each one lies.
 */
export function born(e, way, seconds, spacing, rate) {
  const more = way / spacing + seconds * rate, total = e.carry + more, n = Math.floor(total);
  e.first = more > 0 ? (1 - e.carry) / more : 1; e.each = more > 0 ? 1 / more : 0; e.carry = total - n;
  return n;
}

// ── the picture ─────────────────────────────────────────────────────
const MOST = 40000, HEADS = 48, SPECKS = 160;
/** Along the way one for so many units, and so many a second for who stands. */
const SPACING = 5.5, STILL = 16;
/** A new place this far away in one image (about 1.5 m) is nobody's way: no line. */
const JUMP = 470;
/** A sensor trembles, and sees now one leg and now two: so much (about 7 cm) is no way, and who stands glows round. */
const DEAD = 22;
/** Missing from the list for so long, the next place begins a new way; until then a short gap of the sensor is bridged. Seconds. A slow image is no gap. */
const GAP = 0.4;
/** The card counts time in short numbers: after days a light would move in jerks. So once an hour the births are counted from a new beginning. Seconds. */
const ANEW = 3600;

// Light lies over light (premultiplied), and takes most of what was there: crossing trails keep their colours and never burn out to white.
const FRAGMENT = `
  varying vec4 vColour; varying float vCore;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); if (d > 1.0) discard;
    float soft = exp(-d * 4.5) * (1.0 - d), dot_ = exp(-d * 30.0);
    float a = vColour.a * (soft * 0.85 + dot_ * 0.6);
    vec3 c = mix(vColour.rgb, vec3(1.0), dot_ * vCore);
    gl_FragColor = vec4(c * a, a * 0.82);
  }`;
const MOVE = `
  attribute vec4 aFrom; attribute vec3 aLife; attribute vec3 aColour;
  uniform float uClock, uPixels, uSize, uSpread, uBright;
  varying vec4 vColour; varying float vCore;
  void main() {
    float age = uClock - aLife.x, k = age / aLife.y;
    if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    float seed = aLife.z, turn = seed * 6.2831853;
    // Out quickly, then slowly; and a small curl that grows with age.
    vec2 at = aFrom.xy + aFrom.zw * uSpread * (1.0 - exp(-age * 1.3)) / 1.3;
    float w = 1.1 + 1.7 * fract(seed * 7.31);
    at += vec2(sin(turn + age * w) - sin(turn), cos(turn * 1.7 + age * w * 0.8) - cos(turn * 1.7)) * 15.0 * uSpread * min(1.0, age * 0.7);
    float rest = 1.0 - k;
    float size = (18.0 + 28.0 * fract(seed * 13.7) * fract(seed * 3.1)) * uSize * (0.4 + 0.6 * rest);
    float a = pow(rest, 1.3) * smoothstep(0.0, 0.06, age) * (0.6 + 0.4 * fract(seed * 5.9));
    // Every eighth is a wide faint veil: from a few metres away the trail reads as one ribbon, not as dust.
    float veil = step(0.875, fract(seed * 23.3));
    size *= 1.0 + veil * 3.0; a *= 1.0 - veil * 0.87;
    // Now and then one that twinkles.
    a *= 1.0 + step(0.9, fract(seed * 17.3)) * 0.5 * sin(age * 9.0 + turn);
    vColour = vec4(aColour, clamp(a * uBright, 0.0, 1.0)); vCore = 0.3 * rest * (1.0 - veil);
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, -at.y, 0.0, 1.0);
    gl_PointSize = size * 1.5 * uPixels;
  }`;
/** The head of each trail: a wide soft glow and a small bright core. */
const HEAD = `
  attribute vec4 aColour; attribute float aWide;
  uniform float uPixels, uSize, uBright;
  varying vec4 vColour; varying float vCore;
  void main() {
    vColour = vec4(aColour.rgb, clamp(aColour.a * uBright, 0.0, 1.0)); vCore = aWide < 60.0 ? 0.85 : 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
    gl_PointSize = aWide * uSize * uPixels;
  }`;
/** A few dim specks that drift, so that an empty room does not look switched off. */
const SPECK = `
  attribute vec4 aSpeck;
  uniform float uNow, uPixels, uWide;
  varying vec4 vColour; varying float vCore;
  void main() {
    float turn = aSpeck.z * 6.2831853;
    vec2 at = vec2(mod(aSpeck.x * uWide + uNow * (4.0 + 8.0 * aSpeck.w) * cos(turn), uWide) - uWide * 0.5, mod(aSpeck.y * 1000.0 + uNow * (4.0 + 8.0 * aSpeck.w) * sin(turn) * 0.5, 1000.0) - 500.0);
    at += vec2(sin(uNow * 0.13 + turn), cos(uNow * 0.11 + turn * 2.0)) * 18.0;
    float breath = 0.6 + 0.4 * sin(uNow * (0.2 + 0.3 * aSpeck.w) + turn * 3.0);
    vColour = vec4(0.42, 0.55, 0.86, 0.34 * breath * (0.5 + aSpeck.w)); vCore = 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, -at.y, 0.0, 1.0);
    gl_PointSize = (9.0 + 10.0 * aSpeck.w) * uPixels;
  }`;

/** A number from 0 to 1 out of whole numbers: the only chance here, from the seed of the node. */
const hash = (a, b, c) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x6d2b79f5, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export default function make({ THREE, stage }) {
  return {
    layer({ seed }) {
      const group = new THREE.Group(), wide = 1000 * stage.width / stage.height;
      const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, 500, -500, 1, 2000);
      camera.position.z = 1000;
      const uniforms = { uNow: { value: 0 }, uClock: { value: 0 }, uPixels: { value: stage.height / 1000 }, uSize: { value: 1 }, uSpread: { value: 1 }, uBright: { value: 1 }, uWide: { value: wide } };
      const light = vertexShader => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      const points = (geometry, material, order) => { const p = new THREE.Points(geometry, material); p.frustumCulled = false; p.renderOrder = order; group.add(p); return p; };

      // The night behind everything.
      const night = new THREE.Mesh(new THREE.PlaneGeometry(wide, 1000), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.012, 0.016, 0.033, THREE.SRGBColorSpace), depthTest: false, depthWrite: false }));
      night.renderOrder = 0; group.add(night);

      const specks = new THREE.BufferGeometry(), sp = new Float32Array(SPECKS * 4);
      for (let i = 0; i < SPECKS; i++) for (let k = 0; k < 4; k++) sp[i * 4 + k] = hash(seed, i, 100 + k);
      specks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPECKS * 3), 3)); specks.setAttribute('aSpeck', new THREE.BufferAttribute(sp, 4));
      points(specks, light(SPECK), 1);

      // The ring of particles.
      const ring = new THREE.BufferGeometry();
      const attribute = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(MOST * size), size); a.setUsage(THREE.DynamicDrawUsage); ring.setAttribute(name, a); return a; };
      const from = attribute('aFrom', 4), life = attribute('aLife', 3), colour = attribute('aColour', 3), all = [from, life, colour];
      attribute('position', 3); ring.setDrawRange(0, 0);
      points(ring, light(MOVE), 2);

      const heads = new THREE.BufferGeometry();
      const head = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(HEADS * 2 * size), size); a.setUsage(THREE.DynamicDrawUsage); heads.setAttribute(name, a); return a; };
      const headAt = head('position', 3), headColour = head('aColour', 4), headWide = head('aWide', 1);
      points(heads, light(HEAD), 3);

      /** By the number of a person. It stays a moment after they have gone, for the head that fades. */
      const who = new Map();
      let next = 0, used = 0, before = 0, begun = false, zero = 0;
      /** What was written since the last image, from `start` on, `count` of them. */
      const send = (start, count) => {
        for (const a of all) {
          // Nobody draws for a while (a window that is hidden): then the whole ring is sent, once.
          if (a.updateRanges.length > 24) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); }
          else { const head_ = Math.min(count, MOST - start); a.addUpdateRange(start * a.itemSize, head_ * a.itemSize); if (count > head_) a.addUpdateRange(0, (count - head_) * a.itemSize); }
          a.needsUpdate = true;
        }
      };

      return {
        group,
        camera,
        update({ t, since, inputs }) {
          const now = (t - since) / 1000, passed = begun ? Math.max(0, now - before) : 0, seconds = Math.min(0.1, passed);
          // Those born on a way are spread over the time of this image.
          const span = Math.min(0.5, passed);
          const amount = Math.max(0, inputs.Amount), long = Math.max(0.3, inputs.Life), list = inputs.Points, ids = inputs.Ids, shift = Math.round(inputs.Shift);
          if (now - zero > ANEW) { const by = now - zero, L = life.array; zero = now; for (let i = 0; i < L.length; i += 3) L[i] -= by; life.clearUpdateRanges(); life.addUpdateRange(0, L.length); life.needsUpdate = true; }
          uniforms.uNow.value = now; uniforms.uClock.value = now - zero; uniforms.uSize.value = inputs.Size; uniforms.uSpread.value = inputs.Spread; uniforms.uBright.value = inputs.Brightness;
          const start = next; let count = 0;
          for (let i = 0; i < Math.min(list.length, ids.length); i++) {
            const id = ids[i], x = list[i].x, y = list[i].y;
            let e = who.get(id);
            if (!e) who.set(id, e = { id, x, y, hx: x, hy: y, carry: 0, first: 0, each: 0, k: 0, seen: now, came: now, rgb: colourOf(stepOf(id, shift)) });
            const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
            const broken = (e.seen !== before && now - e.seen > GAP) || Math.hypot(x - e.hx, y - e.hy) > JUMP;
            // The trail follows the person but for the last few units: what only trembles leaves no way.
            let way = 0, tx = e.x, ty = e.y;
            if (broken) { tx = x; ty = y; } else if (d > DEAD) { way = d - DEAD; tx = e.x + dx * way / d; ty = e.y + dy * way / d; }
            const n = amount > 0 ? born(e, way, seconds, SPACING / amount, STILL * amount) : 0;
            for (let j = 0; j < Math.min(n, 400); j++) {
              const f = Math.min(1, e.first + j * e.each), k = e.k++;
              const r = hash(seed, id, k * 4), angle = hash(seed, id, k * 4 + 1) * Math.PI * 2, off = 9 * hash(seed, id, k * 4 + 3);
              // Who stands sends them further out, all round.
              const out = way > 0 ? 8 + 55 * hash(seed, id, k * 4 + 2) ** 2 : 30 + 85 * hash(seed, id, k * 4 + 2);
              const px = (broken ? tx : e.x + (tx - e.x) * f) + Math.cos(angle) * off, py = (broken ? ty : e.y + (ty - e.y) * f) + Math.sin(angle) * off;
              const q = next * 4, c = next * 3, F = from.array, L = life.array, C = colour.array;
              F[q] = px; F[q + 1] = py; F[q + 2] = Math.cos(angle) * out; F[q + 3] = Math.sin(angle) * out;
              L[c] = now - zero - span * (1 - f); L[c + 1] = long * (0.55 + 0.45 * hash(seed, k, id)); L[c + 2] = r;
              C[c] = e.rgb[0]; C[c + 1] = e.rgb[1]; C[c + 2] = e.rgb[2];
              next = (next + 1) % MOST; used = Math.min(MOST, used + 1); count++;
            }
            e.x = tx; e.y = ty; e.hx = x; e.hy = y; e.seen = now;
          }
          if (count) { send(start, Math.min(count, MOST)); ring.setDrawRange(0, used); }
          // The heads: where somebody is, and fading for a second where somebody was.
          let h = 0;
          for (const e of who.values()) {
            const left = 1 - (now - e.seen) / 0.9;
            if (left <= 0) { who.delete(e.id); continue; }
            if (h >= HEADS) continue;
            const on = Math.min(1, (now - e.came) / 0.35 + 0.15) * left * left, breath = 1 + 0.08 * Math.sin(now * 2.2 + e.id);
            for (let k = 0; k < 2; k++) {
              const at = h * 2 + k;
              headAt.array[at * 3] = e.x; headAt.array[at * 3 + 1] = -e.y;
              headColour.array[at * 4] = e.rgb[0]; headColour.array[at * 4 + 1] = e.rgb[1]; headColour.array[at * 4 + 2] = e.rgb[2]; headColour.array[at * 4 + 3] = on * (k ? 0.95 : 0.5);
              headWide.array[at] = (k ? 62 : 220) * breath;
            }
            h++;
          }
          heads.setDrawRange(0, h * 2); headAt.needsUpdate = headColour.needsUpdate = headWide.needsUpdate = true;
          before = now; begun = true;
        },
      };
    },
  };
}
