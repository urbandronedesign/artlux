// The context *Controls*: how people act on the piece, one kind beside the other. A puck is one of them (plans/artlux-interactive/controls.md). A kind stands here only when it works.
import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PEOPLE } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import type { Feed } from '@artlux/ix-puck';
import { useApi, useStore } from './api.ts';
import type { CanvasApi, View } from './api.ts';
import { PeoplePage } from './people.tsx';
import { DesignerPage, PuckContext } from './puck.tsx';
import { agoText, createTouching, IDLE, listeners } from './touch.ts';
import type { TouchImage, Touching } from './touch.ts';

export type Kind = NonNullable<View['control']>;
const KINDS: [Kind, string, string][] = [['pucks', 'Pucks', 'What is drawn around each puck'], ['touch', 'Touch', 'Fingers on the table'], ['people', 'People', 'Who is on the floor']];
function Kinds({ now }: { now: Kind }) {
  const api = useApi();
  return <span className="seg kinds" role="group" aria-label="Kind of control">{KINDS.map(([k, name, title]) => <button key={k} className={k === now ? 'on' : ''} aria-pressed={k === now} title={title} onClick={() => api.view.set({ control: k })}>{name}</button>)}</span>;
}

const WATCHED = new WeakMap<Feed, ReturnType<typeof createTouching>>();
/** Once for each running piece, from when the canvas opens. */
function touching(feed: Feed) {
  let w = WATCHED.get(feed);
  if (!w) { w = createTouching(); const { push } = w; push(feed.now as TouchImage | null); feed.subscribe(f => push(f as TouchImage | null)); WATCHED.set(feed, w); }
  return w;
}
export function useTouchWatch(feed: Feed | undefined): void { useEffect(() => { if (feed) touching(feed); }, [feed]); }

/** A room without a table, where people walk: nobody there has a puck. Until somebody chooses a kind. */
const firstOf = (p: Project): Kind => (!sizeOf(p) && graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => n.use === PEOPLE)) ? 'people' : 'pucks');
export const ControlsPage = memo(function ControlsPage({ project }: { project: Project }) {
  const now = useStore(useApi().view, v => v.control) ?? firstOf(project);
  return now === 'people' ? <div className="touch-page"><div className="kinds-bar"><Kinds now="people" /></div><PeoplePage project={project} /></div> : now === 'touch' ? <TouchPage project={project} /> : <DesignerPage project={project} lead={<Kinds now={now} />} />;
});

const mm = (v: number) => Math.round(v);
/** The table of this piece, in mm. */
function sizeOf(p: Project) { const t = Object.values(p.room.outputs).find(o => o.kind === 'table'); return t?.kind === 'table' ? { w: t.widthMm, h: t.heightMm } : null; }
function useTouching(feed: Feed | undefined): Touching | null {
  const [now, set] = useState<Touching | null>(null);
  useEffect(() => {
    if (!feed) return set(null);
    // The time counts in whole seconds: nothing is drawn while nothing changes.
    const w = touching(feed); let key = '';
    const read = () => { const n = w.now(), k = n ? JSON.stringify([n.fingers, n.tap, Math.floor((n.t - n.used) / 1000), n.tap && Math.floor((n.t - n.tap.t) / 1000)]) : '-'; if (k !== key) { key = k; set(n); } };
    read(); return feed.subscribe(read);
  }, [feed]);
  return now;
}
function TouchPage({ project }: { project: Project }) {
  const api = useApi(), side = useContext(PuckContext), sim = side?.sim, now = useTouching(side?.feed), size = sim?.table ?? sizeOf(project) ?? { w: 1660, h: 930 }, map = useRef<SVGSVGElement>(null), held = useRef(new Map<number, number>()), all = useMemo(() => listeners(project), [project]);
  const at = (e: React.PointerEvent) => { const r = map.current!.getBoundingClientRect(); return { x: Math.min(size.w, Math.max(0, ((e.clientX - r.left) / r.width) * size.w)), y: Math.min(size.h, Math.max(0, ((e.clientY - r.top) / r.height) * size.h)) }; };
  const up = (e: React.PointerEvent) => { const id = held.current.get(e.pointerId); if (id !== undefined) { held.current.delete(e.pointerId); sim!.lift(id); } };
  useEffect(() => () => { for (const id of held.current.values()) sim?.lift(id); held.current.clear(); }, [sim]);
  return <div className="touch-page"><div className="kinds-bar"><Kinds now="touch" /></div>
    <div className="touches">
      <svg ref={map} className={sim ? 'glass can' : 'glass'} viewBox={`0 0 ${size.w} ${size.h}`} style={{ aspectRatio: `${size.w} / ${size.h}` }} role="img" aria-label="The table"
        onPointerDown={e => { if (e.button !== 0 || !sim) return; const id = sim.finger(at(e)); if (id === null) return; e.currentTarget.setPointerCapture(e.pointerId); held.current.set(e.pointerId, id); }}
        onPointerMove={e => { const id = held.current.get(e.pointerId); if (id !== undefined) sim!.moveFinger(id, at(e)); }} onPointerUp={up} onPointerCancel={up}>
        {sim && <title>Press: a finger on the simulated table</title>}
        {side?.feed.now?.pucks.map(p => <circle key={p.puck} className="disc" cx={p.at.x} cy={p.at.y} r={40} />)}
        {now?.tap && <circle className="tap" cx={now.tap.at.x} cy={now.tap.at.y} r={26} />}
        {now?.fingers.map(f => <circle key={f.id} className="finger" data-touch={f.id} cx={f.at.x} cy={f.at.y} r={14} />)}
      </svg>
      <div className="facts">
        <Fact name="Fingers now" id="fingers">{!now ? '–' : now.fingers.length ? <>{now.fingers.length}{now.fingers.map(f => <small key={f.id}>{mm(f.at.x)}, {mm(f.at.y)} mm</small>)}</> : 0}</Fact>
        <Fact name="Last tap" id="tap">{now?.tap ? <>{agoText(now.t - now.tap.t)} ago<small>{mm(now.tap.at.x)}, {mm(now.tap.at.y)} mm</small></> : '–'}</Fact>
        <Fact name="Last used" id="idle" title="When a finger or a puck last came, went or moved. The time of an Idle node.">{now ? `${agoText(now.t - now.used)} ago` : '–'}</Fact>
      </div>
      <section className="listens"><h4>In the project</h4>
        {all.map(l => <button key={`${l.path} ${l.node}`} className="listen" data-listens={`${l.path} ${l.node}`} disabled={l.apart} title={l.apart ? 'Nothing in the project uses this yet' : 'Show it on the canvas'} onClick={() => shows(api, l)}><b>{l.name}</b><span className="mute">{l.use === IDLE ? `after ${l.seconds} s` : 'fingers and taps'}</span><span className="stands">{l.place || project.name}</span></button>)}
        {!all.length && <p className="mute">No Touches or Idle node yet. They are in the category Input.</p>}</section>
    </div></div>;
}
const shows = (api: CanvasApi, l: { path: string; node: string }) => { api.show(l.path, l.node); };
const Fact = ({ name, id, title, children }: { name: string; id: string; title?: string; children: React.ReactNode }) => <div className="fact" data-fact={id} title={title}><h4>{name}</h4><p>{children}</p></div>;
