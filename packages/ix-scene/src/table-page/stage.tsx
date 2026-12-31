// One session of the page: the 3D scene on its canvas, the pages of the pucks above it, and who gets each finger. Everything it shows comes from the last image.
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { Project, TableEvent } from '@artlux/ix-contracts';
import { createFeed, PuckPages } from '@artlux/ix-puck';
import type { Side, Untimed } from '@artlux/ix-puck';
import type { SceneFiles } from '../assets.ts';
import type { LiveSaid } from '../pictures.ts';
import { whole } from '../camera.ts';
import type { TableSize } from '../camera.ts';
import { free, only, own, stand } from '../shared-page.ts';
import { SceneHost } from '../host.ts';
import type { SceneMeasure, SceneOut } from '../host.ts';
import { Guests } from '../guests.ts';
import { areaOf } from './glass.ts';
import { createFingers, joinTouches } from './fingers.ts';
import type { Finger } from './fingers.ts';
import { createWhole } from './less.ts';
import type { FromPage, Image, ToPage } from './messages.ts';
import { every, leftTimers } from './timers.ts';
import { codesOf } from '../code.ts';
import { readImage, sameParts, scenesOf } from './read.ts';

type Say = FromPage extends infer M ? (M extends unknown ? Omit<M, 'session'> : never) : never;
/** Far from the numbers of the browser: a real pointer of this window must not move what a finger holds. */
const MADE_UP = 1_000_000, MEASURE_MS = 1000, PROBED_MS = 500, BACK_MS = 3000, STILL_MS = 100;
/** As the host: a file that is not there by then is given up, said, and the rest is shown. */
const PATIENCE_MS = 20_000;
const PICTURES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' };

export type Stage = ReturnType<typeof openStage>;
export function openStage(start: Extract<ToPage, { kind: 'start' }>, room: HTMLElement, files: SceneFiles, send: (m: FromPage) => void, whenReady: () => void) {
  const { session } = start, say = (m: Say) => { if (!frozen) send({ ...m, session } as FromPage); }, box = document.createElement('div'), canvas = document.createElement('canvas'), pages = document.createElement('div'), root: Root = createRoot(pages), feed = createFeed();
  box.className = 'stage'; pages.className = 'pages'; canvas.width = canvas.height = 1;
  // Behind the one of before, which stays until this one is whole.
  own(canvas); own(pages); box.append(canvas, pages); own(box); room.prepend(box);
  for (const e of [document.documentElement, document.head, document.body, room, box]) only(e);
  const host = start.scenes ? new SceneHost(canvas, files, { strict: start.strict, busy: (file, guess) => say({ kind: 'busy', file, ...(guess && { guess }) }) }) : null;
  const unfold = createWhole(), guests = host && new Guests(host.renderer, host.pictures, files, file => host.runsNow(file), start.memory, start.fit), opened = performance.now();
  if (host) { host.aside = new Map(start.aside); host.held = new Set(start.held); host.receive(guests!); }
  // It comes back by itself within a moment, or a scene has pushed ours out of the browser: then only a new page has one again.
  let gone: ReturnType<typeof setTimeout> | undefined;
  canvas.addEventListener('webglcontextlost', () => { clearTimeout(gone); gone = setTimeout(() => { if (!over) say({ kind: 'card' }); }, BACK_MS); });
  canvas.addEventListener('webglcontextrestored', () => clearTimeout(gone));
  let wants = '[]';
  /** Somebody asks what the nodes take; and the time of the code of each layer, all images since it was told last. */
  let probing = false;
  const scripts = new Map<string, [sum: number, images: number]>();
  let project: Project | null = null, table: TableSize = { width: 1660, height: 934 }, sides: Side[] = [], list = '', loading = 0, over = false, frozen = false, ready = false;
  let next: Image | null = null, saved = start.ending, told = '', measured = 0, frame = 0, drawnAt = performance.now(), scale = 1;
  let hands: Untimed[] = [], drawing = false, robbed = false;
  const parts = new Map<number, string>(), glass = document.getElementById('glass')!;

  const probed = (m: SceneMeasure): SceneMeasure => {
    const all = [...scripts].map(([k, [sum, images]]): [string, number] => [k, sum / images]); scripts.clear();
    return { ...m, ...(guests && { times: guests.times() ?? undefined }), scripts: all };
  };
  const flush = () => { if (hands.length) { say({ kind: 'hands', hands }); hands = []; } };
  // A dial that is held speaks in every image: all of one image go together.
  const hand = (h: Untimed) => { hands.push(h); if (!drawing) flush(); };

  // ── Pictures on the pages of the pucks ──
  const pictures = new Map<string, string | null>();
  let url = (file: string): string | null => look(file);
  const look = (file: string): string | null => {
    const known = pictures.get(file);
    if (known !== undefined) return known;
    pictures.set(file, null);
    void files.read(file).then(b => { if (over) return; pictures.set(file, URL.createObjectURL(new Blob([new Uint8Array(b)], { type: PICTURES[file.split('.').at(-1)!.toLowerCase()] ?? '' }))); url = f => look(f); render(); }, () => { /* It is not there: the page shows an empty frame. */ });
    return null;
  };

  // ── Size: the glass in mm fills the window. The owner has measured it; no monitor is asked. A window of another shape is black around it. ──
  let area = areaOf(table), dense = devicePixelRatio;
  const fit = () => {
    area = areaOf(table); dense = devicePixelRatio;
    const { w, h } = area, k = dense, pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (canvas.width !== pw || canvas.height !== ph) host?.resize(pw, ph);
    scale = w / table.width;
    Object.assign(box.style, { left: `${area.x}px`, top: `${area.y}px`, width: `${w}px`, height: `${h}px` });
    Object.assign(pages.style, { width: `${w}px`, height: `${table.height * scale}px`, transform: `scaleY(${h / (table.height * scale)})` });
    for (const e of [room, box, canvas, pages]) stand(e);
    render();
  };
  const render = () => { if (project && !over) root.render(<PuckPages project={project} feed={feed} table={{ w: table.width, h: table.height }} scale={scale} sides={sides} still={start.still} url={url} onHand={hand} />); };
  addEventListener('resize', fit);

  // ── Fingers on the pages: given to them as if the finger were a pointer of this window. ──
  const pointer = (type: string, f: Finger) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: MADE_UP + f.id, pointerType: 'touch', isPrimary: false, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0, clientX: area.x + f.at.x / table.width * area.w, clientY: area.y + f.at.y / table.height * area.h });
  const fingers = createFingers({
    down(f, held) {
      const e = pointer('pointerdown', f), on = document.elementsFromPoint(e.clientX, e.clientY).find(x => pages.contains(x) && x.closest('[data-node]') && !(held && x.closest('[data-lying]')));
      if (!on) return false;
      const thing = on.closest<HTMLElement>('[data-node]')!, run = Number(on.closest<HTMLElement>('[data-run]')?.dataset.run);
      on.dispatchEvent(e);
      hands.push({ kind: 'taken', finger: f.id });
      say({ kind: 'finger', id: f.id, at: f.at, to: { on: 'page', run, node: thing.dataset.node! } });
      return true;
    },
    rest(f) {
      // Where it lifts is a place too: a dial counts from move to move.
      if (f.phase === 'up') dispatchEvent(pointer('pointermove', f));
      dispatchEvent(pointer(`pointer${f.phase}`, f));
    },
  });

  /** A scene can reach the whole page, and one that empties it would leave a black table. Put back before anybody sees it. */
  const missing = (): boolean => {
    if (box.isConnected && canvas.parentNode === box && pages.parentNode === box && glass.isConnected) return false;
    document.body.append(room, glass); room.prepend(box); box.append(canvas, pages);
    return true;
  };

  // ── One image ──
  const draw = () => {
    const i = next;
    if (!i || !project || over) return;
    next = null; drawnAt = performance.now(); drawing = true;
    let out: SceneOut | null = null, wrong: string | null = null;
    try {
      const taps: Finger[] = [], scene = fingers.sort(i.touches, i.pucks, (f, o) => { if (o === 'scene') taps.push(f); else if (o === 'band') { hands.push({ kind: 'taken', finger: f.id }); say({ kind: 'finger', id: f.id, at: f.at, to: { on: 'band' } }); } });
      for (const r of Object.values(i.visit.runs)) parts.set(r.id, r.part);
      feed.push({ visit: i.visit, values: i.values, pucks: i.pucks });
      if (host) {
        const read = readImage(project, i.visit, i.values);
        out = host.draw({ t: i.t, seed: i.visit.visit, table, ...read, layers: [...read.layers, ...saved], pucks: i.pucks, touches: scene });
        // From here the host remembers them itself.
        if (saved.length) saved = saved.filter(l => out!.ending.some(e => e.run === l.run && e.node === l.node));
        // Outputs first: who hears the event may read them.
        for (const g of out.gave) hands.push({ kind: 'gave', ...g });
        for (const e of out.events) hands.push({ kind: 'press', ...e });
        const want = host.pictures.wants, text = JSON.stringify(want);
        if (text !== wants) { wants = text; say({ kind: 'live', want }); }
        for (const c of out.code) say({ kind: 'code', ...c });
      }
      for (const f of taps) { const on = out?.touched.find(x => x.id === f.id); say({ kind: 'finger', id: f.id, at: f.at, to: on ? { on: 'scene', run: on.run, node: on.node } : { on: 'nobody' } }); }
    } catch (e) { wrong = e instanceof Error ? e.message : String(e); }
    // It stays said until something is saved: one image long nobody could read it.
    if (missing()) robbed = true;
    if (robbed) wrong ??= 'a scene has removed it from the document. It was put back. A scene file may only change its own group.';
    drawing = false; flush();
    const problems = [...(out?.problems ?? []).map(p => ({ ...p, ...(p.run !== undefined && parts.has(p.run) && { part: parts.get(p.run)! }) })), ...(wrong === null ? [] : [{ level: 'error' as const, text: `The page of the table: ${wrong}` }])], text = JSON.stringify(problems), news = text !== told, now = performance.now(), measure = out && now - measured > (probing ? PROBED_MS : MEASURE_MS);
    told = text; if (measure) measured = now;
    if (probing && out) for (const [k, ms] of Object.entries(out.measure.layers)) { const s = scripts.get(k); if (s) { s[0] += ms; s[1]++; } else scripts.set(k, [ms, 1]); }
    const good = ready;
    say({ kind: 'drawn', n: i.n, ready, ending: out?.ending ?? [], view: out?.view ?? whole(table), waiting: out?.waiting ?? [], ...(news && { problems }), ...(measure && { measure: probing ? probed(out!.measure) : out!.measure }) });
    // Said with the next image: only then does this one stand on the screen, with its pages.
    if (!good && !loading && (!out?.waiting.length || drawnAt - opened > PATIENCE_MS)) { ready = true; whenReady(); }
  };
  const turn = () => { frame = requestAnimationFrame(turn); /* On a monitor with another scaling the window may keep its size. */ if (devicePixelRatio !== dense) fit(); draw(); };
  frame = requestAnimationFrame(turn);
  // A window that nobody sees gets no images from the browser, and the pages must still answer.
  const timer = every(() => { if (next && performance.now() - drawnAt > STILL_MS) draw(); }, 16);

  return {
    box,
    project(m: Extract<ToPage, { kind: 'project' }>) {
      // Only what the pages of the pucks read may give them a new project: they draw everything again then.
      const now = sameParts<Project | null>(project, m.project)!, size = sameParts(table, m.table), where = sameParts(sides, m.sides), codes = codesOf(m.project, true), scenes = [...scenesOf(m.project), ...codes.keys()], files_ = JSON.stringify(scenes);
      robbed = false;
      const pagesToo = !project || now.pucks !== project.pucks || now.blocks !== project.blocks || now.root !== project.root || now.channels !== project.channels || size !== table || where !== sides;
      project = now; sides = where;
      // A timer of the text before would go on beside the new one: only a new page is rid of it.
      if (host?.write(codes) && leftTimers()) { say({ kind: 'again' }); return; }
      if (size !== table) table = size;
      if (files_ !== list) { list = files_; if (host) { loading++; void Promise.race([host.load(scenes, table), new Promise(q => setTimeout(q, PATIENCE_MS))]).finally(() => { loading--; }); } }
      if (pagesToo) fit();
    },
    image(m: Image) { const news = unfold(m.changed, m.gone); guests?.told(news, m.gone); next = next ? { ...m, touches: joinTouches(next.touches, m.touches) as TableEvent[] } : m; },
    changed(names: string[]) {
      if (leftTimers() && (JSON.parse(list || '[]') as string[]).some(f => names.some(x => x.startsWith(`${f}/`)))) { say({ kind: 'again' }); return; }
      robbed = false; host?.changed(names); guests?.changed(names);
      let some = false;
      for (const x of names) if (pictures.has(x)) { const u = pictures.get(x); if (u) URL.revokeObjectURL(u); pictures.delete(x); some = true; }
      if (some) { url = f => look(f); render(); }
    },
    live(m: LiveSaid) { host?.pictures.hear(m); say({ kind: 'got', from: m.from, source: m.source }); },
    tell() { host?.tell(); },
    probe(on: boolean) { probing = on; scripts.clear(); guests?.timing(on); },
    things() { say({ kind: 'things', list: host?.things() ?? null }); },
    let(aside: [string, string][]) { host?.let(new Map(aside)); },
    get table() { return table; },
    /** Its last picture stays; it draws, hears and says nothing any more. */
    freeze() { frozen = true; cancelAnimationFrame(frame); clearInterval(timer); next = null; },
    close() { over = true; for (const e of [box, canvas, pages]) free(e); clearTimeout(gone); cancelAnimationFrame(frame); clearInterval(timer); removeEventListener('resize', fit); feed.push(null); root.unmount(); host?.dispose(); host?.renderer.forceContextLoss(); for (const u of pictures.values()) if (u) URL.revokeObjectURL(u); box.remove(); },
  };
}
