// The visit that runs beside the document: one image after the other, with the hands and the clock of the simulated table. Outside React, so it goes on whatever is drawn.
// The main process gets the room of each image here for the real outputs. The table in the room is another page beside the one in the app: both get every image, and its touches are played here.
import { dateText, foldersOf, pucksOf } from '@artlux/ix-contracts';
import type { Films, LogLine, PlayIn, PlayOut, PlaySave, Problem, Project, RoomFrame, ShowFacts, ShowWish } from '@artlux/ix-contracts';
import { changeProject, playFrame, restorePlay, savePlay, startPlay, testTable } from '@artlux/ix-play';
import type { Play } from '@artlux/ix-play';
import { cardsOf } from '@artlux/ix-canvas/times';
import type { Live } from '@artlux/ix-canvas';
import { createProbe } from '@artlux/ix-graph';
import type { Collector } from '@artlux/ix-graph';
import { renameValue, sameFile } from '@artlux/ix-content/uses';
import { createFeed, createSim } from '@artlux/ix-puck';
import type { Feed, Sim, SimSave, Untimed } from '@artlux/ix-puck';
import { createTableLink } from '@artlux/ix-scene/table-link';
import type { LayerIn, LinkFiles, SceneMeasure, TableLink } from '@artlux/ix-scene/table-link';
import type { Who } from '../preload/bridge.ts';
import { createAv, liveLook } from './av.ts';
import type { Known as FilesKnown } from './known.ts';
import { createSends } from './feeds.ts';
import { forget, reload } from './glass.tsx';
import { createPressed, onFingers } from './pressed.ts';
import { createTalking } from './talk.ts';
import { hearKeys } from './keys.ts';
import { createListening } from './hears.ts';
import type { Listening } from './hears.ts';
import type { Talk } from './talk.ts';
import { createStudioSide } from './studio.ts';
import type { StudioSide } from './studio.ts';

/** Asked for once: a card does not change while the app runs. */
let memory: number | undefined; void window.ix.card().then(n => { memory = n; }, () => {});

export interface Running {
  readonly play: Play;
  readonly out: PlayOut;
  /** Of the last image. The same list as long as nothing changes. */
  readonly problems: readonly Problem[];
  readonly sim: Sim;
  readonly feed: Feed;
  /** To the page that draws the table. It gets each image, seen here or not. */
  readonly link: TableLink;
  /** The pictures of the nodes that draw. */
  readonly studio: StudioSide;
  /** What the table has to say to the author: a scene that fails, or that is not ready. The same object until it changes. */
  readonly says: { bad: boolean; text: string } | null;
  /** What lies on the graphics card for the table. 0: not known yet. */
  readonly bytes: number;
  /** 3D pictures that the page of the table draws smaller now, or why not: by `<run>/<node>`, first of the one in the room. */
  readonly sizes: Readonly<Record<string, number | string>>;
  hand(h: Untimed): void;
  change(project: Project): void;
  /** A file has another name now. What the visit remembers of it goes on under the new one: a channel may hold it, and a film that fades out. */
  rename(project: Project, from: string, to: string): void;
  /** What was read of the files: how long the films are, and the sheets. */
  known(k: FilesKnown): void;
  /** Files of the project, on the disk. */
  changed(files: string[]): void;
  save(): string;
  /** Of a show, while its first image is held: what of it cannot be seen yet. `table`: a page in the room shows all of it. */
  waits(): { waits: string[]; table: boolean };
  /** Its time begins now. */
  release(): void;
  subscribe(f: () => void): () => void;
  stop(): void;
}
/** Who plays the outputs. `frame`: each image, seen here or not. */
/** The window of the table in the room (main/table.ts). `on` gives back how to stop hearing it. */
export interface Door { on(f: (what: 'wants' | 'lost' | 'gone') => void): () => void; ready(): void; port(p: MessagePort): void; dead(): void }
export interface Sink { door: Door; /** Whose page draws the pictures. */ who: Who; /** Whose files it plays. */ session: number; room(r: Project['room']): void; frame(f: RoomFrame): void }
/** A project of a show (stage.ts). `held`: it stands at its first image and shows it, but no time passes and nobody is heard. */
export interface Onstage { held: boolean; known: FilesKnown; /** Its images go to the room. */ air(): boolean; facts(there: boolean): ShowFacts | undefined; wish(w: ShowWish): void; /** After each image that was played. `screens`, `keys`: the fingers on the screens and the keys in it. */ played(play: Play, out: PlayOut, screens?: PlayIn['screens'], keys?: PlayIn['keys']): void }
interface Long { now: Films | undefined; /** Not in the save: they are read again. */ tables: FilesKnown['tables'] | undefined; folders: FilesKnown['folders'] | undefined }
/** What this PC knows of the table of this project; and the printed pucks used last, for a project that is new here. */
export interface Known { table: unknown; printed: readonly [number, number] | null }

/** The table in the app, while the one in the room is open: 30 images a second, so that the room keeps its 60. */
const BESIDE_MS = 30;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const tableOf = (p: Project) => { const t = Object.values(p.room.outputs).find(o => o.kind === 'table'); return { w: t?.widthMm ?? 1660, h: t?.heightMm ?? 930 }; };
/** A new visit begins with an empty table; the pucks lie down where they were last. */
const down = (l: object) => Object.fromEntries(Object.entries(l).map(([k, p]) => [k, isObj(p) ? { ...p, on: false } : p]));
const lifted = (v: unknown): unknown => (isObj(v) && isObj(v.pucks) ? { ...v, pucks: down(v.pucks), ...(isObj(v.objects) && { objects: down(v.objects) }) } : null);
/** The visits kept by the first versions had pucks that could not turn. */
const older = (v: unknown): unknown => (isObj(v) ? { pucks: Object.fromEntries(Object.entries(v).map(([k, p]) => [k, isObj(p) ? { angle: 0, ...p } : p])), printed: [1, 2], noise: false, sides: ['bottom', 'top', 'left', 'right'] } : null);

export function run(project: Project, live: Live, saved: string | null, known: Known, sink: Sink, files: LinkFiles, stage?: Onstage): { running: Running; /** Why the visit of the save does not go on. */ lost: string | null } {
  let play: Play | null = null, table: unknown = null, ending: LayerIn[] = [], lost: string | null = null;
  /** Those of the kept visit, until the disk is read again. */
  const long: Long = { now: stage?.known.films, tables: stage?.known.tables, folders: stage?.known.folders }, time = createTime(stage?.held === true);
  if (saved !== null) try {
    const s = JSON.parse(saved) as { play: PlaySave; sim?: SimSave; pucks?: unknown; ending?: LayerIn[]; films?: Films }, r = restorePlay(project, s.play, { table: testTable(project) });
    if (r.ok) { play = r.play; table = s.sim ?? older(s.pucks); ending = Array.isArray(s.ending) ? s.ending : []; if (isObj(s.films)) long.now = s.films; } else lost = r.reason;
  } catch (e) { lost = e instanceof Error ? e.message : String(e); }
  let is = project.room.devices; const talk = createTalking(sink.session, sink.who !== 'help', () => is);
  /** The sensor of the room. A help patch never hears it: it has only its walls, for the mouse. */
  const help = sink.who === 'help', ears = createListening(sink.session, project, w => sim.onHands(w), help);
  /** The keys of this PC, for KeyIn. A help patch hears them only while *Try keys* over it is on. */
  const keyboard = hearKeys(project, help ? 'help' : 'piece', () => !time.held && (!stage || stage.air()));
  const sends = createSends(project), feed = createFeed(), sim = createSim({ keys: keyboard.facts, walls: ears.walls, ...(!help && { sensor: () => ears.see(), sensorThere: ears.there, room: ears.room }), feeds: () => sends.list, talk: () => talk.facts(), feed, clock: time.now, table: tableOf(project), t: play?.t ?? 0, saved: play ? table : lifted(known.table), pucks: pucksOf(project), objects: project.room.objects, wall, films: () => long.now });
  if (!play && !isObj(known.table) && known.printed) for (const p of [1, 2] as const) sim.setPrinted(p, known.printed[p - 1]!); /* Only these two are known of the last table. */
  return { running: go(play, project, live, sink, feed, sim, files, ending, long, time, { ...talk, room(r) { is = r.devices; } }, sends, ears, keyboard, stage), lost };
}

/** The clock of the visit. Held, it stands still, and afterwards it goes on from there. */
function createTime(held: boolean) {
  let still: number | null = held ? performance.now() : null, behind = 0;
  return { now: () => still ?? performance.now() - behind, /** The table says its times by the clock of the window. */ of: (t: number) => still ?? t - behind, get held() { return still !== null; }, go() { if (still !== null) { behind = performance.now() - still; still = null; } } };
}
/** By the local clock, so summer time is right. */
const wall = () => { const d = new Date(); return { ms: ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds(), day: d.getDay() || 7, date: dateText(d.getFullYear(), d.getMonth() + 1, d.getDate()) }; };

function go(restored: Play | null, project: Project, live: Live, sink: Sink, feed: Feed, sim: Sim, files: LinkFiles, ending: LayerIn[], long: Long, time: ReturnType<typeof createTime>, talk: Talk & { room(r: Project['room']): void }, sends: ReturnType<typeof createSends>, ears: Listening | null, keyboard: ReturnType<typeof hearKeys>, stage?: Onstage): Running {
  /** A project that is edited belongs to no show. */
  function showNow(): { show?: ShowFacts } { const show = stage?.facts(!time.held); return show ? { show } : {}; }
  /** Sound, cameras and microphones. */
  const av = createAv(sink.who, sink.session), given = () => ({ av: av.facts, ...(long.tables && { tables: long.tables }), ...(long.folders && { folders: long.folders }) });
  av.project(project);
  const told = talk.facts();
  sends.look();
  /** One that stands there at the start did not come just now. */
  const onTable = () => { const l = sim.standing; return l.length ? { objects: l } : {}; };
  let { play, out } = restored ? playFrame(restored, { t: restored.t, hands: [], touch: [], feeds: sends.list, ...onTable(), clock: wall(), ...(long.now && { films: long.now }), ...showNow(), ...given(), ...(told && { talk: told }) }) : startPlay(project, 0, { feeds: sends.list, ...onTable(), ...given(), ...(told && { talk: told }), chance: crypto.getRandomValues(new Uint32Array(1))[0]!, table: sim.settings, clock: wall(), ...(long.now && { films: long.now }), ...showNow() }), problems: readonly Problem[] = [], said = '[]', next = 0, broken = '', room: Project['room'] | null = null;
  feed.push(out); talk.said(out.said);
  /** Of the 3D scenes. */
  let scenes: readonly Problem[] = [], pictures: readonly Problem[] = [], inRoom: readonly Problem[] = [], says: Running['says'] = null, stopped = 0, waits: string[] = [], bytes = 0, sizes: Running['sizes'] = {}, sizesInRoom: Running['sizes'] = {};
  const studio = createStudioSide(sink.who, { files, table: () => link.ready || !!real?.ready, hands: l => { if (!time.held) for (const h of l) sim.hand(h); }, problems: p => { pictures = p; said = ''; } });
  const pressed = createPressed(studio), deaf = onFingers(sink.session, f => { if (!time.held) sim.onScreens(f); });
  /** The page in the room, while there is one. */
  let real: TableLink | null = null;
  /** Both pages get every finger, and each one says what was pressed: only one is believed. That is the one in the room as soon as it stands; but not in the middle of a touch, or its end would find no beginning. When the one in the app draws nothing it hears nothing either: then the one in the room is better at once. */
  /** What the two pages of the table measured last, while somebody asks. */
  let roomSaid: SceneMeasure | null = null, previewSaid: SceneMeasure | null = null;
  let leads = false;
  const sees = () => { if (!real?.ready) leads = false; else if (!leads) leads = link.paused || !play.table.touches.some(p => p.role === 'finger'); link.pace(real?.ready ? BESIDE_MS : 0); };
  /** Behind the project that plays it is only drawn until it is ready: the graphics card belongs to the other one. */
  let rests = false, air = false;
  const off = sink.door.on(what => {
    // A page that comes late has everything to draw.
    rests = false;
    if (what !== 'wants') { if (what === 'lost') real?.lost(); else { real?.stop(); real = null; inRoom = []; sizesInRoom = {}; said = ''; } /* Its fingers and pucks are not there any more: nobody would lift them. */ sim.report({ t: time.now(), points: [] }); return; }
    if (!real) {
      // Not strict: wrong names in a scene are for the author, and never for visitors.
      const it = real = createTableLink({ files, fit: true, memory: () => memory, live: liveLook, code: { look: studio.code.look, tap: (...a) => { if (leads && !time.held) studio.code.tap(...a); } }, hands: l => { if (leads && !time.held) for (const h of l) sim.hand(h); }, touch: r => { if (!time.held) sim.report({ ...r, t: time.of(r.t) }); }, problems: p => { if (real === it) { inRoom = p; said = ''; } }, drawn: d => { if (d.measure && real === it) { sizesInRoom = d.measure.sizes ?? {}; roomSaid = d.measure; } }, dead: () => sink.door.dead() });
      it.start({ points: 'glass', strict: false, ending: link.ending }); glass(out);
    }
    const c = new MessageChannel();
    real.connect(c.port1); sink.door.port(c.port2);
  });
  // What a page says is played in the next image, like a hand here.
  const link = createTableLink({ files, fit: true, memory: () => memory, live: liveLook, code: { look: studio.code.look, tap: (...a) => { if (!real?.ready || !leads) studio.code.tap(...a); } }, hands: l => { if (!real?.ready || !leads) for (const h of l) sim.hand(h); }, problems: p => { scenes = p; said = ''; }, drawn: d => { waits = d.waiting; if (d.measure) { bytes = d.measure.bytes; sizes = d.measure.sizes ?? {}; previewSaid = d.measure; } }, dead: () => { stopped = performance.now(); void reload(link); } });
  const look = () => {
    const bad = scenes.filter(p => p.level === 'error'), next: Running['says'] = bad.length ? { bad: true, text: `${bad[0]!.text}${bad.length > 1 ? ` And ${bad.length - 1} more.` : ''}` } : link.ready ? null : stopped ? { bad: true, text: 'The page of the table stopped, perhaps in a loop that never ends. It is started again.' } : waits.length ? { bad: false, text: 'The 3D scene is being prepared…' } : null;
    if (link.ready) stopped = 0;
    if (next?.text !== says?.text || next?.bad !== says?.bad) says = next;
  };
  const glass = (o: PlayOut) => { const { w, h } = tableOf(play.project); for (const l of [real, link]) if (l) { l.project(play.project, { width: w, height: h }, sim.sides); l.image(o); } studio.project(play.project, { width: w, height: h }); studio.image(o); };
  link.start({ points: 'app', strict: true, ending });
  glass(out);
  sink.door.ready();
  const watchers = new Set<() => void>();
  const missing = () => {
    if (rests && !air) return { waits: [], table: !!real?.ready };
    const waits = real && !real.ready ? ['the table'] : [];
    waits.push(...av.waits);
    if (studio.on) { waits.push(...studio.waiting); for (const s of out.room.scenes ?? []) { const l = studio.look(s.run, s.node, s.width); if (!l.image && l.why === null) waits.push(s.key); } }
    return { waits, table: !!real?.ready };
  };
  const stands = () => {
    if (stage!.air() !== air) { air = stage!.air(); rests = false; }
    if (rests) return;
    if (!air && studio.shown && !missing().waits.length) { rests = true; return; }
    // Its cameras and live senders open while it waits, and its sounds not: its time stands.
    sends.look();
    glass({ ...out, touches: [] }); av.image(out, play.frame.memory, false, null); if (air) sink.frame(out.room);
  };
  /** Only while somebody points at a wire: the times of the nodes. */
  let probe: Collector | null = null;
  /** The card's times, as the pages that draw told them last; put together once for each new report. */
  let timed: readonly unknown[] = [], cards: ReturnType<typeof cardsOf> = null;
  const gpu = () => {
    // The table in the room draws what the picture of it in the window draws: of the two only one counts.
    const table = real?.ready ? roomSaid : previewSaid, now = [studio.measure?.times, table?.times];
    if (now.length !== timed.length || now.some((t, i) => t !== timed[i])) { timed = now; cards = cardsOf(now as Parameters<typeof cardsOf>[0]); }
    return cards;
  };
  /** The time of the code of each layer on the table. */
  const scripts = () => {
    const l = (real?.ready ? roomSaid : previewSaid)?.scripts;
    if (l !== scripted) { scripted = l; byNode = l ? new Map(l) : null; }
    return byNode;
  };
  let scripted: unknown, byNode: ReadonlyMap<string, number> | null = null;
  /** `drawn`: somebody may see it. Minimised, only the piece goes on: the room and the table still need every image. */
  const image = (drawn: boolean) => {
    try {
      // While the floor is played by hand, or a visit again, the door is not used.
      ears?.want(!time.held && !sim.floor.holds && sim.speed === null, !stage ? 'studio' : stage.air() ? 'air' : 'stage');
      if (time.held) { stands(); return; }
      sees();
      // Also during a replay, which has its own answer: they stay open.
      sends.look();
      const log: LogLine[] = [], fired: { run: number; node: string; pin: string }[] = [];
      probe = live.wanted ? probe ?? createProbe(() => performance.now()) : null;
      studio.probe(live.wanted); link.probe(live.wanted); real?.probe(live.wanted);
      if (!live.wanted) roomSaid = previewSaid = null;
      // A replay may give several at once: all are played, and the last one is what everybody sees.
      for (const f of sim.frames()) {
        probe?.image();
        ({ play, out } = playFrame({ ...play, settings: sim.settings }, { ...f, ...given(), ...(stage && showNow()) }, probe ? { probe } : undefined));
        pressed.image(play.project, out, f.screens);
        for (const w of out.show ?? []) stage?.wish(w);
        talk.said(out.said);
        stage?.played(play, out, f.screens, f.keys);
        feed.push(out); glass(out); log.push(...out.log);
        av.project(play.project); av.image(out, play.frame.memory, stage?.air() ?? true, sim.speed);
        for (const x of f.hands) if (x.kind === 'press') fired.push({ run: x.run, node: x.node, pin: x.pin });
      }
      if (play.project.room !== room) { room = play.project.room; talk.room(room); sink.room(room); }
      sink.frame(out.room);
      if (drawn) live.push({ visit: play.visit, values: out.values, log, room: out.room, fired, ...(probe && { times: probe.read(), gpu: gpu(), scripts: scripts() }) });
      const text = JSON.stringify(out.problems);
      if (text !== said) { said = text; const more = [...scenes, ...pictures, ...inRoom.filter(p => !scenes.some(q => q.text === p.text))]; problems = more.length ? [...out.problems, ...more] : out.problems; }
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
    get play() { return play; }, get out() { return out; }, get problems() { return problems; }, get says() { return says; }, get bytes() { return bytes; }, get sizes() { return { ...sizes, ...sizesInRoom }; }, sim, feed, link, studio,
    hand: h => sim.hand(h),
    change(p) { play = changeProject(play, p); ears?.project(p); keyboard.project(p); sends.project(p); sim.setTable(tableOf(p)); sim.setPucks(pucksOf(p)); sim.setObjects(p.room.objects); },
    rename(p, from, to) { ears?.project(p); keyboard.project(p); sends.project(p); const f = <T,>(x: T): T => renameValue(x, from, to); play = changeProject({ ...play, visit: f(play.visit), frame: f(play.frame), orders: f(play.orders) }, p); const a = sameFile(from), b = sameFile(to); if (long.now) long.now = Object.fromEntries(Object.entries(long.now).map(([k, ms]) => [k === a ? b : k.startsWith(`${a}/`) ? b + k.slice(a.length) : k, ms])); if (long.folders) long.folders = foldersOf(f(Object.values(long.folders).flat())); if (long.tables) long.tables = Object.fromEntries(Object.entries(long.tables).map(([k, t]) => [k === a ? b : k.startsWith(`${a}/`) ? b + k.slice(a.length) : k, t])); },
    // The same object as long as nothing changes; a list comes for each file that is touched.
    known({ films, tables, folders }) { if (JSON.stringify(films) !== JSON.stringify(long.now ?? {})) long.now = films; long.tables = tables; long.folders = folders; },
    changed(files) { av.changed(files); link.changed(files); real?.changed(files); studio.changed(files); },
    waits: missing, release() { time.go(); },
    save: () => JSON.stringify({ play: savePlay(play), sim: sim.save(), ending: link.ending, ...(long.now && { films: long.now }) }),
    subscribe(f) { watchers.add(f); return () => { watchers.delete(f); }; },
    stop() { off(); deaf(); keyboard.stop(); ears?.stop(); talk.stop(); av.stop(); cancelAnimationFrame(next); clearInterval(timer); link.stop(); forget(link); studio.stop(); real?.stop(); real = null; watchers.clear(); live.push(null); feed.push(null); },
  };
}
