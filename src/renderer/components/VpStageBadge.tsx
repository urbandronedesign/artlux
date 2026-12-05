// UX3 (plans/vp-ux.md §2.1) — "MANAGED BY STAGE A". A VP Stage compiles into ordinary surfaces and model fields, and an
// advanced operator can still open them — so the place they are edited says who set them, and that a change made here
// shows on the Stage as "Modified outside the Stage". Nothing is hidden, nothing is locked.
//
// Core reads ProjectData.vp here (a core type — "core stays core"); the Stage's behaviour is the VP plugin's. The rule
// for what a Stage owns is repeated from plugins/virtual-production/src/vpStage.ts (managedBy + the screens/world it
// lists) because core does not import a plugin.
import React from 'react';
import type { VpProjectData, VpStage } from '../../../shared/protocol';
import { useDocSlice } from '../state/docStore';
import { goToContext } from '../contexts/nav';

export function stageFor(vp: VpProjectData | undefined, kind: 'surface' | 'model', id: string): { stage: VpStage; role: string } | null {
  for (const st of vp?.stages ?? []) {
    if (kind === 'surface') {
      if (st.managed.innerSurface === id) return { stage: st, role: 'its camera view' };
      if (st.managed.outerSurface === id) return { stage: st, role: 'its outside view' };
    } else {
      if (st.screens.includes(id)) return { stage: st, role: 'a screen' };
      if (st.world.models.includes(id)) return { stage: st, role: 'part of its world' };
    }
  }
  return null;
}

export const VpStageBadge: React.FC<{ kind: 'surface' | 'model'; id: string }> = ({ kind, id }) => {
  const vp = useDocSlice('vp') as VpProjectData | undefined;
  const hit = stageFor(vp, kind, id);
  if (!hit) return null;
  return (
    <div className="text-micro text-fg-2 bg-surface-2 border border-line-1 rounded px-2 py-1">
      Managed by <b className="text-fg-1">{hit.stage.name}</b> — {hit.role}.{' '}
      {kind === 'surface' ? 'Its content is set by the Stage' : 'Its projection, outside view or world flag is set by the Stage'}; a change
      here shows there as Modified.{' '}
      <button type="button" className="text-accent hover:underline" onClick={() => goToContext('vp')}>Open Virtual Production</button>
    </div>
  );
};
