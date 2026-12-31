// The page that draws what authors patch (draw.md, code-node.md §3): for the outputs, for the previews in the app, and for wires. Nobody sees it. It knows nothing when it opens, says HELLO, and is told everything.
import { leftTimers } from '../table-page/timers.ts';
import './page.css';
import { askFiles, openPort } from '../page-port.ts';
import { free, only, stand } from '../shared-page.ts';
import { Studio } from '../studio.ts';
import type { Place } from '../studio.ts';
import { HELLO, OUT, PORT, SENT } from './messages.ts';
import { VIEW } from '@artlux/ix-draw/api';
import type { FromStudio, Out, Part, Sheet, ToStudio, Want } from './messages.ts';
import { pack } from './pack.ts';

type Say = FromStudio extends infer M ? (M extends unknown ? Omit<M, 'session'> : never) : never;
type Image = Extract<ToStudio, { kind: 'image' }>;
const MEASURE_MS = 1000, PROBED_MS = 500, CAREFUL_MS = 3000, WIDE = 4096, HIGHEST = 16_384, STEP = 256;
// The outputs are painted from this page: nothing but the canvas of the host may be seen on it.
for (const e of [document.documentElement, document.head, document.body]) only(e);
let session = 0, studio: Studio | null = null, start: Extract<ToStudio, { kind: 'start' }> | null = null, next: Image | null = null, sheet: Sheet | null = null, told = '', measured = 0, wants = '[]', loading: Promise<unknown> = Promise.resolve();
/** Previews are on their way: until they are taken, no more are sent. */
let away = false, probing = false;
/** When each preview was sent last. */
const sent = new Map<string, number>();
const post = openPort(HELLO, PORT, m => hear(m as ToStudio)), say = (m: Say, give: Transferable[] = []) => post({ ...m, session }, give), files = askFiles(m => say(m));
/** The ways to the browser output and to the page that draws for other programs. `going`: one is on its way. `newest`: drawn since then; it goes when that one is taken, also when the clock of the visit stands still. */
interface Way { port: MessagePort; going: boolean; newest: Out | null }
const ways = new Map<string, Way>();
const forget = (w: Way | undefined) => { w?.newest?.image.close(); if (w) w.newest = null; };
const give = (w: Way, o: Out) => { w.going = true; w.port.postMessage(o, [o.image]); };
addEventListener('message', e => {
  // As in page-port.ts. In a frame it is only a picture in the app: no room looks at it.
  const word = e.data as string; if ((word !== OUT && word !== SENT) || e.source !== window || parent !== window || !e.ports[0]) return;
  const old = ways.get(word), w: Way = { port: e.ports[0], going: false, newest: null }; old?.port.close(); forget(old); ways.set(word, w);
  w.port.onmessage = () => { if (ways.get(word) !== w) return; w.going = false; const o = w.newest; w.newest = null; if (o) give(w, o); };
  // Its page is gone: no picture is made for nobody.
  w.port.addEventListener('close', () => { if (ways.get(word) === w) { forget(w); ways.delete(word); } });
});
/** The canvas as it stands now, in the same step in which it was drawn: later it may be empty. */
function outwards({ n, width, height }: Sheet, c: HTMLCanvasElement): void {
  const mine = session;
  for (const [word, w] of ways) createImageBitmap(c, 0, 0, width, height).then(image => {
    // Another project, or another output page, since then.
    if (mine !== session || ways.get(word) !== w) { image.close(); return; }
    if (w.going) { forget(w); w.newest = { image, n }; } else give(w, { image, n });
  }, () => { /* The card is lost: the page is made again. */ });
}
// Not requestAnimationFrame: nobody sees this page, and the browser would give it none.
const door = new MessageChannel();
door.port1.onmessage = () => draw();

function begin(m: Extract<ToStudio, { kind: 'start' }>): void {
  session = m.session; start = m; next = null; sheet = null; told = ''; wants = '[]'; away = false; sent.clear(); files.forget(); for (const w of ways.values()) forget(w);
  const old = studio;
  studio = null; old?.dispose(); old?.renderer.forceContextLoss(); if (old) { free(old.canvas); old.canvas.remove(); }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  studio = new Studio(canvas, files, { strict: m.strict, ...(m.fit && { fit: true }), busy: (file, guess) => say({ kind: 'busy', file, ...(guess && { guess }) }) });
  studio.aside = new Map(m.aside); studio.held = new Set(m.held); studio.drawer.timing(probing);
  // Everything would have to be made again, on a card that may still be busy: a new page does that best.
  canvas.addEventListener('webglcontextlost', () => { if (studio?.canvas !== canvas) return; say({ kind: 'card' }); });
}
function codes(m: Extract<ToStudio, { kind: 'codes' }>): void {
  const s = studio;
  if (!s) return;
  const { other, files: list } = s.codesAre(new Map(m.codes));
  // A timer of the text before would go on beside the new one: only a new page is rid of it.
  if (other && leftTimers()) { say({ kind: 'again' }); return; }
  if (!start!.careful) { void s.load(list); return; }
  loading = loading.then(async () => { for (let k = 1; k <= list.length && s === studio; k++) await Promise.race([s.load(list.slice(0, k)), new Promise(q => setTimeout(q, CAREFUL_MS))]); });
}
function draw(): void {
  const i = next, s = studio;
  if (!i || !s || !start) return;
  next = null;
  const now = performance.now(), here = new Set(i.want.map(w => w.id)), due: Want[] = away ? [] : i.want.filter(w => now - (sent.get(w.id) ?? -Infinity) >= w.every - 2);
  for (const k of sent.keys()) if (!here.has(k)) sent.delete(k);
  const seen = [...new Set([...(sheet?.places.map(p => p.key) ?? []), ...due.filter(w => w.ref === undefined).map(w => w.id)])];
  const out = s.image({ t: i.t, seed: i.seed, table: i.table, pucks: i.pucks, see: seen, run: i.run, look: due.filter(w => w.ref !== undefined).map(w => ({ id: w.id, ref: w.ref!, size: w.width })) });

  // The sheet of the outputs on top, the previews below it: outside of the window, so the engine never gets them.
  const places: Place[] = [], width = sheet?.width ?? 0, height = sheet?.height ?? 0;
  for (const p of sheet?.places ?? []) { const from = out.pictures.get(p.key); if (from) places.push({ from, x: p.x, y: p.y, width: p.w, height: p.h }); }
  const some = due.flatMap(w => { const from = out.pictures.get(w.id), k = from ? Math.min(1, w.width / from.width) : 0; /* The first picture of what is not ready is empty. */ return from && (sent.has(w.id) || !out.waiting.includes(w.id.replace(VIEW, ''))) ? [{ id: w.id, from, width: Math.max(1, Math.round(from.width * k)), height: Math.max(1, Math.round(from.height * k)) }] : []; });
  const { at, ...all } = pack(some, WIDE, HIGHEST - height), parts = some.flatMap(({ id, from, ...box }, k): Part[] => { const a = at[k]; if (!a) return []; places.push({ from, x: a.x, y: height + a.y, ...box }); return [{ id, ...a, ...box, fullWidth: from.width, fullHeight: from.height }]; });
  // Another size begins the canvas again, so it only grows, in steps, as long as the sheet is the same.
  const c = s.canvas, up = (v: number) => Math.ceil(v / STEP) * STEP, same = Number(c.dataset.sheet ?? -1) === (sheet?.n ?? 0), w = Math.max(width, up(all.width), same ? c.width : 1), h = Math.max(height + up(all.height), same ? c.height : 1);
  c.dataset.sheet = String(sheet?.n ?? 0);
  if (places.length || sheet) s.show(w, h, places);
  if (sheet) outwards(sheet, c);
  if (sheet) { c.style.width = `${c.width}px`; c.style.height = `${c.height}px`; stand(c); if (!c.isConnected) document.body.append(c); } else c.remove();
  if (parts.length) {
    const mine = session;
    away = true;
    for (const p of parts) sent.set(p.id, now);
    // The browser takes what stands there now, beside us.
    createImageBitmap(c, 0, height, all.width, all.height).then(image => { if (mine === session) say({ kind: 'previews', t: i.t, image, parts }, [image]); else image.close(); }, () => { away = false; });
  }

  // Outputs first: who hears the event may read them.
  const hands = [...out.gave.map(g => ({ kind: 'gave' as const, ...g })), ...out.events.map(e => ({ kind: 'press' as const, ...e }))];
  if (hands.length) say({ kind: 'hands', hands });
  const want = s.pictures.wants, asked = JSON.stringify(want), text = JSON.stringify(out.problems), measure = now - measured > (probing ? PROBED_MS : MEASURE_MS);
  if (asked !== wants) { wants = asked; say({ kind: 'live', want }); }
  if (measure) measured = now;
  say({ kind: 'drawn', n: i.n, t: i.t, sheet: sheet?.n ?? 0, waiting: out.waiting, still: out.still, ...(text !== told && { problems: out.problems }), ...(measure && { measure: out.measure }) });
  told = text;
}
function hear(m: ToStudio): void {
  if (m.kind === 'start') begin(m);
  else if (m.kind === 'codes') codes(m);
  else if (m.kind === 'sheet') sheet = m.sheet;
  // Of the pictures the newest one is enough; what has changed on the way to it counts all the same.
  else if (m.kind === 'image') { studio?.told(m.changed, m.gone); if (!next) door.port2.postMessage(0); next = m; }
  else if (m.kind === 'taken') away = false;
  else if (m.kind === 'view') studio?.drawer.view(m.key, m.view);
  else if (m.kind === 'tap') studio?.tap(m.key, m.at, m.tap, m.finger);
  else if (m.kind === 'press') studio?.press(m.finger, m.tap, m.ways);
  else if (m.kind === 'changed') studio?.changed(m.files);
  else if (m.kind === 'aside') studio?.let(new Map(m.aside));
  else if (m.kind === 'tell') studio?.tell();
  else if (m.kind === 'probe') { probing = m.on; studio?.drawer.timing(m.on); }
  else if (m.kind === 'live') { if (studio) studio.heard(m); else m.image?.close(); say({ kind: 'got', from: m.from, source: m.source }); }
  else files.answered(m);
}
