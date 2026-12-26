// ModelParts: which part is selected. The page knows the model and says what was tapped and where a part is; here is decided what counts, so that logic and fingers have one word.
import type { NodeDef, Ref, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';

export const MODEL_PARTS = 'artlux/model-parts@1';
interface Chosen { part: string; which: number; select: string; x: number; y: number; z: number; size: number; parts: Value; /** Its place is known, and *Selected* has fired. */ told: boolean }
const NONE: Chosen = { part: '', which: -1, select: '', x: 0, y: 0, z: 0, size: 0, parts: [], told: true };

/** The words after "Name:". Large and small letters are the same here; a part without a line has none. */
export function wordsOf(all: Value | undefined, part: string): string {
  if (typeof all !== 'string' || !part) return '';
  const want = part.toLowerCase(); for (const l of all.split('\n')) { const s = l.trim(); if (s.slice(0, want.length).toLowerCase() === want && /^\s*:/.test(s.slice(want.length))) return s.slice(want.length).replace(/^\s*:\s*/, ''); }
  return '';
}

export const PARTS_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = { [MODEL_PARTS]: { live: true, create: () => null, update: (ctx, i, m: Chosen | null) => {
  const s = { ...m ?? NONE }, fire: Fire = [], select = typeof i.Select === 'string' ? i.Select.trim() : '';
  const choose = (part: string, which: number): void => { if (part === s.part && (which === s.which || !part)) return; Object.assign(s, { part, which: part ? which : -1, told: !part }); if (!part) fire.push({ pin: 'Cleared' }); };
  if (!m) Object.assign(s, { select, part: select, told: !select }); else if (select !== s.select) { s.select = select; choose(select, -1); }
  if (ctx.gave && Array.isArray(ctx.gave.Parts)) s.parts = ctx.gave.Parts.filter(p => typeof p === 'string') as unknown as Value;
  const a = ctx.gave?.Answer;
  if (Array.isArray(a) && typeof a[0] === 'string' && a.slice(1, 7).every(v => typeof v === 'number' && Number.isFinite(v))) {
    const [part, which, x, y, z, size, tapped] = a as unknown as [string, number, number, number, number, number, number];
    if (tapped === 1) choose(part, which);
    // Of the part before it, or a late word: not used.
    if (part && part === s.part && which === s.which) { Object.assign(s, { x, y, z, size }); if (!s.told) { s.told = true; fire.push({ pin: 'Selected', data: part }); } }
  }
  if (ctx.events.some(e => e.pin === 'Clear')) choose('', -1);
  const entity: Ref = { kind: 'ref', of: 'entity', run: ctx.run, node: ctx.node };
  return { out: { Entity: entity as unknown as Value, Part: s.part, Text: wordsOf(i.Words, s.part), X: s.x, Y: s.y, Z: s.z, Size: s.size, Which: s.which, Parts: s.parts, Answer: [] }, memory: s, fire };
} } };
/** What the page is told beside the inputs. */
export const chosenOf = (out: Record<string, Value>): Record<string, Value> => ({ '#part': out.Part ?? '', '#which': out.Which ?? -1 });
