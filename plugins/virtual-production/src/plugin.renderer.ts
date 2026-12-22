// Virtual production — renderer activation (VP1: camera tracking input; plans/virtual-production.md §3, kickoff §5).
//
// Registers:
//   • the Virtual Production workspace CONTEXT (a rail entry, cluster 'build') around the one 3D scene viewport:
//     the tracked cameras on the left, the selected camera's settings + live numbers on the right;
//   • a SCENE-VIZ overlay — each tracked camera's body and frustum in the editor's 3D view, following the live pose;
//   • the link to the main half (main window only): the camera set goes to the engine on every change, the engine's
//     throttled poses come back into vpStore, and the engine's on/off answer drives the "tracking needs the engine"
//     notice.
// No socket and no packet parse here — the engine binds the FreeD ports (Rule 1, guarded by verify:invariants).

import React from 'react';
import type { ComponentType } from 'react';
import { Video, Activity, Film } from 'lucide-react';
import type { RendererPlugin, RendererPluginContext } from '@artlux/sdk/renderer';
import { SCENE_3D_VIEWPORT } from '@/components/shell/viewportIds'; // the ONE scene3d viewport id — a leaf module, never the shell
import * as vpStore from './vpStore';
import { VpCameraList, VpCameraInspector } from './VpPanels';
import VpCameraViz from './VpCameraViz';
import { VpHealthPanel } from './VpHealth';
import { VpTakesPanel } from './VpTakes';
import { VpStatusChip } from './VpStatusChip';
import { registerCameraView, previewPicture } from './VpCameraView';
import * as vpCameraSource from './vpCameraSource';
import { VP_CAMERA } from './vpCameraSource';
import * as vpCameraFeed from './vpCameraFeed';
import * as vpKeySource from './vpKeySource';
import { addControlRoute } from '@/services/oscController'; // host module — the OSC control router's route seam
import { handleVpOsc } from './vpOsc';
import { registerVpTablet } from './vpTablet';
import { startAssist } from './vpAssist';
import type { SurfaceContent } from '@/types';

// The timeline drawer's viewport id (src/renderer/contexts/index.tsx VIEWPORT_TIMELINE). Named as a string, not
// imported: that module pulls the whole core workspace, and a plugin must not drag it into its chunk.
const VIEWPORT_TIMELINE = 'core.viewport.timeline';

let offOsc: (() => void) | null = null;
let offTablet: (() => void) | null = null;
let offAssist: (() => void) | null = null;

export const plugin: RendererPlugin = {
  manifest: { id: 'virtual-production', name: 'Virtual Production', version: '0.0.0' },

  activate(ctx: RendererPluginContext): void {
    // VP3-2: the VIRTUAL CAMERA content type — a surface showing the virtual world (vpWorld models) from a tracked
    // camera, drawn by the native engine (vpCameraSource.ts). Registered in every window: a window that composites a
    // VP_CAMERA surface without it would find no provider and draw nothing — the card is the point.
    ctx.contentSources.register({
      type: VP_CAMERA,
      getDrawable: (key, content) => vpCameraSource.getDrawable(key, content as SurfaceContent),
      getDrawableGeneration: (key) => vpCameraSource.getDrawableGeneration(key),
      release: (key) => vpCameraSource.release(key),
      nativeSource: (key, content) => vpCameraSource.nativeSource(key, content as SurfaceContent),
      // The Output Preview card shows the ENGINE's picture (getDrawable is only the info card) — VpCameraView.previewPicture.
      previewDrawable: (key) => previewPicture(key),
      // TRANSITIONAL editor (on the runtime provider, as plugins without a UI half do): it reads vpStore, the runtime's.
      editor: vpCameraSource.VpCameraContentEditor as never,
    });

    // VP-K K1: the CAMERA FEED — the real camera's picture (a DeckLink, a recorded plate, the test pattern), read by the
    // native engine (vpCameraFeed.tsx). Every window, for the same reason as the Virtual camera: no provider, no card.
    ctx.contentSources.register({
      type: vpCameraFeed.VP_SDI,
      getDrawable: (key, content) => vpCameraFeed.getDrawable(key, content as SurfaceContent),
      getDrawableGeneration: (key) => vpCameraFeed.getDrawableGeneration(key),
      release: (key) => vpCameraFeed.release(key),
      nativeSource: (key, content) => vpCameraFeed.nativeSource(key, content as SurfaceContent),
      // The Output Preview card shows the ENGINE's picture (getDrawable is only the info card) — VpCameraView.previewPicture.
      previewDrawable: (key) => previewPicture(key),
      editor: vpCameraFeed.VpCameraFeedEditor as never,
    });

    // VP-K K2: the KEY — the camera feed keyed over the virtual world, by the native engine (vpKeySource.tsx).
    ctx.contentSources.register({
      type: vpKeySource.VP_KEY,
      getDrawable: (key, content) => vpKeySource.getDrawable(key, content as SurfaceContent),
      getDrawableGeneration: (key) => vpKeySource.getDrawableGeneration(key),
      release: (key) => vpKeySource.release(key),
      nativeSource: (key, content) => vpKeySource.nativeSource(key, content as SurfaceContent),
      // The Output Preview card shows the ENGINE's picture (getDrawable is only the info card) — VpCameraView.previewPicture.
      previewDrawable: (key) => previewPicture(key),
      editor: vpKeySource.VpKeyEditor as never,
    });

    // Everything else is editor-only: a projector window has no document and no rail.
    if (ctx.window !== 'main') return;

    ctx.panels.register({ id: 'vp.cameras', mount: 'browser', title: 'Stages & cameras', icon: React.createElement(Video, { size: 12 }), grow: true, Component: VpCameraList });
    // UX3: one selection-driven inspector — the selected Stage, else the selected camera (the id stays: banked dock trees name it).
    ctx.panels.register({ id: 'vp.camera', mount: 'inspector', title: 'Inspector', Component: VpCameraInspector });
    // UX1 (plans/vp-ux.md §5.2): the Health dock tab. `menuAction` is its ONE reveal door — View ▸ VP Health and the
    // status chip both dispatch it, and the host's openDockPanel goes to this context and writes the dock tree.
    ctx.panels.register({ id: 'vp.health', mount: 'dock', title: 'VP Health', icon: React.createElement(Activity, { size: 12 }), menuAction: vpStore.HEALTH_ACTION, Component: VpHealthPanel });
    // UX6: the Takes dock tab — the recorded takes (tracking + timecode) and a Record button (VpTakes.tsx).
    ctx.panels.register({ id: 'vp.takes', mount: 'dock', title: 'Takes', icon: React.createElement(Film, { size: 12 }), Component: VpTakesPanel });
    // UX2 (the Camera View, its own file): the dock tab 'vp.cameraView' and the companion viewport 'vp.viewport.camera'.
    registerCameraView(ctx);
    // UX1 §4: the VP chip in the status bar — every context, Preferences and Calibration included.
    ctx.statusItems.register({ id: 'vp.status', order: 10, Component: VpStatusChip });

    ctx.contexts.register({
      id: 'vp', title: 'Virtual Production', shortTitle: 'VP', icon: React.createElement(Video, { size: 16 }),
      cluster: 'build', order: 8,
      viewport: SCENE_3D_VIEWPORT,
      // UX1/UX2: split view puts the Camera View beside the one 3D scene (the host pins the scene to the right pane and
      // resolves a non-persistent companion from the panel registry — WorkspaceShell `leftViewport`, dockTree meta).
      companion: 'vp.viewport.camera',
      bottom: VIEWPORT_TIMELINE,
      browser: ['vp.cameras'],
      dock: ['vp.health', 'vp.cameraView', 'vp.takes'],
      inspector: ['vp.camera'],
      // All five banked keys declared (an omitted one inherits the OUTGOING context's value — WORKSPACE.md). UX1: the
      // dock opens on Health and split view pairs 3D with the Camera View — the arrangement VP operators work in.
      layout: { showLeft: true, showRight: true, dockOpen: true, splitView: true, bottomOpen: false },
      layoutRev: 3,   // UX6: the Takes tab joined the dock
      hint: {
        en: 'Tracked cinema cameras — point the tracker’s FreeD output at this PC, add the camera, and watch it move in the 3D view.',
        fr: 'Caméras de tournage suivies — dirigez la sortie FreeD du tracker vers ce PC, ajoutez la caméra, et regardez-la bouger dans la vue 3D.',
      },
    } as unknown as Parameters<typeof ctx.contexts.register>[0]);

    // Drawn whenever the project has a tracked camera — in every context, not only this one: the camera is part
    // of the venue, and seeing it beside the rig is the point. No `enabled` gate: the host evaluates it only when
    // the 3D view re-renders, so a camera added from this context would not appear until something else moved.
    // The overlay subscribes to vpStore itself and draws nothing with no camera.
    ctx.sceneViz.register({
      id: 'virtual-production',
      Component: VpCameraViz as ComponentType<{ scene3D: unknown }>,
    });

    vpStore.start(ctx.host, ctx.ipc);
    // UX6: Shoot mode over OSC (/artlux/vp/…, vpOsc.ts) — the same actions as the Shoot panel's controls.
    offOsc = addControlRoute(handleVpOsc);
    // UX6: …and on the tablet (show-control's tablet-section seam, vpTablet.ts) — the DP drives the take from there.
    offTablet = registerVpTablet();
    // VP-K K4: the AI assist's person masks, for every Key that asks (vpAssist.ts — idle otherwise).
    offAssist = startAssist();
  },

  deactivate(): void { offOsc?.(); offOsc = null; offTablet?.(); offTablet = null; offAssist?.(); offAssist = null; vpStore.stop(); },

  status: () => ({ state: 'ok', detail: 'tracked cameras · 3D camera + frustum · virtual camera source' }),
};
