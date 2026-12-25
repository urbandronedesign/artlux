// Where the systems differ, in one place. The app runs on Windows, macOS and Linux; the native engine only on Windows.
export const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
/** A path to compare or to name something after. On Linux `Piece` and `piece` are two folders; elsewhere they are one. */
export const fold = (path: string): string => (WIN || MAC ? path.toLowerCase() : path);
/**
 * Linux with Wayland: no app may say there where its windows stand, and the outputs must stand on their monitors. Through X11 it may, but Chromium has chosen before our first line runs, so the app must start once more with this word.
 * The words for that start; null: go on as we are. Without DISPLAY there is no X11 to go through. An AppImage started by a double click takes no such word from its package.
 */
export const throughX11 = (platform: string, env: Record<string, string | undefined>, argv: readonly string[]): string[] | null =>
  (platform === 'linux' && env.WAYLAND_DISPLAY && env.DISPLAY && !argv.some(a => a.startsWith('--ozone-platform=')) ? [...argv.slice(1), '--ozone-platform=x11'] : null);
/** The key that goes with a letter for a command: Ctrl, and Cmd on a Mac. */
export const mod = (i: { control: boolean; meta: boolean }): boolean => (MAC ? i.meta : i.control);
