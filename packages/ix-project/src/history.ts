// Undo and redo. Projects are immutable and share what did not change, so keeping whole ones costs little.
import type { Project } from '@artlux/ix-contracts';

export const HISTORY_LIMIT = 200;
export interface History { past: Project[]; now: Project; future: Project[]; /** The gesture that is still open. */ merge?: string }

export const createHistory = (project: Project): History => ({ past: [], now: project, future: [] });

/** `merge`: all steps with the same key, one after the other, are one step to undo (a drag). */
export function did(h: History, project: Project, merge?: string): History {
  if (project === h.now) return h;
  if (merge !== undefined && h.merge === merge && h.past.length) return { past: h.past, now: project, future: [], merge };
  const past = [...h.past, h.now].slice(-HISTORY_LIMIT);
  return merge === undefined ? { past, now: project, future: [] } : { past, now: project, future: [], merge };
}
export function undo(h: History): History {
  const now = h.past.at(-1);
  return now ? { past: h.past.slice(0, -1), now, future: [h.now, ...h.future] } : h;
}
export function redo(h: History): History {
  const [now, ...future] = h.future;
  return now ? { past: [...h.past, h.now], now, future } : h;
}
