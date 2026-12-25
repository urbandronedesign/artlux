// What a save has brought into an older project, put into its document: the main process writes it, and the window follows.
import type { Id, Line, Project } from '@artlux/ix-contracts';

/** The SAME project when nothing in it changes. */
export function withLines(p: Project, lines: Record<Id, Line>): Project {
  let outputs = p.room.outputs;
  for (const [id, calibrated] of Object.entries(lines)) { const o = Object.hasOwn(outputs, id) ? outputs[id] : undefined; if (o?.kind === 'screen' && o.calibrated === true) outputs = { ...outputs, [id]: { ...o, calibrated } }; }
  return outputs === p.room.outputs ? p : { ...p, room: { ...p.room, outputs } };
}
