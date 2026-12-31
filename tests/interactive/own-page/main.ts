// A small app for own-nodes.cjs: it plays a whole project, blocks and all, and holds the two pages that draw code, each in a frame from another address with its rules.
import { foldersOf, readCsv } from '@artlux/ix-contracts';
import type { Hand, PlayOut, Project, Tables, TouchFrame } from '@artlux/ix-contracts';
import { changeProject, playFrame, startPlay, testTable, testFeet } from '@artlux/ix-play';
import type { Play } from '@artlux/ix-play';
import type { Untimed } from '@artlux/ix-puck';
import { FILM_MS, FILMS, DAY, MIDDLE, PLANETS, TABLE } from '../../../packages/ix-help/src/make.ts';
import { createStudioLink, HELLO, PORT } from '../../../packages/ix-scene/src/studio-page/link.ts';
import type { Look } from '../../../packages/ix-scene/src/studio-page/link.ts';
import { createTableLink, HELLO as TABLE_HELLO, PORT as TABLE_PORT } from '../../../packages/ix-scene/src/table-page/link.ts';
import type { Taken } from '../../../packages/ix-scene/src/table-page/link.ts';
import type { SceneMeasure } from '../../../packages/ix-scene/src/host.ts';

const q = new URLSearchParams(location.search), size = { width: TABLE.widthMm, height: TABLE.heightMm }, films = Object.fromEntries(Object.values(FILMS).map(f => [f, FILM_MS]));
/** Another project than the help has no such file. */
const sheet = await fetch(`/files/${PLANETS}`).then(async r => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null), () => null), tables: Tables = sheet ? { [PLANETS]: readCsv(sheet, PLANETS) } : {};
const files = { list: async () => await (await fetch('/files/assets/')).json() as string[], read: async (f: string) => { const r = await fetch(`/files/${f}`); if (!r.ok) throw new Error(`"${f}" is not there.`); return new Uint8Array(await r.arrayBuffer()); } };
let hands: Untimed[] = [], play: Play | null = null, t = 0;
const hear = (h: Untimed[]) => { hands.push(...h); app.said.push(...h.map(x => x.kind)); app.heard.push(...h); if (app.heard.length > 2000) app.heard.splice(0, 1000); };
const folders = foldersOf(['1 night', '2 morning', '3 noon', '4 evening', '5 rain'].map(n => `${DAY}/${n}.jpg`));
const studio = createStudioLink({ files, hands: hear, table: () => app.table, problems: p => { app.problems[0] = p.map(x => x.text); }, drawn: d => { app.waiting = d.waiting; }, dead: () => { app.dead++; } });
const table = createTableLink({ files, hands: hear, code: { look: studio.code, tap: (run, node, at, kind, finger) => studio.tap(run, node, at, kind, 1_000_000 + finger) }, problems: p => { app.problems[1] = p.map(x => x.text); }, finger: f => { app.taken.push(f.to); }, drawn: d => { app.ready = d.ready && !d.waiting.length; app.images++; if (d.measure) app.measure = d.measure; }, dead: () => { app.dead++; } });
const app = {
  out: null as PlayOut | null, table: false, ready: false, waiting: [] as string[], problems: [[], []] as string[][], faults: [] as string[], said: [] as string[], heard: [] as Untimed[], taken: [] as Taken[], images: 0, measure: null as SceneMeasure | null, dead: 0, finger: null as { id: number; x: number; y: number } | null, eyes: [] as string[], run: true, project: null as Project | null,
  /** `eyes`: the nodes of the root whose picture is wanted. */
  open(p: Project, onTable: boolean, eyes: string[]) {
    ({ play, out: app.out } = startPlay(p, 0, { table: testTable(p), clock: { ms: 43_200_000, day: 1 }, films, tables, folders })); t = 0; hands = [];
    Object.assign(app, { project: p, table: onTable, ready: false, waiting: [], problems: [[], []], faults: [], said: [], heard: [], taken: [], images: 0, measure: null, finger: null, eyes, run: true });
    studio.start({ strict: true }); table.start({ points: 'app', strict: true }); frames[1]!.style.visibility = onTable ? 'visible' : 'hidden';
  },
  /** Another text, wire or setting while it plays. */
  edit(p: Project) { play = changeProject(play!, p); app.project = p; },
  link: { studio, table },
  look: (node: string): Look => studio.look(0, node, 960),
  png(node: string): string | null { const l = app.look(node); if (!l.image) return null; const c = document.createElement('canvas'); c.width = l.w; c.height = l.h; const g = c.getContext('2d')!; g.fillRect(0, 0, l.w, l.h); g.drawImage(l.image, l.x, l.y, l.w, l.h, 0, 0, l.w, l.h); return c.toDataURL('image/png'); },
  strips: () => app.out!.room.strips,
};
Object.assign(window, { app });
const frames = ([['studio', HELLO, PORT, studio], ['table', TABLE_HELLO, TABLE_PORT, table]] as const).map(([name, hello, port, link]) => {
  const f = document.createElement('iframe'), url = q.get(name)!; f.src = url; document.body.append(f);
  addEventListener('message', e => { if (e.data !== hello || e.source !== f.contentWindow || e.origin !== new URL(url).origin) return; const c = new MessageChannel(); f.contentWindow!.postMessage(port, e.origin, [c.port2]); link.connect(c.port1); });
  return f;
});
/** Not requestAnimationFrame: Chrome gives this page none while a frame in it is busy. */
new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000 / 60)']))).onmessage = () => {
  if (!play || !app.project || !app.run) return;
  t += 1000 / 60;
  const touch: TouchFrame['points'] = app.table ? testFeet(1, MIDDLE.x, MIDDLE.y) : []; if (app.finger) touch.push(app.finger);
  const { play: next, out } = playFrame(play, { t, touch, clock: { ms: 43_200_000 + t, day: 1 }, films, tables, folders, hands: hands.splice(0).map(h => ({ ...h, t }) as Hand) });
  play = next; app.out = out; app.faults.push(...out.problems.map(p => p.text));
  for (const n of app.eyes) app.look(n);
  if (app.table) { table.project(app.project, size, ['bottom']); table.image(out); }
  studio.project(app.project, size); studio.image(out);
};
Object.assign(window, { ready: true });
