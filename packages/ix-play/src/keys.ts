// A barcode reader types like a keyboard, only much faster than a person: from letters and their times to codes. No clock here: the times are handed in.
import { CODE_GAP_MS, MAX_BARCODE } from '@artlux/ix-contracts';
import type { Ms } from '@artlux/ix-contracts';

/** What has come of a code. `long`: more letters than a code has, so whatever ends it, it is none. */
export interface ReaderState { text: string; at: Ms; long?: true }
export const startReader = (): ReaderState => ({ text: '', at: 0 });
/** `key`: as the browser names it (`KeyboardEvent.key`): the character, or a name such as `Enter` or `Shift`. `t`: when it went down. */
export function readKey(was: ReaderState, key: string, t: Ms): { reader: ReaderState; code?: string } {
  const goesOn = was.text !== '' && t - was.at < CODE_GAP_MS;
  if (key === 'Enter') return { reader: startReader(), ...(goesOn && !was.long && { code: was.text }) };
  // A reader holds Shift for a capital letter: that and every other named key is no letter, and ends nothing.
  if ([...key].length !== 1) return { reader: was };
  if (!goesOn) return { reader: { text: key, at: t } };
  return { reader: was.long || was.text.length >= MAX_BARCODE ? { text: was.text, at: t, long: true } : { text: was.text + key, at: t } };
}
