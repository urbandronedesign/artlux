// The window of the table in the room. Its page runs the 3D scenes of the project, so it gets nothing from here but one port, that leads to the visit in the window of the app.
import { ipcRenderer } from 'electron';
import { HELLO, PORT } from '@artlux/ix-scene/table-link';

window.addEventListener('message', e => { if (e.source === window && e.data === HELLO) ipcRenderer.send('ix-table:hello'); });
ipcRenderer.on('ix-table:port', e => { window.postMessage(PORT, 'app://table', [...e.ports]); });
