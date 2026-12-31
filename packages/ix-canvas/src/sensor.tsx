// The page *Sensor*, behind a button of *Outputs*: connect the tracking program of a LiDAR and watch what it sends.
// The port and the card belong to this PC and are kept by the app; the page only shows and asks.
import { useEffect, useRef, useState } from 'react';
import { useApi } from './api.ts';
import { Ask, Bt, Num, Pick, Tick, Txt } from './fields.tsx';
import { AREA_START, areaDefault, areaMap, outputOrder, pictureSize } from '@artlux/ix-contracts';
import type { Id, Project, RoomArea, Value } from '@artlux/ix-contracts';
import { createSeeing, HAND_IN_M, HAND_OUT_M } from '@artlux/ix-puck';
import { gesture } from './api.ts';
import { newGesture } from './gesture.ts';
import { useLive } from './live.ts';
import { freshId, freshName, runOf, trailTo } from './model.ts';
import type { SensorNow, SensorSide } from './room.ts';
import { Takes } from './takes.tsx';
import { BOTH_SENDS, FLOOR_SENDS, floorAndWall, foldedArea, folds, grabs, gridLines, newZone, noFold, oneOfAPicture, pulled, seams, surfaceLine, surfaceName, written, zoneNodes, zonesOf } from './sensor.ts';
import type { Grab, Zone, ZoneNode } from './sensor.ts';
import { goBack, MARKS, newWalking, shapeOf, walked, walkOn } from './marks.ts';
import type { Walking } from './marks.ts';
import { groups } from './sensor.ts';
import { inputNow, outputNow } from './values.ts';
import type { LiveFrame } from './values.ts';

/** What the page says, so often a second: dots come far faster. */
const TEXT_MS = 200;
/** While the page is seen, the door is open for it. */
function useSensor(side: SensorSide, messages: boolean): SensorNow | null {
  const [now, setNow] = useState(() => side.now());
  useEffect(() => { side.watch(true, messages); return () => side.watch(false, false); }, [side, messages]);
  useEffect(() => {
    let news = true;
    const off = side.on(() => { news = true; }), t = setInterval(() => { if (news) { news = false; setNow(side.now()); } }, TEXT_MS);
    return () => { off(); clearInterval(t); };
  }, [side]);
  return now;
}
const STATE: Record<SensorNow['is'], [string, string]> = { off: ['', 'Not open yet'], waits: ['', 'Open. Nothing is heard yet'], there: ['on', 'The sensor is heard'], taken: ['error', 'The port is taken'], wrong: ['error', 'It cannot listen'] };

function Connect({ now, side }: { now: SensorNow; side: SensorSide }) {
  const api = useApi(), [asks, ask] = useState<string | null>(null), { place, cards } = now, [level, word] = now.playing === undefined ? STATE[now.is] : ['warning', `Playing the take ${now.playing}, not the sensor.`];
  const put = (part: Partial<typeof place>) => { const next = { ...place, ...part }; if (!next.from) delete next.from; side.set(next); };
  const chosen = cards.find(c => c.name === place.card);
  return <section><h4>Sensor</h4>
    <p className="sx-state"><span className={`state ${level}`}><i />{word}</span>{now.perSecond > 0 && <span className="mute">{now.perSecond} messages a second</span>}{now.dropped > 0 && <span className="mute">{now.dropped} dropped</span>}</p>
    {now.why !== null && now.why !== word && <p className="problem error" role="status">{now.why}</p>}
    <div className="row"><span className="k">Port</span><Txt className="port" label="Port" value={String(place.port)} onDone={t => { const n = Number(t); if (Number.isInteger(n) && n >= 1024 && n <= 65535) put({ port: n }); else api.say('A port is a whole number from 1024 to 65535'); }} /></div>
    <div className="row"><span className="k">From</span><Pick label="Network card" value={place.card ?? ''} options={[['', 'This PC'], ...cards.map((c): [string, string] => [c.name, c.name]), ...(place.card !== null && !chosen ? [[place.card, `${place.card} (not there)`] as [string, string]] : [])]} onPick={v => { if (v === '') { ask(null); put({ card: null }); } else if (v !== place.card) ask(v); }} /></div>
    {asks !== null && <Ask className="over-app" label="Open to the network" yes="Open" onYes={() => { put({ card: asks }); ask(null); }} onNo={() => ask(null)}><p>Windows may ask now if ArtLux Interactive may receive from the network. Allow it for private networks.</p></Ask>}
    <p className="mute">The tracking program sends to <code>{place.card === null ? '127.0.0.1' : chosen?.address ?? '…'}</code>, port <code>{place.port}</code></p>
    <details><summary>More</summary><div className="row"><span className="k">Only from</span><Txt label="Only from this address" value={place.from ?? ''} empty="any address" onDone={from => { if (from === '' || /^(\d{1,3}\.){3}\d{1,3}$/.test(from)) put({ from }); else api.say('An address is four numbers, like 192.168.1.40'); }} /></div></details></section>;
}

/** The area of this surface: how its dots count. Without one, the wall has hands and every other surface people. */
const areaOf = (project: Project, surface: string) => { const l = Object.values(project.room.areas ?? {}); return l.find(a => a.from === surface) ?? l.find(a => a.from === ''); };
function Surfaces({ now, project }: { now: SensorNow; project: Project }) {
  const line = (s: SensorNow['surfaces'][number]) => { const a = areaOf(project, s.surface), hands = a ? a.kind === 'touch' : s.surface === 'MUR'; return surfaceLine(s, a?.join ?? AREA_START.join, hands); };
  return <section className="sx-surfaces"><h4>Surfaces</h4>{now.surfaces.length ? now.surfaces.map(s => <p key={s.surface} data-surface={s.surface}><b>{surfaceName(s.surface)}</b> <span className="mute">{line(s)}</span></p>) : <p className="mute">The sensor names them. None yet.</p>}</section>;
}

// ── areas ──
type Listed = { id: Id | null; a: RoomArea };
const inOrder = (areas: Record<Id, RoomArea>) => Object.keys(areas).sort().map(id => ({ id, a: areas[id]! })).sort((x, y) => Number(x.a.kind === 'touch') - Number(y.a.kind === 'touch'));
/** Those of the room, people first. Without one: the one that the piece is played with, until it is kept (renderer/hears.ts). */
export function listed(project: Project, now: SensorNow): Listed[] {
  const l = inOrder(project.room.areas ?? {});
  if (l.length) return l;
  const s = now.surfaces.find(x => x.surface === FLOOR_SENDS && x.width > 0) ?? now.surfaces.find(x => x.width > 0 && x.height > 0), screen = screensOf(project)[0];
  return [{ id: null, a: areaDefault(screen ? [screen] : [], s && toMillimetre(s)) }];
}
const toMillimetre = <T extends { width: number; height: number }>(s: T): T => ({ ...s, width: Math.round(s.width * 1000) / 1000, height: Math.round(s.height * 1000) / 1000 });
const screensOf = (project: Project) => outputOrder(project.room.outputs).filter(id => project.room.outputs[id]!.kind === 'screen');
const sizeOf = (project: Project, a: RoomArea) => { const o = a.screens.map(s => project.room.outputs[s]).find(o => o?.kind === 'screen'); return o?.kind === 'screen' ? pictureSize(o) : { width: 1920, height: 1080 }; };

function Areas({ project, side, now, list, at, onPick }: { project: Project; side: SensorSide; now: SensorNow; list: Listed[]; at: number; onPick: (i: number) => void }) {
  const api = useApi(), { id, a } = list[at]!, areas = project.room.areas ?? {};
  const put = (part: Partial<RoomArea>) => api.send([{ do: 'setArea', id: id ?? freshId(areas, 'area'), area: { ...a, ...part } }]);
  const add = () => {
    if (id === null) return put({});
    const s = now.surfaces.find(x => x.width > 0 && x.height > 0), screen = screensOf(project)[0];
    if (api.send([{ do: 'setArea', id: freshId(areas, 'area'), area: { ...areaDefault(screen ? [screen] : [], s && toMillimetre(s)), name: freshName(list.map(x => x.a.name), 'Floor') } }])) onPick(list.length);
  };
  const both = () => {
    const taken: Record<string, RoomArea> = {};
    api.send(floorAndWall(screensOf(project), now.surfaces).map(area => { const next = freshId(taken, 'area'); taken[next] = area; return { do: 'setArea' as const, id: next, area }; }));
    onPick(0);
  };
  // The cut of the two screens and the area go in one step: one undo gives both back.
  const fold = async () => {
    const why = noFold(now.surfaces), [floor, wall] = screensOf(project);
    if (why) return api.say(why);
    if (!side.fold || !floor || !wall) return;
    const edits = await side.fold(floor, wall, project), next = freshId(areas, 'area'), area = foldedArea([floor, wall], now.surfaces);
    area.name = freshName(Object.values(areas).map(x => x.name), area.name);
    if (api.send([...edits, { do: 'setArea', id: next, area }])) show(next, area);
  };
  // The list is people first, so a new one, or one whose kind changes, stands elsewhere: the choice goes with it.
  const show = (at: Id, area: RoomArea) => onPick(inOrder({ ...areas, [at]: area }).findIndex(x => x.id === at));
  const oneFold = (label: string) => side.fold && <Bt off={screensOf(project).length < 2} title={screensOf(project).length < 2 ? 'It needs two screens: one for the floor, one for the wall' : `One picture from ${BOTH_SENDS}: the wall on the second screen, the floor on the first, below it. What was cut on these two screens is replaced`} onClick={() => void fold()}>{label}</Bt>;
  const folded = a.from === BOTH_SENDS, hasFold = Object.values(areas).some(x => x.from === BOTH_SENDS);
  // Areas of one screen, laid for a picture of their own: on a folded one they are wrong, and an empty Where still takes them first.
  const stale = folded && id !== null ? list.filter(x => x.id !== id && x.a.from !== BOTH_SENDS && x.a.screens.some(s => a.screens.includes(s))).map(x => x.a.name) : [];
  const screens = screensOf(project), name = (s: Id) => project.room.outputs[s]?.name ?? s;
  const together = oneOfAPicture(project), chosen = a.screens.join(' '), options: [string, string][] = [...screens.map((s): [string, string] => [s, name(s)]), ...together.map((l): [string, string] => [l.join(' '), `${l.map(name).join(' + ')}, one picture`])];
  if (!options.some(o => o[0] === chosen)) options.unshift([chosen, chosen ? a.screens.map(name).join(' + ') : 'none']);
  const sends = [...new Set([...now.surfaces.map(s => s.surface), ...a.from ? [a.from] : []])];
  const num = (label: string, value: number, min: number, max: number, unit: string | undefined, on: (v: number) => void) => <div className="row"><span className="k">{label}</span><Num label={label} value={value} min={min} max={max} unit={unit} onChange={on} /></div>;
  const place = a.place;
  return <section className="sx-areas"><h4>Areas</h4>
    {id === null ? <>
      <p className="mute">Not adjusted: the picture is laid over all of what the sensor sees.</p>
      <p>Floor and wall: <Bt title={screens.length > 1 ? 'The floor on the first screen, the wall on the second' : 'The floor on the screen. A second screen would take the wall'} onClick={both}>Two pictures</Bt> {oneFold('One picture, folded')}</p>
      <p><Bt title="Only the floor, as it is now" onClick={() => put({})}>Only the floor</Bt></p>
    </> : <>
      <div className="sx-list">{list.map((x, i) => <button key={x.id} type="button" className="bt" aria-pressed={i === at} onClick={() => onPick(i)}>{x.a.name}</button>)}<Bt title="A part of the floor, or another floor" onClick={add}>+</Bt></div>
      <div className="row"><span className="k">Name</span><Txt label="Name of the area" value={a.name} onDone={n => n && put({ name: n })} /></div>
      {folded && <>
        <div className="row"><span className="k">It sees</span><Pick label="It sees" value={a.kind} options={[['people', 'People'], ['touch', 'Hands']]} onPick={v => { const kind = v as RoomArea['kind']; put({ kind }); if (id !== null) show(id, { ...a, kind }); }} /></div>
        <p className="mute" data-fold>{a.kind === 'touch' ? 'All of it is hands, on the floor too: each dot is one hand, and nothing is joined.' : `All of it is people, on the wall too: dots closer than ${(a.join ?? AREA_START.join).toFixed(2)} m are one person.`} One picture cannot be both.</p>
        <p className="mute">Wire the same picture into both screens (a drawing: Size = As the screen). The floor is the lower half: its top edge lies at the wall. If a projector throws it another way, turn the picture in that screen's window, not here.</p>
        {noFold(now.surfaces) && <p className="problem warning" role="status">{noFold(now.surfaces)}</p>}
        {stale.length > 0 && <p className="problem warning" role="status">{stale.join(' and ')} {stale.length > 1 ? 'were' : 'was'} laid for a picture of one screen, and an empty Where still listens there. Remove {stale.length > 1 ? 'them' : 'it'}, or choose {a.name} in Where.</p>}
      </>}
      {a.kind === 'touch' && !folded && <p className="mute">A wall: each dot is a hand.</p>}
      <div className="row"><span className="k">Surface</span><Pick label="Surface" value={a.from} options={[['', 'the first that sends'], ...sends.map((s): [string, string] => [s, surfaceName(s)])]} onPick={from => put({ from })} /></div>
      <div className="row"><span className="k">Screens</span><Pick label="Screens" value={chosen} options={options} onPick={v => put({ screens: v ? v.split(' ') : [] })} /></div>
      {a.kind === 'people' && num('Joined below', a.join ?? AREA_START.join, 0, 10, 'm', join => put({ join }))}
      {num('Smooth', a.smooth ?? AREA_START.smooth, 0, 1, undefined, smooth => put({ smooth }))}
      {num('Ahead', a.ahead ?? AREA_START.ahead, 0, 100, 'ms', ahead => put({ ahead }))}
      {place.by === 'numbers' ? <>
        {num('Width', place.width, 0.1, 1000, 'm', width => put({ place: { ...place, width } }))}
        {num('Height', place.height, 0.1, 1000, 'm', height => put({ place: { ...place, height } }))}
        {num('Middle x', place.x, -1000, 1000, 'm', x => put({ place: { ...place, x } }))}
        {num('Middle y', place.y, -1000, 1000, 'm', y => put({ place: { ...place, y } }))}
        <div className="row"><span className="k">Turn</span><Pick label="Turn" value={String(place.turn)} options={['0', '90', '180', '270'].map((v): [string, string] => [v, `${v}°`])} onPick={v => put({ place: { ...place, turn: Number(v) as 0 | 90 | 180 | 270 } })} /><Tick on={place.mirror} onPut={mirror => put({ place: { ...place, mirror } })}>Mirror</Tick></div>
      </> : <div className="row"><span className="k">Place</span><span>by four marks</span><Bt title="Write width, height and turn instead" onClick={() => { const s = now.surfaces.find(x => x.surface === a.from); put({ place: areaDefault([], s && toMillimetre(s)).place }); }}>Numbers</Bt></div>}
      {!hasFold && screens.length > 1 && <p>Floor and wall: {oneFold('One picture, folded')}</p>}
      <details><summary>More</summary>
        {a.kind === 'people' && <>
          {num('Comes in', a.edgeIn ?? AREA_START.edgeIn, 0, 10, 'm', edgeIn => put({ edgeIn }))}
          {num('Is gone', a.edgeOut ?? AREA_START.edgeOut, 0, 10, 'm', edgeOut => put({ edgeOut }))}
          <p className="mute">So far outside the picture.</p></>}
        <p><Bt onClick={() => { onPick(0); api.send([{ do: 'removeArea', id }]); }}>Remove</Bt></p></details></>}
  </section>;
}

// ── the live view ──
/** Not more images a second than 20. */
const VIEW_MS = 50;
interface Drawn { node: ZoneNode; i: number; z: Zone }
/** From above, on the floor: the surface of the sensor, the picture on it, its dots, the people or hands, and the zones that this area feeds. */
function LiveView({ project, side, area, first, wall }: { project: Project; side: SensorSide; area: RoomArea; /** What an empty *Where* means: this area, for people and for hands. */ first: boolean; wall: boolean }) {
  const api = useApi(), canvas = useRef<HTMLCanvasElement>(null), frame = useRef<LiveFrame | null>(null), zones = useRef<Drawn[]>([]), view = useRef({ s: 1, x: 0, y: 0 }), [tip, setTip] = useState('');
  const latest = useRef({ project, side, area, first, wall });
  latest.current = { project, side, area, first, wall };
  useLive(f => { frame.current = f; });
  useEffect(() => {
    const seeing = createSeeing();
    const draw = () => {
      const e = canvas.current, c = e?.getContext('2d'), { project, side, area, first, wall } = latest.current, now = side.now();
      if (!e || !c || !now || !e.clientWidth) return;
      const W = e.clientWidth, H = e.clientHeight, dpr = devicePixelRatio; if (e.width !== Math.round(W * dpr) || e.height !== Math.round(H * dpr)) { e.width = Math.round(W * dpr); e.height = Math.round(H * dpr); }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const css = getComputedStyle(e), col = (n: string) => css.getPropertyValue(n).trim(), size = sizeOf(project, area), map = areaMap(area, size), h = 1000, w = h * size.width / size.height;
      const surface = area.from ? now.surfaces.find(s => s.surface === area.from) : now.surfaces[0], sw = surface?.width || (area.place.by === 'numbers' ? area.place.width : 4), sh = surface?.height || (area.place.by === 'numbers' ? area.place.height : 3);
      const quad = map ? ([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as [number, number][]).map(p => map.back(p)).filter(p => p.every(v => Math.abs(v) < 100)) : [];
      const xs = [-sw / 2, sw / 2, ...quad.map(p => p[0])], ys = [-sh / 2, sh / 2, ...quad.map(p => p[1])], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const s = Math.min((W - 24) / (x1 - x0), (H - 24) / (y1 - y0)), ox = W / 2 - (x0 + x1) / 2 * s, oy = H / 2 + (y0 + y1) / 2 * s;
      view.current = { s, x: ox, y: oy };
      const px = (x: number, y: number): [number, number] => [ox + x * s, oy - y * s];
      const path = (l: readonly [number, number][], closed = true) => { c.beginPath(); l.forEach((p, i) => { const [a, b] = px(...p); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); if (closed) c.closePath(); };
      const word = (text: string, [x, y]: [number, number], dx = 4, dy = 9) => c.fillText(text, x + dx, y + dy);
      c.lineWidth = 1; c.font = '11px "IBM Plex Sans", system-ui, sans-serif'; c.textBaseline = 'middle';
      c.strokeStyle = col('--line-2'); path([[-sw / 2, -sh / 2], [sw / 2, -sh / 2], [sw / 2, sh / 2], [-sw / 2, sh / 2]]); c.stroke();
      c.fillStyle = col('--text-2'); c.textAlign = 'left'; word(surface ? surfaceName(surface.surface) : `${area.from ? surfaceName(area.from) : 'the surface'}: not heard`, px(-sw / 2, sh / 2));
      // The sensor's own place, the middle of its surface.
      const [mx, my] = px(0, 0); c.beginPath(); c.moveTo(mx - 6, my); c.lineTo(mx + 6, my); c.moveTo(mx, my - 6); c.lineTo(mx, my + 6); c.stroke();
      zones.current = [];
      const filled = new Set<ZoneNode>();
      if (map && quad.length === 4) {
        c.strokeStyle = col('--text-2'); path(quad); c.stroke(); word('picture', px(...quad[0]!), 4, -9);
        c.setLineDash([4, 4]); for (const v of seams(project, area.screens)) { const u = (v - 0.5) * w; path([map.back([u, -h / 2]), map.back([u, h / 2])], false); c.stroke(); }
        for (const f of folds(project, area.screens)) { const y = (f - 0.5) * h; path([map.back([-w / 2, y]), map.back([w / 2, y])], false); c.stroke(); }
        c.setLineDash([]);
        // Which half is which, at the left of the fold.
        if (area.from === BOTH_SENDS) for (const f of folds(project, area.screens)) { const at = px(...map.back([-w / 2, (f - 0.5) * h])); word('wall', at, 4, -9); word('floor', at, 4, 9); }
        for (const node of zoneNodes(project, area.name, first && area.kind === 'people', wall)) {
          // Of a block: the run that plays it now. Without one, only what is written on the node is known.
          const f = frame.current, run = node.path === 'root' ? 0 : runOf(f?.visit, trailTo(project, node.path) ?? ['']);
          const live = (pin: string, plain: Value | null) => plain ?? inputNow(project, f, node.path, run, node.node, { name: pin, kind: pin === node.pin ? 'point' : 'number', ...(!node.trigger && { many: true as const }) });
          const inside = !!node.trigger && outputNow(f, run, node.node, 'Inside') === true;
          if (inside) filled.add(node);
          zonesOf(node, live(node.pin, node.at), live('Width', node.width), live('Height', node.height)).forEach((z, i) => {
            zones.current.push({ node, i, z });
            const ring: [number, number][] = node.circle ? Array.from({ length: 40 }, (_, k) => [z.at.x + Math.cos(k / 20 * Math.PI) * z.w / 2, z.at.y + Math.sin(k / 20 * Math.PI) * z.w / 2])
              : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [z.at.x + a! * z.w / 2, z.at.y + b! * z.h / 2]);
            c.strokeStyle = col(node.from ? '--line-2' : '--text-1'); c.setLineDash(node.from ? [2, 3] : []); path(ring.map(p => map.back(p))); c.stroke(); c.setLineDash([]);
            if (inside) { c.fillStyle = col('--text-1'); c.globalAlpha = 0.22; c.fill(); c.globalAlpha = 1; }
            // A TriggerZone has its name under its upper edge: in the middle stands whoever is inside, with their ring.
            c.fillStyle = col('--text-2'); c.textAlign = 'center'; word(node.name, px(...map.back([z.at.x, z.at.y - (node.trigger ? z.h / 2 : 0)])), 0, node.trigger ? 10 : 0);
          });
        }
      }
      c.fillStyle = col('--text-2'); for (const d of surface?.dots ?? []) { const [a, b] = px(d.x, d.y); c.beginPath(); c.arc(a, b, 2, 0, 7); c.fill(); }
      const hands = area.kind === 'touch' ? now.hands.filter(h => h.surface === surface?.surface) : [];
      // A hand on the picture presses: filled, with the word. One beside it is a ring only, and presses nothing. A dot without a ring is not yet a hand.
      let pressed = 0;
      for (const h of hands) {
        const on = !!map && map.metres(h.x, h.y) <= HAND_IN_M, [a, b] = px(h.x, h.y); pressed += on ? 1 : 0;
        c.strokeStyle = c.fillStyle = col('--text-1'); c.lineWidth = 1.5; c.beginPath(); c.arc(a, b, 7, 0, 7); if (on) c.fill(); c.stroke();
        c.fillStyle = col('--text-2'); c.textAlign = 'center'; word(on ? 'pressed' : 'beside the picture', [a, b], 0, 22);
      }
      // On a wall the same numbers are what *People* tells of: nothing is joined there.
      const walled = area.kind === 'touch';
      const facts = seeing.step(performance.now(), { snap: now.snap, areas: [{ name: area.name, from: walled ? surface?.surface ?? '' : area.from, join: walled ? 0 : area.join, smooth: area.smooth, ahead: area.ahead, edgeIn: walled ? HAND_IN_M : area.edgeIn, edgeOut: walled ? HAND_OUT_M : area.edgeOut, map }] });
      const people = facts[area.name]?.people ?? [];
      for (const p of people) {
        const [a, b] = px(p.x, -p.y); c.strokeStyle = c.fillStyle = col('--text-1'); c.lineWidth = 1.5; c.beginPath(); c.arc(a, b, 11, 0, 7); c.stroke();
        c.textAlign = 'center'; c.fillText(String(p.id), a, b);
        if (map && p.at) { const d = p.direction * Math.PI / 180, [u, v] = px(...map.back([p.at.x + Math.sin(d) * 60, p.at.y - Math.cos(d) * 60])), l = Math.hypot(u - a, v - b) || 1; c.beginPath(); c.moveTo(a + (u - a) / l * 11, b + (v - b) / l * 11); c.lineTo(a + (u - a) / l * 20, b + (v - b) / l * 20); c.stroke(); }
      }
      // For whoever looks from outside, the tests: how many stand, and where a metre is.
      e.dataset.zones = JSON.stringify(zones.current.map(d => [d.node.name, Math.round(d.z.at.x), Math.round(d.z.at.y), Math.round(d.z.w), Math.round(d.z.h), filled.has(d.node) ? 1 : 0]));
      e.dataset.people = String(people.length); e.dataset.hands = `${hands.length} ${pressed}`; e.dataset.view = `${s} ${ox} ${oy}`;
    };
    const t = setInterval(draw, VIEW_MS); draw();
    return () => clearInterval(t);
  }, []);
  /** A place of the pointer in the picture, and how much of it 8 pixels are. */
  const at = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect(), { s, x, y } = view.current, floor: [number, number] = [(e.clientX - r.left - x) / s, (y - (e.clientY - r.top)) / s], map = areaMap(area, sizeOf(project, area));
    if (!map) return null;
    const [u, v] = map.to(...floor), [u2, v2] = map.to(floor[0] + 8 / s, floor[1]);
    return { p: { x: u, y: v }, near: Math.hypot(u2 - u, v2 - v) };
  };
  const under = (e: { clientX: number; clientY: number }): (Drawn & { grab: Grab }) | null => {
    const where = at(e);
    if (where) for (let k = zones.current.length - 1; k >= 0; k--) { const d = zones.current[k]!, grab = grabs(d.z, d.node.circle, where.p, where.near); if (grab) return { ...d, grab }; }
    return null;
  };
  const down = (e: React.PointerEvent) => {
    const hit = under(e);
    if (e.button || !hit || hit.node.from || api.readOnly) return;
    const from = at(e)!.p, step = newGesture('zone');
    let held = false;
    gesture(e, {
      move: ev => {
        const to = at(ev)?.p; if (!to) return;
        if (!held) { held = true; api.hold(); }
        api.send(Object.entries(written(hit.node, hit.i, pulled(hit.z, hit.node.circle, hit.grab, from, to))).map(([name, value]) => ({ do: 'setInput' as const, graph: hit.node.path, id: hit.node.node, name, input: { value } })), step);
      },
      up: () => { if (held) api.release(true); }, cancel: () => { if (held) api.release(false); },
    });
  };
  const over = (e: React.PointerEvent) => {
    const hit = under(e);
    setTip(!hit ? '' : hit.node.from ? `${hit.node.name}: ${hit.node.from} gives this zone, so it is not pulled here` : `${hit.node.name}: pull it, or its edge`);
    if (canvas.current) canvas.current.style.cursor = !hit || hit.node.from ? 'default' : hit.grab === 'move' ? 'move' : 'nwse-resize';
  };
  return <canvas ref={canvas} className="sx-view" aria-label="From above" title={tip} onPointerDown={down} onPointerMove={over} />;
}

/** At most so many lines are drawn: the list of the door has no more either. */
const LINES = 200;
function Messages({ now, open, onOpen, side }: { now: SensorNow; open: boolean; onOpen: (on: boolean) => void; side: SensorSide }) {
  const [filter, setFilter] = useState(''), [paused, setPaused] = useState<SensorNow['messages']>(null), list = (paused ?? now.messages ?? []).filter(m => m.address.toLowerCase().includes(filter.toLowerCase())).slice(0, LINES);
  return <section className="sx-messages"><button type="button" className="sx-fold" aria-expanded={open} onClick={() => onOpen(!open)}><i aria-hidden>{open ? '▾' : '▸'}</i>Messages</button>
    {open && <><div className="row"><input type="search" aria-label="Filter the addresses" placeholder="filter" value={filter} spellCheck={false} onChange={e => setFilter(e.currentTarget.value)} /><Bt on={!!paused} onClick={() => setPaused(paused ? null : now.messages ?? [])}>Pause</Bt><Bt title="Empty the list" onClick={() => { setPaused(null); side.watch(true, false); side.watch(true, true); }}>Clear</Bt></div>
      {list.length ? <table><tbody>{list.map(m => <tr key={m.address}><td>{m.address}</td><td>{m.value}</td><td className="mute">{m.perSecond ? `${m.perSecond}/s` : ''}</td></tr>)}</tbody></table> : <p className="mute">Nothing has arrived.</p>}</>}</section>;
}

// ── walk the marks ──
/** How often it is looked at who stands there. */
const WALK_MS = 100;
/** So much later than the marks were kept, the screens may have been moved. Of this PC, as the marks are of its projectors. */
const keptShape = (project: Project, id: Id) => `ix marks ${project.name} ${id}`;
const screenOutputs = (project: Project, a: RoomArea) => a.screens.flatMap(s => project.room.outputs[s] ?? []);
function useMarks(project: Project, side: SensorSide, id: Id | null, area: RoomArea | undefined) {
  const api = useApi(), [walk, setWalk] = useState<Walking | null>(null), latest = useRef({ side, area, project });
  latest.current = { side, area, project };
  const on = !!walk && !!area && !side.showing && area.kind === 'people';
  // Another area has other screens: it is walked from the start.
  useEffect(() => setWalk(null), [id]);
  useEffect(() => { if (walk && !on) setWalk(null); }, [walk, on]);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      const { side, area, project } = latest.current, now = side.now(); if (!now || !area) return;
      const s = area.from ? now.surfaces.find(x => x.surface === area.from) : now.surfaces[0];
      setWalk(w => w && walkOn(w, performance.now(), groups(s?.dots ?? [], area.join ?? AREA_START.join), floor => areaMap({ ...area, place: { by: 'marks', floor, picture: MARKS } }, sizeOf(project, area))?.back([0, 0]) ?? null));
    }, WALK_MS);
    return () => clearInterval(t);
  }, [on]);
  // The picture on the floor: it says what the page says, and goes when the walk ends, however it ends.
  const n = walk?.taken.length ?? 0, screens = area?.screens.join(' ') ?? '';
  useEffect(() => {
    if (!on) return;
    const mark = walked(walk) ? null : { at: n < 4 ? MARKS[n]! : [0.5, 0.5] as [number, number], number: n < 4 ? n + 1 : 0 };
    side.floor(area.screens, { kind: 'marks', mark, done: MARKS.slice(0, n), say: walk.say }, 1, sizeOf(project, area));
  }, [on, n, walk?.say, screens]);
  useEffect(() => { if (on) return () => side.floor(area.screens, null, 0, sizeOf(project, area)); }, [on, screens]);
  const moved = !!id && area?.place.by === 'marks' && (() => { try { const was = localStorage.getItem(keptShape(project, id)); return was !== null && was !== shapeOf(screenOutputs(project, area)); } catch { return false; } })();
  return {
    walk: on ? walk : null, moved,
    start: () => { if (side.showing) api.say('A show plays: stop it first'); else if (!area?.screens.length) api.say('The area has no screen'); else setWalk(newWalking()); },
    stop: () => setWalk(null), back: () => setWalk(w => w && goBack(w)),
    keep: () => {
      if (!walk || !id || !area || walk.off === null) return;
      if (!api.send([{ do: 'setArea', id, area: { ...area, place: { by: 'marks', floor: walk.taken as [[number, number], [number, number], [number, number], [number, number]], picture: MARKS } } }])) return;
      try { localStorage.setItem(keptShape(project, id), shapeOf(screenOutputs(project, area))); } catch { /* Then nobody is warned later. */ }
      setWalk(null);
    },
  };
}

export function SensorPage({ project, side, onBack }: { project: Project; side: SensorSide; onBack: () => void }) {
  const [open, setOpen] = useState(false), [pick, setPick] = useState(0), [grid, setGrid] = useState(false), now = useSensor(side, open), box = useRef<HTMLDivElement>(null), api = useApi();
  useEffect(() => box.current?.focus(), []);
  const list = now ? listed(project, now) : [], at = Math.max(0, Math.min(pick, list.length - 1)), area = list[at]?.a;
  const marks = useMarks(project, side, list[at]?.id ?? null, area);
  // The grid follows the area while it is on, and goes with the page, with a click elsewhere and when a show plays. The marks are dark: they take its place.
  const on = grid && !!area && !side.showing && !marks.walk, key = on ? JSON.stringify([area.screens, area.place, sizeOf(project, area)]) : '';
  useEffect(() => {
    if (!on) return;
    const size = sizeOf(project, area), map = areaMap(area, size); if (!map) return;
    side.floor(area.screens, { kind: 'grid', ...gridLines(map, size) }, 0.35, size);
    return () => side.floor(area.screens, null, 0, size);
  }, [key]);
  const thrown = grid || !!marks.walk;
  useEffect(() => { if (!thrown) return; const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setGrid(false); marks.stop(); } }; document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true); }, [thrown]);
  return <div ref={box} className="sensor-page" tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onBack(); } }}>
    <header><Bt title="Back to the outputs (Esc)" onClick={onBack}>‹ Outputs</Bt><b>Sensor</b></header>
    {!now || !area ? <p className="mute">One moment…</p> : <div className="sx-cols"><div className="sx-col"><Connect now={now} side={side} /><Surfaces now={now} project={project} /><Areas project={project} side={side} now={now} list={list} at={at} onPick={setPick} />{side.takes && <Takes side={side.takes} />}</div>
      <div className="sx-col sx-wide"><LiveView key={area.name} project={project} side={side} area={area} first={at === 0} wall={at === list.findIndex(x => x.a.kind === 'touch')} />
        <div className="buttons"><Bt on={on} off={!!marks.walk} title="Lines on every metre of the floor, on the screens of the area" onClick={() => { if (side.showing) api.say('A show plays: stop it first'); else if (!area.screens.length) api.say('The area has no screen'); else setGrid(!grid); }}>Grid</Bt>
          <Bt off={api.readOnly} title="A TriggerZone on this area, in the middle of its picture" onClick={() => api.send([newZone(project, area.name, area.kind === 'people' && at === 0, api.pins)])}>+ Zone</Bt>
          {area.kind === 'people' && area.from !== BOTH_SENDS && list[at]!.id !== null && (marks.walk ? <>
            {walked(marks.walk) ? <>{marks.walk.bad === null && <Bt title="Write these four places into the area" onClick={marks.keep}>Keep</Bt>}<Bt onClick={() => { marks.stop(); marks.start(); }}>Again</Bt></> : null}
            <Bt off={!marks.walk.taken.length} onClick={marks.back}>Back</Bt><Bt onClick={marks.stop}>Stop</Bt></>
            : <Bt title="One person stands on four marks on the floor, and the picture is laid to them" onClick={marks.start}>Walk the marks</Bt>)}</div>
        {marks.walk && <p data-marks role="status"><b>{marks.walk.say}</b> <span className="mute">{marks.walk.taken.length} of 4</span></p>}
        {!marks.walk && marks.moved && <p className="problem warning" role="status">The picture was moved after the marks. Walk them again.</p>}
        {area.from === BOTH_SENDS ? <p className="mute">Floor and wall in one picture are laid by their numbers: nobody can stand on a mark on the wall.</p> : area.kind === 'touch' && <p className="mute">A wall is laid by its numbers for now.</p>}
        <Messages now={now} open={open} onOpen={setOpen} side={side} /></div></div>}
  </div>;
}
