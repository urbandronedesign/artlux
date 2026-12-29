// Patches whose pins stand in groups. `?cables`: ten values from one patch to the next, events to an Automata. `?cables=600`: wires to count, `?cables=600&plain-pins`: the same without groups.
import type { GraphNode, Machine, Part, Pin, PinKind, Project, Wire } from '@artlux/ix-contracts';

const lib = (name: string, x: number, y: number, more: Partial<GraphNode> = {}): GraphNode => ({ use: `artlux/${name}@1`, at: [x, y], ...more });
const wires = (...l: string[]): Wire[] => l.map(s => { const [a, b] = s.split(' > '), end = (r: string): [string, string] => { const i = r.indexOf('.'); return [r.slice(0, i), r.slice(i + 1)]; }; return { from: end(a!), to: end(b!) }; });
const pin = (name: string, group?: string, kind: PinKind = 'number'): Pin => ({ name, kind, ...(group && { group }) });
const part = (id: string, name: string, inputs: Pin[], outputs: Pin[], nodes: Part['graph']['nodes'], ...w: string[]): Part => ({ format: 1, id, name, inputs, outputs, graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [760, 0] }, ...nodes }, wires: wires(...w) } });
const CAMERA = ['X', 'Y', 'Z', 'Turn', 'Tilt', 'Zoom', 'Depth', 'Speed'], HAND = ['Left', 'Right', 'Near'], SAID = ['Fish', 'Reef', 'Home'];

export function cabled(p: Project, what: string, plain: boolean): Project {
  const no = (l: Pin[]): Pin[] => (plain ? l.map(({ group: _, ...x }) => x) : l), n = Number(what);
  if (n) {
    // Pairs of patches with ten wires between them.
    const ten = Array.from({ length: 10 }, (_, i) => pin(`Pin ${i + 1}`, 'Ten')), one = part('one', 'Ten', no(ten), no(ten), { wave: lib('lfo', 300, 0) }, ...ten.map(x => `wave.Wave > out.${x.name}`)), pairs = Math.round(n / 10), wide = 10;
    return { ...p, name: `${n} wires`, channels: {}, pucks: {}, blocks: { one }, root: { nodes: Object.fromEntries(Array.from({ length: pairs + 1 }, (_, i) => [`n${i}`, { use: 'block:one', at: [(i % wide) * 280, Math.floor(i / wide) * 340] as [number, number] }])), wires: Array.from({ length: pairs }, (_, i) => ten.map((x): Wire => ({ from: [`n${i}`, x.name], to: [`n${i + 1}`, x.name] }))).flat() } };
  }
  const machine: Machine = { first: 'sea', states: { sea: { name: 'Sea', at: [0, 0] }, reef: { name: 'Reef', at: [220, 0] } }, arrows: [{ id: 'a', from: 'sea', to: 'reef', when: { word: 'Fish' } }, { id: 'b', from: 'sea', to: 'reef', when: { word: 'Reef' } }, { id: 'c', from: 'reef', to: 'sea', when: { word: 'Home' } }] };
  const hands = part('hands', 'Hands', [], no([...CAMERA.map(x => pin(x, 'Camera')), ...HAND.map(x => pin(x, 'Hand')), pin('Calm')]), { wave: lib('lfo', 200, 0), slow: lib('lfo', 200, 200) }, ...CAMERA.map((x, i) => `${i % 2 ? 'slow' : 'wave'}.Wave > out.${x}`), ...HAND.map(x => `wave.Phase > out.${x}`), 'slow.Phase > out.Calm');
  const world = part('world', 'The world', no([...CAMERA.slice(0, 7).map(x => pin(x, 'Camera')), pin('Fog', 'Camera'), pin('Light')]), no([...SAID.map(x => pin(x, 'Said', 'event')), pin('Height')]), { place: lib('multiply', 300, 0), turn: lib('multiply', 300, 140), look: lib('multiply', 300, 280), eye: { use: 'block:eye', at: [300, 420] }, go: lib('button', 300, 700) }, 'in.X > place.A', 'in.Y > place.B', 'in.Turn > turn.A', 'in.Tilt > turn.B', 'in.Zoom > look.A', 'in.Depth > look.B', 'place.Result > out.Height', ...SAID.map(x => `go.Pressed > out.${x}`));
  const eye = part('eye', 'Eye', no(CAMERA.map(x => pin(x, 'Camera'))), [pin('Sees')], { add: lib('add', 300, 0) }, 'in.X > add.A', 'in.Y > add.B', 'add.Result > out.Sees');
  const plainOne = part('sound', 'Sound', [], [], { damp: lib('damper', 300, 0) });
  return { ...p, name: 'Cables', channels: {}, pucks: {}, blocks: { hands, world, eye, sound: plainOne }, root: { nodes: { hands: { use: 'block:hands', at: [0, 0] }, world: { use: 'block:world', at: [400, 0] }, sound: { use: 'block:sound', at: [400, 260] }, logic: { use: 'automata', at: [760, 0], machine }, mul: lib('multiply', 0, 260), twice: lib('multiply', 400, 420) }, wires: [...wires('hands.Calm > world.Light'), ...CAMERA.slice(0, 6).map((x): Wire => ({ from: ['hands', x], to: ['world', x] })), ...SAID.map((x): Wire => ({ from: ['world', x], to: ['logic', x] })), ...wires('hands.Left > mul.A', 'hands.Right > mul.B')] } };
}
