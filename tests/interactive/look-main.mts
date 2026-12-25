// The main process of look.cjs: a small Electron program that nobody sees. One visit for each question that comes in.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as electron from 'electron';
import { createLook } from '../../packages/ix-scene/src/try-page/host.ts';

const { app, protocol, BrowserWindow } = electron, [page, assets, shots] = process.argv.slice(-3) as [string, string, string];
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, stream: true, corsEnabled: true, supportFetchAPI: true } }]);
// Drawn by the processor: nothing that is tried here can stop the driver of the graphics card.
app.commandLine.appendSwitch('use-angle', process.env.IX_ANGLE ?? 'd3d11-warp');
app.on('window-all-closed', () => {});
const log: string[] = []; app.on('web-contents-created', (_e, c) => { c.on('console-message', e => { if (e.level === 'error') log.push(String(e.message).slice(0, 300)); }); });
void app.whenReady().then(() => {
  const asked: string[] = [], l = createLook({ electron, page, read: async f => { asked.push(f); return readFile(join(assets, f.replace(/^assets\//, ''))); } });
  process.on('message', x => {
    const m = x as { id: number; name: string; project?: object; quit?: true }, began = Date.now();
    if (m.quit) { l.stop(); app.quit(); return; }
    asked.length = log.length = 0;
    void l.look({ project: m.project!, script: [{ wait: 1 }, { look: true }], maxMs: 30_000 }).then(async r => {
      if (r.png && shots !== '-') await writeFile(join(shots, `look-${m.name}.png`), r.png);
      await new Promise(q => setTimeout(q, 200));
      process.send!({ id: m.id, ...r, png: r.png ? Buffer.from(r.png).toString('latin1') : '', asked: [...asked], log: [...log], ms: Date.now() - began, open: BrowserWindow.getAllWindows().length, pages: app.getAppMetrics().filter(p => p.type === 'Tab').length });
    });
  });
  process.send!({ ready: true });
});
