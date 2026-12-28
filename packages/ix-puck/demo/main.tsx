// The designer and the simulated table on a real project that really runs. Nothing is saved. `?table`, `?design`: only one of them.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/puck.css';
import './demo.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { libraryPins, pucksOf } from '@artlux/ix-contracts';
import type { Edit, Id, LogLine, PlayOut, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, createHistory, did, redo, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { changeProject, playFrame, startPlay } from '@artlux/ix-play';
import type { Kept } from '../src/index.ts';
import { createFeed, createSim, DesignLeads, DesignSlot, PuckDesigner, PuckTable, startDesign, TableTools } from '../src/index.ts';

const params = new URLSearchParams(location.search);
/** `?empty`: a new project. `?full`: a page with one of everything. */
function first(): Project {
  const p = autumn();
  if (params.has('empty')) return { ...p, name: 'Empty', channels: {}, pucks: {}, blocks: {}, root: { nodes: { table: { use: 'artlux/table@1', at: [432, 0], set: { Output: 'table' } } }, wires: [] } };
  return p;
}
const begun = first(), feed = createFeed(), sim = createSim({ feed, table: { w: 1660, h: 930 }, pucks: pucksOf(begun), objects: begun.room.objects });
let { play, out } = startPlay(begun, 0, { table: sim.settings });
const log: LogLine[] = [], times: number[] = [];
const show = (o: PlayOut) => { log.push(...o.log); feed.push(o); };
show(out);
function image() {
  const a = performance.now();
  for (const f of sim.frames()) { ({ play, out } = playFrame({ ...play, settings: sim.settings }, f)); show(out); }
  times.push(performance.now() - a);
  requestAnimationFrame(image);
}
/** A picture of the project, drawn here. */
const url = (file: string) => (file ? `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="#375"/><circle cx="58" cy="18" r="8" fill="#fd8"/><path d="M0 60L28 22 46 44 58 32 80 60z" fill="#153"/></svg>')}` : null);

function App() {
  const [h, setH] = useState<History>(() => createHistory(begun)), now = useRef(h);
  const put = (n: History) => { now.current = n; setH(n); };
  useEffect(() => { play = changeProject(play, h.now); sim.setPucks(pucksOf(h.now)); sim.setObjects(h.now.room.objects); }, [h.now]);
  const edit = (edits: Edit[]) => { const r = applyEdits(now.current.now, edits, libraryPins); if (r.ok) put(did(now.current, r.project)); return r.ok || r.reason; };
  Object.assign(window, { demo: { project: h.now, history: h, sim, feed, log, times, edit, undo: () => put(undo(now.current)), redo: () => put(redo(now.current)), get visit() { return play.visit; }, get out() { return out; } } });
  // What the canvas does for its own drags: between hold and release only a trial stands beside the document.
  const [trial, setTrial] = useState<Project | null>(null), trials = useRef<{ edits: Edit[] } | null>(null), [sel, setSel] = useState<{ path: string; ids: Id[] } | null>(null), [view, setView] = useState(startDesign);
  const doc = useMemo(() => ({
    send(edits: Edit[], merge?: string) { const r = applyEdits(now.current.now, edits, libraryPins); if (!r.ok) { refused.push(r.reason); return false; } if (trials.current) { trials.current.edits = edits; setTrial(r.project); play = changeProject(play, r.project); } else put(did(now.current, r.project, merge)); return true; },
    hold() { trials.current = { edits: [] }; },
    release(keep: boolean) { const t = trials.current; trials.current = null; setTrial(null); if (keep && t?.edits.length) doc.send(t.edits); else play = changeProject(play, now.current.now); },
  }), []);
  Object.assign(window, { ui: { sel, view, trial, refused, shown, setSel, setView } });
  const select = useCallback((path: string, ids: Id[]) => setSel({ path, ids }), []), show = useCallback((path: string, node: Id | null) => { shown.push([path, node]); }, []), project = trial ?? h.now;
  const [kept, setKept] = useState<Kept[]>([]);
  Object.assign(window, { mine: kept });
  const table = <PuckTable framed={(params.get('framed') ?? undefined) as 'bar' | undefined} project={project} sim={sim} feed={feed} url={url} />, design = <PuckDesigner project={project} edits={doc} feed={feed} selection={sel} onSelect={select} onShow={show} onHand={sim.hand} sim={sim} url={url} view={view} onView={setView} kept={kept} onKeep={k => setKept(l => [...l, JSON.parse(JSON.stringify(k)) as Kept])} onForget={k => setKept(l => l.filter(x => x !== k))} />;
  // In the app this column is the inspector of the canvas.
  const details = !!sel?.ids.length && <aside className="details"><h4>Details</h4><b>{sel.ids.length > 1 ? `${sel.ids.length} things` : project.pucks[sel.path.slice(5)]?.graph.nodes[sel.ids[0]!]?.name}</b><DesignSlot project={project} path={sel.path} node={sel.ids} send={doc.send} />{sel.ids.length === 1 && <DesignLeads project={project} path={sel.path} node={sel.ids[0]!} send={doc.send} />}</aside>;
  return params.has('tools') ? <div style={{ width: 256 }}><TableTools sim={sim} /></div> : params.has('table') ? <div className="one">{table}</div> : params.has('design') ? <div className="with">{design}<div className="side">{details}</div></div> : <div className="two">{design}{table}</div>;
}
const refused: string[] = [], shown: unknown[] = [];
createRoot(document.getElementById('root')!).render(<App />);
requestAnimationFrame(image);
