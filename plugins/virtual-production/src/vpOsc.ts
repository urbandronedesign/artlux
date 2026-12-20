// UX6 — Shoot mode over OSC (docs/OSC.md, "Virtual production"). Under the control prefix (default /artlux), routed by
// the host's oscController.addControlRoute; each address calls the SAME action the Shoot panel's control does
// (vpShootActions.ts). A refusal is logged with its reason — an OSC sender has no toast to read.
//
// The address list is held to docs/OSC.md by verify:docs (it reads `case '…'` here like it does in oscController.ts).

import * as vpStore from './vpStore';
import { switchWorld, setExposure, freeze, hideInner, recordTake, setKeyView, setKeyAssist, setOffScreen, type ShootResult } from './vpShootActions';

const num = (a: unknown): number => (typeof a === 'number' ? a : Number(a));
const on = (a: unknown): boolean => a === undefined || num(a) !== 0;   // a bare address = on (a button press)

export function handleVpOsc(rest: string, args: (number | string)[]): boolean {
  let r: ShootResult | null = null;
  switch (rest) {
    case '/vp/shoot': vpStore.setShoot(on(args[0])); return true;
    case '/vp/world': r = args[0] == null ? { ok: false, why: 'no world named' } : switchWorld(args[0]); break;
    case '/vp/freeze': r = freeze(on(args[0])); break;
    case '/vp/hide': r = hideInner(on(args[0])); break;
    // Asynchronous (the engine opens / flushes the file): its refusal is logged when it comes.
    case '/vp/record': void recordTake(on(args[0])).then((x) => { if (x.ok === false) console.warn(`[vp] OSC /artlux/vp/record refused: ${x.why}`); }); return true;
    case '/vp/exposure/inner': r = setExposure('inner', num(args[0])); break;
    // K7 — a green-screen Stage's key: the view (comp / matte / plate), the AI assist, and what is off the screen.
    case '/vp/key/view': r = args[0] == null ? { ok: false, why: 'no view named' } : setKeyView(String(args[0])); break;
    case '/vp/key/ai': r = setKeyAssist(on(args[0])); break;
    case '/vp/key/offscreen': r = args[0] == null ? { ok: false, why: 'keyed, plate or world' } : setOffScreen(String(args[0])); break;
    case '/vp/exposure/outer': r = setExposure('outer', num(args[0])); break;
      case '/vp/exposure/reset': { r = setExposure('inner', 0); const o = setExposure('outer', 0); if (r.ok && o.ok === false && !/stage eye/.test(o.why)) r = o; break; }   // no outer to reset is not a refusal
    default: return false;
  }
  if (r && r.ok === false) console.warn(`[vp] OSC /artlux${rest} refused: ${r.why}`);
  return true;
}
