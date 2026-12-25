// What a save has brought into an older project, put into its document: the main process writes it, and the window follows.
import type { Id, Line, Project } from '@artlux/ix-contracts';

/** The SAME project when nothing in it changes. */
export function withLines(p: Project, lines: Record<Id, Line>): Project {
  let outputs = p.room.outputs, mappings = p.mappings;
  for (const [id, calibrated] of Object.entries(lines)) { const o = Object.hasOwn(outputs, id) ? outputs[id] : undefined; if (o?.kind === 'screen' && o.calibrated === true) outputs = { ...outputs, [id]: { ...o, calibrated } }; }
  for (const [id, m] of Object.entries(mappings ?? {})) { const screens = Object.fromEntries(Object.entries(m.screens).map(([k, s]) => [k, s.calibrated === true && Object.hasOwn(lines, k) ? { ...s, calibrated: lines[k]! } : s])); if (Object.keys(screens).some(k => screens[k] !== m.screens[k])) mappings = { ...mappings, [id]: { ...m, screens } }; }
  return outputs === p.room.outputs && mappings === p.mappings ? p : { ...p, room: outputs === p.room.outputs ? p.room : { ...p.room, outputs }, ...mappings && { mappings } };
}
