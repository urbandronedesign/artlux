// The signatures of show.js. test/show.test.ts holds the values to them.
import type { Recurring } from '@artlux/ix-show';
export function toSvg(text: string, opts?: { ecl?: 0 | 1 | 2 | 3; quiet?: number; size?: number }): string;
export function repeatOf(e: Recurring): 'daily' | 'weekly' | 'once';
/** Minutes since midnight, or null. */
export function parseHM(t: string): number | null;
export function parseYMD(s: string): [number, number, number] | null;
export function ymd(d: Date): string;
export function hm(d: Date): string;
