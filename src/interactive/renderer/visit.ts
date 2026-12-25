// The visit that runs beside the document: one image after the other, with the hands and the clock of the simulated table. Outside React, so it goes on whatever is drawn.
// The main process gets the room of each image here for the real outputs. The table in the room is another page beside the one in the app: both get every image, and its touches are played here.
import type { LogLine, PlayOut, PlaySave, Problem, Project, RoomFrame } from '@artlux/ix-contracts';
import { changeProject, playFrame, restorePlay, savePlay, startPlay, TEST_TABLE } from '@artlux/ix-play';
import type { Play } from '@artlux/ix-play';
import type { Live } from '@artlux/ix-canvas';
import { createFeed, createSim } from '@artlux/ix-puck';
import type { Feed, Sim, SimSave, Untimed } from '@artlux/ix-puck';
import { createTableLink } from '@artlux/ix-scene/table-link';
import type { LayerIn, LinkFiles, TableLink } from '@artlux/ix-scene/table-link';
import { forget, reload } from './glass.tsx';

export interface Running {
  readonly play: Play;
  readonly out: PlayOut;
  /** Of the last image. The same list as long as nothing changes. */
  readonly problems: readonly Problem[];
  readonly sim: Sim;
  readonly feed: Feed;
  /** To the page that draws the table. It gets each image, seen here or not. */
  readonly link: TableLink;
  /** What the table has to say to the author: a scene that fails, or that is not ready. The same object until it changes. */
  readonly says: { bad: boolean; text: string } | null;
  hand(h: Untimed): void;
  change(project: Project): void;
  /** Files of the project, on the disk. */
  changed(files: string[]): void;
  save(): string;
  subscribe(f: () => void): () => void;
  stop(): void;
}
/** Who plays the outputs. `frame`: each image, seen here or not. */
/** The window of the table in the room (main/table.ts). */
export interface Door { on(f: (what: 'wants' | 'lost' | 'gone') => void): void; ready(): void; port(p: MessagePort): void; dead(): void }
export interface Sink { door: Door; room(r: Project['room']): void; frame(f: RoomFrame): void }
/** What this PC knows of the table of this project; and the printed pucks used last, for a project that is new here. */
export interface Known { table: unknown; printed: readonly [number, number] | null }

/** The table in the app, while the one in the room is open: 30 images a second, so that the room keeps its 60. */
const BESIDE_MS = 30;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const tableOf = (p: Project) => { const t = Object.values(p.room.outputs).find(o => o.kind === 'table'); return { w: t?.widthMm ?? 1660, h: t?.heightMm ?? 930 }; };
/** A new visit begins with an empty table; the pucks lie down where they were last. */
const lifted = (v: unknown): unknown => (isObj(v) && isObj(v.pucks) ? { ...v, pucks: Object.fromEntries(Object.entries(v.pucks).map(([k, p]) => [k, isObj(p) ? { ...p, on: false } : p])) } : null);
/** The visits kept by the first versions had pucks that could not turn. */
const older = (v: unknown): unknown => (isObj(v) ? { pucks: Object.fromEntries(Object.entries(v).map(([k, p]) => [k, isObj(p) ? { angle: 0, ...p } : p])), printed: [1, 2], noise: false, sides: ['bottom', 'top', 'left', 'right'] } : null);

export function run(project: Project, live: Live, saved: string | null, known: Known, sink: Sink, files: LinkFiles): { running: Running; /** Why the visit of the save does not go on. */ lost: string | null } {
  let play: Play | null = null, table: unknown = null, ending: LayerIn[] = [], lost: string | null = null;
  if (saved !== null) try {
    const s = JSON.parse(saved) as { play: PlaySave; sim?: SimSave; pucks?: unknown; ending?: LayerIn[] }, r = restorePlay(project, s.play, { table: TEST_TABLE });
    if (r.ok) { play = r.play; table = s.sim ?? older(s.pucks); ending = Array.isArray(s.ending) ? s.ending : []; } else lost = r.reason;
  } catch (e) { lost = e instanceof Error ? e.message : String(e); }
  const feed = createFeed(), sim = createSim({ feed, table: tableOf(project), t: play?.t ?? 0, saved: play ? table : lifted(known.table) });
  if (!play && !isObj(known.table) && known.printed) for (const p of [1, 2] as const) sim.setPrinted(p, known.printed[p - 1]!);
  return { running: go(play, project, live, sink, feed, sim, files, ending), lost };
}

function go(restored: Play | null, project: Project, live: Live, sink: Sink, feed: Feed, sim: Sim, files: LinkFiles, ending: LayerIn[]): Running {
  let { play, out } = restored ? playFrame(restored, { t: restored.t, hands: [], touch: [] }) : startPlay(project, 0, { table: sim.settings }), problems: readonly Problem[] = [], said = '[]', next = 0, broken = '', room: Project['room'] | null = null;
  feed.push(out);
  /** Of the 3D scenes. */
  let scenes: readonly Problem[] = [], inRoom: readonly Problem[] = [], says: Running['says'] = null, stopped = 0, waits: string[] = [];
  /** The page in the room, while there is one. */
  let real: TableLink | null = null;
  /** Both pages get every finger, and each one says what was pressed: only one is believed. That is the one in the room as soon as it stands; but not in the middle of a touch, or its end would find no beginning. When the one in the app draws nothing it hears nothing either: then the one in the room is better at once. */
  let leads = false;
  const sees = () => { if (!real?.ready) leads = false; else if (!leads) leads = link.paused || !play.table.touches.some(p => p.role === 'finger'); link.pace(real?.ready ? BESIDE_MS : 0); };
  sink.door.on(what => {
    if (what !== 'wants') { if (what === 'lost') real?.lost(); else { real?.stop(); real = null; inRoom = []; said = ''; } /* Its fingers and pucks are not there any more: nobody would lift them. */ sim.report({ t: performance.now(), points: [] }); return; }
    if (!real) {
      // Not strict: wrong names in a scene are for the author, and never for visitors.
      const it = real = createTableLink({ files, hands: l => { if (leads) for (const h of l) sim.hand(h); }, touch: r => sim.report(r), problems: p => { if (real === it) { inRoom = p; said = ''; } }, dead: () => sink.door.dead() });
      it.start({ points: 'glass', strict: false, ending: link.ending }); glass(out);
    }
    const c = new MessageChannel();
    real.connect(c.port1); sink.door.port(c.port2);
  });
  // What a page says is played in the next image, like a hand here.
  const link = createTableLink({ files, hands: l => { if (!real?.ready || !leads) for (const h of l) sim.hand(h); }, problems: p => { scenes = p; said = ''; }, drawn: d => { waits = d.waiting; }, dead: () => { stopped = performance.now(); void reload(link); } });
  const look = () => {
    const bad = scenes.filter(p => p.level === 'error'), next: Running['says'] = bad.length ? { bad: true, text: `${bad[0]!.text}${bad.length > 1 ? ` And ${bad.length - 1} more.` : ''}` } : link.ready ? null : stopped ? { bad: true, text: 'The page of the table stopped, perhaps in a loop that never ends. It is started again.' } : waits.length ? { bad: false, text: 'The 3D scene is being prepared…' } : null;
    if (link.ready) stopped = 0;
    if (next?.text !== says?.text || next?.bad !== says?.bad) says = next;
  };
  const glass = (o: PlayOut) => { const { w, h } = tableOf(play.project); for (const l of [real, link]) if (l) { l.project(play.project, { width: w, height: h }, sim.sides); l.image(o); } };
  link.start({ points: 'app', strict: true, ending });
  glass(out);
  sink.door.ready();
  const watchers = new Set<() => void>();
  /** `drawn`: somebody may see it. Minimised, only the piece goes on: the room and the table still need every image. */
  const image = (drawn: boolean) => {
    try {
      sees();
      const log: LogLine[] = [], fired: { run: number; node: string; pin: string }[] = [];
      // A replay may give several at once: all are played, and the last one is what everybody sees.
      for (const f of sim.frames()) {
        ({ play, out } = playFrame({ ...play, settings: sim.settings }, f));
        feed.push(out); glass(out); log.push(...out.log);
        for (const x of f.hands) if (x.kind === 'press') fired.push({ run: x.run, node: x.node, pin: x.pin });
      }
      if (play.project.room !== room) { room = play.project.room; sink.room(room); }
      sink.frame(out.room);
      if (drawn) live.push({ visit: play.visit, values: out.values, log, room: out.room, fired });
      const text = JSON.stringify(out.problems);
      if (text !== said) { said = text; const more = [...scenes, ...inRoom.filter(p => !scenes.some(q => q.text === p.text))]; problems = more.length ? [...out.problems, ...more] : out.problems; }
      look();
      if (drawn) for (const f of watchers) f();
    } catch (e) { if (String(e) !== broken) { broken = String(e); console.error('[visit]', e); } }
  };
  // Chromium gives a minimised or covered window one image a second. So when none has come for a while, a timer takes over, at the same speed.
  let shown = performance.now();
  const draw = () => { next = requestAnimationFrame(draw); shown = performance.now(); image(true); };
  const timer = setInterval(() => { if (performance.now() - shown > 100 || document.hidden) image(false); }, 16);
  next = requestAnimationFrame(draw);
  return {
    get play() { return play; }, get out() { return out; }, get problems() { return problems; }, get says() { return says; }, sim, feed, link,
    hand: h => sim.hand(h),
    change(p) { play = changeProject(play, p); sim.setTable(tableOf(p)); },
    changed(files) { link.changed(files); real?.changed(files); },
    save: () => JSON.stringify({ play: savePlay(play), sim: sim.save(), ending: link.ending }),
    subscribe(f) { watchers.add(f); return () => { watchers.delete(f); }; },
    stop() { cancelAnimationFrame(next); clearInterval(timer); link.stop(); forget(link); real?.stop(); real = null; watchers.clear(); live.push(null); feed.push(null); },
  };
}
