// What stands on a page before any visitor has touched it. Not guessed from the settings: a small piece is played for it, by the same program as on the table,
// with the puck put down and this page opened. So a widget, a wire or a formula that is new tomorrow shows here what it shows there.
import { PUCKS_AT_ONCE } from '@artlux/ix-contracts';
import type { Hand, Id, Project, PuckId, RunId, Value } from '@artlux/ix-contracts';
import { playFrame, startPlay, testFeet, testTable } from '@artlux/ix-play';
import { pagesOf, pathOf } from './design.ts';

/** Of each node of the puck UI, what is on its inputs and outputs. */
export type Preview = Readonly<Record<Id, Record<string, Value>>>;
const EMPTY: Preview = {};
/** The table holds a new puck back for a moment; after so many images without a page, there is none. */
const STEP_MS = 20, MOST = 12;
/** Two pucks, far apart: a puck UI may be for one of them only, and that one goes first. */
const feetFor = (project: Project, path: string) => { const own = Object.values(project.root.nodes).filter(n => n.use === path).flatMap(n => n.puck ?? []); return [...new Set<PuckId>([...own, 1, 2])].slice(0, PUCKS_AT_ONCE).flatMap(p => testFeet(p, 400 * p, 400)); };

export function previewOf(project: Project, part: Id, page: string): Preview {
  if (!Object.hasOwn(project.pucks, part)) return EMPTY;
  const seen = played(project, part, page);
  if (seen) return seen;
  // It is not on the table yet, or only later in the piece: here it is put there.
  let id = 'preview';
  while (Object.hasOwn(project.root.nodes, id)) id += '0';
  return played({ ...project, root: { ...project.root, nodes: { ...project.root.nodes, [id]: { use: pathOf(part), at: [0, 0] } } } }, part, page) ?? EMPTY;
}
function played(project: Project, part: Id, page: string): Preview | null {
  const path = pathOf(part), machine = pagesOf(project.pucks[part]!.graph).machine, state = machine && Object.entries(machine.machine.states).find(([, s]) => s.name === page)?.[0];
  let { play } = startPlay(project, 0, { table: testTable(project) }), touch = feetFor(project, path), run: { id: RunId; puck?: PuckId } | undefined, left = 2;
  for (let k = 1; k <= MOST; k++) {
    const go: Hand[] = run && left === 2 && state !== undefined ? [{ t: k * STEP_MS, kind: 'go', machine: `${run.id}/${machine!.node}`, state }] : [], r = playFrame(play, { t: k * STEP_MS, touch, hands: go });
    play = r.play;
    // One image to go there, and the next one shows it.
    if (run && left-- === 0) { const at = `${run.id}/`; return Object.fromEntries(Object.entries(r.out.values).filter(([key]) => key.startsWith(at)).map(([key, v]) => [key.slice(at.length), v])); }
    run ??= Object.values(play.visit.runs).find(x => x.part === path && x.puck !== undefined);
  }
  return null;
}
/** *Show* stays with the author: what the logic hides at the beginning must still be seen here, or nobody could place it. */
export const forDrawing = (p: Preview) => (id: Id): Record<string, Value> | undefined => { const v = Object.hasOwn(p, id) ? p[id]! : undefined; if (!v || !('Show' in v)) return v; const { Show, ...rest } = v; return rest; };
