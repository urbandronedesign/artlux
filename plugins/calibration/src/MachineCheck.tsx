// THIS MACHINE — can it calibrate? (suite plan Phase 3, step 5; the design's S0 machine check.)
//
// The wizards' Setup checklist asked this one projector at a time, after a session had begun. Asked
// here, on the Rig, before anything starts: a missing OpenCV DLL, no camera, no Blender for a .blend
// venue, or ArtLux Show not installed for the hand-off shows up while there is still time to fix it.
// Each line is a glyph AND a word (DESIGN-SYSTEM §6), and a missing thing says what it costs.

import React, { useEffect, useState } from 'react';
import { machineChecks, type Check } from './machineChecks';

export const MachineCheck: React.FC = () => {
  const [checks, setChecks] = useState<Check[] | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const c = await machineChecks();
      if (live) setChecks(c);
    })();
    return () => { live = false; };
  }, []);

  return (
    <div className="flex flex-col gap-1">
      <div className="text-mini uppercase tracking-wider text-fg-2">This machine</div>
      {!checks ? <div className="text-mini text-fg-2">Checking…</div> : checks.map((c) => (
        <div key={c.label} className="grid grid-cols-[14px_1fr] gap-x-1.5 text-mini">
          <span className={c.ok ? 'text-ok' : c.ok === false ? 'text-warn' : 'text-fg-2'}>{c.ok ? '✓' : c.ok === false ? '⚠' : '○'}</span>
          <span className="text-fg-1">{c.label} <span className="text-fg-2">— {c.detail}</span></span>
        </div>
      ))}
    </div>
  );
};
