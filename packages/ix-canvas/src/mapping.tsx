// The page Mapping: every screen of the room, the slices of its picture, and where each lies on the wall. The editor is the host's; here is what stands around it.
// The table is not here: a millimetre of it must stay one, so it is never bent. A strip reads a picture along a line, and has that in Outputs.
import { useContext } from 'react';
import type { Id, Project } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import { Act } from './fields.tsx';
import { own } from './model.ts';
import type { Signs } from './model.ts';
import { add, OutputPanel, sorted } from './outputs.tsx';
import { OutputsContext } from './picture.ts';
import type { MappingPlace } from './room.ts';
import { SavedMappings } from './saved.tsx';

/** `details`: this page has the whole width, and shows them itself. */
export function MappingPage({ project, signs, details }: { project: Project; signs: Signs; details?: boolean }) {
  const api = useApi(), side = useContext(OutputsContext), sel = useStore(api.now, n => (n.sel?.is === 'output' ? n.sel.id : undefined)), last = useStore(api.view, v => v.mapped), all = project.room.outputs;
  const screens = sorted(project).big.flatMap((id): MappingPlace['screens'] => { const o = all[id]!; return o.kind === 'screen' ? [{ id, name: o.name, ...o.pieces && { parts: o.pieces.length } }] : []; }), is = (id: Id | undefined) => id !== undefined && own(all, id)?.kind === 'screen';
  const id = [sel, last].find(is) ?? screens[0]?.id, choose = (id: Id) => { api.view.set({ mapped: id }); api.select({ is: 'output', id }); };
  if (id === undefined || !side?.map) return <div className="map-none"><p>There is no screen yet.</p>{!api.readOnly && <Act onClick={() => add(api, 'screen', side)}>+ Screen</Act>}</div>;
  return <div className="map-page" data-map={id}>{side.map(id, api.send, { screens, choose, ...api.readOnly && { proposed: project }, ...!api.readOnly && !side.still && { saved: <SavedMappings project={project} /> }, ...details && { details: <div className="insp"><OutputPanel key={id} project={project} id={id} signs={signs} /></div> } })}</div>;
}
