// The keys of the windows in the room, for the node KeyIn (plans/artlux-interactive/key-in.md): the table and the outputs, whose pages have no way out, so each is
// asked here before its page gets a key. The window of the app hears its own (renderer/keys.ts), where it knows whether somebody types. Only our own windows:
// no global shortcut and no hook on other programs, and nothing of it is written anywhere.
// The outputs that the engine draws (Windows) are windows of another process, and it takes no keys: after a click on one, the keyboard is not ours to hear.
import { app, BrowserWindow } from 'electron';
import type { WebContents } from 'electron';
import type { KeyMsg } from '../preload/bridge.ts';

export function watchKeys(o: { /** The window of the app. */ app: () => WebContents | null; give: (m: KeyMsg) => void }): void {
  app.on('web-contents-created', (_e, c) => c.on('before-input-event', (_ev, i) => {
    if (c === o.app() || i.type !== 'keyDown' && i.type !== 'keyUp') return;
    o.give({ key: i.key, code: i.code, down: i.type === 'keyDown', repeat: i.isAutoRepeat, control: i.control, alt: i.alt, meta: i.meta, t: performance.now() });
  }));
  let away = false;
  // Between two windows of the app one loses the keyboard a moment before the other has it.
  const look = () => setImmediate(() => { const now = BrowserWindow.getFocusedWindow() === null; if (now !== away) o.give({ away: away = now }); });
  app.on('browser-window-blur', look);
  app.on('browser-window-focus', () => { if (away) o.give({ away: away = false }); });
}
