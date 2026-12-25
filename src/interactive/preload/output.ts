// The page that draws the outputs (packages/ix-browser). It runs no code of a project, and still gets nothing but one port to the main process.
import { ipcRenderer } from 'electron';
import { HELLO, PORT } from '@artlux/ix-browser/wire';

window.addEventListener('message', e => { if (e.source === window && e.data === HELLO) ipcRenderer.send('ix-output:hello'); });
ipcRenderer.on('ix-output:port', e => { window.postMessage(PORT, 'app://output', [...e.ports]); });
