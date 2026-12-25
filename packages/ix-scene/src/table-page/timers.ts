// Which timers run. A scene that is saved is made again, but its old `setInterval` would go on beside the new one until the page goes.
let theirs = false;
const real = window.setInterval.bind(window) as (f: () => void, ms: number) => number;
/** Ours. */
export const every = real;
/** Has a scene set one? Then only a new page is rid of it. */
export const leftTimers = (): boolean => theirs;
window.setInterval = ((f: () => void, ms: number, ...rest: []) => { theirs = true; return real(() => f(...rest), ms); }) as unknown as typeof window.setInterval;
