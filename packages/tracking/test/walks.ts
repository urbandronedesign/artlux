// Made-up people, sent as the tracker program sends them: one value in each OSC message. No sine and no cosine, so the same seed gives the same bytes on every machine.
export interface Packet { at: number; bytes: Buffer }
export interface Walk { name: string; /** One entry for each image of the app: its clock in ms, and what arrived before it. */ images: { now: number; packets: Buffer[] }[] }

export const chance = (seed: number): (() => number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const text = (s: string): Buffer => { const raw = Buffer.from(s, 'utf8'), b = Buffer.alloc((Math.floor(raw.length / 4) + 1) * 4); raw.copy(b); return b; };
export const message = (address: string, tag: 'i' | 'f' | 'd', v: number): Buffer => { const b = Buffer.alloc(tag === 'd' ? 8 : 4); if (tag === 'i') b.writeInt32BE(v | 0); else if (tag === 'f') b.writeFloatBE(v); else b.writeDoubleBE(v); return Buffer.concat([text(address), text(`,${tag}`), b]); };
export const bundle = (parts: Buffer[]): Buffer => Buffer.concat([Buffer.from('#bundle\0', 'ascii'), Buffer.alloc(8), ...parts.flatMap(p => { const n = Buffer.alloc(4); n.writeInt32BE(p.length); return [n, p]; })]);

interface Way {
  people: number; seconds: number; seed: number; areas?: string[];
  fps?: number;          // of the sender and the app
  dots?: number;         // for each person
  jump?: number;         // metres, how far a dot jumps from image to image
  gap?: number;          // chance in each image that a dot goes missing for up to 0.3 s
  life?: number;         // seconds an id lives; without it, for ever
  still?: boolean; cross?: boolean; silent?: boolean /* leaves without id 0 */; uneven?: boolean /* the clock of the app stands, stumbles and pauses */;
  noSize?: boolean; packed?: boolean; come?: boolean /* they come and go */;
}
const W = 5.825, H = 3.125;

function walk(name: string, w: Way): Walk {
  const r = chance(w.seed), fps = w.fps ?? 61, dots = w.dots ?? 2, areas = w.areas ?? ['SOL'], images: Walk['images'] = [];
  const somewhere = (): [number, number] => [(r() - 0.5) * W * 0.9, (r() - 0.5) * H * 0.9];
  let nextId = 1, now = 1000;
  const body = areas.map(() => Array.from({ length: w.people }, (_, i) => {
    const at = w.cross ? [i % 2 ? 2 : -2, 0.1 * i] as [number, number] : somewhere();
    return { x: at[0], y: at[1], to: w.cross ? [i % 2 ? -2 : 2, 0.1 * i] as [number, number] : somewhere(), speed: 0.4 + r() * 1.4, from: w.come ? r() * w.seconds * 0.5 : 0, until: w.come ? w.seconds * (0.5 + r() * 0.4) : Infinity, dots: Array.from({ length: dots }, () => ({ id: nextId++, dies: w.life ? r() * w.life * 2 : Infinity, lost: 0, on: false })) };
  }));
  for (let f = 0; f < w.seconds * fps; f++) {
    const t = f / fps, out: Buffer[] = [];
    areas.forEach((area, a) => {
      if (!w.noSize) out.push(message(`/${area}/specs/Scalex`, 'f', W), message(`/${area}/specs/Scaley`, 'f', H));
      body[a]!.forEach((p, i) => {
        if (!w.still) { const dx = p.to[0] - p.x, dy = p.to[1] - p.y, d = Math.sqrt(dx * dx + dy * dy), s = p.speed / fps; if (d <= s) p.to = w.cross ? [-p.x, p.y] : somewhere(); else { p.x += dx / d * s; p.y += dy / d * s; } }
        p.dots.forEach((q, k) => {
          const slot = i * dots + k, blob = `/${area}/blobs/blob${slot}/`, here = t >= p.from && t < p.until;
          if (w.gap && !q.lost && r() < w.gap) q.lost = 1 + Math.floor(r() * 0.3 * fps); else if (q.lost) q.lost--;
          if (t > q.dies) { q.id = nextId++; q.dies = t + r() * w.life! * 2; }
          if (!here || q.lost) { if (q.on && !w.silent) out.push(message(`${blob}id`, 'i', 0)); q.on = false; return; }
          q.on = true;
          const x = p.x + (k - (dots - 1) / 2) * 0.3 + (r() - 0.5) * 2 * (w.jump ?? 0), y = p.y + (r() - 0.5) * 2 * (w.jump ?? 0);
          out.push(message(`${blob}id`, 'i', q.id), message(`${blob}tx`, 'f', x), message(`${blob}ty`, 'f', y), message(`${blob}u`, 'f', x / W + 0.5), message(`${blob}v`, 'f', y / H + 0.5));
        });
      });
    });
    now += w.uneven ? (f % 97 === 96 ? 1500 : f % 41 === 40 ? 260 : f % 13 === 12 ? 0 : 4 + r() * 30) : 1000 / fps;
    images.push({ now, packets: w.packed ? [bundle([out[0]!, bundle(out.slice(1))])] : out });
  }
  return { name, images };
}

/** Everything about it is bad at once, in the measure that docs/TRACKING_SYNC.md tells of a real sensor: ids of about 0.13 s, places that jump, dots that blink. */
const real = { jump: 0.25, gap: 0.03, life: 0.15 };
export const walks = (): Walk[] => [
  walk('nobody', { people: 0, seconds: 3, seed: 1 }),
  walk('one', { people: 1, seconds: 20, seed: 2 }),
  walk('one, come and gone', { people: 1, seconds: 12, seed: 3, come: true }),
  walk('one, gone without a word', { people: 1, seconds: 12, seed: 4, come: true, silent: true }),
  walk('two', { people: 2, seconds: 20, seed: 5 }),
  walk('two, crossing', { people: 2, seconds: 30, seed: 6, cross: true }),
  walk('two, crossing, as a real sensor', { people: 2, seconds: 30, seed: 7, cross: true, ...real }),
  walk('one, standing, jumping by 0.6 m', { people: 1, seconds: 20, seed: 8, still: true, jump: 0.6 }),
  walk('one, with gaps', { people: 1, seconds: 20, seed: 9, gap: 0.05 }),
  walk('one, with new ids', { people: 1, seconds: 20, seed: 10, life: 0.13 }),
  walk('four, as a real sensor, 34 s', { people: 4, seconds: 34, seed: 11, fps: 52, come: true, ...real }),
  walk('thirty', { people: 30, seconds: 10, seed: 12 }),
  walk('thirty, as a real sensor, two areas', { people: 30, seconds: 10, seed: 13, areas: ['SOL', 'MUR'], ...real }),
  walk('two, 10 images a second', { people: 2, seconds: 20, seed: 14, fps: 10, ...real }),
  walk('three, an uneven clock', { people: 3, seconds: 20, seed: 15, uneven: true, ...real }),
  walk('hands on a wall', { people: 3, seconds: 20, seed: 16, areas: ['MUR', 'SOL_MUR'], dots: 1, gap: 0.04 }),
  walk('two, without the size of the area', { people: 2, seconds: 10, seed: 17, noSize: true }),
  walk('two, in bundles', { people: 2, seconds: 10, seed: 18, packed: true, areas: ['SOL', 'MUR'] }),
];

/** Packets that are not as they should be: every tag, cut off, bundles in bundles, wrong sizes, pure noise. */
export function badPackets(): Buffer[] {
  const r = chance(99), out: Buffer[] = [Buffer.alloc(0), Buffer.from('#bundle\0', 'ascii'), text('/only/an/address'), text('no slash'), Buffer.concat([text('/a'), text('no comma')])];
  const all = Buffer.concat([text('/every/tag'), text(',ifdsSbTFINx'), Buffer.from([0, 0, 0, 7]), Buffer.from([0x3f, 0x9d, 0xf3, 0xb6]), Buffer.from([0x40, 9, 0x21, 0xfb, 0x54, 0x44, 0x2d, 0x18]), text('é ü'), text(''), Buffer.from([0, 0, 0, 5, 1, 2, 3, 4, 5, 0, 0, 0])]);
  for (let n = 0; n <= all.length; n++) out.push(all.subarray(0, n));
  let deep = message('/SOL/blobs/blob0/id', 'i', 3); for (let i = 0; i < 40; i++) { deep = bundle([deep, message(`/deep/${i}`, 'f', i / 3)]); out.push(deep); }
  for (let i = 0; i < 400; i++) { const b = Buffer.from(i % 2 ? deep.subarray(0, 200 + Math.floor(r() * 400)) : all); for (let k = 0; k < 1 + r() * 4; k++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256); out.push(b); }
  for (let i = 0; i < 400; i++) { const b = Buffer.alloc(Math.floor(r() * 80)); for (let k = 0; k < b.length; k++) b[k] = Math.floor(r() * 256); if (i % 3 === 0 && b.length) b[0] = 0x2f; out.push(b); }
  return out;
}
/** Addresses and values at the edge of what `ingest` knows. */
export const oddMessages: [string, number][] = [['/sol/BLOBS/Blob7/ID', 4], ['/SOL/blobs/blob007/tx', 1.5], ['/SOL/blobs/blob/id', 1], ['/SOL/blobs/blob1/w', 1], ['/SOL/blobs/blob1/id/x', 1], ['/a/b/blobs/blob1/id', 1], ['//blobs/blob1/id', 1], ['/SOL/specs/SCALEX', 0], ['/SOL/specs/Scalez', 3],
  ['/SOL/blobs/blob1/id', NaN], ['/SOL/blobs/blob2/id', -3], ['/SOL/blobs/blob2/tx', Infinity], ['/SOL/blobs/blob3/id', 2.5], ['/SOL/blobs/blob3/u', -0], ['/é/blobs/blob1/id', 9], ['/SOL/blobs/blob99999999999999999999/id', 5], ['/SOL/specs/Scaley', -2], ['', 1], ['/', 1]];
