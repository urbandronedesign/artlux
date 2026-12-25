// The studio, the hidden page where the nodes that draw make their pictures. As the table in the room (table.ts): it runs code of the project, so it gets nothing but one port to the visit.
import { ipcRenderer } from 'electron';
import { HELLO, PORT } from '@artlux/ix-scene/studio-link';

window.addEventListener('message', e => { if (e.source === window && e.data === HELLO) ipcRenderer.send('ix-studio:hello'); });
ipcRenderer.on('ix-studio:port', e => { window.postMessage(PORT, 'app://studio', [...e.ports]); });
