// The signatures of show.js. test/hours.test.ts holds the values to them.
import type { Recurring } from './types.ts';
export function describeRepeat(e: Recurring): string;
export function describeWhen(t: number | null, now: Date): string;
export function isSpent(e: Recurring, now: Date): boolean;
export function lastOccurrence(e: Recurring, now: Date): number | null;
export function nextOccurrence(e: Recurring, now: Date): number | null;
/** Minutes since midnight. */
export function parseHM(t: string): number | null;
/** The month counts from 0. */
export function parseYMD(s: string): [number, number, number] | null;
export function repeatOf(e: Recurring): 'daily' | 'weekly' | 'once';
