// The door to cameras, microphones and the list of speakers. Only the window of the app gets through, only for what a node needs now, and nothing else that a page can ask for is ever granted.
import type { Session, SystemPreferences } from 'electron';
import type { DeviceNeed, SoundOut } from '../preload/bridge.ts';

export interface Ask { permission: string; /** Of the frame that asks. */ url: string; main: boolean; /** `audio`, `video`; none: nobody knows for what. */ media?: readonly string[] }
export interface Rules { need: DeviceNeed; /** The address of our own page. */ ours: (url: string) => boolean; /** In a test: only with the made-up devices of Chromium, so a switch that is missing shuts the door. */ real: boolean }
/** To open one. */
export const mayOpen = (a: Ask, r: Rules): boolean => r.real && a.main && a.permission === 'media' && r.ours(a.url) && !!a.media?.length && a.media.every(m => (m === 'video' ? r.need.camera : m === 'audio' && r.need.microphone));
/** To know the names of what is there. It opens nothing: the author chooses a camera, a microphone and the speakers by name. */
export const mayList = (a: Ask, r: Rules): boolean => r.real && a.main && r.ours(a.url);

const LOUD: SoundOut = { name: '', volume: 1, mute: false, delay: 0 }, /** Ms, to both sides. */ MOST_DELAY = 500;
/** What was kept on this PC, or what a page says: never trusted. */
export function soundOut(v: unknown): SoundOut { const o = typeof v === 'object' && v !== null ? v as Record<string, unknown> : {}; return { name: typeof o.name === 'string' && o.name.length < 300 ? o.name : LOUD.name, volume: typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : LOUD.volume, mute: o.mute === true, delay: typeof o.delay === 'number' && Number.isFinite(o.delay) ? Math.round(Math.min(MOST_DELAY, Math.max(-MOST_DELAY, o.delay))) : LOUD.delay }; }

export function createDevices(o: { session: Session; ours: (url: string) => boolean; /** `app.commandLine.hasSwitch('use-fake-device-for-media-stream')`. */ fake: boolean; hidden: boolean; mac: Pick<SystemPreferences, 'askForMediaAccess'> | null }) {
  let need: DeviceNeed = { camera: false, microphone: false };
  const rules = (): Rules => ({ need, ours: o.ours, real: !o.hidden || o.fake });
  o.session.setPermissionRequestHandler((_w, permission, answer, d) => { const x = d as { requestingUrl?: string; isMainFrame?: boolean; mediaTypes?: string[] }; answer(mayOpen({ permission, url: x.requestingUrl ?? '', main: x.isMainFrame === true, ...(x.mediaTypes && { media: x.mediaTypes }) }, rules())); });
  return {
    /** What `shut` in page.ts lets through is asked first; this is only for devices. */
    check(permission: string, d: { requestingUrl?: string; isMainFrame?: boolean }, or: boolean): boolean { return permission === 'media' || permission === 'speaker-selection' ? mayList({ permission, url: d.requestingUrl ?? '', main: d.isMainFrame === true }, rules()) : or; },
    /** What the window needs from here on. On a Mac the system asks the person, once; the answer is given back. */
    async need(v: unknown): Promise<DeviceNeed> {
      const n = v as Partial<DeviceNeed> | null; need = { camera: n?.camera === true, microphone: n?.microphone === true };
      if (!rules().real) return { camera: false, microphone: false };
      const asks = async (what: 'camera' | 'microphone') => need[what] && (!o.mac || o.fake || await o.mac.askForMediaAccess(what).catch(() => false));
      return { camera: await asks('camera'), microphone: await asks('microphone') };
    },
    /** Its page is gone: the next one asks again. */
    lost() { need = { camera: false, microphone: false }; },
  };
}
export type Devices = ReturnType<typeof createDevices>;
