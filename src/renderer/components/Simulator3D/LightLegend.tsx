import React, { useEffect, useRef } from 'react';
import { LIGHT_STOPS, subscribeProbe, useLightView, type Probe } from '../../services/lightView';
import { LIGHT } from '../../services/projectorRig';
import { luminance } from '../../../../shared/projectionLight';
import type { ProjectorRig } from '../../../../shared/protocol';

// The light view's scale, and what the light does under the pointer. The probe line is written straight into its node: it
// changes at pointer rate, and a render here would be a render beside a live canvas (GizmoReadout has the same reason).

const n0 = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en') : v >= 10 ? v.toFixed(0) : v.toFixed(1));
const mm = (m: number) => (Number.isFinite(m) ? `${(m * 1000).toFixed(1)} mm` : '–');

export function probeText(p: Probe | null, light: { reflectance: number; ambient: number }): string {
  if (!p) return 'Point at a surface to read its light.';
  const out = [`${n0(p.lux)} lux · ${n0(luminance(p.lux, light.reflectance))} cd/m²`];
  // Black is never darker than the room: what makes a picture look washed out is this number, not the lux.
  if (light.ambient > 0) out[0] += ` · contrast ${n0((p.lux + light.ambient) / light.ambient)}:1`;
  for (const b of p.beams) {
    if (b.shaded) { out.push(`${b.name}: in shadow`); continue; }
    const sharp = b.blur == null ? 'sharpness unknown' : b.blur <= b.pixel ? 'sharp' : `blurred ${mm(b.blur)}`;
    out.push(`${b.name}: ${n0(b.lux)} lux · pixel ${mm(b.pixel)} · ${sharp}`);
  }
  if (!p.beams.length) out.push('No projector reaches this point.');
  return out.join('\n');
}

export const LightLegend: React.FC<{ rig?: ProjectorRig }> = ({ rig }) => {
  const { on, max, unknown, capped } = useLightView();
  const light = rig?.light ?? LIGHT, text = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!on) return;
    if (text.current) text.current.textContent = probeText(null, light);
    return subscribeProbe((p) => { if (text.current) text.current.textContent = probeText(p, light); });
  }, [on, light]);
  if (!on) return null;
  return (
    <div data-testid="light-legend" className="pointer-events-none absolute left-2 bottom-2 w-72 rounded border border-line-1 bg-surface-1/90 p-2 text-micro text-fg-2 space-y-1.5">
      <div className="flex justify-between text-fg-1"><span>Light with a white picture</span><span>lux</span></div>
      <div className="h-2.5 rounded-sm border border-line-1" style={{ background: `linear-gradient(to right, ${LIGHT_STOPS.join(', ')})` }} />
      <div className="flex justify-between num">{[0, 0.25, 0.5, 0.75, 1].map((k) => <span key={k}>{n0(max * k)}{k === 1 ? '+' : ''}</span>)}</div>
      <div ref={text} className="whitespace-pre-line num text-fg-1" />
      {unknown.length > 0 && <div className="text-warn">No lumens on the sheet, so not counted: {unknown.join(', ')}</div>}
      {capped && <div className="text-warn">A surface is reached by more than 14 projectors: the weakest are not in its colour.</div>}
    </div>
  );
};
