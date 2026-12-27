// The waves of a Sea [3D]: one sum for everybody. The graph counts it for what floats, the page gives the same numbers to the graphics card.
export interface Wave { /** Radians for each unit, along x and z. */ kx: number; kz: number; /** Where it is now, 0 to one turn: kept small here, so that the card stays exact after days. */ phase: number; high: number; /** How much its crest is pointed. */ sharp: number; /** A slow wave across it, along x and z and where it is now: it bends the crests, and lets them grow and end. */ bx: number; bz: number; slow: number }
export interface WaveIn { height: number; scale: number; time: number; speed: number; /** Degrees; 0: to the right, 90: to who looks. */ direction: number }
/** Length, height and way of each, beside the longest. Many of nearly the same length that go nearly the same way: so crests come and go, and never stand in rows, as those of a few waves do. */
const PARTS = [[1, 0.34, 4], [0.871, 0.36, -19], [0.769, 0.31, 27], [0.683, 0.27, -8], [0.587, 0.24, 41], [0.509, 0.2, -37], [0.431, 0.16, 15], [0.367, 0.13, -58], [0.301, 0.1, 53], [0.247, 0.08, -24], [0.199, 0.06, 71], [0.157, 0.045, -4]] as const, TURN = Math.PI * 2;
export const WAVES = PARTS.length;
/** How far the slow wave bends a crest, in radians, and how much higher and lower it makes it. Without it a few straight waves make a woven pattern when one looks at them from high up. */
export const BENT = 1.5, BREATH = 0.5;
export function wavesOf(o: WaveIn): Wave[] {
  return PARTS.map(([long, high, way], i) => {
    const k = TURN / (Math.max(1, o.scale) * long), t = o.time * o.speed * 0.9 * Math.sqrt(k * 300 / TURN), turn = (p: number) => (p % TURN + TURN) % TURN, much = 0.17 + 0.09 * ((i * 0.618) % 1), across = (o.direction + way + (i % 2 ? 68 : -74) + i * 5) * Math.PI / 180, a = (o.direction + way) * Math.PI / 180, h = o.height / 2 * high;
    // In deep water long waves go faster, but swing slower. A wave of 300 units needs seven seconds.
    return { kx: k * Math.cos(a), kz: k * Math.sin(a), phase: turn(t + i * 2.399), bx: k * much * Math.cos(across), bz: k * much * Math.sin(across), slow: turn(t * much * 0.5 + i * 4.1), high: h, sharp: h * Math.min(0.28, k * h * 0.9) };
  });
}
/** Far away it is flat, the short waves first: smaller than a pixel they only flicker, and a far sea is calm to look at. `depth`: how far behind the cut, in lengths of this wave. */
const calm = (depth: number): number => 1 - smooth((depth - 1.5) / 8.5);
/** Where the water ends: at the glass, and at the land to the left and right. `soft`: over so many units the waves become flat before the land. */
export interface Edge { cut?: number; left?: number; right?: number; soft?: number }
const smooth = (x: number): number => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const shore = (x: number, e: Edge): number => smooth((x - (e.left ?? -1e6)) / (e.soft || 1)) * smooth(((e.right ?? 1e6) - x) / (e.soft || 1));
/** How high the water stands over its level at this place, and how steep it is there. */
export function waveAt(all: readonly Wave[], x: number, z: number, edge: Edge = {}): { y: number; dx: number; dz: number } {
  let y = 0, dx = 0, dz = 0; const c = shore(x, edge), away = (edge.cut ?? 0) - z;
  for (const w of all) {
    const b = w.bx * x + w.bz * z - w.slow, sin = Math.sin(b), cos = Math.cos(b), p = w.kx * x + w.kz * z - w.phase + BENT * sin, f = calm(away * Math.hypot(w.kx, w.kz) / TURN), g = f * (1 + BREATH * cos), h = w.high * Math.cos(p) + w.sharp * Math.cos(2 * p), s = -g * (w.high * Math.sin(p) + 2 * w.sharp * Math.sin(2 * p)), t = s * BENT * cos - f * BREATH * sin * h;
    y += g * h; dx += s * w.kx + t * w.bx; dz += s * w.kz + t * w.bz;
  }
  return { y: y * c, dx: dx * c, dz: dz * c };
}
