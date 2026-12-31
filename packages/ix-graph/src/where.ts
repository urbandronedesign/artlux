// The setting *Where* of the nodes that hear the sensor. Its rule stands here alone. In a file of its own and not in tracking.ts: that one takes
// the code of the nodes in, and they ask this, so each would need the other.
import type { NodeCtx, NumberedArea } from '@artlux/ix-contracts';

const NO_SENSOR = 'no sensor yet: on the page Controls, People, simulated people can walk';
/**
 * The area that a node listens to, by the name in *Where*. `kind`: which one an empty name means, the first floor or the first wall for hands.
 * A room with a wall alone gives the wall for people too. The simulated floor (`all`) stands for every floor that is named, never for a wall.
 * `problem`: the sentence for the author, when there is one. `quiet`: nothing is wrong, nobody came yet (`area.waits`). Somebody who is told of is there only while `area.heard`.
 */
export function areaFor(ctx: NodeCtx, kind: 'people' | 'touch'): { area?: NumberedArea; problem?: string; quiet?: true } {
  const facts = ctx.people, l = Object.values(facts ?? {}), first = l[0], where = String(ctx.set.Where ?? '').trim();
  const area = where ? (Object.hasOwn(facts ?? {}, where) ? facts![where] : kind === 'people' && first?.all ? first : undefined)
    : l.find(a => !a.touch === (kind === 'people')) ?? (kind === 'people' ? first : undefined);
  // Nobody can tell, as when a piece is only tried: nothing to say.
  const problem = !facts ? undefined : area ? area.says || (area.heard ? undefined : 'the sensor is silent, so nobody is there')
    : where ? ((kind === 'touch' ? first : first && !first.all) ? `there is no area "${where}" in the room` : NO_SENSOR) : first ? 'there is no wall for hands in the room yet: Outputs ▸ Sensor' : NO_SENSOR;
  return { ...(area && { area }), ...(problem !== undefined && { problem }), ...(area?.waits && { quiet: true as const }) };
}
