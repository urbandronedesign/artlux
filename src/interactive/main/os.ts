// Where the systems differ, in one place. The app runs on Windows, macOS and Linux; the native engine only on Windows.
export const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
/** A path to compare or to name something after. On Linux `Piece` and `piece` are two folders; elsewhere they are one. */
export const fold = (path: string): string => (WIN || MAC ? path.toLowerCase() : path);
/** The key that goes with a letter for a command: Ctrl, and Cmd on a Mac. */
export const mod = (i: { control: boolean; meta: boolean }): boolean => (MAC ? i.meta : i.control);
