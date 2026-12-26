// What counts as a part of a model: the nearest object with a name, at the piece itself or above it. No three.js here, only the tree.
interface Node3 { name?: string; userData: Record<string, unknown>; children: Node3[]; isMesh?: boolean }
/** As the author wrote it: three.js changes a name that it does not like, and gives one to pieces that have none; the file's own word is beside it. */
const written = (o: Node3): string => (typeof o.userData.name === 'string' ? o.userData.name.trim() : '');

/** For each piece the names from the outside in; the last one is the part. A model without names: "Part 1", "Part 2"… in the order of the file. The object that holds everything is no part. */
export function namesIn<T extends object>(root: T): Map<T, readonly string[]> {
  const out = new Map<T, readonly string[]>(); let n = 0;
  const count = (o: Node3): number => (o.isMesh ? 1 : 0) + o.children.reduce((s, k) => s + count(k), 0), all = count(root as unknown as Node3);
  const below = (o: Node3): boolean => o.children.some(k => written(k) !== '' || below(k));
  const walk = (o: Node3, above: readonly string[]): void => {
    const name = written(o), holds = !o.isMesh && count(o) === all && below(o), names = name && !holds ? [...above, name] : above;
    if (o.isMesh) { n++; out.set(o as unknown as T, names.length ? names : [`Part ${n}`]); }
    for (const k of o.children) walk(k, names);
  };
  walk(root as unknown as Node3, []);
  return out;
}
/** The names of all parts, each once, as `Select` takes them. */
export const listOf = (all: Iterable<readonly string[]>): string[] => [...new Set([...all].map(l => l.at(-1)!))];

/** The same names out of the plan of a glTF file, without three.js: for the page that chooses one, and for the assistant. A large or broken plan has none here; the model itself is drawn all the same. */
export function namesOfPlan(plan: { nodes?: unknown; meshes?: unknown; scenes?: unknown; scene?: unknown }): string[] {
  const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(x => (typeof x === 'object' && x !== null ? x as Record<string, unknown> : {})) : []), nodes = rows(plan.nodes), meshes = rows(plan.meshes), seen = new Set<number>();
  if (nodes.length > 20_000) return [];
  const make = (i: unknown, deep: number): Node3[] => {
    const n = typeof i === 'number' ? nodes[i] : undefined; if (!n || seen.has(i as number) || deep > 200) return []; seen.add(i as number);
    const pieces = typeof n.mesh === 'number' ? rows(meshes[n.mesh]?.primitives).length : 0, below = (Array.isArray(n.children) ? n.children : []).flatMap(c => make(c, deep + 1));
    // As the loader builds it: one piece is the object itself, several stand below it.
    return [{ userData: typeof n.name === 'string' ? { name: n.name } : {}, isMesh: pieces === 1, children: [...(pieces > 1 ? Array.from({ length: pieces }, (): Node3 => ({ userData: {}, isMesh: true, children: [] })) : []), ...below] }];
  };
  const roots = rows(plan.scenes)[typeof plan.scene === 'number' ? plan.scene : 0]?.nodes;
  return listOf(namesIn({ userData: {}, children: (Array.isArray(roots) ? roots : []).flatMap(r => make(r, 0)) }).values()).filter(n => n.length <= 200).slice(0, 300);
}
