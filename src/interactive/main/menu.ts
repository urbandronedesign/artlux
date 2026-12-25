import { Menu } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import type { Command, Recent } from '../preload/bridge.ts';

export interface Can { save: boolean; /** What was not saved is kept, for the project that is open. */ back?: boolean; undo: boolean; redo: boolean }
/** `&&`: a single `&` in a menu underlines the next letter. */
const plain = (s: string) => s.replace(/&/g, '&&');
export function setMenu(can: Can, recent: Recent[], send: (c: Command) => void, clear: () => void): void {
  const item = (id: Command & string, label: string, accelerator: string, enabled = true, more: MenuItemConstructorOptions = {}): MenuItemConstructorOptions => ({ id, label, accelerator, enabled, click: () => send(id), ...more });
  // These only show their keys: the window hears them itself. Undo belongs to the text in a text field, and a save must be heard in the window of the table too, and once.
  const shown = { registerAccelerator: false };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '&File', submenu: [
      item('new', 'New', 'Ctrl+N'), item('open', 'Open…', 'Ctrl+O'),
      { id: 'recent', label: 'Open Recent', enabled: recent.length > 0, submenu: [...recent.map((r): MenuItemConstructorOptions => ({ label: plain(`${r.name}   ${r.path}`), click: () => send({ open: r.path }) })), { type: 'separator' }, { label: 'Clear this list', click: clear }] },
      item('example', 'Open the Example', ''), { type: 'separator' },
      item('save', 'Save', 'Ctrl+S', can.save, shown), item('saveAs', 'Save As…', 'Ctrl+Shift+S', can.save, shown), item('back', 'Bring back what was not saved', '', can.save && !!can.back), { type: 'separator' },
      { id: 'quit', label: 'Quit', accelerator: 'Ctrl+Q', role: 'quit' },
    ] },
    { label: '&Edit', submenu: [item('undo', 'Undo', 'Ctrl+Z', can.undo, shown), item('redo', 'Redo', 'Ctrl+Y', can.redo, shown), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }] },
    { label: '&View', submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
  ]));
}
