// The kind *People* of the page Controls: a floor seen from above. Its people are simulated; what the piece knows of them has a number, as the node *People* gives it.
import { useContext, useEffect, useReducer, useRef } from 'react';
import { HEARS_SENSOR } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { FLOOR, MOST_ABOUT, SIZES } from '@artlux/ix-puck';
import { graphs, nodeName } from '@artlux/ix-project';
import { useApi } from './api.ts';
import { Bt, Num, Tick } from './fields.tsx';
import { partOf, trailTo } from './model.ts';
import { PuckContext } from './puck.tsx';

const MM = 1000, BODY = 160;
/** A pull this far past the edge takes somebody away. */
const OUT = 150;
export function PeoplePage({ project }: { project: Project }) {
  const api = useApi(), side = useContext(PuckContext), sim = side?.sim, floor = sim?.floor, [, again] = useReducer((n: number) => n + 1, 0), map = useRef<SVGSVGElement>(null), held = useRef(new Map<number, number>());
  useEffect(() => { const off = [sim?.subscribe(again), side?.feed.subscribe(again)]; return () => { for (const f of off) f?.(); held.current.clear(); }; }, [sim, side?.feed]);
  // A wall for hands is told among the areas. The floor that is drawn here is never one, and what is heard of it are hands.
  const walls = new Set(Object.values(project.room.areas ?? {}).filter(a => a.kind === 'touch').map(a => a.name));
  const area = Object.entries(side?.feed.now?.people ?? {}).find(([name]) => !walls.has(name))?.[1], { width, height } = area ?? floor ?? FLOOR, W = width * MM, H = height * MM;
  const at = (e: React.PointerEvent | React.MouseEvent) => { const r = map.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width - 0.5) * width, y: ((e.clientY - r.top) / r.height - 0.5) * height }; };
  const near = (e: React.PointerEvent | React.MouseEvent) => { const p = at(e); return floor?.people.filter(b => Math.hypot(b.x - p.x, b.y - p.y) < BODY * 1.4 / MM).at(-1); };
  const up = (e: React.PointerEvent) => { const id = held.current.get(e.pointerId); if (id === undefined || !floor) return; held.current.delete(e.pointerId); const p = at(e), by = OUT / MM; if (Math.abs(p.x) > width / 2 + by || Math.abs(p.y) > height / 2 + by) floor.take(id); };
  // Who is heard: the sensor of the room, or those who are put on this floor.
  const who = sim?.hears, crowd = Object.entries(side?.feed.now?.people ?? {}), count = (n: number, name?: string) => (walls.has(name ?? '') ? `${n} ${n === 1 ? 'hand' : 'hands'}` : n === 1 ? '1 person' : `${n} people`);
  const says = who === 'floor' ? 'Simulated people. Take them away to hear the sensor.' : who === 'sensor' ? !crowd.some(([, a]) => a.heard) ? 'The sensor is silent.' : `The sensor is heard: ${crowd.length > 1 ? crowd.map(([name, a]) => `${name} ${count(a.people.length, name)}`).join(', ') : count((area ?? crowd[0]?.[1])?.people.length ?? 0, crowd[0]?.[0])}` : null;
  const can = floor && sim!.speed === null, asks = graphs(project).flatMap(({ path, graph }) => Object.keys(graph.nodes).sort().filter(id => HEARS_SENSOR.has(graph.nodes[id]!.use)).map(id => ({ path, id, name: nodeName(project, graph.nodes[id]!, id), apart: !trailTo(project, path), place: path === 'root' ? project.name : partOf(project, path)?.name ?? '?' })));
  return <div className="touches on-floor">
    <svg ref={map} className={can ? 'glass floor can' : 'glass floor'} viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} style={{ aspectRatio: `${W} / ${H}`, '--as': W / H } as React.CSSProperties} role="img" aria-label="The floor"
      onPointerDown={e => { if (e.button !== 0 || !can) return; const id = near(e)?.id ?? floor.add(at(e)); if (id === null) return; e.currentTarget.setPointerCapture(e.pointerId); held.current.set(e.pointerId, id); }}
      onPointerMove={e => { const id = held.current.get(e.pointerId); if (id !== undefined) floor?.lead(id, at(e)); }} onPointerUp={up} onPointerCancel={e => held.current.delete(e.pointerId)}
      onContextMenu={e => { const b = can && near(e); if (b) { e.preventDefault(); floor.take(b.id); } }}>
      {can && <title>Press: a person. Pull: they walk. Pull over the edge, or press the right button: they go</title>}
      {can && floor.people.map(b => <circle key={b.id} className="body" data-body={b.id} cx={b.x * MM} cy={b.y * MM} r={BODY} />)}
      {area?.people.map(p => <g key={p.id} className="person" data-person={p.id} transform={`translate(${p.x * MM} ${p.y * MM})`}>{p.speed > 0 && <path d="M0 -230 L55 -150 L-55 -150 Z" transform={`rotate(${p.direction})`} />}<circle r={110} /><text dy={48}>{p.id}</text></g>)}
    </svg>
    <div className="facts">
      <div className="fact" data-fact="people" title="As the piece knows them now"><h4>People now</h4><p>{area ? area.heard ? area.people.length : 'no sensor' : 0}</p></div>
      {says && <p className="mute" data-fact="hears">{says}</p>}
      {floor && who !== 'sensor' && <div className="floor-tools">
        <div className="row"><span className="k" title="So many come and go by themselves">Walk about</span><Num whole label="Walk about" value={floor.about} min={0} max={MOST_ABOUT} onChange={v => floor.setAbout(v)} /></div>
        {floor.laid ? <p className="mute">As large as the floor of the room: {floor.width} × {floor.height} m</p> : <>
        <div className="row"><span className="k" title="The floor in metres. For two projectors beside each other: twice as wide">Width</span><Num label="Width of the floor" value={floor.width} min={SIZES.min} max={SIZES.max} onChange={v => floor.setSize(v, floor.height)} /></div>
        <div className="row"><span className="k" title="The floor in metres">Height</span><Num label="Height of the floor" value={floor.height} min={SIZES.min} max={SIZES.max} onChange={v => floor.setSize(floor.width, v)} /></div></>}
        <Tick on={floor.real} onPut={on => floor.setReal(on)}>Like a real sensor</Tick>
        <Tick on={floor.off} onPut={on => floor.setOff(on)}>Sensor off</Tick>
        <p className="mute">{floor.real ? 'Places tremble a little. Somebody may be lost for a moment and come back with another number.' : 'Each place is exact, and nobody is lost. In the room it will not be so.'}</p>
        <Bt off={!floor.people.length} onClick={() => floor.clear()}>All away</Bt></div>}
    </div>
    <section className="listens"><h4>In the project</h4>
      {asks.map(l => <button key={`${l.path} ${l.id}`} className="listen" data-listens={`${l.path} ${l.id}`} disabled={l.apart} title={l.apart ? 'Nothing in the project uses this yet' : 'Show it on the canvas'} onClick={() => api.show(l.path, l.id)}><b>{l.name}</b><span className="mute">people</span><span className="stands">{l.place}</span></button>)}
      {!asks.length && <p className="mute">No node that hears the sensor yet. They are in the category Tracking.</p>}</section>
  </div>;
}
