// The page *Content*, in the rail and in the dock, and what every place does that takes a content from it or from the computer.
import { createContext, memo, useContext } from 'react';
import { ContentPage as Shelf } from '@artlux/ix-content';
import type { ContentSide, Project } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { DRAG, readDrag } from '@artlux/ix-content/uses';
import type { Thing } from '@artlux/ix-content/uses';
import { useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import type { FilesSide } from './files.tsx';

export const ContentContext = createContext<ContentSide | undefined>(undefined);
export const ContentPage = memo(function ContentPage({ project }: { project: Project }) {
  const api = useApi(), side = useContext(ContentContext), view = useStore(api.view, v => v.content);
  if (!side) return null;
  return <div className="hosts"><Shelf side={side} project={project} readOnly={api.readOnly} view={view ?? {}} onView={content => api.view.set({ content })} onPlace={api.put}
    onEdit={edits => { const r = applyEdits(api.project, edits, api.pins); if (!r.ok) return { reason: r.reason }; api.send(edits); }}
    onGo={(graph, node) => { if (node) api.show(graph, node); else api.go({ at: 'channels' }); }} /></div>;
});

/** Something that hangs under the mouse and may be a content. What it is can only be read when it is let go. */
export const hasContent = (d: DataTransfer): boolean => d.types.includes(DRAG) || d.types.includes('Files');
/** What was let go: from the page Content at once; from the computer when it is copied into the piece. Null: nothing for us. */
export async function received(d: DataTransfer, files: FilesSide | undefined, say: (text: string) => void, o: { signal: AbortSignal; progress: (part: number | null) => void }): Promise<Thing[] | null> {
  const ours = d.types.includes(DRAG) ? readDrag(d.getData(DRAG)) : null, l = [...d.files], out: Thing[] = [], no: string[] = [];
  if (ours || !l.length) return ours;
  if (!files?.drop) { say('Files cannot be brought here'); return null; }
  for (const [i, f] of l.entries()) {
    o.progress(i / l.length);
    const r = await files.drop(f, { signal: o.signal, progress: (n, all) => o.progress((i + (all > 0 ? n / all : 0)) / l.length) }).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    if (o.signal.aborted) break;
    if (r.ok) out.push({ file: r.file, kind: r.kind }); else if (r.reason) no.push(r.reason);
  }
  o.progress(null);
  if (no.length) say([...new Set(no)].join('. '));
  return out.length && !o.signal.aborted ? out : null;
}
/** The page, where it is of use at once: beside the nodes. */
export const showContent = (api: CanvasApi): void => { const v = api.view.get(); api.view.set({ dock: v.dock ?? v.lastDock, docked: 'content', dockSize: { bottom: Math.max(v.dockSize.bottom, 260), side: v.dockSize.side }, panes: v.panes.map(p => (p.at === 'content' ? { at: 'graph', trail: [] } : p)) }); };
