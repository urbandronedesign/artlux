// The keys for the visits. Those of the window of the app come from its own page, which knows where one types; those of the windows in the room come from main
// (main/keys.ts). In the editor the keys of the app's window count only while *Try keys* is on.
import { createKeyHearing } from '@artlux/ix-play';
import type { KeyHearing, KeyPress } from '@artlux/ix-play';
import type { KeysSide } from '@artlux/ix-canvas';
import { keysAsked } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';

const hearings = new Set<KeyHearing & { who: Who }>(), watchers = new Set<() => void>();
/** Where *Try keys* is on: beside the piece, or over a help patch, which then has the keys to itself. */
type Who = 'piece' | 'help';
let started = false, away = false, trying: Who | null = null, staged = false;
/** Where somebody types: a key there is a letter, never a button. A question that stands open wants its Enter and Escape. */
const typing = (at: EventTarget | null) => (at instanceof Element && !!at.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.ixk')) || !!document.querySelector('dialog[open]');
/** Whom a key of the window of the app is for. In a show there is no editor: it is for what plays. */
const here = (): Who | null => trying ?? (staged ? 'piece' : null);
/** `to`: null for a key of a window in the room, which is the piece's. */
const press = (p: KeyPress, to: Who | null) => { for (const h of hearings) if (!p.down || h.who === (to ?? 'piece')) h.press(p); };

function mine(e: KeyboardEvent) {
  if (!e.isTrusted) return;
  const down = e.type === 'keydown', inField = down && typing(e.target);
  // Escape ends it, and in a field it does what it does there as well.
  if (down && trying && e.key === 'Escape') { setTrying(null); if (!inField) { e.preventDefault(); e.stopPropagation(); } return; }
  const to = here();
  if (down && (inField || !to)) return;
  const altGraph = e.getModifierState('AltGraph');
  press({ key: e.key, code: e.code, down, repeat: e.repeat, control: e.ctrlKey, alt: e.altKey, meta: e.metaKey, altGraph, t: e.timeStamp }, to);
  // While keys are tried they are the piece's: none deletes a node or presses a button of the editor. What the app's menu does stays.
  if (down && trying && !e.metaKey && (!(e.ctrlKey || e.altKey) || altGraph)) { e.preventDefault(); e.stopPropagation(); }
}
function listen() {
  if (started) return; started = true;
  addEventListener('keydown', mine, true); addEventListener('keyup', mine, true);
  window.ix.onKey(m => {
    if ('away' in m) { away = m.away; for (const h of hearings) h.away(away); return; }
    press(m, null);
  });
}
/** For one visit: what its project asks for. `listens`: a visit that waits behind a show hears nothing. */
export function hearKeys(first: Project, who: Who, listens: () => boolean): { facts: KeyHearing['facts']; project(p: Project): void; stop(): void } {
  listen();
  let asked = keysAsked(first);
  const h = createKeyHearing(() => asked), own: KeyHearing & { who: Who } = { ...h, who, press: p => { if (!p.down || listens()) h.press(p); } };
  // Keys tried beside the piece would play it behind the help.
  if (who === 'help' && trying === 'piece') setTrying(null);
  own.away(away); hearings.add(own);
  // The same object as long as the answer is the same: the facts are not made anew for each step of a drag.
  return { facts: own.facts, project(p) { const next = keysAsked(p); if (JSON.stringify(next) !== JSON.stringify(asked)) asked = next; }, stop() { hearings.delete(own); if (who === 'help' && trying === 'help') setTrying(null); } };
}
/** While a show plays there is no editor: the keys of the window of the app count too. */
export function keysStaged(on: boolean) { staged = on; if (on) setTrying(null); }
function setTrying(to: Who | null) { listen(); if (to !== trying) { trying = to; for (const f of watchers) f(); } }
const subscribe = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const sideOf = (who: Who): KeysSide => ({ get on() { return trying === who; }, set(on) { if (on) setTrying(who); else if (trying === who) setTrying(null); }, subscribe });
export const pieceKeys = sideOf('piece'), helpKeys = sideOf('help');
