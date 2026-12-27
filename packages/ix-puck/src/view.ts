// How one looks at the designer. Never saved in the project; the host may keep it on this PC, and then it may be older than this program.
import type { Id, Point, Project } from '@artlux/ix-contracts';

/** A place to try. `other`: the second puck, when one wants it there too. */
export interface Stand { at: Point; other: Point | null }
/** Which page one looked at, so that the view finds it again: `state` of the Automata that it is, and those before it, the last one first. */
export interface Trail { part: Id | null; state: Id | null; before: readonly string[] }
export const trailOf = (t: Trail, part: Id | null, page: string, state: Id | null): Trail => { const before = t.part === part ? t.before : []; return before[0] === page && t.state === state && t.part === part ? t : { part, state, before: [page, ...before.filter(p => p !== page)].slice(0, 12) }; };
/** The page that was asked for has gone. It has another name now (an undo, or the canvas), or it is no more: then the one that was seen before it. */
export const pageNow = (asked: string | null, names: readonly string[], states: Record<Id, { name: string }>, t: Trail): string => (asked !== null && names.includes(asked) ? asked : (t.state !== null && Object.hasOwn(states, t.state) && names.includes(states[t.state]!.name) ? states[t.state]!.name : undefined) ?? t.before.find(p => names.includes(p)) ?? names[0]!);
/** `zoom`: pixels for one mm, null = all of the page. */
export interface DesignView { part: Id | null; page: string | null; zoom: number | null; try: boolean; /** Not to be changed by accident: `<puck UI>/<node>`. */ locked: string[]; /** Tried at this place of the table. Null: the page by itself, to be changed. */ stand: Stand | null }
export const startDesign = (): DesignView => ({ part: null, page: null, zoom: null, try: false, locked: [], stand: null });
const spot = (v: unknown): v is Point => !!v && typeof v === 'object' && Number.isFinite((v as Point).x) && Number.isFinite((v as Point).y);
/** A kept view may lack what came later, or be damaged: what is missing is as on the first day, and nothing stops the designer. */
export function viewOf(kept: Partial<DesignView> | null | undefined): DesignView {
  const v = { ...startDesign(), ...kept }, s = v.stand;
  return { part: typeof v.part === 'string' ? v.part : null, page: typeof v.page === 'string' ? v.page : null, zoom: typeof v.zoom === 'number' && v.zoom > 0 && v.zoom < 100 ? v.zoom : null, try: v.try === true,
    locked: Array.isArray(v.locked) ? v.locked.filter(l => typeof l === 'string') : [], stand: s && spot(s.at) ? { at: s.at, other: spot(s.other) ? s.other : null } : null };
}
/** A picture lies under the pucks. What a puck does there happens far from it, so one sees the whole table until one asks for more; without one the page of the puck is all there is, and it opens near it. */
export const hasScene = (p: Project): boolean => p.root.wires.some(w => w.to[1] === 'Background' && !!p.root.nodes[w.to[0]]?.use.startsWith('artlux/table@'));
