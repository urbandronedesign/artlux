// The keys for the visits. Those of the window of the app come from its own page, which knows where one types; those of the windows in the room come from main
// (main/keys.ts). In the editor the keys of the app's window count only while *Try keys* is on.
import { createKeyHearing, createMidiBank } from '@artlux/ix-play';
import type { KeyHearing, KeyPress } from '@artlux/ix-play';
import type { KeysSide } from '@artlux/ix-canvas';
import { keysAsked } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';

const hearings = new Set<KeyHearing & { who: Who; wantsMidi(): boolean; listens(): boolean }>(), watchers = new Set<() => void>();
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
// The MIDI devices, for all visits of this page. They are asked for only while a project has such a node, and main is told first: its door is shut otherwise.
const bank = createMidiBank();
let midi: { access?: MIDIAccess; hear?: (e: Event) => void } | null = null, closing: ReturnType<typeof setTimeout> | undefined;
async function openMidi() {
  const own: NonNullable<typeof midi> = midi = {};
  try {
    await window.ix.midi(true);
    // Never the system messages: preload refuses them too.
    const access = await navigator.requestMIDIAccess({ sysex: false });
    if (midi !== own) return;
    own.access = access;
    own.hear = e => { const m = e as MIDIMessageEvent, s = bank.message((m.target as MIDIInput).id, m.data); if (s) for (const h of hearings) if (!s.down || h.listens()) h.midiPress(s); };
    const look = () => {
      const inputs = [...access.inputs.values()].filter(i => i.state === 'connected');
      bank.connected(inputs.map(i => i.id));
      // The same listener twice is one. A port that another program holds does not open: it says nothing.
      for (const i of inputs) { i.addEventListener('midimessage', own.hear!); i.open().catch(() => {}); }
    };
    access.addEventListener('statechange', look); look();
  } catch { if (midi === own) bank.refused(); }
}
/** A new visit of the same piece follows the old one at once: the knobs keep their places, so the devices are let go a moment later. */
function wantMidi() {
  if ([...hearings].some(h => h.wantsMidi())) { clearTimeout(closing); closing = undefined; if (!midi) void openMidi(); }
  else if (midi && !closing) closing = setTimeout(() => {
    closing = undefined;
    for (const i of midi!.access?.inputs.values() ?? []) { i.removeEventListener('midimessage', midi!.hear!); i.close().catch(() => {}); }
    midi = null; bank.reset(); void window.ix.midi(false);
  }, 1000);
}
/** For one visit: what its project asks for. `listens`: a visit that waits behind a show hears nothing. */
export function hearKeys(first: Project, who: Who, listens: () => boolean): { facts: KeyHearing['facts']; project(p: Project): void; stop(): void } {
  listen();
  let asked = keysAsked(first);
  const h = createKeyHearing(() => asked), own = { ...h, who, listens, wantsMidi: () => !!asked.midi, press: (p: KeyPress) => { if (!p.down || listens()) h.press(p); } };
  // Keys tried beside the piece would play it behind the help.
  if (who === 'help' && trying === 'piece') setTrying(null);
  own.away(away); hearings.add(own); wantMidi();
  // The same object as long as the answer is the same: the facts are not made anew for each step of a drag.
  // The pads are only read here, once for each image and only when a node asks. A visit that waits behind a show reads none.
  const facts = () => { if (listens()) h.pad(asked.pad ? navigator.getGamepads() : undefined); h.midi(asked.midi ? bank.info() : undefined); return h.facts(); };
  return { facts, project(p) { const next = keysAsked(p); if (JSON.stringify(next) !== JSON.stringify(asked)) { asked = next; wantMidi(); } }, stop() { hearings.delete(own); wantMidi(); if (who === 'help' && trying === 'help') setTrying(null); } };
}
/** While a show plays there is no editor: the keys of the window of the app count too. */
export function keysStaged(on: boolean) { staged = on; if (on) setTrying(null); }
function setTrying(to: Who | null) { listen(); if (to !== trying) { trying = to; for (const f of watchers) f(); } }
const subscribe = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const sideOf = (who: Who): KeysSide => ({ get on() { return trying === who; }, set(on) { if (on) setTrying(who); else if (trying === who) setTrying(null); }, subscribe });
export const pieceKeys = sideOf('piece'), helpKeys = sideOf('help');
// At once: what main says when the page has loaded must find somebody.
listen();
