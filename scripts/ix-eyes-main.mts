// The main process of ix-mcp-eyes.mts: a small Electron program that nobody sees, with the closed page of the app that plays a copy of a piece and takes pictures (src/interactive/look).
import { readFile, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';
import * as electron from 'electron';
import { createLook } from '../packages/ix-scene/src/try-page/host.ts';

const { app, protocol } = electron, [page, root] = process.argv.slice(-2) as [string, string];
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, stream: true, corsEnabled: true, supportFetchAPI: true } }]);
// Drawn by the processor: what is tried here cannot stop the graphics card of the PC. IX_ANGLE=d3d11 takes the card.
app.commandLine.appendSwitch('use-angle', process.env.IX_ANGLE ?? 'd3d11-warp');
app.on('window-all-closed', () => {});
void app.whenReady().then(() => {
  // Only what lies in `assets` of this one project, and no link that leads out of it.
  const read = async (file: string) => { const base = await realpath(join(root, 'assets')), p = await realpath(join(root, ...file.split('/'))); if (!p.startsWith(base + sep)) throw new Error('outside'); return readFile(p); };
  const looks = createLook({ electron, page, read }), stops = new Map<number, AbortController>();
  process.on('disconnect', () => { looks.stop(); app.quit(); });
  process.on('message', x => {
    const m = x as { id: number; ask?: object; stop?: true };
    if (m.stop) { stops.get(m.id)?.abort(); return; }
    const stop = new AbortController(); stops.set(m.id, stop);
    void looks.look(m.ask!, stop.signal).then(r => { stops.delete(m.id); process.send?.({ id: m.id, is: { ...r, ...(r.png && { png: Buffer.from(r.png).toString('base64') }) } }); });
  });
  process.send!({ ready: true });
});
