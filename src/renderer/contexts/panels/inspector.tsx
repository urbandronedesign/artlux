import React, { useCallback, useEffect, useState } from 'react';
import {
  Surface, SurfaceContent, PixelSource, LedShape, ColorOrder, RGBWMode, Layout3DType, Fixture,
  type FixtureMount, type OutputProtocol, type ProfileChannel, type SurfaceAspect,
} from '../../types';
import { AlertTriangle, RefreshCw, Circle, CircleDot, RectangleHorizontal, RectangleVertical } from 'lucide-react';
import { ASPECT_PRESETS, hasOrientation, isLocked, reshape, sizeKeeping } from '../../services/surfaceAspect';
import { NumberField } from '../../components/ui/NumberField';
import { VectorField } from '../../components/ui/VectorField';
import { FixtureProfilePicker } from '../../components/FixtureProfilePicker';
import { Button, Field, Segmented, Select, Slider } from '../../components/ui';
import { Tooltip } from '../../components/ui/Tooltip';
import { help } from '../../services/helpBus';
import { fixtureFootprint, resolveDest, resolveMode } from '../../services/addressing';
import { isLight, isPixel, profileOf } from '../../services/fixtureKind';
import { channelValue, matchChannel, modeChannels, modeOf, physicalValue, selectedRange, valueForRange } from '../../services/profilePack';
import { effectivePosObj, effectiveRotObj, effectiveLayout, effectiveScale3 } from '../../services/led3dDefaults';
import { useEditorPick, useEditorActions } from '../../state/EditorStore';

// Parameter-column panels — the sections `InspectorPanel` used to render as one component.
//
// Beyond the decomposition, this fixes the panel's old gating rule. Every fixture section was
// wrapped in `!selectedSurface && selectedFixture`, so selecting a surface BLANKED the whole fixture
// inspector even though both were selected on the stage. Sections now declare `appliesTo` (see
// contexts/index.tsx) and the shell renders each one whose kind is live — a filter, not an XOR.
//
// The markup is otherwise unchanged. Section chrome + padding come from the shell.


// Resolve the selected objects once. Sections render nothing when their object is gone — the shell's
// `appliesTo` filter already prevents that, so this is belt-and-braces for a mid-render deselect.
function useSelectedSurface(): Surface | null {
  const { surfaces, selectedSurfaceId } = useEditorPick('surfaces', 'selectedSurfaceId');
  return surfaces.find((s) => s.id === selectedSurfaceId) ?? null;
}
function useSelectedFixture() {
  const { fixtures, selectedFixtureId } = useEditorPick('fixtures', 'selectedFixtureId');
  return fixtures.find((f) => f.id === selectedFixtureId) ?? null;
}

// ── Fixture ▸ DMX Profile (LIGHT FIXTURES ONLY) ─────────────────────────────────────────────
// WHICH HEAD IS THIS, AND IN WHICH MODE. The profile names the fixture's channels and its footprint
// is its mode's, so this section is the light's identity — not a control an LED strip has.
//
// IT USED TO BE OFFERED ON BOTH KINDS, as the door that CHANGED the kind: selecting an LED fixture
// showed "Choose a DMX profile…", and picking one converted the strip into a moving head in place.
// That door was a trap in both directions. Converting is not a small edit — it pins `ledCount` to 1,
// DROPS the surface link (a light samples nothing), seeds a whole `dmx` block and REPATCHES the rig,
// because a 14-channel head where a 120-channel strip used to be leaves a hole every fixture after
// it slides into. An operator who clicked it to *find out what a DMX profile is* — the reading the
// button invites, sitting at the top of the column of the thing they just selected — silently lost
// their mapping and moved everybody's addresses. The reverse button ("Clear") was the same trap
// mirrored: it turned an aimed head into a one-pixel strip bound to no surface.
//
// So the kind is now decided ONCE, where a fixture is CREATED: Library ▸ Light Fixtures adds a head
// from a profile, Add Fixture / LED Templates add a strip. Neither is destructive, because there is
// nothing yet to destroy. Getting it wrong costs a delete and a re-add instead of a silent repatch.
//
// `appliesTo: ['fixture.light']` — the body guard is only for a MIXED multi-selection, where the
// kind is live but the primary fixture is a pixel (same idiom as the Channels section).
export const FixtureProfilePanel: React.FC = () => {
  const { fixtureProfiles } = useEditorPick('fixtureProfiles');
  const a = useEditorActions();
  const f = useSelectedFixture();
  const [picking, setPicking] = useState(false);
  if (!f || isPixel(f)) return null;

  const profile = profileOf(f, fixtureProfiles);
  const mode = profile ? resolveMode(profile, f.profileMode) : undefined;

  return (
    <>
      <div className="flex items-start justify-between gap-2 text-xs">
        <div className="min-w-0">
          {/* An UNRESOLVED profile is a real state, not an impossible one: the project may have
              travelled to a machine whose library lacks it. Say so plainly — the fixture is
              reserving no channels at all, which is exactly what would otherwise look like a
              patch that "just stopped working". "Change…" is the way out: re-point it at a profile
              this machine actually has. */}
          {profile ? (
            <>
              <div className="text-fg-3 truncate">{profile.manufacturer}</div>
              <div className="text-fg-1 truncate">{profile.model}</div>
            </>
          ) : (
            <div className="flex items-center gap-1.5 text-danger">
              <AlertTriangle size={12} className="shrink-0" />
              <span className="truncate" title={f.profileId}>Profile not found — occupies no channels</span>
            </div>
          )}
        </div>
        {profile?.verified === false && (
          <span className="shrink-0 flex items-center gap-1 text-mini text-warn" title="This profile has not been checked against the manufacturer's manual">
            <AlertTriangle size={11} /> Unverified
          </span>
        )}
      </div>

      {profile && profile.modes.length > 0 && (
        <Field label="Mode">
          <Select
            value={mode?.key ?? ''}
            onChange={(e) => a.setFixtureProfile(f.id, f.profileId!, e.target.value)}
          >
            {profile.modes.map((m) => (
              <option key={m.key} value={m.key}>{m.name} — {m.footprint}ch</option>
            ))}
          </Select>
        </Field>
      )}

      <div className="flex items-center justify-between text-mini text-fg-3">
        <span>Footprint</span>
        <span className="tabular-nums text-fg-2">
          {fixtureFootprint(f, fixtureProfiles)}ch · U{f.universe} @ {f.startAddress}
        </span>
      </div>

      {/* Swap this head for another head. No "Clear": turning a light back into a pixel fixture is
          the same in-place kind change in reverse, and with the pixel-side door closed it would be
          one-way — delete the fixture instead, which is what it means. */}
      <Button size="sm" variant="ghost" className="w-full mt-1" onClick={() => setPicking((p) => !p)}>
        {picking ? 'Cancel' : 'Change…'}
      </Button>

      {picking && (
        <div className="mt-1 pt-1 border-t border-line-1">
          <FixtureProfilePicker
            autoFocus
            selectedId={f.profileId}
            maxHeight="max-h-48"
            onPick={(profileId, modeKey) => { setPicking(false); a.setFixtureProfile(f.id, profileId, modeKey); }}
          />
        </div>
      )}
    </>
  );
};

// ── Fixture ▸ Channels ──────────────────────────────────────────────────────────────────────
/**
 * The live channel strip of a profiled fixture: one control per channel of the ACTIVE MODE, in DMX
 * order, so what you see matches what goes on the wire address by address — and the one control in
 * the app that AIMS a head.
 *
 * Two things it did not do, both of which broke the loop docs/LIGHTING-SHOW.md is written around
 * ("select a light → aim it → Store Key / Record"), and both of which only show up on a rig:
 *
 * 1. IT DROVE ONE FIXTURE. The Lighting Takes panel promises "4 lights · selection order is the
 *    take", and the recorder duly opened four parts — but only the PRIMARY of the selection could
 *    be moved, so a four-head busk came back with three empty parts and a phase spread with nothing
 *    to spread. A console moves the whole selection off one wheel; so does this now.
 * 2. IT WAS NOT LIVE. `Slider` commits on release, so the rig sat still while you aimed and jumped
 *    when you let go — and because the take recorder samples the RESOLVED signal, a four-second pan
 *    busk recorded as a STEP. The drag now writes the render-free live layer (services/livePreview)
 *    and React state is still only touched once, on release, as one undo entry.
 *
 * ACROSS DIFFERENT HEADS, THE MATCH IS BY ROLE AND THE VALUE TRAVELS IN DEGREES. Two heads with
 * different travel must land on the same ANGLE, not the same fraction — the same head-morphing rule
 * that makes a take replayable on a rig it was not recorded on (docs/LIGHTING-SHOW.md → Role space).
 */
export const FixtureChannelsPanel: React.FC = () => {
  const { fixtureProfiles, fixtures, selectedFixtureIds } = useEditorPick('fixtureProfiles', 'fixtures', 'selectedFixtureIds');
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f || isPixel(f)) return null;
  const profile = fixtureProfiles.get(f.profileId!);
  const mode = profile ? resolveMode(profile, f.profileMode) : undefined;
  if (!profile || !mode) return null;

  // Every selected LIGHT, primary first, de-duplicated. The primary leads because it is the one
  // whose channels are on screen; the rest follow by role.
  // The arm, read from the service rather than held here: the timeline shows the same state, and two
  // booleans for one mode drift the first time a third surface wants it.
  // An editor field + action rather than the autoKey service itself (E5/W5): in a panel window the
  // service is that window's own, so arming there armed nothing the editor would read.
  const { autoKeyArmed: armed } = useEditorPick('autoKeyArmed');

  const targets: Fixture[] = [f, ...selectedFixtureIds
    .filter((id) => id !== f.id)
    .map((id) => fixtures.find((x) => x.id === id))
    .filter((x): x is Fixture => !!x && isLight(x))];

  /**
   * Where a value written to `channel` on the primary lands on every other selected light.
   *
   * Matched on ROLE, not on channel key: two makes of head both call it Pan and almost never call
   * the channel the same thing. A role that the other head's MODE does not emit is skipped rather
   * than guessed at, and an ambiguous role (two channels with the same role in one mode) is skipped
   * too — writing to an arbitrary one of them is worse than writing to none.
   */
  const fanOut = (channel: ProfileChannel, v: number) => {
    const out: Array<{ fixture: Fixture; key: string; v: number }> = [{ fixture: f, key: channel.key, v }];
    for (const t of targets.slice(1)) {
      const p = fixtureProfiles.get(t.profileId!);
      const m = p ? modeOf(p, t.profileMode) : undefined;
      if (!p || !m) continue;
      // profilePack.matchChannel owns the role match AND the degrees conversion, because the
      // timeline duplicating a whole track onto another head has to reach the same channel this
      // fader does — see its header.
      const hit = matchChannel(channel, p, m);
      if (!hit) continue;
      out.push({ fixture: t, key: hit.channel.key, v: hit.convert(v) });
    }
    return out;
  };

  // The channels this MODE actually emits, in DMX order, 16-bit pairs collapsed to one control.
  // profilePack.modeChannels OWNS that definition, so no second surface listing this fixture's
  // parameters can quietly disagree with the strip about what it has. Guarded.
  const channels = modeChannels(profile, mode);

  /** A discrete pick, or a fader RELEASE: one committed change over the whole selection, one undo entry. */
  const set = (channel: ProfileChannel, v: number) => {
    const writes = fanOut(channel, v);
    a.recordHistory();
    a.commitFixtures(writes.map((w) => ({ id: w.fixture.id, dmx: { ...(w.fixture.dmx ?? {}), [w.key]: w.v } })));
    // ARMED ⇒ THE FADER IS AN AUTHORING GESTURE. One key per driven fixture, at the playhead, on the
    // BOUND timeline — so the whole selection is keyed by the same move that aimed it, and the same
    // recordHistory() above covers fixtures and keys as ONE undo entry.
    //
    // The value needs no conversion: a lane over `fixtures.<id>.dmx.<key>` stores the channel's own
    // normalised 0..1, which is exactly what `Fixture.dmx` holds and exactly what fanOut produced —
    // including the degrees conversion it already did for a second make of head.
    if (armed) a.writeAutomationKeys(writes.map((w) => ({ path: `fixtures.${w.fixture.id}.dmx.${w.key}`, value: w.v })));
    // Hand the live layer back to the document. It keeps driving until the commit lands, so there is
    // no frame in which the rig snaps to the old value — see services/livePreview.
    a.releaseFixtureChannels(writes.map((w) => ({ fixtureId: w.fixture.id, key: w.key })));
  };

  /** A fader TICK. Render-free by construction: nothing here touches React or the undo stack. */
  const live = (channel: ProfileChannel, v: number) => {
    // An action, not services/livePreview directly, so a fader in a panel window drives the EDITOR's
    // live layer (the editor's own panel calls the same action, which is that same livePreview call).
    a.pushFixtureChannels(fanOut(channel, v).map((w) => ({ fixtureId: w.fixture.id, key: w.key, value: w.v })));
  };

  return (
    <>
      {/* ⚠ THE ARM IS HERE, NEXT TO THE FADERS, and not only on the timeline. This is the control that
          changes what moving a fader MEANS, so it belongs where the hand already is; a record-enable
          hidden in another panel is one an operator discovers by finding keys they did not mean to
          write. It says what it does in full, because "auto-key" alone tells nobody. */}
      <button
        onClick={() => a.setAutoKeyArmed(!armed)}
        title={armed
          ? 'Armed — releasing a fader writes a keyframe at the playhead, on every selected light. Click to stop.'
          : 'Off — moving a fader changes the fixture but records nothing. Click to arm.'}
        className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-micro ${armed ? 'bg-danger/15 text-danger' : 'text-fg-3'}`}>
        {armed ? <CircleDot size={11} className="shrink-0" /> : <Circle size={11} className="shrink-0" />}
        <span className="truncate">{armed ? 'Recording — a fader writes a keyframe' : 'Record fader moves as keyframes'}</span>
      </button>
      {channels.map(({ channel, offset }) => {
        const value = channelValue(f, channel);
        const address = f.startAddress + offset;
        if (channel.ranges?.length) {
          // A wheel is a LIST, not a percentage. Showing "0.42" for a gobo is unusable; showing
          // "Eclipse" is what the manual prints.
          const current = selectedRange(channel, value);
          return (
            <div key={channel.key} className="flex items-center justify-between text-xs gap-2">
              <label className="text-fg-2 w-16 truncate" title={`${channel.label} — DMX ${address}`}>{channel.label}</label>
              <Select
                value={current ? String(current.from) : ''}
                onChange={(e) => set(channel, valueForRange({ from: Number(e.target.value), to: channel.ranges!.find((r) => r.from === Number(e.target.value))!.to }))}
              >
                {channel.ranges.map((r) => <option key={r.from} value={r.from}>{r.label}</option>)}
              </Select>
            </div>
          );
        }
        // Continuous. The readout is the channel's PHYSICAL value where it has one (270° reads far
        // better than 0.5 when aiming a head); the stored value stays normalised — see profilePack.
        const physical = physicalValue(channel, value);
        return (
          <Slider
            key={channel.key}
            label={channel.label}
            value={value}
            min={0}
            max={1}
            step={1 / (256 ** channel.resolution - 1)}
            format={(v) => {
              const p = physicalValue(channel, v);
              return p !== null ? `${Math.round(p)}${channel.unit === 'deg' ? '°' : ''}` : `${Math.round(v * 100)}%`;
            }}
            onInput={(v) => live(channel, v)}
            onChange={(v) => set(channel, v)}
          />
        );
      })}
      {!channels.length && <div className="text-mini text-fg-3">This mode emits no channels.</div>}
      {/* Say what a move will actually reach. The recorder's Arm line already counts the selection;
          this is the same count on the control that does the moving, so the two cannot disagree. */}
      {targets.length > 1 && (
        <div className="text-micro text-fg-3 pt-1">
          Driving {targets.length} lights — matched by role, {f.name} first.
        </div>
      )}
    </>
  );
};

// ── Surface ▸ Transform ─────────────────────────────────────────────────────────────────────
export const SurfaceTransformPanel: React.FC = () => {
  const a = useEditorActions();
  const s = useSelectedSurface();
  if (!s) return null;
  const set = (patch: Partial<Surface>) => a.updateSurface(s.id, patch);
  const locked = isLocked(s);
  return (
    <>
      {/* ASPECT FIRST, because it constrains the Size row under it. One patch per choice, so a reshape
          is ONE undo step — reshape() returns the new aspect AND the new rect together. */}
      <div className="flex items-center gap-1.5 text-xs">
        <Tooltip id="general.surface-aspect">
          <label className="text-fg-2 w-16 shrink-0 truncate" {...help('general.surface-aspect')}>Aspect</label>
        </Tooltip>
        <Select
          className="flex-1 min-w-0"
          aria-label="Aspect ratio"
          value={locked ? s.aspect : 'free'}
          onChange={(e) => {
            const v = e.target.value;
            set(reshape(s, v === 'free' ? undefined : (v as SurfaceAspect), !!s.portrait));
          }}
        >
          <option value="free">Free</option>
          {ASPECT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label} — {p.hint}</option>)}
        </Select>
        {/* Orientation only means something for a ratio that is not square. Hidden rather than
            disabled for Free / 1:1: a greyed control asks "why can't I?", and there is no answer. */}
        {hasOrientation(s) && (
          <Segmented<'landscape' | 'portrait'>
            value={s.portrait ? 'portrait' : 'landscape'}
            onChange={(o) => set(reshape(s, s.aspect, o === 'portrait'))}
            options={[
              { value: 'landscape', icon: <RectangleHorizontal size={13} />, title: 'Landscape — wider than tall' },
              { value: 'portrait', icon: <RectangleVertical size={13} />, title: 'Portrait — taller than wide' },
            ]}
          />
        )}
      </div>
      <VectorField label="Position" step={0.01} axes={[
        { key: 'X', value: +s.x.toFixed(3), onChange: (v) => set({ x: v }) },
        { key: 'Y', value: +s.y.toFixed(3), onChange: (v) => set({ y: v }) },
      ]} />
      {/* With an aspect chosen, W and H move together (sizeKeeping) — typing one keeps the shape. */}
      <VectorField label="Size" step={0.01} min={0.01} axes={[
        { key: 'W', value: +s.width.toFixed(3), title: locked ? 'Width — height follows the aspect' : 'Width', onChange: (v) => set(sizeKeeping(s, 'width', v)) },
        { key: 'H', value: +s.height.toFixed(3), title: locked ? 'Height — width follows the aspect' : 'Height', onChange: (v) => set(sizeKeeping(s, 'height', v)) },
      ]} />
      <NumberField label="Rotation" value={s.rotation} step={1} onChange={(v) => set({ rotation: v })} />
    </>
  );
};

// ── Fixture ▸ Mapping ───────────────────────────────────────────────────────────────────────
// ── Fixture ▸ Patch ─────────────────────────────────────────────────────────────────────────
// WHERE ON THE WIRE — the half of the old Mapping panel that means something for BOTH kinds.
//
// The channel count is read through fixtureFootprint() rather than recomputed, so the number an
// operator reads here is the number the patch actually reserves: a light's mode footprint, a pixel
// fixture's ledCount x channelsPerPixel, and 0 for a light whose profile did not resolve.
export const FixturePatchPanel: React.FC = () => {
  const { fixtureProfiles } = useEditorPick('fixtureProfiles');
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f) return null;
  const span = fixtureFootprint(f, fixtureProfiles);
  return (
    <>
      <NumberField label="Universe" value={f.universe} step={1} onChange={(v) => a.updateFixture(f.id, { universe: Math.max(0, v) })} />
      <NumberField label="Start Addr" value={f.startAddress} step={1} onChange={(v) => a.updateFixture(f.id, { startAddress: Math.max(1, v) })} />
      <div className="flex items-center justify-between text-mini text-fg-3 pt-1">
        <span>Channels</span>
        <span className="num text-fg-2">{span}</span>
      </div>
      {/* THE LOCK, SHOWN. Typing a universe or address above locks the fixture (App's handleUpdateFixture), so
          auto-patch — which re-packs every unlocked fixture on each add / delete — leaves it where the operator put
          it. Unticking hands it back to auto-patch (the next add, delete or Auto-patch may move it). */}
      <label className="flex items-center justify-between text-mini text-fg-3 pt-1 cursor-pointer select-none"
        title="Locked: auto-patch keeps this address when fixtures are added or deleted. Typing an address locks it; untick to let auto-patch place it again.">
        <span>Locked address</span>
        <input
          type="checkbox" checked={!!f.patchLocked}
          onChange={(e) => a.updateFixture(f.id, { patchLocked: e.target.checked })}
          className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
        />
      </label>
      {/* PAST WHAT THE DEVICE CAN SEND — a USB DMX widget drives ONE universe, so a fixture
          auto-patched beyond it has nowhere to go. Badged, because the alternative is a fixture
          that simply never lights and gives no reason why. */}
      {f.patchOverflow && (
        <div className="flex items-center gap-1.5 text-mini text-warn">
          <AlertTriangle size={11} className="shrink-0" />
          <span>Past this controller's last universe</span>
        </div>
      )}
    </>
  );
};

// ── Fixture ▸ Mapping (LED FIXTURES ONLY) ───────────────────────────────────────────────────
// WHAT IT SAMPLES. A light fixture samples nothing — frameEngine returns before any sampling for
// it — so a Surface dropdown, an LED count and a wiring direction are all meaningless on one. The
// panel is registered `appliesTo: ['fixture.pixel']`, which is why there is no guard in the body.
export const FixtureMappingPanel: React.FC = () => {
  const { surfaces } = useEditorPick('surfaces');
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f) return null;
  return (
    <>
      <div className="flex items-center justify-between text-xs gap-2">
        <label className="text-fg-2 w-16 truncate">Surface</label>
        <Tooltip id="general.fixture-surface">
          <select
            value={f.surfaceId ?? ''}
            onChange={(e) => a.updateFixture(f.id, { surfaceId: e.target.value || undefined })}
            className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none"
            {...help('general.fixture-surface')}
          >
            <option value="">— none (off) —</option>
            {surfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Tooltip>
      </div>
      <NumberField label="LED Count" value={f.ledCount} step={1} onChange={(v) => a.updateFixture(f.id, { ledCount: Math.max(1, v) })} />
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-line-1">
        <Tooltip id="general.fixture-reverse">
          <span className="text-xs text-fg-2" {...help('general.fixture-reverse')}>Reverse Direction</span>
        </Tooltip>
        <input
          type="checkbox" checked={f.reverse}
          onChange={(e) => a.updateFixture(f.id, { reverse: e.target.checked })}
          className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
        />
      </div>
    </>
  );
};

// ── Fixture ▸ Segments ──────────────────────────────────────────────────────────────────────
// Per-segment effects were retired at S3 (effects live on surfaces); this authors the layout plus
// off/dead spans. An `off` segment outputs black (WebGPU mode -2) and stays a real, editable object
// in the list rather than an implicit uncovered hole.
export const FixtureSegmentsPanel: React.FC = () => {
  const a = useEditorActions();
  const f = useSelectedFixture();
  const [segSel, setSegSel] = useState(0);
  if (!f) return null;

  const segs = f.segments;
  const hasSegs = !!(segs && segs.length);
  const idx = Math.min(segSel, (segs?.length ?? 1) - 1);
  const vals = hasSegs ? segs![idx] : {
    source: f.source ?? PixelSource.MEDIA,
    effectId: f.effectId ?? 0,
    paletteId: f.paletteId ?? 0,
    speed: f.speed ?? 0.5,
    intensity: f.intensity ?? 0.5,
  };
  const setVals = (patch: Partial<typeof vals>) => {
    if (hasSegs) a.updateFixture(f.id, { segments: segs!.map((s, i) => i === idx ? { ...s, ...patch } : s) });
    else a.updateFixture(f.id, patch);
  };
  const enableSegments = () => {
    const half = Math.max(1, Math.floor(f.ledCount / 2));
    const base = { source: vals.source, effectId: vals.effectId, paletteId: vals.paletteId, speed: vals.speed, intensity: vals.intensity };
    a.updateFixture(f.id, { segments: [
      { ...base, start: 0, stop: half },
      { ...base, start: half, stop: f.ledCount },
    ] });
    setSegSel(0);
  };
  const addSegment = () => {
    const list = [...segs!];
    const last = list[list.length - 1];
    const mid = Math.floor((last.start + last.stop) / 2);
    if (mid <= last.start || mid >= last.stop) return;
    list[list.length - 1] = { ...last, stop: mid };
    list.push({ ...last, start: mid, stop: last.stop });
    a.updateFixture(f.id, { segments: list });
  };
  const removeSegment = (i: number) => {
    if (!segs || segs.length <= 1) { a.updateFixture(f.id, { segments: undefined }); return; }
    a.updateFixture(f.id, { segments: segs.filter((_, k) => k !== i) });
    setSegSel(0);
  };
  // Punch a dead span: split the current segment (or the whole fixture) into thirds, middle off.
  const insertGap = () => {
    const seed = { source: vals.source, effectId: vals.effectId, paletteId: vals.paletteId, speed: vals.speed, intensity: vals.intensity };
    const cur = hasSegs ? segs![idx] : { ...seed, start: 0, stop: f.ledCount };
    const len = cur.stop - cur.start;
    if (len < 3) return; // too short to carve a visible middle third
    const x = cur.start + Math.floor(len / 3);
    const y = cur.start + Math.floor((2 * len) / 3);
    const three = [
      { ...cur, start: cur.start, stop: x, off: false },
      { ...cur, start: x, stop: y, off: true },
      { ...cur, start: y, stop: cur.stop, off: false },
    ];
    a.updateFixture(f.id, { segments: hasSegs ? segs!.flatMap((s, i) => (i === idx ? three : [s])) : three });
    setSegSel(hasSegs ? idx + 1 : 1);
  };

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-micro text-fg-3 uppercase tracking-wider">
          {hasSegs ? `${segs!.length} segments` : 'Whole fixture'}
        </span>
        <div className="flex gap-1">
          <Tooltip id="general.insert-gap">
            <button onClick={insertGap} title="Split into thirds and mark the middle as an off/dead span" className="text-micro px-1.5 py-0.5 rounded border border-line-2 text-fg-2 hover:bg-surface-3" {...help('general.insert-gap')}>Insert gap</button>
          </Tooltip>
          {hasSegs ? (
            <>
              <button onClick={addSegment} className="text-micro px-1.5 py-0.5 rounded border border-line-2 text-fg-2 hover:bg-surface-3">+ Split</button>
              <button onClick={() => a.updateFixture(f.id, { segments: undefined })} className="text-micro px-1.5 py-0.5 rounded border border-line-2 text-fg-2 hover:bg-surface-3">Merge</button>
            </>
          ) : (
            <button onClick={enableSegments} className="text-micro px-1.5 py-0.5 rounded border border-line-2 text-fg-2 hover:bg-surface-3">Split</button>
          )}
        </div>
      </div>

      {hasSegs && (
        <div className="space-y-1">
          {segs!.map((s, i) => (
            <div key={i} className={`flex items-center justify-between text-micro px-1.5 py-1 rounded border ${i === idx ? 'border-accent bg-accent/10' : 'border-line-1 bg-surface-2'}`}>
              <button className={`flex-1 text-left ${s.off ? 'text-fg-3 line-through' : 'text-fg-1'}`} onClick={() => setSegSel(i)}>
                Seg {i + 1} · LEDs {s.start}–{s.stop}{s.off ? ' · OFF' : ''}
              </button>
              <button aria-label={`Remove segment ${i + 1}`} className="text-fg-3 hover:text-danger px-1" onClick={() => removeSegment(i)}>✕</button>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <NumberField label="Start" value={'start' in vals ? vals.start : 0} step={1} onChange={(v) => setVals({ start: Math.max(0, Math.round(v)) } as Partial<typeof vals>)} />
            <NumberField label="Stop" value={'stop' in vals ? vals.stop : 0} step={1} onChange={(v) => setVals({ stop: Math.round(v) } as Partial<typeof vals>)} />
          </div>
          <label className="flex items-center gap-1.5 text-micro text-fg-2 cursor-pointer pt-1 select-none">
            <input
              type="checkbox" checked={'off' in vals ? !!vals.off : false}
              onChange={(e) => setVals({ off: e.target.checked } as Partial<typeof vals>)}
              className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
            />
            Off — dead span (LEDs output black)
          </label>
        </div>
      )}
    </>
  );
};

// ── Fixture ▸ 2D / Output ───────────────────────────────────────────────────────────────────
export const FixtureOutputPanel: React.FC = () => {
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f) return null;
  const shape = f.shape ?? LedShape.LINE;
  return (
    <>
      <div className="grid grid-cols-2 gap-1">
        {([LedShape.LINE, LedShape.MATRIX] as const).map((sh) => (
          <button
            key={sh}
            onClick={() => a.updateFixture(f.id, { shape: sh })}
            className={`text-micro py-1.5 rounded border transition-all ${shape === sh ? 'bg-accent/10 border-accent text-accent' : 'bg-surface-2 border-line-1 text-fg-2 hover:bg-surface-3'}`}
          >
            {sh === LedShape.LINE ? 'Line' : 'Matrix'}
          </button>
        ))}
      </div>

      {shape === LedShape.MATRIX && (
        <div className="space-y-2 pt-1">
          <NumberField label="Cols" value={f.matrixWidth ?? 8} step={1} onChange={(v) => a.updateFixture(f.id, { matrixWidth: Math.max(1, v) })} />
          <NumberField label="Rows" value={f.matrixHeight ?? 8} step={1} onChange={(v) => a.updateFixture(f.id, { matrixHeight: Math.max(1, v) })} />
          <div className="flex items-center justify-between">
            <Tooltip id="general.serpentine">
              <span className="text-xs text-fg-2" {...help('general.serpentine')}>Serpentine</span>
            </Tooltip>
            <input
              type="checkbox" checked={f.serpentine ?? false}
              onChange={(e) => a.updateFixture(f.id, { serpentine: e.target.checked })}
              className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-xs gap-2 pt-1">
        <label className="text-fg-2 w-16 truncate">Color Order</label>
        <Tooltip id="general.color-order">
          <select
            value={f.colorOrder ?? ColorOrder.RGB}
            onChange={(e) => a.updateFixture(f.id, { colorOrder: e.target.value as ColorOrder })}
            className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none"
            {...help('general.color-order')}
          >
            {Object.values(ColorOrder).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </Tooltip>
      </div>

      <div className="flex items-center justify-between text-xs gap-2">
        <label className="text-fg-2 w-16 truncate">Channels</label>
        <select
          value={f.channelsPerPixel ?? 4}
          onChange={(e) => a.updateFixture(f.id, { channelsPerPixel: parseInt(e.target.value) as 3 | 4 })}
          className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none"
        >
          <option value={3}>RGB (3)</option>
          <option value={4}>RGBW (4)</option>
        </select>
      </div>

      {(f.channelsPerPixel ?? 4) === 4 && (
        <div className="flex items-center justify-between text-xs gap-2">
          <label className="text-fg-2 w-16 truncate">White</label>
          <Tooltip id="general.rgbw-mode">
            <select
              value={f.rgbwMode ?? RGBWMode.SUBTRACT}
              onChange={(e) => a.updateFixture(f.id, { rgbwMode: e.target.value as RGBWMode })}
              className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none"
              {...help('general.rgbw-mode')}
            >
              <option value={RGBWMode.SUBTRACT}>Subtract min</option>
              <option value={RGBWMode.NONE}>None</option>
            </select>
          </Tooltip>
        </div>
      )}
    </>
  );
};

// ── Fixture ▸ Routing ───────────────────────────────────────────────────────────────────────
// THIS PANEL DECIDES WHERE A FIXTURE'S DMX GOES, and it used to be unable to say so.
//
// The destination resolves per-fixture override → controller → global default (resolveDest). The
// override silently wins, and nothing here showed which rung had answered — so a fixture patched to
// a USB widget, carrying a stale `output.protocol = 'artnet'`, rendered as a perfectly healthy row
// while its head sat dark. Worse, the Protocol list offered Art-Net and sACN but NOT USB DMX, so
// this control could only ever override AWAY from a widget, never onto one; and its blank entry was
// labelled with the GLOBAL protocol — "Default (artnet)" on a fixture whose controller is a COM
// port, naming the one destination it would not use. Every part of it pointed away from the truth.
// It cost two hardware sessions before anyone looked at the field.
//
// So: USB DMX is selectable, the blank entry says what it actually falls through to for THIS
// fixture, and the panel always ends with the resolved destination and which rung supplied it.
export const FixtureRoutingPanel: React.FC = () => {
  const { settings, controllers } = useEditorPick('settings', 'controllers');
  const a = useEditorActions();
  const f = useSelectedFixture();

  // USB DMX interfaces for the device picker. Enumerated on mount and on demand, for the reason the
  // Routing modal gives: a widget is routinely plugged in AFTER the app is open, so a one-shot list
  // at startup leaves the picker permanently empty in the most common case.
  const [devices, setDevices] = useState<Array<{ path: string; label: string }>>([]);
  const rescan = useCallback(async () => {
    setDevices((await window.artlux?.listSerialDevices?.()) ?? []);
  }, []);
  useEffect(() => { void rescan(); }, [rescan]);

  if (!f) return null;

  // Resolved through the SAME function the frame loop and the collision detector use, so this
  // readout cannot drift from what actually goes on the wire.
  const def = { protocol: settings.protocol, ip: settings.artNetIp, broadcast: settings.broadcast };
  const ctrl = f.controllerId ? controllers.find((c) => c.id === f.controllerId) : undefined;
  const dest = resolveDest(f, ctrl, def);
  const inherited = resolveDest({ ...f, output: undefined }, ctrl, def); // what clearing it would give
  const describe = (d: { protocol: OutputProtocol; ip: string; broadcast: boolean; port?: string }) =>
    d.protocol === 'enttec' ? `USB DMX ${d.port || '— no device'}`
      : d.protocol === 'sacn' ? `sACN ${d.ip}`
        : `Art-Net ${d.ip}${d.broadcast ? ' (broadcast)' : ''}`;
  const overridden = !!f.output?.protocol;
  const serial = dest.protocol === 'enttec';
  const noDevice = serial && !dest.port; // a widget destination with no port transmits nowhere
  const setOut = (patch: Partial<NonNullable<Fixture['output']>>) =>
    a.updateFixture(f.id, { output: { ...f.output, ...patch } });

  const field = 'flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none';
  return (
    <>
      <div className="flex items-center justify-between text-xs gap-2">
        <label className="text-fg-2 w-16 truncate">Protocol</label>
        <select
          value={f.output?.protocol ?? ''}
          onChange={(e) => setOut({ protocol: (e.target.value || undefined) as OutputProtocol | undefined })}
          className={field}
        >
          {/* Names what THIS fixture falls through to, not the global protocol. */}
          <option value="">Default — {describe(inherited)}</option>
          <option value="artnet">Art-Net</option>
          <option value="sacn">sACN (E1.31)</option>
          <option value="enttec">USB DMX</option>
        </select>
      </div>
      {dest.protocol === 'sacn' && (
        <NumberField
          label="Priority" value={f.output?.priority ?? 100} step={1}
          onChange={(v) => setOut({ priority: Math.max(0, Math.min(200, Math.round(v))) })}
        />
      )}
      {serial ? (
        // A widget has no address — it has a PORT, and the operator must never have to type "COM3".
        <div className="flex items-center justify-between text-xs gap-2">
          <label className="text-fg-2 w-16 truncate">Device</label>
          <div className="flex-1 flex items-center gap-1 min-w-0">
            <select value={f.output?.port ?? ''} onChange={(e) => setOut({ port: e.target.value || undefined })} className={`${field} min-w-0`}>
              <option value="">{ctrl?.port ? `Default (${ctrl.port})` : 'Default — no device'}</option>
              {/* A port saved in the project but not attached right now must stay selectable, or
                  opening the show on another machine silently clears it. */}
              {f.output?.port && !devices.some((d) => d.path === f.output?.port) && (
                <option value={f.output.port}>{f.output.port} (not connected)</option>
              )}
              {devices.map((d) => <option key={d.path} value={d.path}>{d.label} — {d.path}</option>)}
            </select>
            <button onClick={() => void rescan()} title="Rescan for USB DMX interfaces" className="shrink-0 text-fg-3 hover:text-fg-1">
              <RefreshCw size={12} />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs gap-2">
            <label className="text-fg-2 w-16 truncate">Target IP</label>
            <Tooltip id="general.fixture-target-ip">
              <input
                type="text" value={f.output?.ip ?? ''}
                onChange={(e) => setOut({ ip: e.target.value || undefined })}
                placeholder={settings.artNetIp + ' (default)'}
                className={`${field} text-right font-mono`}
                {...help('general.fixture-target-ip')}
              />
            </Tooltip>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-fg-2">Broadcast (override)</span>
            <input
              type="checkbox" checked={f.output?.broadcast ?? false}
              onChange={(e) => setOut({ broadcast: e.target.checked })}
              className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
            />
          </div>
        </>
      )}
      <div className="flex items-center justify-between">
        <Tooltip id="general.sparse-output">
          <span className="text-xs text-fg-2" title="Skip universes whose data is unchanged" {...help('general.sparse-output')}>Sparse output</span>
        </Tooltip>
        <input
          type="checkbox" checked={f.output?.sparse ?? false}
          onChange={(e) => setOut({ sparse: e.target.checked })}
          className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
        />
      </div>
      {/* THE ANSWER TO "where does this fixture send?", always visible, with the rung that decided. */}
      <div className="text-micro font-mono text-fg-3">
        Sends to <span className={noDevice ? 'text-warn' : 'text-fg-1'}>{describe(dest)}</span>
        {overridden ? ' · fixture override' : ctrl ? ` · from ${ctrl.name}` : ' · global default'}
      </div>
      {noDevice && (
        <div className="flex items-center gap-1.5 text-mini text-warn">
          <AlertTriangle size={11} /> No USB device — this fixture transmits nowhere.
        </div>
      )}
    </>
  );
};

// ── Fixture ▸ Position (LIGHT FIXTURES ONLY) ────────────────────────────────────────────────
// WHERE IT HANGS. A light has no LED run, so `3D Layout` (spacing, arc sweep, matrix) is pixel-only
// — but that left a light with NO numeric position at all, reachable only by dragging the gizmo.
// A rigger works in numbers ("3 m up, 2 m stage left"), and a click-to-place is a first draft you
// then nudge exactly. So the position/rotation half of 3D Layout lives here too, for the kind that
// has no layout to go with it.
export const FixturePositionPanel: React.FC = () => {
  const { fixtures, selectedFixtureIds } = useEditorPick('fixtures', 'selectedFixtureIds');
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f) return null;
  const p = effectivePosObj(f);
  const rot = effectiveRotObj(f);
  const setPos = (k: 'x' | 'y' | 'z', v: number) => a.updateFixture(f.id, { position3D: { ...p, [k]: v } });
  const setRot = (k: 'pitch' | 'yaw' | 'roll', v: number) => a.updateFixture(f.id, { rotation3D: { ...rot, [k]: v } });
  // Applied to the whole light selection, not just the primary: a rig is mounted a truss at a time,
  // and "these eight are on the floor" is one statement about eight fixtures — one undo entry too.
  const setMount = (m: FixtureMount | undefined) => {
    const targets = [f, ...selectedFixtureIds
      .filter((id) => id !== f.id)
      .map((id) => fixtures.find((x) => x.id === id))
      .filter((x): x is Fixture => !!x && isLight(x))];
    a.recordHistory();
    a.commitFixtures(targets.map((t) => ({ id: t.id, mount: m })));
  };
  return (
    <>
      {/* WHICH WAY IT POINTS BEFORE ANYONE AIMS IT — above the numbers, because it is the coarse
          statement those numbers then trim, and because typing pitch −90 by hand is what it replaces. */}
      <Tooltip id="fixture.mount">
        <div className="flex items-center justify-between text-xs gap-2" {...help('fixture.mount')}>
          <label className="text-fg-2 w-16 truncate">Mount</label>
          <Select value={f.mount ?? ''} onChange={(e) => setMount((e.target.value || undefined) as FixtureMount | undefined)}>
            <option value="ceiling">Ceiling — points down</option>
            <option value="floor">Floor — points up</option>
            <option value="">Free — pitch/yaw/roll only</option>
          </Select>
        </div>
      </Tooltip>
      <VectorField label="Position" unit="m" step={0.05} axes={[
        { key: 'X', value: +p.x.toFixed(3), onChange: (v) => setPos('x', v) },
        { key: 'Y', value: +p.y.toFixed(3), onChange: (v) => setPos('y', v) },
        { key: 'Z', value: +p.z.toFixed(3), onChange: (v) => setPos('z', v) },
      ]} />
      <VectorField label="Rotation" unit="°" step={1} axes={[
        { key: 'P', value: +rot.pitch.toFixed(1), title: 'Pitch', onChange: (v) => setRot('pitch', v) },
        { key: 'Y', value: +rot.yaw.toFixed(1), title: 'Yaw', onChange: (v) => setRot('yaw', v) },
        { key: 'R', value: +rot.roll.toFixed(1), title: 'Roll', onChange: (v) => setRot('roll', v) },
      ]} />
      {/* A head has no LED run to lay out, but it does have a body, and this is what sizes it — so the
          same three numbers belong here too rather than only on the pixel card. */}
      <ScaleFields f={f} />
    </>
  );
};

// Scale, per axis, in the FIXTURE's own frame — X along the LED line and the matrix columns, Y across
// the rows, Z through the housing. The gizmo's scale handles write the same three numbers (three drives
// them independently and always in local space), so this is the typed half of the same control rather
// than a second way to size a fixture.
//
// Shared by both position cards, because a light has no `3D Layout` section to put it in and its body
// is scaled by exactly this.
const ScaleFields: React.FC<{ f: Fixture }> = ({ f }) => {
  const a = useEditorActions();
  const s = effectiveScale3(f);
  // Always writes the per-axis field, and retires the legacy uniform one on the same edit — the same
  // rule the gizmo follows, so a fixture never carries two answers to how big it is.
  const set = (k: 'x' | 'y' | 'z', v: number) => a.updateFixture(f.id, {
    scaleXYZ: [k === 'x' ? v : s.x, k === 'y' ? v : s.y, k === 'z' ? v : s.z],
    scale3D: undefined,
  });
  return (
    <>
      <VectorField label="Scale" unit="×" step={0.05} min={0.01} axes={[
        { key: 'X', value: +s.x.toFixed(3), onChange: (v) => set('x', Math.max(0.01, v)) },
        { key: 'Y', value: +s.y.toFixed(3), onChange: (v) => set('y', Math.max(0.01, v)) },
        { key: 'Z', value: +s.z.toFixed(3), onChange: (v) => set('z', Math.max(0.01, v)) },
      ]} />
    </>
  );
};

// ── Fixture ▸ 3D Layout ─────────────────────────────────────────────────────────────────────
export const FixtureLayout3DPanel: React.FC = () => {
  const a = useEditorActions();
  const f = useSelectedFixture();
  if (!f) return null;
  const p = effectivePosObj(f);
  const rot = effectiveRotObj(f);
  const L = effectiveLayout(f);
  const setPos = (k: 'x' | 'y' | 'z', v: number) => a.updateFixture(f.id, { position3D: { x: p.x, y: p.y, z: p.z, [k]: v } });
  const setRot = (k: 'pitch' | 'yaw' | 'roll', v: number) => a.updateFixture(f.id, { rotation3D: { ...rot, [k]: v } });
  const setLayout = (patch: Partial<typeof L>) => a.updateFixture(f.id, { layout3D: { ...L, ...patch } });
  return (
    <>
      <VectorField label="Position" unit="m" step={0.05} axes={[
        { key: 'X', value: +p.x.toFixed(3), onChange: (v) => setPos('x', v) },
        { key: 'Y', value: +p.y.toFixed(3), onChange: (v) => setPos('y', v) },
        { key: 'Z', value: +p.z.toFixed(3), onChange: (v) => setPos('z', v) },
      ]} />
      <VectorField label="Rotation" unit="°" step={1} axes={[
        { key: 'P', value: +rot.pitch.toFixed(1), title: 'Pitch', onChange: (v) => setRot('pitch', v) },
        { key: 'Y', value: +rot.yaw.toFixed(1), title: 'Yaw', onChange: (v) => setRot('yaw', v) },
        { key: 'R', value: +rot.roll.toFixed(1), title: 'Roll', onChange: (v) => setRot('roll', v) },
      ]} />
      <ScaleFields f={f} />

      <div className="flex items-center justify-between text-xs gap-2 pt-1">
        <label className="text-fg-2 w-16 truncate">Layout</label>
        <select
          value={L.type}
          onChange={(e) => setLayout({ type: e.target.value as Layout3DType })}
          className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none"
        >
          <option value="line">Line</option>
          <option value="matrix">Matrix</option>
          <option value="arc">Arc</option>
        </select>
      </div>
      {L.type !== 'arc' && (
        <NumberField label="Spacing" value={+L.ledSpacing.toFixed(4)} step={0.001} onChange={(v) => setLayout({ ledSpacing: Math.max(0.001, v) })} />
      )}
      {L.type === 'matrix' && (
        <>
          <NumberField label="Cols" value={L.matrixCols} step={1} onChange={(v) => setLayout({ matrixCols: Math.max(1, Math.round(v)) })} />
          <NumberField label="Rows" value={L.matrixRows} step={1} onChange={(v) => setLayout({ matrixRows: Math.max(1, Math.round(v)) })} />
          <div className="flex items-center justify-between">
            <Tooltip id="general.serpentine">
              <span className="text-xs text-fg-2" {...help('general.serpentine')}>Serpentine</span>
            </Tooltip>
            <input
              type="checkbox" checked={L.serpentine}
              onChange={(e) => setLayout({ serpentine: e.target.checked })}
              className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
            />
          </div>
        </>
      )}
      {L.type === 'arc' && (
        <>
          <NumberField label="Radius" value={+L.arcRadius.toFixed(3)} step={0.05} onChange={(v) => setLayout({ arcRadius: Math.max(0.01, v) })} />
          <NumberField label="Angle" value={L.arcAngle} step={5} onChange={(v) => setLayout({ arcAngle: v })} />
        </>
      )}
    </>
  );
};
