// Draws the pictures and films of the help patches: node packages/ix-help/scripts/make-assets.ts   [names]   (needs ffmpeg; make-sound.ts gives count.mp4 its bells afterwards; it writes over the files in assets/. Eight minutes for all)
// All of it is computed here, so nothing in the help belongs to anybody else, and each film ends where it began.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

type RGB = [number, number, number];
const { PI, sin, abs, min, max, hypot, exp } = Math, clamp = (v: number) => min(1, max(0, v)), soft = (a: number, b: number, v: number) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], hex = (s: string): RGB => [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;
const palette = (l: RGB[], v: number) => { const x = clamp(v) * (l.length - 1), k = min(l.length - 2, Math.floor(x)); return mix(l[k]!, l[k + 1]!, x - k); };
/** A grain that no eye sees: without it a slow gradient shows steps. */
const grain = (x: number, y: number) => ((sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) / 255;

/** Ridges one behind the other, slowly rolling. `u` 0 to 1.78, `v` 0 at the top; `t` 0 to 1 is one whole round. */
function hills(u: number, v: number, t: number, sky: RGB[], land: RGB[], sun: [number, number], light: RGB): RGB {
  let c = palette(sky, v * 1.5);
  const d = hypot(u - sun[0], v - sun[1]);
  c = mix(c, light, clamp(exp(-d * d * 22) * 0.55 + soft(0.092, 0.086, d)));
  land.forEach((l, i) => {
    const k = i / land.length, a = 2 * PI * t, y = 0.42 + k * 0.5 + 0.05 * sin(u * (3.1 + i) + a + i * 2) + 0.022 * sin(u * (7.3 - i) - a * (1 + i % 2) + i);
    const inside = soft(y - 0.0025, y + 0.0025, v);
    if (inside > 0) c = mix(c, mix(l, light, 0.32 * exp(-(v - y) * 16)), inside);
  });
  return c;
}
const waves = (u: number, v: number, t: number) => hills(u, v, t, ['12264a', '2f6a8c', '9fd0cf'].map(hex), ['2b7f94', '1f6480', '174b6b', '103552', '0a213a'].map(hex), [1.22, 0.27], hex('e9fbf0'));
const embers = (u: number, v: number, t: number) => hills(u, v, t, ['3b1b45', 'c4503f', 'f7b35c'].map(hex), ['b5533f', '8f3b41', '682b3f', '441e36', '261327'].map(hex), [0.52, 0.31], hex('fff0c4'));

/** One place at five times, for PictureFolder. */
const day = (sky: string, land: string, sun: [number, number], light: string) => (u: number, v: number) => hills(u, v, 0.1, sky.split(' ').map(hex), land.split(' ').map(hex), sun, hex(light));
const DAY = {
  '1 night': day('050a1f 0d1738 1c2c55', '14233f 101b33 0c1428 080e1d', [1.35, 0.2], 'dfe8ff'), '2 morning': day('6f8fc0 f0b7a4 fbe3bd', '8a86a0 6a6a8a 4c5272 343c58', [0.35, 0.36], 'fff1cf'), '3 noon': day('2f86d6 7cc0ee d8f0fb', '7fb08a 5a976f 3f7d58 2a6044', [0.95, 0.13], 'fffbe6'),
  '4 evening': day('3a2560 d4574b ffc067', 'a04a4c 763a4a 502c44 331f38', [1.4, 0.35], 'ffe9a8'), '5 rain': day('4d5964 76838d a4afb5', '6c7c80 55666b 415156 303d42', [0.3, -0.5], 'c9d2d6') };
/** How far from a line with round ends. */
const stroke = (x: number, y: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); return hypot(x - a[0] - k * dx, y - a[1] - k * dy); };
const P: Record<string, [number, number]> = { a: [-0.09, -0.17], b: [0.09, -0.17], c: [-0.09, 0], d: [0.09, 0], e: [-0.09, 0.17], f: [0.09, 0.17] };
const DIGIT = ['', 'bd df', 'ab bd dc ce ef', 'ab bd cd df fe', 'ac cd bd df', 'ba ac cd df fe', 'ba ac ce ef fd dc', 'ab bd df', 'ab bd df fe ec ca cd'];
/** The seconds of a film, 1 to 8, and a ring that fills: one sees where a film is, and that it begins again. */
function count(u: number, v: number, t: number): RGB {
  const s = min(7, Math.floor(t * 8)), part = t * 8 - s, x = u - 8 / 9, y = v - 0.5, r = hypot(x, y), turn = (Math.atan2(x, -y) / (2 * PI) + 1) % 1;
  const [dark, bright] = ([['16324f', '6fd3e8'], ['153f47', '6fe3c0'], ['1e4a35', 'b2ea7c'], ['4a4a1c', 'f3e06b'], ['573616', 'ffb956'], ['57221c', 'ff8a68'], ['4b1c3c', 'ff86b8'], ['2f2257', 'b49cff']] as const)[s]!.map(hex) as [RGB, RGB];
  let c = mix(dark, mix(dark, [0, 0, 0], 0.55), clamp(r * 1.1));
  c = mix(c, bright, soft(0.0275, 0.0245, abs(r - 0.36)) * (turn <= part ? 1 : 0.14));
  const d = min(...DIGIT[s + 1]!.split(' ').map(l => stroke(x, y, P[l[0]!]!, P[l[1]!]!)));
  return mix(c, [1, 1, 1], soft(0.0275, 0.0245, d));
}
/** A card with a clear top and a clear right: one sees how it is turned. */
function arrow(u: number, v: number): RGB {
  const x = u - 8 / 9, y = v - 0.5, d = min(stroke(x, y, [0, 0.26], [0, -0.26]), stroke(x, y, [0, -0.26], [-0.17, -0.07]), stroke(x, y, [0, -0.26], [0.17, -0.07]));
  let c = palette(['fbe3b0', 'f6b26b', 'e0705a'].map(hex), v * 0.75 + u * 0.15);
  c = mix(c, hex('fff6e0'), soft(0.032, 0.035, max(abs(x) - 0.82, abs(y) - 0.43) + 0.04));
  c = mix(c, hex('4a2440'), soft(0.0445, 0.0415, d));
  return mix(c, hex('2f7f92'), soft(0.083, 0.08, hypot(x - 0.6, y + 0.2)));
}

const only = process.argv.slice(2), out = fileURLToPath(new URL('../assets/', import.meta.url));
async function make(file: string, w: number, h: number, images: number, draw: (u: number, v: number, t: number) => RGB, to: string[], calm = false) {
  if (only.length && !only.some(o => file === o || file.startsWith(`${o}/`))) return;
  const c = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-r', '25', '-i', '-', ...to, `${out}${file}`], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true });
  for (let i = 0; i < images; i++) {
    const b = Buffer.allocUnsafe(w * h * 3);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // Four looks for each pixel, or the edges are steps.
      let r = 0, g = 0, l = 0;
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) { const p = draw((x + dx) / h, (y + dy) / h, i / images); r += p[0]; g += p[1]; l += p[2]; }
      const e = calm ? 0 : grain(x, y);
      for (const v of [r, g, l]) b[k++] = Math.round(clamp(v / 4 + e) * 255);
    }
    if (!c.stdin.write(b)) await once(c.stdin, 'drain');
  }
  c.stdin.end();
  const [code] = await once(c, 'close');
  if (code !== 0) throw new Error(`ffmpeg could not write ${file}`);
}
// A key image twice a second: a film in the help is wound often. `+faststart`: it opens before all of it is read.
const film = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-g', '12', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-movflags', '+faststart', '-an'];
await Promise.all([make('waves.mp4', 640, 360, 200, waves, film), make('embers.mp4', 640, 360, 200, embers, film), make('count.mp4', 640, 360, 200, count, film),
  ...Object.entries(DAY).map(([name, draw]) => make(`day/${name}.jpg`, 640, 360, 1, draw, ['-frames:v', '1', '-q:v', '4'])),
  make('hills.jpg', 1280, 720, 1, waves, ['-frames:v', '1', '-q:v', '3']), make('arrow.png', 960, 540, 1, arrow, ['-frames:v', '1', '-compression_level', '9'], true)]);
