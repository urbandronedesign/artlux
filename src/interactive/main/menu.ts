import { Menu } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import type { Command, Recent } from '../preload/bridge.ts';
import { APP_NAME } from './identity.ts';
import { MAC } from './os.ts';
import own from '../version.json';

export interface Can { save: boolean; /** What was not saved is kept, for the project that is open. */ back?: boolean; undo: boolean; redo: boolean }
/** `&&`: a single `&` in a menu underlines the next letter. */
const plain = (s: string) => s.replace(/&/g, '&&');
export function setMenu(can: Can, recent: Recent[], send: (c: Command) => void, clear: () => void): void {
  const item = (id: Command & string, label: string, accelerator: string, enabled = true, more: MenuItemConstructorOptions = {}): MenuItemConstructorOptions => ({ id, label, accelerator, enabled, click: () => send(id), ...more });
  // These only show their keys: the window hears them itself. A Mac gives the menu every key the page has left alone, so there a step may come from here: the window then asks first whether one is in a text field. Undo belongs to the text in a text field, and a save must be heard in the window of the table too, and once.
  const shown = { registerAccelerator: false };
  // Drawn by the page: a message box of Windows is always white. `app.getVersion()` is that of Electron until the app is packaged.
  const about: MenuItemConstructorOptions = { id: 'about', label: `About ${APP_NAME}`, click: () => send({ about: own.version }) };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    // macOS shows the first menu under the name of the app, whatever it is; Quit is in it.
    ...MAC ? [{ label: APP_NAME, submenu: [about, { type: 'separator' as const }, { role: 'services' as const }, { type: 'separator' as const }, { role: 'hide' as const }, { role: 'hideOthers' as const }, { role: 'unhide' as const }, { type: 'separator' as const }, { role: 'quit' as const }] }] : [],
    { label: '&File', submenu: [
      item('new', 'New', 'CmdOrCtrl+N'), item('open', 'Open…', 'CmdOrCtrl+O'),
      { id: 'recent', label: 'Open Recent', enabled: recent.length > 0, submenu: [...recent.map((r): MenuItemConstructorOptions => ({ label: plain(`${r.name}   ${r.path}`), click: () => send({ open: r.path }) })), { type: 'separator' }, { label: 'Clear this list', click: clear }] },
      item('example', 'Open the Example', ''), { type: 'separator' },
      item('save', 'Save', 'CmdOrCtrl+S', can.save, shown), item('saveAs', 'Save As…', 'CmdOrCtrl+Shift+S', can.save, shown), item('back', 'Bring back what was not saved', '', can.save && !!can.back),
      ...MAC ? [] : [{ type: 'separator' as const }, { id: 'quit', label: 'Quit', accelerator: 'Ctrl+Q', role: 'quit' as const }],
    ] },
    { label: '&Edit', submenu: [item('undo', 'Undo', 'CmdOrCtrl+Z', can.undo, shown), item('redo', 'Redo', MAC ? 'Cmd+Shift+Z' : 'Ctrl+Y', can.redo, shown), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, ...MAC ? [{ role: 'selectAll' as const }] : []] },
    { label: '&View', submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
    ...MAC ? [] : [{ label: '&Help', submenu: [about] }],
  ]));
}
