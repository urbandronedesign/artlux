// The proposal that waits for a person, and what the assistant has read. One per editor window; nothing of it is ever saved.
import { useSyncExternalStore } from 'react';
import type { Proposal } from './proposals';

export interface Waiting extends Proposal { /** Counts up, so a card knows that it shows another proposal. */ n: number; replaced: boolean }
let waiting: Waiting | null = null, last: string | null = null, read: string | null = null, n = 0;
const subs = new Set<() => void>();
const set = (w: Waiting | null): void => { waiting = w; subs.forEach((f) => f()); };

export const show = (p: Proposal): void => set({ ...p, n: ++n, replaced: waiting !== null });
/** `how`: one sentence for the assistant, told once with its next question. */
export const settle = (how: string): void => { last = how; set(null); };
export const current = (): Waiting | null => waiting;
export const takeLast = (): string | null => { const l = last; last = null; return l; };
/** A change is proposed only to a project that was read: the mark of what `look` or `check` last saw. */
export const setRead = (mark: string): void => { read = mark; };
export const wasRead = (): string | null => read;
export const useWaiting = (): Waiting | null => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, current);
