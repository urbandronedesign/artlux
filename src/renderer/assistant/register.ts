// Hands the core's own tools, of Show and of the Calibrator, to the assistant (plugins/assistant serves them). App calls it once, beside the plugins' activation.
import type { RendererHostServices } from '@artlux/sdk/renderer';
import type { ProjectData } from '../../../shared/protocol';
import { assistantToolRegistry, smTriggerRegistry } from '../host/registries';
import { allHelpEntries } from '../help/registry';
import { loadDocIndex } from '../services/docSearch';
import * as profiles from '../services/fixtureProfiles';
import { perfMonitor } from '../services/perfMonitor';
import type { AppSettings } from '../types';
import { docStore } from '../state/docStore';
import * as myProjectors from '../services/myProjectors';
import { venueRay } from '../services/venueRay';
import * as proposals from './proposalStore';
import { createShowTools } from './showTools';

/** `project`: the document as it would be saved now. Nothing is computed before somebody asks. */
export function registerShowTools(project: () => ProjectData, host: RendererHostServices): void {
  if (__ARTLUX_APP__ !== 'show') void myProjectors.ready();
  const tools = createShowTools({
    // The live document, not what would be saved: App compares the same two when the person accepts.
    desk: __ARTLUX_APP__ === 'show' ? undefined : {
      input: () => { const get = docStore.getSlice; return { models: get('scene3D').models ?? [], rig: get('projectorRig'), outputs: get('projectorOutputs'), mine: myProjectors.all(), ray: venueRay, id: () => crypto.randomUUID() }; },
      waiting: () => proposals.current() !== null, show: proposals.show, takeLast: proposals.takeLast, setRead: proposals.setRead, wasRead: proposals.wasRead,
    },
    calibrator: __ARTLUX_APP__ === 'calibrator',
    project,
    profiles: () => profiles.snapshot(),
    defaults: () => { const s = host.settings.get() as AppSettings; return { protocol: s.protocol, ip: s.artNetIp, broadcast: s.broadcast }; },
    explain: (t) => {
      const c = smTriggerRegistry.get(t.source ?? '');
      if (!c) return undefined;
      return c.explain?.(t.params ?? {}) ?? { text: c.describe?.(t.params ?? {}) ?? c.label, missing: [] };
    },
    exists: async (paths) => (paths.length ? window.artlux.assetExists(paths) : []),
    library: () => profiles.index(),
    manual: () => loadDocIndex(),
    help: () => allHelpEntries(),
    now: () => {
      const s = host.show.getStatus(), r = perfMonitor.stats();
      return { playing: s.playing, held: s.held, booting: s.booting, playhead: s.playhead, duration: s.duration, showTime: s.showTime, stateId: s.currentStateId, stateSec: s.stateElapsedSec, sceneId: s.activeSceneId, fps: r.fps, frameP99: r.frameP99, longFrames: r.longFrames };
    },
  });
  for (const t of tools) assistantToolRegistry.register(t);
}
