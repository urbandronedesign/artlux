// KeyIn. No keyboard here: the node reads what the app was told (`KeyFacts`). Events come from what changed in this image; what is down, from what is down now.
import { KEY_IN, KEY_IN_BY_SETTINGS, KEY_IN_PINS, keyMatches, MAX_BARCODE } from '@artlux/ix-contracts';
import type { KeyState, KeySource, NodeDef, NodeOut } from '@artlux/ix-contracts';
import { own } from './convert.ts';
import { MAX_HEARD } from './talk.ts';

/** `held`: the places of its keys that are down. Places, not characters: the Shift may be let go first, and then the key comes up with another one. */
interface Memory { held: string[]; text: string }
const NONE: readonly KeyState[] = [];

export const KEY_CODE: Record<string, Pick<NodeDef<Memory | undefined>, 'update'>> = {
  [KEY_IN]: {
    update(ctx, i, m): NodeOut<Memory | undefined> {
      const source = String(ctx.set.Source) as KeySource, fact = own(ctx.keys, source), heard = i.Enabled !== false && fact?.there === true;
      const trouble = fact?.wrong ? { problem: fact.wrong, ...(fact.quiet && { quiet: true as const }) } : {};
      if (source === 'Reader') {
        const codes = (heard ? fact.codes ?? [] : []).slice(-MAX_HEARD).map(c => c.slice(0, MAX_BARCODE)), text = codes.at(-1) ?? m?.text ?? '';
        return { out: { Text: text }, memory: { held: [], text }, fire: codes.map(data => ({ pin: 'Read', data })), ...trouble };
      }
      const key = String(ctx.set.Key ?? ''), mine = (s: KeyState) => keyMatches(key, s), held = new Set(m?.held);
      const events: string[] = [];
      let tap = 0;
      // Not in its first image: what happened before it was there is not for it.
      if (m && heard) for (const c of fact.changes ?? NONE) {
        if (c.down) { if (!mine(c)) continue; if (!held.size) { events.push('Pressed'); tap = c.value; } held.add(c.code); }
        else if (held.delete(c.code) && !held.size) events.push('Released');
      }
      // What is down now has the last word, without a Pressed: a key that was down before, or that no change told of. One that is gone is let go.
      const now = heard ? fact.now ?? NONE : NONE, down = now.filter(s => s.down && (held.has(s.code) || mine(s))), was = held.size;
      held.clear(); for (const s of down) held.add(s.code);
      if (was && !held.size) events.push('Released');
      // A tap that is over already still says how hard it was, in the image of its Pressed.
      const value = down[0]?.value ?? now.find(mine)?.value ?? tap;
      return {
        out: { Down: held.size > 0, Value: Number.isFinite(value) ? value : 0 }, memory: { held: [...held], text: '' },
        // A moment apart, a thousandth of a ms: at one moment the logic would take every Pressed before every Released.
        fire: events.slice(-MAX_HEARD).map((pin, k, all) => ({ pin, t: ctx.t - (all.length - 1 - k) / 1000 })),
        ...(key ? trouble : { problem: 'Which one? Write its name in Key', quiet: true }),
      };
    },
  },
};

/** The node as the registry would have it. Not in `registry` yet: it is shown once it has its help and its page (step K5). */
export const KEY_NODE: NodeDef<any> = { use: KEY_IN, ...KEY_IN_PINS[KEY_IN]!, pins: KEY_IN_BY_SETTINGS[KEY_IN]!, ...KEY_CODE[KEY_IN]! };
