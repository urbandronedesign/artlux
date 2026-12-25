// A page whose process has ended, and nobody was told.
// Chromium hears it from a pipe that breaks. On Windows a program that Node starts in the very moment in which a page starts (the engine, when a show begins) gets the other end of that pipe along with everything else, and holds it as long as it runs: the page is dead, `render-process-gone` never comes, and its last picture stands in the room for ever.
import type { WebContents } from 'electron';

const LOOK = 1000;
/** Another origin, so another process: a page of the same one would be sent to the dead one. */
const AWAY = 'data:text/html,';
const ended = (pid: number): boolean => { try { process.kill(pid, 0); return false; } catch (e) { return (e as NodeJS.ErrnoException).code === 'ESRCH'; } };

/** Looks after the process itself. What Electron did not say is then said in its place, and whoever listens to it goes on as always. */
export function unseen(c: WebContents): void {
  let last = 0;
  const t = setInterval(() => {
    if (c.isDestroyed()) { clearInterval(t); return; }
    const pid = c.getOSProcessId();
    if (!pid || c.isCrashed() || !ended(pid)) { last = 0; return; }
    // Once is no proof: the word of Electron may be on its way.
    if (last !== pid) { last = pid; return; }
    last = 0;
    const say = () => { if (!c.isDestroyed()) c.emit('render-process-gone', {}, { reason: 'killed', exitCode: -1 }); };
    void c.loadURL(AWAY).then(say, say);
  }, LOOK);
  c.once('destroyed', () => clearInterval(t));
}
