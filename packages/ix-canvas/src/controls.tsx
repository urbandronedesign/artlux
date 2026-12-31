// The context *Controls*: how people act on the piece, one kind beside the other. A puck is one of them (plans/artlux-interactive/controls.md). A kind stands here only when it works.
import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { inputsOf } from '@artlux/ix-contracts';
import type { Project, ScreenFinger } from '@artlux/ix-contracts';
import type { Feed } from '@artlux/ix-puck';
import { useApi, useStore } from './api.ts';
import type { CanvasApi, View } from './api.ts';
import { PeoplePage } from './people.tsx';
import { DesignerPage, PuckContext } from './puck.tsx';
import { agoText, controlKinds, createTouching, firstControl, hasTable, IDLE, listeners, touchScreens } from './touch.ts';
import type { TouchImage, Touching } from './touch.ts';

export type Kind = NonNullable<View['control']>;
const KINDS: [Kind, string, string][] = [['pucks', 'Pucks', 'What is drawn around each puck'], ['touch', 'Touch', 'Fingers'], ['people', 'People', 'Who is on the floor']];
function Kinds({ now, project }: { now: Kind | null; project: Project }) {
  const api = useApi(), offered = controlKinds(project), table = hasTable(project);
  return <span className="seg kinds" role="group" aria-label="Kind of control">{KINDS.filter(([k]) => offered.includes(k)).map(([k, name, title]) => <button key={k} className={k === now ? 'on' : ''} aria-pressed={k === now} title={k === 'touch' ? `Fingers on the ${table ? 'table' : 'screens'}` : title} onClick={() => api.view.set({ control: k })}>{name}</button>)}</span>;
}

const WATCHED = new WeakMap<Feed, ReturnType<typeof createTouching>>();
/** Once for each running piece, from when the canvas opens. */
function touching(feed: Feed) {
  let w = WATCHED.get(feed);
  if (!w) { w = createTouching(); const { push } = w; push(feed.now as TouchImage | null); feed.subscribe(f => push(f as TouchImage | null)); WATCHED.set(feed, w); }
  return w;
}
export function useTouchWatch(feed: Feed | undefined): void { useEffect(() => { if (feed) touching(feed); }, [feed]); }

export const ControlsPage = memo(function ControlsPage({ project }: { project: Project }) {
  // A kind that was chosen and that the room has no longer is forgotten.
  const chosen = useStore(useApi().view, v => v.control), now = chosen && controlKinds(project).includes(chosen) ? chosen : firstControl(project), bar = <div className="kinds-bar"><Kinds now={now} project={project} /></div>;
  if (now === 'pucks') return <DesignerPage project={project} lead={<Kinds now={now} project={project} />} />;
  if (now === 'touch') return hasTable(project) ? <TouchPage project={project} /> : <ScreensPage project={project} />;
  return <div className="touch-page">{bar}{now === 'people' ? <PeoplePage project={project} /> : <p className="mute nothing">Nothing here to play with yet. Put People on the canvas, or make a screen that can be touched.</p>}</div>;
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
  return <div className="touch-page"><div className="kinds-bar"><Kinds now="touch" project={project} /></div>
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
      <Listening project={project} all={all} />
    </div></div>;
}
function Listening({ project, all }: { project: Project; all: ReturnType<typeof listeners> }) {
  const api = useApi();
  return <section className="listens"><h4>In the project</h4>
    {all.map(l => <button key={`${l.path} ${l.node}`} className="listen" data-listens={`${l.path} ${l.node}`} disabled={l.apart} title={l.apart ? 'Nothing in the project uses this yet' : 'Show it on the canvas'} onClick={() => shows(api, l)}><b>{l.name}</b><span className="mute">{l.use === IDLE ? `after ${l.seconds} s` : 'fingers and taps'}</span><span className="stands">{l.place || project.name}</span></button>)}
    {!all.length && <p className="mute">No Touches or Idle node yet. They are in the category Input.</p>}</section>;
}
/** Far from the numbers of the fingers that the screens of the room give (main/touch.ts). */
let nextFinger = 900_000_000;
/** A room without a table: each screen that the piece listens to, as a glass to press with the mouse. */
function ScreensPage({ project }: { project: Project }) {
  const side = useContext(PuckContext), sim = side?.sim, held = useRef(new Map<number, ScreenFinger>()), [, again] = useState(0), all = useMemo(() => listeners(project), [project]);
  const tell = (ups: number[] = []) => { sim?.onScreens({ points: [...held.current.values()], ups }); again(n => n + 1); };
  const up = (e: React.PointerEvent) => { const f = held.current.get(e.pointerId); if (f) { held.current.delete(e.pointerId); tell([f.id]); } };
  // Whoever leaves the page takes its fingers back: nobody lifts them.
  useEffect(() => () => { if (held.current.size) { held.current.clear(); sim?.onScreens({ points: [], ups: [] }); } }, [sim]);
  const fingers = [...held.current.values()];
  return <div className="touch-page"><div className="kinds-bar"><Kinds now="touch" project={project} /></div>
    <div className="touches">
      <div className="screens">{touchScreens(project).map(([id, o]) => {
        const size = o.picture ?? o, W = 1000 * size.width / size.height, at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: Math.min(W / 2, Math.max(-W / 2, ((e.clientX - r.left) / r.width - 0.5) * W)), y: Math.min(500, Math.max(-500, ((e.clientY - r.top) / r.height - 0.5) * 1000)) }; };
        return <div key={id}><h4>{o.name}</h4><svg className={sim ? 'glass can' : 'glass'} data-screen={id} viewBox={`${-W / 2} -500 ${W} 1000`} style={{ aspectRatio: `${size.width} / ${size.height}` }} role="img" aria-label={o.name}
          onPointerDown={e => { if (e.button !== 0 || !sim || sim.speed !== null) return; e.currentTarget.setPointerCapture(e.pointerId); held.current.set(e.pointerId, { id: nextFinger++, ...at(e), output: id, ...(o.pieces && { input: inputsOf(o.pieces)[0] }) }); tell(); }}
          onPointerMove={e => { const f = held.current.get(e.pointerId); if (f) { held.current.set(e.pointerId, { ...f, ...at(e) }); tell(); } }} onPointerUp={up} onPointerCancel={up}>
          {sim && <title>Press: a finger on this screen</title>}
          {fingers.filter(f => f.output === id).map(f => <circle key={f.id} className="finger" data-touch={f.id} cx={f.x} cy={f.y} r={18} />)}
        </svg></div>;
      })}</div>
      <div className="facts"><Fact name="Fingers now" id="fingers">{fingers.length}</Fact></div>
      <Listening project={project} all={all} />
    </div></div>;
}
const shows = (api: CanvasApi, l: { path: string; node: string }) => { api.show(l.path, l.node); };
const Fact = ({ name, id, title, children }: { name: string; id: string; title?: string; children: React.ReactNode }) => <div className="fact" data-fact={id} title={title}><h4>{name}</h4><p>{children}</p></div>;
