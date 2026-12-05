import React from 'react';
import { SurfaceContent, SourceType, VideoLayer, Surface } from '../types';
import { FULL_RECT, type SrcRect } from '../../../shared/protocol';
import { clampRect } from '../services/outputSpan';
import { Monitor, Image as ImageIcon, Video, Sparkles, Network, Cast, Radio, Slash, Film, Clapperboard, Crosshair, PersonStanding, Radar, Crop, Code2, Type, Aperture, Camera as CameraIcon, Layers } from 'lucide-react';
import { Slider } from './ui';
import { Tooltip } from './ui/Tooltip';
import { help } from '../services/helpBus';
import { EFFECT_NAMES } from '../gpu/effects';
import { PALETTE_NAMES } from '../gpu/palettes';
import { contentSourceRegistry, contentSourceUiRegistry } from '../host/registries';
import { pluginUiWindow } from '../host/pluginUi';
import { CameraSettings } from './CameraSettings';

// Which local GPU-share button to offer — see the picker below. Same idiom as MenuBar's shortcut
// glyphs; the renderer has no platform on `window.artlux`.
const isMac = typeof navigator !== 'undefined' && navigator.platform.toLowerCase().includes('mac');

// The content-source picker grid + per-type config (Spout sender, NDI source, Effect params,
// Tracking options, Layer track, opacity). Shared by the surface inspector and the timeline clip
// inspector so both edit a SurfaceContent identically. `onChange` merges a patch into the content;
// `onTypeChange` switches the source type (resetting per-type fields). File types (Video/Image)
// resolve a path and merge { type, url }. Set showLayerOption=false for timeline clips (a layer
// can't host a clip of itself).
interface ContentEditorProps {
  content: SurfaceContent;
  onChange: (patch: Partial<SurfaceContent>) => void;
  onTypeChange: (type: SurfaceContent['type']) => void;
  layers: VideoLayer[];
  showLayerOption?: boolean;
  // Slice support (surface inspector only — a timeline clip has no surface to crop). Omitting either
  // hides the Slice option, which is how the clip inspector opts out without another flag.
  surfaces?: Surface[];
  selfId?: string;
  /**
   * Fold the 12-button source grid away once a type is chosen, leaving a one-line "Source: Text ·
   * Change" header.
   *
   * For the surface inspector, false: that column is tall and the grid IS the content control. For a
   * TIMELINE CLIP it is the opposite — the inspector is a floating panel inside a drawer only a few
   * hundred pixels tall, and the grid ate ~250px of it before a single parameter appeared. With a
   * text clip's dozen-odd controls below, everything past `Font` was simply off the bottom.
   */
  collapsePicker?: boolean;
}

// The types this file draws itself. Anything else belongs to a plugin (see the registry lookups below).
const CORE_TYPES = new Set<string>([
  SourceType.VIDEO, SourceType.IMAGE, SourceType.CAMERA, SourceType.DMX_IN, SourceType.LAYER,
  SourceType.PROGRAM, SourceType.SLICE, SourceType.NONE, 'EFFECT',
]);

/** What to call a content type in one word, for the collapsed header. */
function typeLabelOf(t: SurfaceContent['type']): string {
  if (t === 'EFFECT') return 'Effect';
  if (t === 'SHADER') return 'Shader';
  if (t === 'TEXT') return 'Text';
  if (t === 'VP_CAMERA') return 'Virtual camera';
  if (t === 'VP_SDI') return 'Camera feed';
  if (t === 'VP_KEY') return 'Key';
  const s = String(t);
  return s.charAt(0) + s.slice(1).toLowerCase();
}

const btnCls = (active: boolean) =>
  `flex flex-col items-center justify-center p-2 rounded border transition-all ${active ? 'bg-sel-surface/10 border-sel-surface text-sel-surface' : 'bg-surface-2 border-line-1 text-fg-2 hover:bg-surface-3'}`;

/**
 * WHICH TRACKS THIS SURFACE SHOWS — one, or several stacked.
 *
 * A checklist rather than a dropdown, because the answer is genuinely a SET. A surface could show one
 * track or the whole timeline and nothing in between, so "this video with that title over it" was only
 * expressible if every surface wanted the same pair — and with two outputs carrying different content,
 * not expressible at all. The timeline was already a compositor; it just could not be addressed per
 * surface.
 *
 * Ticking ONE writes the plain `layerId` every project already uses — no stack, no canvas, no
 * composite. Two or more writes `layerIds`, and the surface composites them.
 *
 * Z-ORDER IS THE TRACK STACK'S, not the order they were ticked. The timeline is where an operator
 * reads which track is on top; letting a checklist reorder it would make the same two tracks composite
 * differently on two surfaces for no visible reason.
 */
const LayerPick: React.FC<{ content: SurfaceContent; layers: VideoLayer[]; onChange: (p: Partial<SurfaceContent>) => void }> = ({ content: c, layers, onChange }) => {
  const chosen = c.layerIds && c.layerIds.length ? c.layerIds : (c.layerId ? [c.layerId] : []);
  const set = new Set(chosen);
  const commit = (ids: string[]) => {
    // Keep storage in TIMELINE order so the field reads the way the stack draws.
    const ordered = layers.filter((l) => ids.includes(l.id)).map((l) => l.id);
    if (ordered.length <= 1) onChange({ layerId: ordered[0] ?? '', layerIds: undefined });
    else onChange({ layerId: ordered[0], layerIds: ordered });
  };
  return (
    <div className="pt-1">
      <div className="mb-1 flex items-center justify-between">
        <label className="text-micro text-fg-2">Tracks</label>
        {chosen.length > 1 && <span className="text-micro text-fg-3">{chosen.length} stacked, front to back</span>}
      </div>
      <Tooltip id="content.layer-track">
        <div className="max-h-32 overflow-y-auto rounded border border-line-1 bg-surface-0" {...help('content.layer-track')}>
          {layers.length === 0 && <div className="px-1.5 py-1 text-micro text-fg-3">No tracks on this timeline yet.</div>}
          {layers.map((l) => (
            <label key={l.id} className="pressable flex cursor-pointer items-center gap-1.5 px-1.5 py-1 text-micro text-fg-1">
              <input
                type="checkbox"
                checked={set.has(l.id)}
                onChange={(e) => commit(e.target.checked ? [...chosen, l.id] : chosen.filter((x) => x !== l.id))}
                className="cursor-pointer rounded border-line-2 bg-surface-0 text-accent"
              />
              {l.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.color }} />}
              <span className="truncate">{l.name}</span>
            </label>
          ))}
        </div>
      </Tooltip>
    </div>
  );
};

const ContentEditorImpl: React.FC<ContentEditorProps> = ({ content: c, onChange, onTypeChange, layers, showLayerOption = true, surfaces, selfId, collapsePicker = false }) => {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const gridShown = !collapsePicker || pickerOpen || c.type === SourceType.NONE;
  // Sliceable = anything that isn't this surface and isn't itself a slice (slices don't nest —
  // any sub-region is expressible as one rect on the original, and refusing it removes every cycle).
  const sliceable = (surfaces ?? []).filter((s) => s.id !== selfId && s.content.type !== SourceType.SLICE);
  const canSlice = !!surfaces && !!selfId;
  const rect: SrcRect = c.sliceRect ?? FULL_RECT;
  const setRect = (patch: Partial<SrcRect>) => onChange({ sliceRect: clampRect({ ...rect, ...patch }) });
  // Plugin content types (Spout, NDI, TRACKING) own their own inspector + discovery inside the
  // provider's `editor` (rendered below); the picker buttons just switch the core SourceType enum.
  const pickType = (type: SurfaceContent['type']) => onTypeChange(type);
  const onFile = (e: React.ChangeEvent<HTMLInputElement>, type: SourceType) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const path = window.artlux?.getPathForFile?.(file);
    // Picked, not imported: the surface points at the file where it lies and nothing copies it into the
    // project. So nothing else admits it to `artlux-media://` either, and an unadmitted path serves a
    // 403 — which downstream looks exactly like a black surface. See src/main/mediaAccess.
    if (path) window.artlux?.admitDroppedMedia?.(path);
    onChange({ type, url: path || URL.createObjectURL(file) });
  };

  return (
    <>
      {collapsePicker && c.type !== SourceType.NONE && (
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-micro text-fg-2">Source: <span className="text-fg-1">{typeLabelOf(c.type)}</span></span>
          <button onClick={() => setPickerOpen((v) => !v)}
            className="shrink-0 rounded border border-line-1 px-1.5 py-0.5 text-micro text-fg-2 hover:text-fg-1"
            title="Pick a different content source">{pickerOpen ? 'Done' : 'Change'}</button>
        </div>
      )}
      <div className={`grid grid-cols-3 gap-1 ${gridShown ? '' : 'hidden'}`}>
        <Tooltip id="content.none">
          <button onClick={() => pickType(SourceType.NONE)} className={btnCls(c.type === SourceType.NONE)} {...help('content.none')}>
            <Slash size={16} className="mb-1" /><span className="text-micro">None</span>
          </button>
        </Tooltip>
        <Tooltip id="content.camera">
          <button onClick={() => pickType(SourceType.CAMERA)} className={btnCls(c.type === SourceType.CAMERA)} {...help('content.camera')}>
            <Video size={16} className="mb-1" /><span className="text-micro">Camera</span>
          </button>
        </Tooltip>
        {/* role="button"+tabIndex make the <label> keyboard-focusable (the global :focus-visible ring
            shows on it), and Enter/Space opens the hidden file input — a keyboard user could not reach
            these pickers before (the input is display:none, and a bare <label> isn't focusable). */}
        <Tooltip id="content.video">
          <label
            role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.click(); } }}
            className={`pressable relative cursor-pointer ${btnCls(c.type === SourceType.VIDEO)}`} {...help('content.video')}
          >
            <input type="file" accept="video/*" className="hidden" onChange={(e) => onFile(e, SourceType.VIDEO)} />
            <Monitor size={16} className="mb-1" /><span className="text-micro">Video</span>
          </label>
        </Tooltip>
        <Tooltip id="content.image">
          <label
            role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.click(); } }}
            className={`pressable relative cursor-pointer ${btnCls(c.type === SourceType.IMAGE)}`} {...help('content.image')}
          >
            <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e, SourceType.IMAGE)} />
            <ImageIcon size={16} className="mb-1" /><span className="text-micro">Image</span>
          </label>
        </Tooltip>
        <Tooltip id="content.dmx-in">
          <button onClick={() => pickType(SourceType.DMX_IN)} className={btnCls(c.type === SourceType.DMX_IN)} title="Art-Net / sACN in" {...help('content.dmx-in')}>
            <Network size={16} className="mb-1" /><span className="text-micro">DMX In</span>
          </button>
        </Tooltip>
        {/* THE LOCAL GPU SHARE — ONE BUTTON PER PLATFORM, NOT BOTH EVERYWHERE.
            Spout is Windows-only and Syphon is macOS-only, so showing both would always leave one
            dead button that can do nothing but explain itself. Show the one that can work here.

            ...but keep the OTHER one visible when the surface is ALREADY set to it, because a
            project authored on Windows opens on a Mac with SPOUT content: hiding the button would
            leave the picker with nothing highlighted, and an operator cannot fix a blank surface
            whose type the UI refuses to name. Seeing "Spout" selected — with the inspector's
            incompatibility banner under it — is what turns a mystery into an instruction. */}
        {(!isMac || c.type === SourceType.SPOUT) && (
          <Tooltip id="content.spout">
            <button onClick={() => pickType(SourceType.SPOUT)} className={btnCls(c.type === SourceType.SPOUT)} {...help('content.spout')}>
              <Cast size={16} className="mb-1" /><span className="text-micro">Spout</span>
            </button>
          </Tooltip>
        )}
        {(isMac || c.type === SourceType.SYPHON) && (
          <Tooltip id="content.syphon">
            <button onClick={() => pickType(SourceType.SYPHON)} className={btnCls(c.type === SourceType.SYPHON)} {...help('content.syphon')}>
              <Cast size={16} className="mb-1" /><span className="text-micro">Syphon</span>
            </button>
          </Tooltip>
        )}
        <Tooltip id="content.ndi">
          <button onClick={() => pickType(SourceType.NDI)} className={btnCls(c.type === SourceType.NDI)} title="NDI network video" {...help('content.ndi')}>
            <Radio size={16} className="mb-1" /><span className="text-micro">NDI</span>
          </button>
        </Tooltip>
        <Tooltip id="content.effect">
          <button onClick={() => pickType('EFFECT')} className={btnCls(c.type === 'EFFECT')} {...help('content.effect')}>
            <Sparkles size={16} className="mb-1" /><span className="text-micro">Effect</span>
          </button>
        </Tooltip>
        {/* Hand-written like every other plugin type here (NDI, Spout, Tracking, MediaPipe, Augmenta),
            even though ContentSourceProvider publishes a `pickerButton` the SDK nobody reads. Rendering
            these from the registry is the obvious cleanup and a separate one — doing it here alone
            would give the plugins that still declare a button two of them. */}
        <Tooltip id="content.shader">
          <button onClick={() => pickType('SHADER')} className={btnCls(c.type === 'SHADER')} title="Operator-authored GLSL generative content" {...help('content.shader')}>
            <Code2 size={16} className="mb-1" /><span className="text-micro">Shader</span>
          </button>
        </Tooltip>
        <Tooltip id="content.text">
          <button onClick={() => pickType('TEXT')} className={btnCls(c.type === 'TEXT')} title="Typed copy — a title, a name, a credit" {...help('content.text')}>
            <Type size={16} className="mb-1" /><span className="text-micro">Text</span>
          </button>
        </Tooltip>
        {showLayerOption && (
          <Tooltip id="content.layer">
            <button onClick={() => pickType(SourceType.LAYER)} className={btnCls(c.type === SourceType.LAYER)} title="A single timeline track" {...help('content.layer')}>
              <Film size={16} className="mb-1" /><span className="text-micro">Layer</span>
            </button>
          </Tooltip>
        )}
        {showLayerOption && (
          <Tooltip id="content.timeline">
            <button onClick={() => pickType(SourceType.PROGRAM)} className={btnCls(c.type === SourceType.PROGRAM)} title="The whole timeline composited (all contributing layers)" {...help('content.timeline')}>
              <Clapperboard size={16} className="mb-1" /><span className="text-micro">Timeline</span>
            </button>
          </Tooltip>
        )}
        <Tooltip id="content.tracking">
          <button onClick={() => pickType(SourceType.TRACKING)} className={btnCls(c.type === SourceType.TRACKING)} title="LiDAR blob tracking (projection-mappable)" {...help('content.tracking')}>
            <Crosshair size={16} className="mb-1" /><span className="text-micro">Tracking</span>
          </button>
        </Tooltip>
        <Tooltip id="content.mediapipe">
          <button onClick={() => pickType(SourceType.MEDIAPIPE)} className={btnCls(c.type === SourceType.MEDIAPIPE)} title="Camera pose tracking (MediaPipe BlazePose)" {...help('content.mediapipe')}>
            <PersonStanding size={16} className="mb-1" /><span className="text-micro">MediaPipe</span>
          </button>
        </Tooltip>
        <Tooltip id="content.augmenta">
          <button onClick={() => pickType(SourceType.AUGMENTA)} className={btnCls(c.type === SourceType.AUGMENTA)} title="Augmenta box optical tracking (OSC)" {...help('content.augmenta')}>
            <Radar size={16} className="mb-1" /><span className="text-micro">Augmenta</span>
          </button>
        </Tooltip>
        {/* VP3-2: the virtual world from a tracked camera (@artlux/plugin-virtual-production — its fragment below). */}
        <Tooltip id="content.vpcamera">
          <button onClick={() => pickType('VP_CAMERA')} className={btnCls(c.type === 'VP_CAMERA')} title="Virtual camera (VP) — the virtual world seen from a tracked camera" {...help('content.vpcamera')}>
            <Aperture size={16} className="mb-1" /><span className="text-micro">Virtual cam</span>
          </button>
        </Tooltip>
        {/* VP-K K1: the real camera's picture — a DeckLink, a recorded plate, the test pattern (the VP plugin's fragment). */}
        <Tooltip id="content.vpfeed">
          <button onClick={() => pickType('VP_SDI')} className={btnCls(c.type === 'VP_SDI')} title="Camera feed (VP) — the real camera's picture: DeckLink SDI, a recorded plate, or a test pattern" {...help('content.vpfeed')}>
            <CameraIcon size={16} className="mb-1" /><span className="text-micro">Camera feed</span>
          </button>
        </Tooltip>
        {/* VP-K K2: the camera feed keyed over the virtual world (the VP plugin's fragment). */}
        <Tooltip id="content.vpkey">
          <button onClick={() => pickType('VP_KEY')} className={btnCls(c.type === 'VP_KEY')} title="Key (VP) — the camera's green screen keyed over the virtual world" {...help('content.vpkey')}>
            <Layers size={16} className="mb-1" /><span className="text-micro">Key</span>
          </button>
        </Tooltip>
        {canSlice && (
          <Tooltip id="content.slice">
            <button onClick={() => pickType(SourceType.SLICE)} className={btnCls(c.type === SourceType.SLICE)}
              title="A cropped region of another surface — how one picture spans several projectors" {...help('content.slice')}>
              <Crop size={16} className="mb-1" /><span className="text-micro">Slice</span>
            </button>
          </Tooltip>
        )}
      </div>

      {canSlice && c.type === SourceType.SLICE && (
        <div className="space-y-1 pt-1">
          <div className="flex items-center gap-1">
            <label className="text-fg-2 w-12 text-micro">Of</label>
            <Tooltip id="content.slice-of">
              <select value={c.sliceOf ?? ''} onChange={(e) => onChange({ sliceOf: e.target.value })} {...help('content.slice-of')}
                className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
                <option value="">— select a surface —</option>
                {sliceable.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Tooltip>
          </div>
          {/* The crop, in fractions of the source picture. Set these by hand for a one-off; for a
              projector array use Outputs → Spans, which derives them AND the soft edges together. */}
          <div className="grid grid-cols-4 gap-1">
            {([['x', 'X'], ['y', 'Y'], ['w', 'W'], ['h', 'H']] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-1 text-micro text-fg-2">
                <span className="text-fg-3">{label}</span>
                <input type="number" step={0.01} min={0} max={1} value={+rect[k].toFixed(3)}
                  onChange={(e) => setRect({ [k]: +e.target.value } as Partial<SrcRect>)}
                  className="w-full min-w-0 bg-surface-0 border border-line-1 rounded px-1 py-0.5 text-right text-fg-1 num focus:border-accent focus:outline-none" />
              </label>
            ))}
          </div>
          {sliceable.length === 0 && <div className="text-micro text-fg-3 italic">No other surface to slice.</div>}
        </div>
      )}

      {c.type === SourceType.CAMERA && <CameraSettings content={c} onChange={onChange} />}

      {showLayerOption && c.type === SourceType.LAYER && (
        <LayerPick content={c} layers={layers} onChange={onChange} />
      )}

      {/* Plugin-contributed content types (Spout, NDI, …) render their own inspector + discovery here.
          The UI half's fragment first (host/pluginUi.ts — it is the only one a panel window has), then
          the transitional one a plugin still keeps on its runtime provider (the editor only). */}
      {(() => {
        const ui = contentSourceUiRegistry.get(c.type);
        const Editor = ui?.editor ?? contentSourceRegistry.get(c.type)?.editor;
        if (Editor) return <Editor content={c} onChange={onChange} />;
        // A PANEL WINDOW carries no plugin runtime, so a plugin that has not split out its UI half has
        // nothing to draw here. Say where it is set up rather than show a source with no settings,
        // which reads as "this source has none".
        if (!ui && !CORE_TYPES.has(String(c.type)) && pluginUiWindow() === 'panel') {
          return (
            <div className="text-micro text-fg-3 italic" data-content-elsewhere={String(c.type)}>
              {typeLabelOf(c.type)} settings are set up in the editor window.
            </div>
          );
        }
        return null;
      })()}

      {c.type === 'EFFECT' && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between text-xs gap-2">
            <label className="text-fg-2 w-16 truncate">Effect</label>
            <Tooltip id="content.effect-select">
              <select value={c.effectId ?? 0} onChange={(e) => onChange({ effectId: parseInt(e.target.value) })} {...help('content.effect-select')}
                className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none">
                {EFFECT_NAMES.map((name, i) => <option key={i} value={i}>{name}</option>)}
              </select>
            </Tooltip>
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <label className="text-fg-2 w-16 truncate">Palette</label>
            <Tooltip id="content.palette-select">
              <select value={c.paletteId ?? 0} onChange={(e) => onChange({ paletteId: parseInt(e.target.value) })} {...help('content.palette-select')}
                className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 focus:border-accent focus:outline-none">
                {PALETTE_NAMES.map((name, i) => <option key={i} value={i}>{name}</option>)}
              </select>
            </Tooltip>
          </div>
          <Slider label="Speed" value={c.speed ?? 0.5} min={0} max={1} step={0.01}
            format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ speed: v })} />
          <Slider label="Intensity" value={c.intensity ?? 0.5} min={0} max={1} step={0.01}
            format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ intensity: v })} />
        </div>
      )}

      {c.type === SourceType.TRACKING && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-1">
            <label className="text-fg-2 w-12 text-micro">Source</label>
            <Tooltip id="content.tracking-source">
              <select value={c.trackingSource ?? 'SOL'} onChange={(e) => onChange({ trackingSource: e.target.value })} {...help('content.tracking-source')}
                className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
                <option value="SOL">SOL — floor</option>
                <option value="MUR">MUR — wall</option>
                <option value="SOL_MUR">SOL_MUR — combined</option>
              </select>
            </Tooltip>
          </div>
          <div className="flex items-center gap-1">
            <label className="text-fg-2 w-12 text-micro" title="A timeline video layer drawn under the blobs (projects as one surface)">Background</label>
            <select value={c.bgLayerId ?? ''} onChange={(e) => onChange({ bgLayerId: e.target.value || undefined })}
              className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
              <option value="">— none —</option>
              {layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <Slider label="Blob size" value={c.blobSize ?? 0.04} min={0.01} max={0.15} step={0.005}
            format={(v) => `${Math.round(v * 100)}%`} onInput={(v) => onChange({ blobSize: v })} onChange={(v) => onChange({ blobSize: v })} />
          <Slider label="Trail (s)" value={c.trailSeconds ?? 1.2} min={0} max={3} step={0.1}
            format={(v) => `${v.toFixed(1)}s`} onInput={(v) => onChange({ trailSeconds: v })} onChange={(v) => onChange({ trailSeconds: v })} />
          <div className="flex items-center gap-1">
            <label className="text-fg-2 w-12 text-micro">Rotate</label>
            <Tooltip id="content.tracking-rotate">
              <select value={c.rotate ?? 0} onChange={(e) => onChange({ rotate: parseInt(e.target.value) })} {...help('content.tracking-rotate')}
                className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
                {[0, 90, 180, 270].map((d) => <option key={d} value={d}>{d}°</option>)}
              </select>
            </Tooltip>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-micro text-fg-2">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={c.flipH ?? false} onChange={(e) => onChange({ flipH: e.target.checked })} />Flip H</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={c.flipV ?? false} onChange={(e) => onChange({ flipV: e.target.checked })} />Flip V</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={c.showIds ?? false} onChange={(e) => onChange({ showIds: e.target.checked })} />Show IDs</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={c.calibration ?? false} onChange={(e) => onChange({ calibration: e.target.checked })} />Calibrate</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={c.trail !== false} onChange={(e) => onChange({ trail: e.target.checked })} />Trail</label>
          </div>
        </div>
      )}

      {c.type !== SourceType.NONE && (
        <div className="pt-2">
          <Slider label="Opacity" value={c.opacity ?? 1} min={0} max={1} step={0.01}
            format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ opacity: v })} />
        </div>
      )}
    </>
  );
};

// Memoized: the renderer repaints per frame during playback, and a parent re-render would tear down an
// OPEN native <select> in this inspector (color order, effect, tracking source) mid-interaction — the
// documented drop-selection hazard. With stable props from the editor store, this now holds its ground.
export const ContentEditor = React.memo(ContentEditorImpl);
