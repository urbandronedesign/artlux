// Where the buttons of blocks lie on the table. No page: the same project and image always give the same places.
import type { Graph, Id, Project, RunId } from '@artlux/ix-contracts';
import { blockButtons } from '@artlux/ix-play';
import { nearestSide, pageAngle, thingsOf } from './layout.ts';
import type { Side, Table, Thing } from './layout.ts';
import type { Frame } from './shown.ts';

const GAP = 8, EDGE = 12, NONE: Lying[] = [], NOBODY: ReadonlySet<string> = new Set();
/** `x`, `y`: its middle on the table, in mm from the top left corner. */
export interface Lying { key: string; run: RunId; node: Id; thing: Thing; x: number; y: number }

/** All of them face the side that is nearest to the middle. */
export const facing = (table: Table, sides?: readonly Side[]): number => pageAngle('Nearest side', { angle: 0, turned: 0 }, nearestSide({ x: table.w / 2, y: table.h / 2 }, table, sides));

/**
 * Where each one lies. *Place* counts from the top left corner; without one they stand in a row in the middle. Two copies of a block have the
 * same place: the later one goes beside the first. What lies keeps its place while it is there, so nothing moves under a finger when another block ends.
 * One whose text has grown stays too, unless it now lies on another one or over the edge. `held`: a finger is down on these, so they wait for that until it lifts.
 */
export function createLying() {
  let of: { project: Project; w: number; h: number; across: boolean } | null = null, places = new Map<string, { x: number; y: number; w: number; h: number }>(), list = NONE, said = '';
  return (project: Project, f: Frame | null, table: Table, sides?: readonly Side[], held: ReadonlySet<string> = NOBODY): Lying[] => {
    // Read from the left or the right they lie across, so wide is high.
    const across = facing(table, sides) % 180 !== 0;
    if (of?.project !== project || of.w !== table.w || of.h !== table.h || of.across !== across) { of = { project, w: table.w, h: table.h, across }; places = new Map(); said = ''; }
    const now = f ? blockButtons(project, f.visit, f.values) : [], text = JSON.stringify(now.map(b => [b, f!.values[`${b.run}/${b.node}`], held.has(`${b.run}/${b.node}`)]));
    if (text === said) return list;
    said = text;
    const all = now.map(b => {
      const part = f!.visit.runs[b.run]!.part, node = (part === 'root' ? project.root : project.blocks[part.slice(6)]!.graph).nodes[b.node]!, { 'On Page': _, In: __, ...set } = node.set ?? {};
      const alone: Graph = { nodes: { [b.node]: { ...node, set } }, wires: [] }, thing = thingsOf(project, alone, '', () => f!.values[`${b.run}/${b.node}`])[0]!;
      return { key: `${b.run}/${b.node}`, run: b.run, node: b.node, thing, own: thing.own, w: across ? thing.h : thing.w, h: across ? thing.w : thing.h };
    });
    const was = places; places = new Map();
    const lies: { x: number; y: number; w: number; h: number }[] = [];
    for (const b of all) { const p = was.get(b.key); if (!p) continue; const fits = p.w >= b.w && p.h >= b.h, now = { ...p, w: b.w, h: b.h }; if (fits || held.has(b.key)) { places.set(b.key, fits ? now : p); lies.push(now); } }
    const fresh = all.filter(b => !places.has(b.key)), grown = fresh.filter(b => was.has(b.key)), free = fresh.filter(b => !grown.includes(b) && !b.own.x && !b.own.y), row = free.reduce((s, b) => s + b.w + GAP, -GAP);
    let from = table.w / 2 - row / 2;
    for (const b of [...grown, ...fresh.filter(b => !grown.includes(b) && !free.includes(b)), ...free]) {
      const { w, h } = b, at = was.get(b.key) ?? b.own, keep = (v: number, half: number, end: number) => Math.min(Math.max(EDGE + half, v), Math.max(EDGE + half, end - EDGE - half));
      const mine = free.includes(b), start = keep(mine ? from + w / 2 : at.x, w / 2, table.w); let x = start, y = keep(mine ? table.h / 2 : at.y, h / 2, table.h);
      if (mine) from += w + GAP;
      // To the right until nothing is in the way, then a row lower. Each step passes one of them, so it ends.
      for (let k = 0; k < 500; k++) {
        const o = lies.find(o => Math.abs(o.x - x) < (o.w + w) / 2 + GAP - 0.01 && Math.abs(o.y - y) < (o.h + h) / 2 + GAP - 0.01);
        if (!o) break;
        x = o.x + (o.w + w) / 2 + GAP;
        if (x > table.w - EDGE - w / 2) { x = EDGE + w / 2; y += h + GAP; if (y > table.h - EDGE - h / 2) y = EDGE + h / 2; }
      }
      places.set(b.key, { x, y, w, h }); lies.push({ x, y, w, h });
    }
    return list = all.map(({ key, run, node, thing }) => { const { x, y } = places.get(key)!; return { key, run, node, thing, x, y }; });
  };
}
