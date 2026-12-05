// Map a ShowCommand (from the tablet or the in-project scheduler) onto the host `show` service, which
// wires to the same cueBus/timeline singletons the OSC controller uses. Parity with
// src/renderer/services/oscController.ts:handleControl — one dispatcher serves both trigger sources.

import type { RendererHostServices } from '@artlux/sdk/renderer';
import type { ShowCommand } from './types';
import { runExternalCommand } from './commandExt';
import { runTabletAction } from './tabletExt';

/** Where a refused tablet press is said (plugin.renderer → main → every tablet). */
let noticeSink: ((text: string) => void) | null = null;
export function setNoticeSink(fn: ((text: string) => void) | null): void { noticeSink = fn; }

export function dispatch(host: RendererHostServices, c: ShowCommand): void {
  const show = host.show;
  switch (c.kind) {
    case 'recallScene': show.recallScene(c.ref); break;
    case 'fireCue': show.fireCue(c.ref); break;
    case 'fireColumn': show.fireColumn(c.bank, c.col); break;
    case 'transport': show.transport({ kind: c.action, sec: c.sec, loopOn: c.loopOn }); break;
    case 'triggerTransition': show.triggerTransition(c.id); break;
    case 'enterState': show.enterState(c.id); break;
    case 'setFsmEnabled': show.setFsmEnabled(c.on); break;
    case 'ext': {
      const said = (r: { ok: boolean; why?: string }): void => {
        if (r.ok === false) { console.warn(`[show-control] ${c.section}/${c.control} refused: ${r.why}`); noticeSink?.(r.why ?? 'not done'); }
      };
      const r = runTabletAction(c.section, c.control, c.value);
      if (r instanceof Promise) void r.then(said, (e) => said({ ok: false, why: String(e) })); else said(r);
      break;
    }
    // Not show actions — owned by whichever plugin registered them (see commandExt.ts).
    default:
      if (!runExternalCommand(c)) {
        console.warn(`[show-control] no handler for command "${(c as { kind: string }).kind}"`);
      }
  }
}
