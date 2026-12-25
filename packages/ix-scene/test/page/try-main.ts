// The main process of a small Electron program for try.cjs: nobody sees a window. One answer for each question that comes in.
import { createSocket } from 'node:dgram';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import * as electron from 'electron';
import { createTry } from '../../src/try-page/host.ts';
import type { TryScene } from '../../src/try-page/host.ts';

const { app, protocol, BrowserWindow } = electron, [page, assets, shots] = process.argv.slice(-3) as [string, string, string];
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, stream: true, corsEnabled: true, supportFetchAPI: true } }]);
// Drawn by the processor: nothing that is tried here can stop the driver of the graphics card.
app.commandLine.appendSwitch('use-angle', process.env.IX_ANGLE ?? 'd3d11-warp');
app.on('window-all-closed', () => {});
const say = (x: unknown) => process.send!(x);
void app.whenReady().then(async () => {
  // Whoever knocks here has come out of the closed page.
  const knocks: string[] = [], tcp = createServer(s => { knocks.push('tcp'); s.destroy(); }), udp = createSocket('udp4');
  udp.on('message', () => knocks.push('udp'));
  const [t, u] = await Promise.all([new Promise<number>(q => tcp.listen(0, '127.0.0.1', () => q((tcp.address() as { port: number }).port))), new Promise<number>(q => udp.bind(0, '127.0.0.1', () => q(udp.address().port)))]);
  // A large film: only its first letters are those of one.
  const big = () => { const b = Buffer.alloc(64e6); b.write('\0\0\0\x14ftypisom', 'latin1'); return b; };
  let now = 0, most = 0, memory = 0; setInterval(() => { memory = Math.max(memory, process.memoryUsage().rss); }, 20);
  const asked: string[] = [], test = createTry({ electron, page, read: async f => { asked.push(f); most = Math.max(most, ++now); try { await new Promise(q => { if (!/never/.test(f)) setTimeout(q, 30); }); return /big\d*\.mp4$/.test(f) ? big() : await readFile(join(assets, f.replace(/^assets\//, ''))); } finally { now--; } } });
  let windows = 0;
  app.on('browser-window-created', () => { windows++; });
  say({ ready: true, tcp: t, udp: u });
  process.on('message', x => {
    const m = x as { id: number; name?: string; scene?: TryScene; abort?: number; quit?: true };
    if (m.quit) { test.stop(); app.quit(); return; }
    const c = new AbortController(), began = Date.now();
    if (m.abort) setTimeout(() => c.abort(), m.abort);
    windows = 0; asked.length = 0; most = memory = 0;
    void test.tryScene(m.scene!, c.signal).then(async r => {
      if (r.png && m.name && shots !== '-') await writeFile(join(shots, `${m.name}.png`), r.png);
      await new Promise(q => setTimeout(q, 200));
      say({ id: m.id, ...r, png: r.png?.length ?? 0, ms: Date.now() - began, asked: [...asked], most, memory: Math.round(memory / 1e6), knocks: [...knocks], made: windows, open: BrowserWindow.getAllWindows().length, pages: app.getAppMetrics().filter(x => x.type === 'Tab').length });
    });
  });
});
