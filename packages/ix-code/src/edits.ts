// For who mounts the page: what it gives back, as edits of the project. Pure.
import { codeScene } from '@artlux/ix-contracts';
import type { Edit, Id, Space, Value } from '@artlux/ix-contracts';

/** The five settings of a *ThreeJS*, always all of them. */
export interface CodeSettings { Code: string; Pins: string; Space: Space; Width: number; Height: number }
/** As they are in the node, whatever stands there. */
export function codeSettings(set: Record<string, Value> | undefined): CodeSettings { const s = codeScene(set); return { Code: s.code, Pins: typeof set?.Pins === 'string' ? set.Pins : '', Space: s.space, Width: s.width, Height: s.height }; }
/** Only what is different. Code comes last: a reader of the edits meets the pins before the code that needs them. */
export function settingEdits(graph: string, id: Id, was: CodeSettings, now: CodeSettings): Edit[] {
  return (['Space', 'Width', 'Height', 'Pins', 'Code'] as const).filter(name => was[name] !== now[name]).map(name => ({ do: 'setSetting', graph, id, name, value: now[name] }));
}
