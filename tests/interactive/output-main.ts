// The browser output of the app in a real Electron, without the rest of the app: output-same.mts builds this beside a built app and runs it. No window is ever shown.
import { join } from 'node:path';
import { app, BrowserWindow, screen } from 'electron';
import type { Layer, Output } from '@artlux/ix-contracts';
import { createBrowserOutput } from '../../src/interactive/main/browser-output.ts';
import { createFeeds } from '../../src/interactive/main/feeds.ts';
import { announce, outputSession, serve, showFiles, shut } from '../../src/interactive/main/page.ts';
import { ways } from './output-electron.ts';
import { answers, film, image, L, lamps, own, project, room, sleep, strip } from './output-steps.ts';
import type { Lamps, Step } from './output-steps.ts';

/** Each part has an Electron of its own, side by side: 1 the pictures, 2 what dies, 3 the windows and the end, 4 a page that cannot draw. None: all but 4. */
const PART = Number(process.env.IX_PART) || 0, part = (n: number) => !PART || PART === n;
const [folder] = process.argv.slice(-1) as [string], say = (m: object) => process.send!(m);
if (process.env.ARTLUX_IX_SOFTWARE === '1') app.commandLine.appendSwitch('use-angle', 'd3d11-warp');
announce();
// The page that dies takes the last window along, and Electron would end.
app.on('window-all-closed', () => {});
const until = async (f: () => boolean, ms: number) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await sleep(4); return f() ? performance.now() - t : -1; };

async function main(): Promise<void> {
  await app.whenReady();
  const root = join(__dirname, '..'), no = async (): Promise<string> => { throw new Error('none'); };
  serve(root, no, no); shut();
  const feeds = createFeeds({ ndi: process.env.IX_FAKE_NDI ?? null }, 4096), out = createBrowserOutput({ hidden: true, preload: join(root, 'preload/output.js'), icon: '', session: outputSession(), files: showFiles, feeds, painted: p => p.release(), unpainted: () => {}, closing: () => false });
  const l: Lamps = await lamps(), d = screen.getPrimaryDisplay().bounds, displays = { wall: { x: d.x + 40, y: d.y + 40, width: 640, height: 360, window: true } };
  const p = room(folder, l, () => out.spawn(), 'browser', displays), ok = (good: boolean, text: string) => say({ ok: good, text }), page = () => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().startsWith('app://output/') && !w.isDestroyed());
  try {
    p.play(() => ({ p: project({}) }));
    const up = await until(() => p.events.some(e => e.kind === 'state' && e.state === 'up'), 15_000);
    say({ up }); if (up < 0) throw new Error(`it does not start: ${JSON.stringify(p.events.slice(-3))}`);
    if (process.env.IX_STEPS) { say({ answers: await answers(p, l) }); return; }
    if (process.env.IX_COST) { await cost(p, l); return; }
    if (PART === 4) { await cannot(p, l, () => room(folder, l, () => out.spawn(), 'browser', displays)); return; }
    if (part(1)) say({ answers: await answers(p, l) });

    // ── the picture of a screen, as it would stand in its window ──
    const wall: Output = { kind: 'screen', name: 'Wall', width: 640, height: 360 }, one = project({ wall }), shows = async (what: string, step: Step, wanted: [number, number, number[]][]) => {
      p.play(() => step); let shot: Awaited<ReturnType<typeof ways.shoot>> = null, worst = 999; const t = performance.now();
      while (performance.now() - t < 5000) { await sleep(150); shot = await ways.shoot('wall'); if (!shot) continue; const { w, h, rgba } = shot, at = (x: number, y: number) => [...rgba.subarray((Math.floor(y * h) * w + Math.floor(x * w)) * 4, (Math.floor(y * h) * w + Math.floor(x * w)) * 4 + 3)]; worst = Math.max(...wanted.flatMap(([x, y, c]) => at(x, y).map((v, i) => Math.abs(v - c[i]!)))); if (worst <= 4) break; }
      ok(worst <= 4, `on a screen: ${what} (${shot?.w}×${shot?.h}, within ${worst} of 255)`);
    }, on = (layers: Layer[]): Step => ({ p: one, screens: { wall: layers } });
    if (part(1)) {
    await shows('an image', on([image('four.png')]), [[0.25, 0.25, [255, 0, 0]], [0.75, 0.25, [0, 255, 0]], [0.25, 0.75, [0, 0, 255]], [0.75, 0.75, [255, 255, 255]]]);
    await shows('a film', on([film('four.mp4', 'f', 1016)]), [[0.25, 0.25, [255, 0, 0]], [0.75, 0.25, [0, 255, 0]], [0.25, 0.75, [0, 0, 255]], [0.75, 0.75, [255, 255, 255]]]);
    await shows('a HAP film', on([film('four.mov', 'h', 1016)]), [[0.25, 0.25, [255, 0, 0]], [0.75, 0.25, [0, 255, 0]], [0.25, 0.75, [0, 0, 255]], [0.75, 0.75, [255, 255, 255]]]);
    await shows('the middle of a fade between two', on([image('four.png'), film('red.mp4', 'r', 1016, 0.5)]), [[0.25, 0.25, [255, 0, 0]], [0.75, 0.25, [128, 128, 0]], [0.75, 0.75, [255, 128, 128]]]);
    await shows('black', on([]), [[0.25, 0.25, [0, 0, 0]], [0.75, 0.75, [0, 0, 0]]]);
    }

    // ── the page dies: the lamps never go dark, and it comes back ──
    const s = strip(50), both = project({ wall, s }), green = own(s, i => i % 3 === 1 ? 90 : 0), step: Step = { p: both, screens: { wall: [image('four.png')] }, strips: { s: green }, sampled: { s: L([film('red.mp4', 'k', 1016)]) } };
    p.play(() => step); await until(() => l.of(s)[0]! > 250, 5000);
    if (part(2)) for (const how of ['ended', 'hung', 'without its card']) {
      l.all.length = 0; const n = p.events.length, w = page()!; if (how === 'ended') w.webContents.forcefullyCrashRenderer(); else if (how !== 'hung') void w.webContents.executeJavaScript(`{ const p = WebGL2RenderingContext.prototype, f = p.flush; p.flush = function () { p.flush = f; this.getExtension('WEBGL_lose_context').loseContext(); }; } 0`); else void w.webContents.executeJavaScript('for (;;);').catch(() => {});
      const down = await until(() => p.events.slice(n).some(e => e.kind === 'state' && e.state !== 'up'), 20_000), back = await until(() => p.events.at(-1)!.kind !== 'state' ? p.events.slice(n).findLast(e => e.kind === 'state')?.state === 'up' : (p.events.at(-1) as { state?: string }).state === 'up', 20_000);
      const red = await until(() => l.all.slice(-1).some(x => x.b[0]! > 250), 5000); await sleep(300);
      const list = l.all.filter(x => x.u === 0), black = list.filter(x => x.b.subarray(0, 150).every(v => !v)).length, gap = Math.max(...list.slice(1).map((x, i) => x.at - list[i]!.at));
      ok(down >= 0 && back >= 0 && red >= 0 && black === 0, `the page is ${how}: known after ${down.toFixed(0)} ms, a new one ${back.toFixed(0)} ms later, ${list.length} packets, ${black} of them black, the longest gap ${gap.toFixed(0)} ms`);
      const shot = await until(() => true, 0).then(async () => { for (let i = 0; i < 30; i++) { const x = await ways.shoot('wall'); if (x && x.rgba[0]! > 250) return true; await sleep(100); } return false; }); ok(shot, 'and the screen has its picture again');
      p.play(() => step); await sleep(200);
    }
    if (part(3)) {
    // ── a new image comes while a HAP film plays: the film does not show its first image again ──
    const h = strip(50), turn = (t: number) => ({ s: L([film('turn.mov', 't', t)]) }), alone = project({ s: h, wall }), dim = own(h, () => 0);
    p.play(() => ({ p: alone, screens: { wall: [] }, strips: { s: dim }, sampled: turn(1500) })); await until(() => l.of(h)[1]! > 250 && l.of(h)[0]! < 5, 5000); await sleep(300); l.all.length = 0;
    p.play(() => ({ p: alone, screens: { wall: [image('large.png')] }, strips: { s: dim }, sampled: turn(1500) })); await sleep(1800);
    { const all = l.all.filter(x => x.u === 0), first = all.filter(x => x.b[0]! > 5).length; ok(all.length > 30 && first === 0, `a large image comes beside a HAP film: ${first} of ${all.length} packets show the first image of the film${p.problems().length ? `; ${p.problems()}` : ""}`); }

    // ── the process that receives live pictures dies: its pictures come back ──
    if (process.env.IX_FAKE_NDI) {
      const pid = () => feeds.pids().ndi, lit = () => l.of(h)[2]! > 250;
      p.play(() => ({ p: alone, screens: { wall: [] }, strips: { s: dim }, sampled: { s: L([{ key: 'live:x', picture: { kind: 'live', from: 'ndi', source: 'TEST (camera)' }, opacity: 1 }], 0, 0.5, 0.4, 0.5) } }));
      const came = await until(lit, 8000), was = pid(); if (was) process.kill(was); const other = await until(() => pid() !== undefined && pid() !== was, 8000);
      // A white line goes across it: only new pictures change the lamps.
      await sleep(500); l.all.length = 0; await sleep(1500); const moves = new Set(l.all.filter(x => x.u === 0).map(x => x.b.toString('latin1'))).size;
      ok(came >= 0 && other >= 0 && lit() && moves > 5, `a live picture: there after ${came.toFixed(0)} ms; its process ends, another one comes after ${other.toFixed(0)} ms, and the picture moves (${moves})`);
    }

    // ── a window is moved and closed ──
    p.play(() => step); await sleep(300);
    const thin = () => BrowserWindow.getAllWindows().filter(w => w !== page() && !w.isDestroyed());
    ok(thin().length === 1 && !thin()[0]!.isVisible(), `one window for the screen, never shown (${thin().length})`);
    thin()[0]!.setContentBounds({ x: d.x + 100, y: d.y + 90, width: 800, height: 450 }); const moved = await until(() => p.events.some(e => e.kind === 'place' && e.place !== null && e.place.width !== 640), 2000); await sleep(200); const larger = await ways.shoot('wall');
    ok(moved >= 0 && larger !== null && larger.w >= 780, `a window that is pulled larger is said, and its picture follows (${larger?.w}×${larger?.h})`);
    // Hidden, it is never put on the whole monitor; but there must be a new one, with its picture.
    { const was = thin()[0]!; p.r.displays({ wall: { x: d.x, y: d.y, width: 800, height: 450 } }); await until(() => was.isDestroyed() && thin().length === 1, 3000); ok(was.isDestroyed() && thin().length === 1, `from a window to a whole monitor: the window goes, and another one comes (${thin().length})`); p.r.displays(displays); await until(() => thin()[0]?.getTitle() !== undefined, 3000); await sleep(500); }
    thin()[0]?.close(); ok(await until(() => p.events.some(e => e.kind === 'place' && e.place === null), 2000) >= 0, 'a window that is closed is said');
    // ── the end ──
    p.play(() => step); await sleep(500); await p.stop(true); await sleep(80); ok(l.of(s).every(v => !v), 'the end with dark: every lamp at 0');
    const n = l.all.length; await sleep(1500); ok(l.all.length === n, `after the end nothing is sent any more (${l.all.length - n})`);
    }
  } finally { await p.stop(); out.stop(); feeds.stop(); l.close(); await sleep(200); ok(BrowserWindow.getAllWindows().length === 0, `no window is left (${BrowserWindow.getAllWindows().length})`); }
}
/** Every page throws in the middle of its first frame, until the fault is taken away. */
let faulty = PART === 4, broke = 0;
if (faulty) app.on('web-contents-created', (_e, c) => {
  if (!faulty) return;
  c.on('did-navigate', () => { if (faulty) void c.mainFrame.executeJavaScript(`WebGL2RenderingContext.prototype.fenceSync = () => { throw new Error('a fault of the test'); }; 0`).then(() => { broke++; }, () => {}); });
});
async function cannot(p: ReturnType<typeof room>, l: Lamps, anew: () => ReturnType<typeof room>): Promise<void> {
  const ok = (good: boolean, text: string) => say({ ok: good, text }), s = strip(50), wall: Output = { kind: 'screen', name: 'Wall', width: 640, height: 360 }, step: Step = { p: project({ wall, s }), screens: { wall: [image('four.png')] }, strips: { s: own(s, i => i % 3 === 1 ? 90 : 0) } };
  const states = () => p.events.flatMap(e => e.kind === 'state' ? [e] : []);
  p.play(() => step); const from = performance.now(), said = await until(() => states().some(e => /switch "Send to the room" off and on/.test(e.text)), 12_000), text = states().at(-1)!.text, starts = states().filter(e => e.state === 'up').length;
  ok(broke > 0 && said >= 0 && /cannot draw them.*a fault of the test/.test(text), `a page that throws in its first frame, after ${((performance.now() - from) / 1000).toFixed(1)} s and ${starts} starts: ${text}`);
  await sleep(2500); ok(states().filter(e => e.state === 'up').length === starts && starts <= 7, 'then it rests'); ok(!p.problems().length, `and no picture is blamed for it: ${p.problems()}`);
  // "Send to the room" off and on.
  faulty = false; await p.stop(); l.got.clear(); const q = anew(); q.play(() => step); let red = false; for (let i = 0; i < 60 && !red; i++) { await sleep(100); red = ((await ways.shoot('wall'))?.rgba[0] ?? 0) > 250; }
  ok(red && l.of(s)[1]! > 0, 'the fault is gone: the screen has its picture and the lamps their colour'); await q.stop();
}
/** On the real card, as a room would be: a film on every screen, on a curve, and eight strips that read them. What a window costs that somebody SEES is not in it. */
async function cost(p: ReturnType<typeof room>, l: Lamps): Promise<void> {
  const curve = Array.from({ length: 16 }, (_, i) => ([0.05 + 0.3 * (i % 4), 0.05 + 0.3 * (i >> 2) + 0.03 * Math.sin(i)]));
  for (const [n, width, height, file] of [[4, 1920, 1080, 'big'], [1, 3840, 2160, 'huge']] as const) for (const end of ['mp4', 'mov']) {
    const walls = Object.fromEntries(Array.from({ length: n }, (_, i): [string, Output] => [`w${i}`, { kind: 'screen', name: `w${i}`, width, height, mapping: { cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, warp: { points: curve }, softEdge: { left: 0.1, right: 0.1, top: 0, bottom: 0, gamma: 2.2 } } } as unknown as Output])), strips = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`s${i}`, strip(170, i)]));
    p.r.displays(Object.fromEntries(Object.keys(walls).map(k => [k, { x: 0, y: 0, width, height, window: true }])));
    const pic = (i: number, t: number) => film(`${file}.${end}`, `p${i % n}`, t % 9000), all = project({ ...walls, ...strips }), from = p.time(); let late = 0, before = performance.now(); const gaps: number[] = [];
    p.play(t => { const x = performance.now(); if (x - before > 25) late++; before = x; return { p: all, screens: Object.fromEntries(Object.keys(walls).map((k, i) => [k, [pic(i, t - from)]])), strips: Object.fromEntries(Object.entries(strips).map(([k, s]) => [k, own(s, () => 0)])), sampled: Object.fromEntries(Object.keys(strips).map((k, i) => [k, L([pic(i, t - from)], 0, (i + 1) / 10, 1, (i + 1) / 10, 0.05)])) }; });
    await sleep(3000); const a = { ...p.r.engine.stats }, at = performance.now(), l0 = l.all.length; late = 0; let was = a.frames, seen = at;
    while (performance.now() - at < 8000) { await sleep(1); if (p.r.engine.stats.frames !== was) { was = p.r.engine.stats.frames; const x = performance.now(); gaps.push(x - seen); seen = x; } }
    const s = (performance.now() - at) / 1000, b = p.r.engine.stats, shot = await ways.shoot('w0'), lit = l.all.slice(-8).some(x => x.b.some(Boolean)); gaps.sort((x, y) => x - y);
    say({ ok: lit && shot !== null, text: `${n} × ${width}×${height}, ${end}: ${((b.frames - a.frames) / s).toFixed(1)} pictures a second, ${b.dropped - a.dropped} left out, between two pictures 99 % under ${gaps[Math.floor(gaps.length * 0.99)]?.toFixed(1)} ms, at most ${gaps.at(-1)?.toFixed(1)}; ${((l.all.length - l0) / s).toFixed(0)} packets a second for 8 strips; the clock was late ${late} times; drawn at ${shot?.w}×${shot?.h}${p.problems().length ? `; ${p.problems().slice(0, 2)}` : ''}` });
  }
}
main().then(() => say({ end: true }), e => say({ fail: String((e as Error)?.stack ?? e) })).finally(() => setTimeout(() => app.exit(0), 100));
