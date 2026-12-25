// In *Details*: the same thing in another shape. One tries three ideas with three clicks, and nothing is wired again.
import { LIBRARY } from '@artlux/ix-contracts';
import { useState } from 'react';
import type { Edit, Id, Part, Project } from '@artlux/ix-contracts';
import { familyOf, lost, swap } from './add.ts';
import { Art, artOf } from './signs.tsx';

export function Swap({ project, part, node, send, readOnly }: { project: Project; part: Part; node: Id; send: (edits: Edit[]) => boolean | void; readOnly: boolean }) {
  const use = part.graph.nodes[node]!.use, family = familyOf(use), [said, say] = useState<{ node: Id; use: string; text: string } | null>(null);
  return family.length ? <>
    <div className="swaps" role="group" aria-label="Shape">{family.map(u => {
      const name = LIBRARY[u]!.name, gone = u === use ? [] : lost(part, node, u);
      return <button key={u} className={u === use ? 'on' : ''} aria-pressed={u === use} aria-label={name} title={u === use ? name : `Make it a ${name}: its items, its channel and its wires stay${gone.length ? `, but not the wire of ${gone.join(', ')}` : ''}`} disabled={readOnly}
        onClick={() => { if (u === use) return; const { edits, note } = swap(project, part, node, u); if (send(edits) !== false) say(note ? { node, use: u, text: note } : null); }}><Art of={artOf(u)} /></button>;
    })}</div>
    {said && said.node === node && said.use === use && <p className="mute" role="status">{said.text}</p>}
  </> : null;
}
