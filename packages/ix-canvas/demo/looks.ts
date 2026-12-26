// Pictures that nobody computes, for the live looks: `?draw`, or `?draw=20` with that many renderers. A cube of lines stands for what the page of the app will draw; the mouse in a window really turns it.
import { DRAW, STARTERS } from '@artlux/ix-contracts';
import type { GraphNode, Id, PlayOut, Project } from '@artlux/ix-contracts';
import type { CoderSide, LookOf, LookSize, LooksSide, LookView } from '../src/index.ts';

export function drawing(p: Project, how: string): Project {
  const n = Number(how) || 0, nodes: Record<Id, GraphNode> = {}, wires: Project['root']['wires'] = [], put = (id: Id, use: string, x: number, y: number, more: Partial<GraphNode> = {}) => { nodes[id] = { use: `artlux/${use}@1`, at: [x, y], ...more }; }, wire = (a: string, b: string) => { const s = (t: string): [Id, string] => { const i = t.indexOf('.'); return [t.slice(0, i), t.slice(i + 1)]; }; wires.push({ from: s(a), to: s(b) }); };
  if (n) for (let i = 0; i < n; i++) put(`r${i}`, 'renderer-3d', (i % 7) * 216, Math.floor(i / 7) * 320);
  else {
    put('spread', 'linear-spread', 0, 0); put('place', 'transform-3d', 216, 0); put('metal', 'pbr-material', 216, 240); put('box', 'box', 432, 0); put('sun', 'directional-light', 432, 240); put('bloom', 'effects', 432, 480);
    put('scene', 'renderer-3d', 648, 0, { name: 'Boxes' }); put('blur', 'blur-fx', 864, 0); put('see', 'preview', 1080, 0);
    put('fill', 'fill-paint', 0, 720); put('dot', 'circle', 216, 720); put('sheet', 'renderer-2d', 648, 480, { name: 'Poster', set: { Width: 1080, Height: 1080 } }); put('own', 'three', 864, 480, { name: 'Mine', set: { Pins: STARTERS['3D'].pins, Code: STARTERS['3D'].code } });
    nodes.part = { use: 'block:part', at: [1080, 720] };
    wire('spread.Values', 'place.Translate X'); wire('place.Transform', 'box.Transform'); wire('metal.Material', 'box.Material'); wire('box.Entity', 'scene.Scene'); wire('sun.Entity', 'scene.Scene'); wire('bloom.Effects', 'scene.Effects'); wire('scene.Picture', 'blur.Picture'); wire('blur.Picture', 'see.Picture'); wire('fill.Paint', 'dot.Paint'); wire('dot.Layer', 'sheet.Layers');
  }
  return { ...p, name: 'Drawing', channels: {}, pucks: {}, blocks: n ? {} : { part: { format: 1, id: 'part', name: 'Part', inputs: [], outputs: [], graph: { nodes: { inner: { use: 'artlux/renderer-3d@1', at: [0, 0], name: 'Inner' } }, wires: [] } } }, root: { nodes, wires } };
}

/** Stands for what ix-draw knows of shaders. */
export const CODER: CoderSide = {
  starts: [{ name: 'Flat', about: 'One colour', for: 'shader', code: 'uniform vec3 Tint; // colour 1 0.5 0\n\nvoid main() { fragColour = vec4(Tint, 1.0); }\n' }, { name: 'Smooth', about: 'A smooth surface', for: 'material', code: 'void main() { roughness = 0.1; }\n' }],
  words: [{ name: 'noise', sign: 'float noise(vec2 p)', about: 'Soft chance, 0 to 1' }],
  check: code => { const l = code.split('\n').findIndex(x => /=\s*;/.test(x)); return l < 0 ? null : { text: 'Something is missing before ;', line: l + 1 }; },
};
const CUBE = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1].map(v => v * 150)), EDGES = CUBE.flatMap((_, i) => [1, 2, 4].filter(b => !(i & b)).map(b => [i, i | b] as const));
export function looksOf(out: () => PlayOut, project: () => Project): LooksSide & { asked: { looks: number; views: Map<string, LookView>; drawn: number; taps: [string, number, number][]; /** On: everything can be pulled. */ holds: boolean; held: [string, number, number, number][] } } {
  interface One { of: LookOf; canvas: HTMLCanvasElement; size: LookSize; next: number }
  const all = new Set<One>(), views = new Map<string, LookView>(), asked = { get looks() { return all.size; }, views, drawn: 0, taps: [] as [string, number, number][], holds: false, held: [] as [string, number, number, number][] };
  const paint = (l: One, t: number) => {
    const { canvas: c, size: s, of } = l, v = out().values[`${of.run}/${of.node}`]?.[of.pin];
    if (v === null || v === undefined) return;
    if (c.width !== s.width || c.height !== s.height) { c.width = s.width; c.height = s.height; }
    const x = c.getContext('2d')!, name = typeof v === 'object' && 'node' in v ? v.node : of.node, view = views.get(`${of.run}/${of.node}`), o = view?.camera, use = project().root.nodes[name]?.use ?? 'artlux/renderer-3d@1', flat = DRAW[use]?.category === '2D';
    x.fillStyle = flat ? '#253040' : '#10151c'; x.fillRect(0, 0, s.width, s.height); x.save(); x.translate(s.width / 2, s.height / 2);
    const k = s.height / 1000; x.scale(k, k); x.lineWidth = Math.max(3, 1.4 / k); x.strokeStyle = '#d8dde4';
    if (flat) { x.beginPath(); x.arc(0, 0, 180 + 60 * Math.sin(t / 700), 0, 7); x.fillStyle = '#d8dde4'; x.fill(); }
    else {
      const m = o?.matrix.m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1200, 1], f = 500 / Math.tan(((o?.angle ?? 45) / 360) * Math.PI), a = t / 1500;
      const at = (p: number[]) => { const w = [p[0]! * Math.cos(a) + p[2]! * Math.sin(a), p[1]!, p[2]! * Math.cos(a) - p[0]! * Math.sin(a)], d = [0, 1, 2].map(i => w[i]! - m[12 + i]!), dot = (i: number) => d[0]! * m[i]! + d[1]! * m[i + 1]! + d[2]! * m[i + 2]!, z = Math.max(1, -dot(8)); return [(dot(0) * f) / z, (-dot(4) * f) / z] as const; };
      const line = (p: number[], q: number[]) => { x.beginPath(); x.moveTo(...at(p)); x.lineTo(...at(q)); x.stroke(); };
      for (const [i, j] of EDGES) line(CUBE[i]!, CUBE[j]!);
      if (view?.helpers) { x.strokeStyle = '#59616b'; for (let i = -5; i <= 5; i++) { line([i * 100, -150, -500], [i * 100, -150, 500]); line([-500, -150, i * 100], [500, -150, i * 100]); } }
    }
    x.restore(); asked.drawn++;
  };
  const each = () => { const t = performance.now(); for (const l of all) if (l.size.fps && t >= l.next) { l.next = Math.max(l.next + 1000 / l.size.fps, t - 50); paint(l, t); } requestAnimationFrame(each); };
  requestAnimationFrame(each);
  return { asked, look(of, canvas, size) { const l: One = { of, canvas, size, next: 0 }; all.add(l); return { size: s => { l.size = s; }, close: () => { all.delete(l); } }; }, view(key, v) { if (v) views.set(key, v); else views.delete(key); }, tap(of, at) { asked.taps.push([of.node, at.x, at.y]); }, hold(of, at, finger) { if (!asked.holds) return null; const say = (what: string, p: { x: number; y: number } | null) => { asked.held.push([what, finger, p?.x ?? -9, p?.y ?? -9]); }; say(`down ${of.node}`, at); return { move: p => say('move', p), up: p => say('up', p) }; }, stats: () => ({ fps: 60, ms: 1.2, copies: 200, triangles: 2400 }) };
}
