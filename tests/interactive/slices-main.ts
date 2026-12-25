// Slices through the browser output of the app in a real Electron, from the document to the pixels of the window: slices-same.mts builds and runs it. No window is ever shown.
import { join } from 'node:path';
import { app, screen } from 'electron';
import type { Layer, Output, Piece } from '@artlux/ix-contracts';
import { createBrowserOutput } from '../../src/interactive/main/browser-output.ts';
import { createFeeds } from '../../src/interactive/main/feeds.ts';
import { announce, outputSession, serve, showFiles, shut } from '../../src/interactive/main/page.ts';
import { ways } from './output-electron.ts';
import { image, lamps, project, room, sleep } from './output-steps.ts';
import type { Step } from './output-steps.ts';

const [folder] = process.argv.slice(-1) as [string], say = (m: object) => process.send!(m), ok = (good: boolean, text: string) => say({ ok: good, text });
app.commandLine.appendSwitch('use-angle', 'd3d11-warp');
announce(); app.on('window-all-closed', () => {});
async function main(): Promise<void> {
  await app.whenReady();
  const root = join(__dirname, '..'), no = async (): Promise<string> => { throw new Error('none'); }; serve(root, no, no); shut();
  const feeds = createFeeds({ ndi: null }, 4096), out = createBrowserOutput({ hidden: true, preload: join(root, 'preload/output.js'), icon: '', session: outputSession(), files: showFiles, feeds, painted: p => p.release(), unpainted: () => {}, closing: () => false });
  const l = await lamps(), d = screen.getPrimaryDisplay().bounds, p = room(folder, l, () => out.spawn(), 'browser', { wall: { x: d.x + 40, y: d.y + 40, width: 640, height: 360, window: true } });
  // Red goes from left to right over the picture, green from top to bottom: each point says where it is from.
  const parts: Piece['part'][] = [[0, 0, 0.25, 1], [0.25, 0.5, 0.25, 0.5], [0.6, 0.2, 0.4, 0.6]], at = (i: number) => [i * 0.34, 0.1, 0.32, 0.8] as const;
  const pieces = parts.map((part, i): Piece => { const [x, y, w, h] = at(i); return { name: `Slice ${i + 1}`, input: 'Picture', part, cornerPin: { tl: [x, y], tr: [x + w, y], br: [x + w, y + h], bl: [x, y + h] } } as Piece; });
  const wall = { kind: 'screen', name: 'Wall', width: 640, height: 360, picture: { width: 1280, height: 360 }, pieces } as Output, on = (...layers: Layer[]): Step => ({ p: project({ wall }), pieces: { wall: { Picture: layers } } });
  const inside = [0.1, 0.35, 0.5, 0.75, 0.9];
  /** What slice `i` shows at `u, v` of itself, as `of` reckons it from the place in the picture. */
  const shows = async (what: string, of: (x: number, y: number, i: number, u: number, v: number) => number[]) => {
    let worst = 999, where = ''; const t = performance.now(); let size = '';
    while (performance.now() - t < 6000) {
      await sleep(150); const s = await ways.shoot('wall'); if (!s) continue; worst = 0; size = `${s.w}×${s.h}`;
      const see = (x: number, y: number, want: number[], name: string) => { const X = Math.floor(x * s.w), Y = Math.floor(y * s.h), k = (Y * s.w + X) * 4; want.forEach((c, j) => { const n = Math.abs(s.rgba[k + j]! - c); if (n > worst) { worst = n; where = `${name}: ${[...s.rgba.subarray(k, k + 3)]} and not ${want.map(Math.round)}`; } }); };
      parts.forEach((q, i) => { const [x, y, w, h] = at(i); for (const u of inside) for (const v of inside) see(x + u * w, y + v * h, of(q![0] + u * q![2], q![1] + v * q![3], i, u, v), `slice ${i + 1} at ${u},${v}`); });
      see(0.33, 0.5, [0, 0, 0], 'between two'); see(0.5, 0.04, [0, 0, 0], 'above');
      if (worst <= 5) break;
    }
    ok(worst <= 5, `${what} (${size}): within ${worst.toFixed(1)} of 255${worst > 5 ? `, ${where}` : ''}`);
  };
  const map = (x: number, y: number) => [x * 255, y * 255, 128];
  // Of another shape than the picture: an engine stretches it.
  try {
    p.play(() => on(image('wide.png'))); await shows('three slices, each its own part of one picture', map);
    p.play(() => on({ ...image('wide.png'), transform: { kind: 'transform', m: [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 200, 0, 0, 1] } })); const half = (x: number, y: number) => { const u = (x - 0.5 - 200 * 0.36 / 1280) / 0.5 + 0.5, v = (y - 0.5) / 0.5 + 0.5; return [u, v].some(q => Math.abs(q) < 0.02 || Math.abs(q - 1) < 0.02) ? [] /* On its edge. */ : u < 0 || u > 1 || v < 0 || v > 1 ? [0, 0, 0] : map(u, v); }; await shows('the same, of a picture that is moved and small', half);
    for (const [name, file, of] of [['wide', 'wide.png', map], ['square', 'square.png', map]] as const) {
      p.play(() => on(image(file)));
      const bad = p.r.aids({ wall: { path: join(folder, 'aid.png'), over: 0.5, piece: 'Slice 3' } }); if (Object.keys(bad).length) ok(false, JSON.stringify(bad));
      // The left half of the test picture is red, the other one is clear: there the slice is seen, half as bright.
      await shows(`a test picture on the third, over a ${name} image: whole on it, and the others as they were`, (x, y, i, u) => (i !== 2 ? of(x, y) : u < 0.5 ? [255, 0, 0] : u === 0.5 ? [] : of(x, y).map(c => c * 0.5)));
      p.r.aids({}); await shows('and away again', of);
    }
    p.play(() => on({ ...image('wide.png'), transform: { kind: 'transform', m: [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 200, 0, 0, 1] } })); p.r.aids({ wall: { path: join(folder, 'aid.png'), over: 0.5, piece: 'Slice 3' } });
    await shows('a test picture over a picture that is moved', (x, y, i, u) => (i !== 2 ? half(x, y) : u < 0.5 ? [255, 0, 0] : u === 0.5 ? [] : half(x, y).map(c => c * 0.5)));
    ok(!p.problems().length, `nothing is wrong ${p.problems()}`);
  } finally { await p.stop(); out.stop(); feeds.stop(); l.close(); await sleep(200); }
}
main().then(() => say({ end: true }), e => say({ fail: String((e as Error)?.stack ?? e) })).finally(() => setTimeout(() => app.exit(0), 100));
