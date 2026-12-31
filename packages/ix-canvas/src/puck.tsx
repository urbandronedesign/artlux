// Two contexts that ix-puck draws: the page around a puck, to be designed, and the simulated table. Here is only how they stand in the canvas and share its selection.
import { createContext, memo, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Project } from '@artlux/ix-contracts';
import { createFeed, PuckDesigner, PuckTable, TableTools } from '@artlux/ix-puck';
import type { Feed, Kept, LookName, PuckTableProps, Sim, Url } from '@artlux/ix-puck';
import { useApi, useStore } from './api.ts';
import type { View } from './api.ts';
import { ContentContext } from './library-page.tsx';
import { ShowContext } from './show-page.tsx';
import { OutputsContext } from './picture.ts';
import { trailTo } from './model.ts';
import { hasTable } from './room.ts';
import type { Page } from './model.ts';

/** What the running piece gives to both, made once by the host. */
export interface PuckSide { /** In a help patch: the table without the tools of a rehearsal, whole or near the puck. */ calm?: LookName; feed: Feed; /** Without it there is no *Table*. */ sim?: Sim; /** Where the browser finds a picture of the project. */ url?: Url; picture?: PuckTableProps['picture'];
  /** What the author kept as a widget, on this PC. */
  kept?: readonly Kept[]; onKeep?(k: Kept): void; onForget?(k: Kept): void }
export const PuckContext = createContext<PuckSide | undefined>(undefined);
/** Nothing runs: the pages are drawn with their first values. */
const STILL = createFeed();
/** The table needs a simulation and a table in the room; Content and Show somebody who has them. */
export function useOffered(project: Project): (at: Page) => boolean { const sim = !!useContext(PuckContext)?.sim, has = !!useContext(ContentContext), show = !!useContext(ShowContext), maps = !!useContext(OutputsContext)?.map; return at => (at === 'table' ? sim && hasTable(project) : at === 'mapping' ? maps : at === 'show' ? show : at !== 'content' || has); }

/** Over the graph of a puck UI. The designer has the same switch at the same place, and what is selected stays selected both ways. */
export function Modes({ path, pane }: { path: string; pane: number }) {
  const api = useApi(), design = () => {
    const part = path.slice(5), v = api.view.get(), sel = api.now.get().sel;
    api.view.set({ control: 'pucks', ...(v.design.part !== part && { design: { ...v.design, part, page: null } }) });
    api.go({ at: 'puck' }, pane);
    if (sel?.is === 'nodes' && sel.path === path) api.select(sel);
  };
  return <span className="modes2" role="group" aria-label="Designer or graph"><button aria-pressed={false} onClick={design}>Designer</button><button aria-pressed>Graph</button></span>;
}

export const DesignerPage = memo(function DesignerPage({ project, lead }: { project: Project; /** At the left of its bar. */ lead?: ReactNode }) {
  const api = useApi(), side = useContext(PuckContext), design = useStore(api.view, v => v.design), sel = useStore(api.now, n => (n.sel?.is === 'nodes' && n.sel.path.startsWith('puck:') ? n.sel : null));
  const does = useMemo(() => ({
    select: (path: string, ids: string[]) => api.select(ids.length ? { is: 'nodes', path, trail: trailTo(api.project, path) ?? [], ids } : null),
    show: (path: string, node: string | null) => { const was = api.now.get().sel; if (api.show(path, node) && was?.is === 'nodes' && was.path === path) api.select(was); }, view: (design: View['design']) => api.view.set({ design }),
  }), [api]);
  return <div className="hosts"><PuckDesigner lead={lead} project={project} edits={api} feed={side?.feed ?? STILL} selection={sel} onSelect={does.select} onShow={does.show} onHand={api.hand} sim={side?.sim} url={side?.url} kept={side?.kept} onKeep={side?.onKeep} onForget={side?.onForget} readOnly={api.readOnly} view={design} onView={does.view} /></div>;
});
/** The same table as a page, and `framed` in a window of the outputs. */
export const TablePage = memo(function TablePage({ project, framed, look, onLook }: { project: Project } & Pick<PuckTableProps, 'framed' | 'look' | 'onLook'>) {
  const side = useContext(PuckContext);
  return <div className="hosts">{side?.sim && hasTable(project) && <PuckTable project={project} sim={side.sim} feed={side.feed} url={side.url} picture={side.picture} framed={framed ?? (side.calm && 'bar')} look={side.calm ?? look} onLook={onLook} />}</div>;
});
/** In the inspector: what the window of the table leaves out. */
export function TableDetails() { const sim = useContext(PuckContext)?.sim; return sim ? <div className="tooling"><TableTools sim={sim} /></div> : null; }
export type { LookName };
