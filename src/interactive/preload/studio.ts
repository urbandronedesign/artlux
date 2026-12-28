// The studio, the hidden page where the nodes that draw make their pictures. As the table in the room (table.ts): it runs code of the project, so it gets nothing but one port to the visit, and one to the page of the outputs where that draws the room (browser-output.ts).
import { ipcRenderer } from 'electron';
import { HELLO, OUT, PORT, SENT } from '@artlux/ix-scene/studio-link';

window.addEventListener('message', e => { if (e.source === window && e.data === HELLO) ipcRenderer.send('ix-studio:hello'); });
for (const [on, word] of [['ix-studio:port', PORT], ['ix-studio:out', OUT], ['ix-studio:sent', SENT]] as const) ipcRenderer.on(on, e => { window.postMessage(word, 'app://studio', [...e.ports]); });
