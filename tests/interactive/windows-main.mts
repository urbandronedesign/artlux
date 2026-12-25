// The windows of the app for the studio and the table, with a page that does what code of a project should not. Started by windows.cjs, in a profile of its own.
import { app, BrowserWindow, MessageChannelMain, protocol, session } from 'electron';
import { join } from 'node:path';
import { createStudio } from '../../src/interactive/main/studio.ts';
import { createTable } from '../../src/interactive/main/table.ts';
import { HELLO as STUDIO } from '@artlux/ix-scene/studio-link';
import { HELLO as TABLE } from '@artlux/ix-scene/table-link';

app.disableHardwareAcceleration();
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }]);
const out: Record<string, unknown> = {}, thrown: string[] = [], wait = (ms: number) => new Promise(q => setTimeout(q, ms));
process.on('uncaughtException', e => thrown.push(e.message));
app.on('window-all-closed', () => {});
void app.whenReady().then(async () => {
  const pages = (hello: string, what: string) => { const s = session.fromPartition(what); s.protocol.handle('app', () => new Response(`<!doctype html><body><script>addEventListener('message', e => { if (e.ports.length) setTimeout(() => { location.reload(); setTimeout(() => { location.href = 'app://${what}/other'; }, 300); }, 100); }); postMessage(${JSON.stringify(hello)}, '*');</script></body>`, { headers: { 'content-type': 'text/html' } })); return s; };
  const until = async (f: () => boolean) => { for (let k = 0; k < 100 && !f(); k++) await wait(50); await wait(100); };
  const port = () => { const c = new MessageChannelMain(); c.port1.start(); return c.port2; }, count = (l: string[], w: string) => l.filter(x => x === w).length;

  const said: string[] = [], studio = createStudio({ preload: join(__dirname, 'studio.js'), session: pages(STUDIO, 'studio'), tell: w => { said.push(w); if (w === 'wants') studio.port(port()); }, gone: () => said.push('gone') });
  studio.want(true); await until(() => said.length > 0); await wait(1500); out.studioStays = [...said];
  studio.dead(); await until(() => count(said, 'wants') === 2); out.studioDead = [...said];
  const shut = async () => { void BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript('window.close()').catch(() => {}); while (BrowserWindow.getAllWindows().length) await wait(2); };
  await shut(); studio.sheet({ n: 1, width: 640, height: 360, places: [] }); studio.dead();
  await until(() => count(said, 'wants') === 3); studio.sheet(null); studio.want(true); out.studioGone = [...said];
  studio.stop(); studio.dead(); studio.stop(); await wait(300); out.studioStop = BrowserWindow.getAllWindows().length;

  const heard: string[] = [], table = createTable({ hidden: true, preload: join(__dirname, 'table.js'), session: (tablePages => () => tablePages)(pages(TABLE, 'table')), icon: '', escape() {}, key() {}, closing: () => false, tell: w => { heard.push(w); if (w === 'wants') table.port(0, port()); }, on: e => { if (e.kind !== 'place' || e.place === null) heard.push(JSON.stringify(e)); } });
  table.show({ title: 'T', full: null, place: { x: 100, y: 100, width: 640, height: 360 }, wide: 16 / 9 } as never);
  await until(() => heard.length > 0); await wait(1500); out.tableStays = [...heard];
  table.empty(); await wait(700); out.tableEmpty = [BrowserWindow.getAllWindows()[0]!.webContents.getURL(), ...heard];
  table.ready(0); await until(() => count(heard, 'wants') === 2); out.tableReady = [...heard];
  await shut(); table.front(); table.dead(0); await until(() => count(heard, 'wants') === 3); out.tableGone = [...heard];
  table.show(null); out.thrown = thrown;
  process.send!(out, () => app.exit(0));
});
