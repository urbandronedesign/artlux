// The outline of an SVG path as pieces of straight lines and curves: one reader for all who draw it (ix-draw) and for who walks along it (ix-graph). Pure.

/** One line without a gap. `to`: six numbers for each piece, two handles and the end; a straight one has NaN as its first. */
export interface Run { x: number; y: number; to: number[]; closed: boolean }
export type Outline = Run[];

export const line = (r: Run, x: number, y: number): void => { r.to.push(NaN, NaN, NaN, NaN, x, y); };
export const T = Math.PI * 2;
/** A round piece as curves, each at most a quarter: further from a true circle than 0.03 % of its radius they never are. Angles as the canvas counts them. */
export function round(r: Run, cx: number, cy: number, rx: number, ry: number, turn: number, from: number, sweep: number): void {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (T / 4) - 1e-9)), step = sweep / n, k = 4 / 3 * Math.tan(step / 4), c = Math.cos(turn), s = Math.sin(turn);
  const at = (x: number, y: number): [number, number] => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c];
  for (let i = 0; i < n; i++) { const a = from + step * i, b = a + step, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); r.to.push(...at(ca - k * sa, sa + k * ca), ...at(cb + k * sb, sb - k * cb), ...at(cb, sb)); }
}

// ── SVG path ──
const NEEDS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
export const MAX_PATH = 400_000;
/** What stands in `d` of an SVG path. A whole SVG file may be given: all its paths are taken. */
export function svg(text: string, most = MAX_PATH): { outline: Outline; wrong?: string } {
  if (text.length > most) return { outline: [], wrong: `This path is too long: ${text.length} letters, ${most} at most.` };
  if (/^\s*</.test(text)) { const all = [...text.matchAll(/\sd\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => m[1] ?? m[2]!); if (!all.length) return { outline: [], wrong: 'There is no path in this SVG.' }; text = all.join(' '); }
  const out: Outline = []; let i = 0, run: Run | null = null, x = 0, y = 0, hx = 0, hy = 0, last = '';
  const gap = (): void => { while (i < text.length && /[\s,]/.test(text[i]!)) i++; }, re = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  const num = (flag: boolean): number | null => { gap(); if (flag) { const c = text[i]; if (c !== '0' && c !== '1') return null; i++; return Number(c); } re.lastIndex = i; const m = re.exec(text); if (!m) return null; i = re.lastIndex; return Number(m[0]); };
  const bad = (wrong: string) => ({ outline: [], wrong }), open = (): Run => { if (!run) { run = { x, y, to: [], closed: false }; out.push(run); } return run; };
  for (gap(); i < text.length; gap()) {
    let c = text[i]!;
    if (/[A-Za-z]/.test(c)) i++; else if (last && last !== 'Z' && last !== 'z') c = last === 'M' ? 'L' : last === 'm' ? 'l' : last; else return bad(`An SVG path starts with M and two numbers, as in "M0 0 L100 0". Here is "${text.slice(i, i + 12)}".`);
    const C = c.toUpperCase(), need = NEEDS[C], rel = c !== C;
    if (need === undefined) return bad(`"${c}" is not a letter of an SVG path (letter ${i} of ${text.length}). It knows M L H V C S Q T A Z.`);
    if (!last && C !== 'M') return bad(`An SVG path starts with M and two numbers, not with "${c}".`);
    const v: number[] = [];
    for (let k = 0; k < need; k++) { const n = num(C === 'A' && (k === 3 || k === 4)); if (n === null || !Number.isFinite(n)) return bad(`"${c}" needs ${need} ${need === 1 ? 'number' : 'numbers'}, ${k} ${k === 1 ? 'is' : 'are'} there (letter ${Math.min(i + 1, text.length)} of ${text.length}).`); v.push(n); }
    const X = (k: number): number => v[k]! + (rel ? x : 0), Y = (k: number): number => v[k]! + (rel ? y : 0), smooth = C === 'S' ? 'CS' : 'QT', after = smooth.includes(last.toUpperCase());
    if (C === 'M') { x = X(0); y = Y(1); run = { x, y, to: [], closed: false }; out.push(run); hx = x; hy = y; }
    else if (C === 'Z') { const r = open(); r.closed = true; x = r.x; y = r.y; run = null; hx = x; hy = y; }
    else {
      const r = open();
      if (C === 'L' || C === 'H' || C === 'V') { const nx = C === 'V' ? x : X(0), ny = C === 'L' ? Y(1) : C === 'V' ? v[0]! + (rel ? y : 0) : y; x = nx; y = ny; line(r, x, y); hx = x; hy = y; }
      else if (C === 'C' || C === 'S') { const s = C === 'S', a = s ? after ? 2 * x - hx : x : X(0), b = s ? after ? 2 * y - hy : y : Y(1), o = s ? 0 : 2, c2 = X(o), d2 = Y(o + 1), ex = X(o + 2), ey = Y(o + 3); r.to.push(a, b, c2, d2, ex, ey); hx = c2; hy = d2; x = ex; y = ey; }
      else if (C === 'Q' || C === 'T') { const t = C === 'T', qx = t ? after ? 2 * x - hx : x : X(0), qy = t ? after ? 2 * y - hy : y : Y(1), o = t ? 0 : 2, ex = X(o), ey = Y(o + 1); r.to.push(x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, ex + (qx - ex) * 2 / 3, ey + (qy - ey) * 2 / 3, ex, ey); hx = qx; hy = qy; x = ex; y = ey; }
      else { const ex = X(5), ey = Y(6); svgArc(r, x, y, Math.abs(v[0]!), Math.abs(v[1]!), v[2]! * Math.PI / 180, v[3] === 1, v[4] === 1, ex, ey); x = ex; y = ey; hx = x; hy = y; }
    }
    last = c;
  }
  return out.length ? { outline: out.filter(r => r.to.length) } : { outline: [], wrong: 'The path is empty.' };
}
/** SVG gives an arc by its ends; its middle has to be found (SVG 1.1, F.6.5). */
function svgArc(r: Run, x0: number, y0: number, rx: number, ry: number, turn: number, large: boolean, clockwise: boolean, x1: number, y1: number): void {
  if (x0 === x1 && y0 === y1) return; if (!rx || !ry) return line(r, x1, y1);
  const c = Math.cos(turn), s = Math.sin(turn), dx = (x0 - x1) / 2, dy = (y0 - y1) / 2, px = c * dx + s * dy, py = -s * dx + c * dy, big = (px / rx) ** 2 + (py / ry) ** 2;
  if (big > 1) { rx *= Math.sqrt(big); ry *= Math.sqrt(big); }
  const k = (large === clockwise ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * py) ** 2 + (ry * px) ** 2) - 1)), mx = k * rx * py / ry, my = -k * ry * px / rx;
  const a = Math.atan2((py - my) / ry, (px - mx) / rx), b = Math.atan2((-py - my) / ry, (-px - mx) / rx); let sweep = b - a;
  if (clockwise && sweep < 0) sweep += T; else if (!clockwise && sweep > 0) sweep -= T;
  round(r, c * mx - s * my + (x0 + x1) / 2, s * mx + c * my + (y0 + y1) / 2, rx, ry, turn, a, sweep); r.to[r.to.length - 2] = x1; r.to[r.to.length - 1] = y1;
}

// ── As short straight lines ──
const STEPS = 24;
/** Its line as short straight ones: x, y, x, y… */
export function flatten(r: Run): number[] {
  const p = [r.x, r.y]; let x = r.x, y = r.y;
  for (let i = 0; i < r.to.length; i += 6) {
    const [a, b, c, d, ex, ey] = r.to.slice(i, i + 6) as [number, number, number, number, number, number];
    if (Number.isNaN(a)) p.push(ex, ey); else for (let k = 1; k <= STEPS; k++) { const t = k / STEPS, u = 1 - t, p0 = u * u * u, p1 = 3 * u * u * t, p2 = 3 * u * t * t, p3 = t * t * t; p.push(p0 * x + p1 * a + p2 * c + p3 * ex, p0 * y + p1 * b + p2 * d + p3 * ey); }
    x = ex; y = ey;
  }
  if (r.closed && (x !== r.x || y !== r.y)) p.push(r.x, r.y);
  return p;
}
