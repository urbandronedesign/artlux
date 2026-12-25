// What goes into the closed test, and what comes back. The same shapes as TryScene and Tried of ix-mcp. Pure.
import { fitsPin } from '@artlux/ix-contracts';
import type { CodeScene, PinSpec, Value } from '@artlux/ix-contracts';
import { plain } from '../file.ts';

export interface TryScene extends CodeScene { /** `artlux/three@1`, `artlux/shader@1` or `artlux/shader-material@1`. */ use: string; inputs: PinSpec[]; outputs: PinSpec[]; events: string[] }
export interface Tried { ok: boolean; problems: { text: string; line?: number }[]; /** PNG, 512 pixels wide at most. */ png?: Uint8Array; outputs?: Record<string, Value> }

/** Words of the code may carry something out, so they are few and short: enough for a fault with its line. */
const MANY = 12, LONG = 400, VALUE = 1000, LARGE = 1_500_000, MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The page has run code that nobody has read, and may say anything. Only what has the right shape goes on. */
export function readTried(x: unknown, scene: TryScene): Tried {
  const r = (typeof x === 'object' && x !== null ? x : {}) as { ok?: unknown; problems?: unknown; png?: unknown; outputs?: unknown }, out: Tried = { ok: r.ok === true, problems: [] };
  for (const p of Array.isArray(r.problems) ? r.problems.slice(0, MANY) as { text?: unknown; line?: unknown }[] : []) if (typeof p?.text === 'string') out.problems.push({ text: p.text.slice(0, LONG), ...(Number.isInteger(p.line) && (p.line as number) > 0 && { line: p.line as number }) });
  if (typeof r.png === 'string' && r.png.length < LARGE * 1.4) { const b = new Uint8Array(Buffer.from(r.png, 'base64')); if (b.length <= LARGE && MAGIC.every((v, i) => b[i] === v)) out.png = b; }
  if (typeof r.outputs === 'object' && r.outputs !== null) { const all: Record<string, Value> = {}; for (const o of scene.outputs) { const v = Object.hasOwn(r.outputs, o.name) ? (r.outputs as Record<string, unknown>)[o.name] : undefined; if (v === undefined || !fitsPin(v, o) || !plain(v)) continue; if (JSON.stringify(v).length > VALUE) out.problems.push({ text: `Its output "${o.name}" is longer than ${VALUE} letters, so it is not shown here.` }); else all[o.name] = v; } out.outputs = all; }
  if (!out.ok && !out.problems.length) out.problems.push({ text: 'The test ended without a word.' });
  return out;
}
