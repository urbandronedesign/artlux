// UX1 (plans/vp-ux.md §4, §5.2): THE VP STATUS-BAR CHIP — "is VP working?" from every context — and the tracking-loss
// toast.
//
// LIVE TRUTH, NOT CONFIGURATION (DESIGN-SYSTEM §6 live-show safety): the words come from vpStore.getStatus(), which is
// evaluated from the ENGINE'S LIVE POSES on a 250 ms clock (vpStore `evaluate`). A camera that is merely configured
// reads "no tracking"; only packets actually arriving read "tracking 50 Hz". Guarded by verify:invariants.
//
// NO PER-FRAME REACT STATE: the chip subscribes with useSyncExternalStore to a CACHED summary that changes only when
// its words / level change (≤ 4 Hz, and in practice a few times per event). The toasts come from the store's
// transition events — once per event (receiving → stale, and the quieter stale → receiving), never per tick.
//
// Colour + glyph + words, never colour alone; red is confined to the glyph and the words of a lost camera.

import React, { memo, useEffect, useSyncExternalStore } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, MinusCircle } from 'lucide-react';
import { useToast } from '@/components/ui/feedback';   // the app's one toast channel — never a native dialog
import { help as helpTip } from '@/services/helpBus';   // F1 / hover help (help/entries/vp.ts)
import * as vpStore from './vpStore';

const LOOK: Record<vpStore.VpLevel, { Icon: typeof CheckCircle2; cls: string; word: string }> = {
  ok:   { Icon: CheckCircle2, cls: 'text-ok', word: 'ok' },
  warn: { Icon: AlertTriangle, cls: 'text-warn', word: 'needs attention' },
  bad:  { Icon: XCircle, cls: 'text-danger', word: 'failing' },
  off:  { Icon: MinusCircle, cls: 'text-fg-3', word: 'off' },
};

/** Raises the once-per-event toasts. Mounted with the chip (the status bar is in every context). */
function useTrackToasts(): void {
  const toast = useToast();
  useEffect(() => vpStore.onTrackEvent((e) => {
    if (e.kind === 'lost') toast.warn(`Tracking lost: ${e.name}`, 'No fresh pose from the tracker for half a second — check its cable, network and FreeD destination. The wall holds the last pose.');
    else toast.info(`Tracking back: ${e.name}`);
  }), [toast]);
}

export const VpStatusChip = memo(function VpStatusChip() {
  const st = useSyncExternalStore(vpStore.subscribeStatus, vpStore.getStatus);
  useTrackToasts();
  if (st.idle) return null;
  const { Icon, cls, word } = LOOK[st.level];
  return (
    <>
      <button
        type="button"
        data-testid="vp-status-chip"
        data-state={st.level}
        {...helpTip('vp.status-chip')}
        onClick={() => vpStore.openHealth()}
        title={`Virtual production — ${word}\n${st.detail}\n\nClick to open VP Health`}
        aria-label={`${st.text} — open VP Health`}
        className={`flex items-center gap-1.5 h-5 px-1.5 rounded-sm ${st.level === 'bad' ? 'text-danger bg-danger/15 ring-1 ring-danger/50' : 'text-fg-2 hover:text-fg-1'}`}
      >
        <Icon size={12} className={`${cls} shrink-0`} aria-hidden />
        {/* Polite live region on the WORDS (which change only on a state change) — a lost tracker is announced. */}
        <span role="status" aria-live="polite" className="truncate max-w-[300px]">{st.text}</span>
      </button>
      <div className="h-3 w-px bg-line-2" />
    </>
  );
});
