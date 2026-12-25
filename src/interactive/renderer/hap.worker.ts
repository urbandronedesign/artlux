// HAP films for the previews. Chrome does not play them, but a graphics card reads their images as they are: here one is taken out of the file, unpacked, and drawn small.
// Beside the window, so that a large film never holds up the piece. Always the image that was asked for last: a film that is too large for this shows fewer images, and none late.
// As native/hap (hap.rs, mov.rs) and plugins/hap (hapGL.ts) do it for ArtLux Show.
export interface Ask { url: string; /** ms */ time: number; wide: number }
export type Answer = { image: ImageBitmap; /** Of the film, in pixels. */ w: number; h: number; ms: number } | { why: string } | { same: true };

interface Film { w: number; h: number; fps: number; at: Float64Array; size: Uint32Array }
class Bad extends Error {}
const piece = async (url: string, from: number, length: number): Promise<Uint8Array> => {
  const r = await fetch(url, { headers: { range: `bytes=${from}-${from + length - 1}` } });
  if (r.status !== 206) throw new Bad('cannot be read');
  return new Uint8Array(await r.arrayBuffer());
};
interface Box { type: string; from: number; to: number }
function boxes(v: DataView, from: number, to: number): Box[] {
  const all: Box[] = [];
  for (let p = from; p + 8 <= to;) {
    let size = v.getUint32(p), head = 8;
    if (size === 1 && p + 16 <= to) { size = Number(v.getBigUint64(p + 8)); head = 16; } else if (size === 0) size = to - p;
    if (size < head || p + size > to) break;
    all.push({ type: String.fromCharCode(v.getUint8(p + 4), v.getUint8(p + 5), v.getUint8(p + 6), v.getUint8(p + 7)), from: p + head, to: p + size });
    p += size;
  }
  return all;
}
async function open(url: string): Promise<Film> {
  let moov: Uint8Array | null = null;
  for (let at = 0, i = 0; i < 64 && !moov; i++) {
    const b = await piece(url, at, 16), v = new DataView(b.buffer);
    if (b.length < 8) break;
    let size = v.getUint32(0);
    if (size === 1) size = Number(v.getBigUint64(8));
    if (String.fromCharCode(...b.subarray(4, 8)) === 'moov' && size < 64e6) moov = await piece(url, at, size);
    if (size < 8) break;
    at += size;
  }
  if (!moov) throw new Bad('is not complete');
  const v = new DataView(moov.buffer), child = (b: Box | undefined, type: string) => b && boxes(v, b.from, b.to).find(x => x.type === type);
  for (const trak of boxes(v, 8, moov.length).filter(b => b.type === 'trak')) {
    const mdia = child(trak, 'mdia'), hdlr = child(mdia, 'hdlr'), mdhd = child(mdia, 'mdhd'), stbl = child(child(mdia, 'minf'), 'stbl');
    if (!hdlr || !mdhd || v.getUint32(hdlr.from + 8) !== 0x76696465 /* vide */) continue;
    const [stsd, stts, stsc, stsz] = ['stsd', 'stts', 'stsc', 'stsz'].map(t => child(stbl, t)), far = child(stbl, 'co64'), near = child(stbl, 'stco'), where = far ?? near;
    if (!stsd || !stts || !stsc || !stsz || !where) continue;
    const n = v.getUint32(stsz.from + 8), same = v.getUint32(stsz.from + 4), at = new Float64Array(n), size = new Uint32Array(n), chunks = v.getUint32(where.from + 4), runs = v.getUint32(stsc.from + 4);
    for (let c = 0, i = 0, run = 0; c < chunks && i < n; c++) {
      while (run + 1 < runs && v.getUint32(stsc.from + 8 + (run + 1) * 12) <= c + 1) run++;
      let p = far ? Number(v.getBigUint64(where.from + 8 + c * 8)) : v.getUint32(where.from + 8 + c * 4);
      for (let k = v.getUint32(stsc.from + 12 + run * 12); k > 0 && i < n; k--, i++) { at[i] = p; p += size[i] = same || v.getUint32(stsz.from + 12 + i * 4); }
    }
    let time = 0, count = 0;
    for (let i = 0, p = stts.from + 8; i < v.getUint32(stts.from + 4); i++, p += 8) { count += v.getUint32(p); time += v.getUint32(p) * v.getUint32(p + 4); }
    const scale = v.getUint32(mdhd.from + (v.getUint8(mdhd.from) === 1 ? 20 : 12)), entry = stsd.from + 8;
    if (!n || !time) throw new Bad('has no images');
    return { w: v.getUint16(entry + 32), h: v.getUint16(entry + 34), fps: (count * scale) / time, at, size };
  }
  throw new Bad('has no picture track');
}

/** Snappy, without its frame. */
function unpack(s: Uint8Array): Uint8Array {
  let p = 0, length = 0;
  for (let shift = 0; ; shift += 7) { const b = s[p++]!; length += (b & 127) * 2 ** shift; if (b < 128) break; }
  if (length > 1e9) throw new Bad('is damaged');
  const out = new Uint8Array(length);
  let o = 0;
  while (p < s.length) {
    const tag = s[p++]!, kind = tag & 3;
    if (kind === 0) {
      let n = tag >> 2;
      if (n >= 60) { const bytes = n - 59; n = 0; for (let i = 0; i < bytes; i++) n += s[p++]! * 2 ** (8 * i); }
      n++;
      if (o + n > length) throw new Bad('is damaged');
      out.set(s.subarray(p, p + n), o); p += n; o += n;
      continue;
    }
    let n = (tag >> 2) + 1, back: number;
    if (kind === 1) { n = ((tag >> 2) & 7) + 4; back = ((tag >> 5) << 8) | s[p++]!; } else if (kind === 2) { back = s[p]! | (s[p + 1]! << 8); p += 2; } else { back = s[p]! + s[p + 1]! * 256 + s[p + 2]! * 65536 + s[p + 3]! * 16777216; p += 4; }
    if (!back || back > o || o + n > length) throw new Bad('is damaged');
    if (back >= n && n > 16) out.copyWithin(o, o - back, o - back + n); else for (let i = 0; i < n; i++) out[o + i] = out[o + i - back]!;
    o += n;
  }
  return out;
}
const section = (b: Uint8Array, p: number) => { const n = b[p]! | (b[p + 1]! << 8) | (b[p + 2]! << 16), type = b[p + 3]!, from = n ? p + 4 : p + 8, length = n || new DataView(b.buffer, b.byteOffset + p + 4, 4).getUint32(0, true); return { type, is: b.subarray(from, from + length), next: from + length }; };
const one = (how: number, b: Uint8Array) => { if (how === 0xa) return b; if (how === 0xb) return unpack(b); throw new Bad('is packed in a way that is not known'); };
/** `kind`: 11 plain, 14 with alpha, 15 as brightness and colour, 12 of the newest sort. */
function image(b: Uint8Array): { kind: number; blocks: Uint8Array } {
  const all = section(b, 0), kind = all.type & 15, how = all.type >> 4;
  if (all.type === 0x0d) throw new Bad('is a HAP Q Alpha: it is not played');
  if (how !== 0xc) return { kind, blocks: one(how, all.is) };
  // In parts, each packed for itself.
  const table = section(all.is, 0), data = all.is.subarray(table.next);
  let hows: Uint8Array = new Uint8Array(), sizes: number[] = [], starts: number[] | null = null;
  const numbers = (x: Uint8Array) => { const v = new DataView(x.buffer, x.byteOffset, x.length); return Array.from({ length: x.length >> 2 }, (_, i) => v.getUint32(i * 4, true)); };
  for (let p = 0; p < table.is.length;) { const s = section(table.is, p); if (s.type === 2) hows = s.is; else if (s.type === 3) sizes = numbers(s.is); else if (s.type === 4) starts = numbers(s.is); p = s.next; }
  let at = 0;
  const parts = sizes.map((n, i) => { const from = starts?.[i] ?? at; at = from + n; return one(hows[i]!, data.subarray(from, from + n)); }), blocks = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  at = 0;
  for (const x of parts) { blocks.set(x, at); at += x.length; }
  return { kind, blocks };
}

const VERTEX = `#version 300 es
uniform vec2 part; out vec2 at;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); at = vec2(p.x, 1.0 - p.y) * part; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
// The kind 15 holds brightness and two colours, stretched for each block. Four places for each point: the film is much larger than its preview.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D film; uniform bool split; in vec2 at; out vec4 o;
vec4 look(vec2 p) { vec4 c = texture(film, p); if (!split) return c; float k = c.b * 31.875 + 1.0, a = (c.r * 255.0 - 128.0) / k, b = (c.g * 255.0 - 128.0) / k, y = c.a * 255.0; return vec4(y + a - b, y + b, y - a - b, 255.0) / 255.0; }
void main() { vec2 x = dFdx(at) * 0.25, y = dFdy(at) * 0.25; o = (look(at - x - y) + look(at + x - y) + look(at - x + y) + look(at + x + y)) * 0.25; o.rgb *= o.a; }`;
function painter() {
  const c = new OffscreenCanvas(16, 16), gl = c.getContext('webgl2', { antialias: false, depth: false });
  const s3 = gl?.getExtension('WEBGL_compressed_texture_s3tc'), bp = gl?.getExtension('EXT_texture_compression_bptc');
  if (!gl || !s3) throw new Bad('HAP: this graphics card does not show it here');
  const p = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p); gl.useProgram(p);
  const part = gl.getUniformLocation(p, 'part'), split = gl.getUniformLocation(p, 'split');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return (f: Film, i: { kind: number; blocks: Uint8Array }, wide: number): ImageBitmap => {
    const w = (f.w + 3) & ~3, h = (f.h + 3) & ~3, k = Math.min(1, wide / f.w), format = ({ 11: s3.COMPRESSED_RGB_S3TC_DXT1_EXT, 14: s3.COMPRESSED_RGBA_S3TC_DXT5_EXT, 15: s3.COMPRESSED_RGBA_S3TC_DXT5_EXT, 12: bp?.COMPRESSED_RGBA_BPTC_UNORM_EXT } as Record<number, number | undefined>)[i.kind];
    if (format === undefined) throw new Bad('is a HAP of a kind that is not shown here');
    if (i.blocks.length !== (w * h) / (i.kind === 11 ? 2 : 1)) throw new Bad('is damaged');
    c.width = Math.max(1, Math.round(f.w * k)); c.height = Math.max(1, Math.round(f.h * k)); gl.viewport(0, 0, c.width, c.height);
    gl.compressedTexImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, i.blocks);
    gl.uniform2f(part, f.w / w, f.h / h); gl.uniform1i(split, i.kind === 15 ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c.transferToImageBitmap();
  };
}

let film: Promise<Film> | null = null, paint: ReturnType<typeof painter> | null = null, last = '';
self.onmessage = async (m: MessageEvent<Ask>) => {
  const { url, time, wide } = m.data, say = (a: Answer, give: Transferable[] = []) => (self as unknown as Worker).postMessage(a, give);
  try {
    const f = await (film ??= open(url)), i = Math.min(f.at.length - 1, Math.max(0, Math.floor((time / 1000) * f.fps + 1e-3))), is = `${i} ${wide}`;
    if (is === last) return say({ same: true });
    const b = await piece(url, f.at[i]!, f.size[i]!), bitmap = (paint ??= painter())(f, image(b), wide);
    last = is;
    say({ image: bitmap, w: f.w, h: f.h, ms: (f.at.length / f.fps) * 1000 }, [bitmap]);
  } catch (e) { say({ why: e instanceof Bad ? e.message : 'cannot be shown' }); if (!(e instanceof Bad)) console.error('[hap]', e); }
};
