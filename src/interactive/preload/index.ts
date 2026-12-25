import { contextBridge, ipcRenderer } from 'electron';
import { TABLE_PORT } from './bridge.ts';
import type { Bridge } from './bridge.ts';

const ask = (name: string) => (...a: unknown[]) => ipcRenderer.invoke(`ix:${name}`, ...a), tell = (name: string) => (...a: unknown[]) => ipcRenderer.send(`ix:${name}`, ...a);
const on = (name: string) => (f: (x: never) => void) => { ipcRenderer.removeAllListeners(`ix:${name}`); ipcRenderer.on(`ix:${name}`, (_e, x) => f(x as never)); };
const bridge = {
  boot: ask('boot'), recover: ask('recover'), discard: ask('discard'), start: ask('start'), open: ask('open'), save: ask('save'), drop: ask('drop'), back: ask('back'), forget: ask('forget'),
  keep: tell('keep'), view: tell('view'), lessons: tell('lessons'), table: tell('table'), menu: tell('menu'), heard: tell('heard'), leave: tell('leave'), room: tell('room'), frame: tell('frame'), output: tell('output'),
  onCommand: on('command'), onTrouble: on('trouble'), onOutputs: on('outputs'),
  asset: ask('asset'), bring: ask('bring'), stopBring: tell('stop-bring'), onBring: on('bringing'), onAssets: on('assets'), endTable: ask('end-table'), widgets: ask('widgets'), calibrate: ask('calibrate'),
  onTable: on('table-page'), tableReady: tell('table-ready'), tableDead: tell('table-dead'),
  claude: ask('claude'), tellClaude: tell('claude-said'), onClaude: on('claude'), onClaudeAsk: on('claude-ask'),
} as Bridge;
contextBridge.exposeInMainWorld('ix', bridge);
// Only from this window itself: the page of the table stands in a frame in it, and may not pose as the visit.
window.addEventListener('message', e => { if (e.source === window && e.data === TABLE_PORT && e.ports[0]) ipcRenderer.postMessage('ix:table-port', null, [e.ports[0]]); });
