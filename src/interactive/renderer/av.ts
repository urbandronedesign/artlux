// Sound, cameras and microphones of the whole window: one sound card, one pool of devices, whoever plays. Each visit has its part (`createAv`); sound.ts and capture.ts do the work, and the graph decides (ix-graph/av.ts).
// It is this window that sounds, because the one visit runs here: a project that is also in the room is heard once. It is never slowed down (main/index.ts), and no code of a project runs in it.
import { AUDIO_PLAYER, MAKES, TIMELINE } from '@artlux/ix-contracts';
import type { AvFacts, DeviceList, FrameState, Graph, PlayOut, Project } from '@artlux/ix-contracts';
import type { DevicesSide, SoundNow, SoundSide } from '@artlux/ix-canvas';
import { filmSoundsOf, wantsOf } from '@artlux/ix-graph';
import type { FilmVoice } from '@artlux/ix-graph';
import type { LiveLook } from '@artlux/ix-scene/table-link';
import type { SoundOut, Who } from '../preload/bridge.ts';
import { createCapture, named } from './capture.ts';
import type { Device, Kind } from './capture.ts';
import { look as sender } from './feeds.ts';
import { among, urlOf } from './files.ts';
import { createFilms } from './film-sound.ts';
import type { Films } from './film-sound.ts';
import { ENDS } from '../preload/bridge.ts';
import { createMakers } from './maker.ts';
import type { Makers } from './maker.ts';
import { media } from './media.ts';
import { createPatches, patchFaults } from './patches.ts';
import { createBus, createMixer } from './sound.ts';
import type { Bus, Mixer } from './sound.ts';

/** So long after the last project with a sound the card is let go: an *Undo* brings it back. */
const REST_MS = 5000, /** The next look for a file whose length main is still reading. */ AGAIN_MS = 300, MOST = 10;
const CHIME = [[660, 0], [880, 0.16]] as const;

// ── the sound card ─
/** Not in the types of the browser yet. '' is what the system uses. */
type Card = AudioContext & { setSinkId(id: string): Promise<void> };
let ctx: Card | null = null, mixer: Mixer | null = null, rest: ReturnType<typeof setTimeout> | undefined;
/** Until main has said that somebody may hear it, nobody does. */
let quiet = true, chosen: SoundOut = { name: '', volume: 1, mute: false, delay: 0 }, /** Of Blackout, and of a show that changes its project: main says it (main/outputs.ts). */ hush = 1, says: string | null = null, sink: string | null = null, outputs: string[] = [], kept: ReturnType<typeof setTimeout> | undefined;
const ears = new Set<() => void>(), buses = new Set<Bus>(), reels = new Set<Films>(), makes = new Set<Makers>();
const tell = () => { for (const f of [...ears]) f(); };
const loudness = () => (chosen.mute ? 0 : chosen.volume);
/** Later: all sounds. Earlier: only the films, for they know what comes. */
const shifted = () => { mixer?.delay(Math.max(0, chosen.delay) / 1000); for (const r of reels) r.early(Math.max(0, -chosen.delay) / 1000); };
const all = async (kind: MediaDeviceKind): Promise<Device[]> => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === kind && d.deviceId).map(d => ({ id: d.deviceId, label: d.label, group: d.groupId }));
/** To the output with this name, or to the usual one when it is not there: a show without sound is worse than one from another speaker. */
async function route(): Promise<void> {
  const l = named(await all('audiooutput').catch(() => [])), names = l.map(d => d.name), it = chosen.name ? l.find(d => d.name.toLowerCase() === chosen.name.toLowerCase()) : undefined;
  let to = quiet ? null : it?.id ?? '', text = !l.length ? (quiet ? null : 'This PC has no sound output now.') : chosen.name && !it ? `"${chosen.name}" is not there now. The sound comes out of the usual output, and goes back by itself.` : null;
  if (ctx && !quiet && to !== sink) try { await ctx.setSinkId(to!); sink = to; } catch { text = `"${chosen.name}" cannot be used now. The sound comes out of the usual output.`; if (to !== '') try { await ctx.setSinkId(''); sink = ''; } catch { /* It stays where it is. */ } }
  if (text !== says || names.join('\n') !== outputs.join('\n')) { says = text; outputs = names; tell(); }
}
function card(): Mixer {
  clearTimeout(rest); rest = undefined;
  if (!mixer) { ctx = new AudioContext({ latencyHint: 'interactive', ...(quiet && { sinkId: { type: 'none' } }) } as AudioContextOptions) as Card; sink = quiet ? null : ''; mixer = createMixer(ctx); mixer.first(loudness(), hush, Math.max(0, chosen.delay) / 1000); void route(); }
  if (ctx!.state !== 'running') void ctx!.resume().catch(e => console.error('[sound]', e));
  return mixer;
}
const letGo = () => { if (!buses.size && !reels.size && !makes.size && ctx) rest ??= setTimeout(() => { rest = undefined; void ctx?.suspend(); }, REST_MS); };
const ready = window.ix.sound(null).then(s => { quiet = s.quiet; chosen = { name: s.name, volume: s.volume, mute: s.mute, delay: s.delay }; hush = s.hush; mixer?.first(loudness(), hush, Math.max(0, chosen.delay) / 1000); shifted(); void route(); tell(); }).catch(e => console.error('[sound]', e));
navigator.mediaDevices?.addEventListener('devicechange', () => { void route(); capture.changed(); });

window.ix.onHush(({ to, ms }) => { hush = to; mixer?.hush(to, ms / 1000); tell(); });

let soundNow: SoundNow | null = null;
ears.add(() => { soundNow = null; });
/** For the page *Outputs*. */
export const sound: SoundSide = {
  now: () => soundNow ??= { devices: outputs, name: chosen.name, volume: chosen.volume, mute: chosen.mute, delay: chosen.delay, dark: hush === 0, says },
  on(f) { ears.add(f); void route(); return () => { ears.delete(f); }; },
  set(part) {
    chosen = { ...chosen, ...part }; mixer?.volume(loudness()); if (part.delay !== undefined) shifted(); if (part.name !== undefined) void route(); tell();
    clearTimeout(kept); kept = setTimeout(() => void window.ix.sound(chosen), 200);
  },
  test() {
    const m = card(), c = m.ctx, t = c.currentTime + 0.05;
    for (const [hz, at] of CHIME) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.4, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + at + 0.5); o.connect(g).connect(m.into); o.start(t + at); o.stop(t + at + 0.55); o.onended = () => { g.disconnect(); letGo(); }; }
  },
};

// ── cameras and microphones ─
const real = media(need => window.ix.devices(need)), capture = createCapture(real);
/** The live pictures for the pages that draw: a sender in the network, or a camera of this PC. */
/** A code is no source from outside: the page of the table asks the studio for its picture (visit.ts). */
export const liveLook: LiveLook = (from, source) => (from === 'camera' ? capture.look(source) : from === 'code' ? { image: null, why: '' } : sender(from, source));
/** For the choice in the inspector. It only reads the names; no lamp goes on. */
export const devices: DevicesSide = { async list(kind: Kind): Promise<DeviceList> { try { const names = named(await real.list(kind)).map(d => d.name); return { names, why: names.length ? '' : `This PC has no ${kind} now.` }; } catch { return { names: [], why: `The ${kind}s of this PC cannot be read.` }; } } };

// ── one visit ─
const inPart = new WeakMap<object, string[]>();
const soundsIn = (g: Graph): string[] => { let l = inPart.get(g); if (!l) inPart.set(g, l = Object.values(g.nodes).flatMap(n => (n.use === AUDIO_PLAYER && typeof n.set?.File === 'string' && n.set.File ? [n.set.File] : []))); return l; };
/** All that it may play, also in blocks that have not begun: read before somebody touches. */
const graphsOf = (p: Project): Graph[] => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(u => u.graph)], soundsOf = (p: Project): string[] => graphsOf(p).flatMap(soundsIn);
const FILM = new RegExp(`\\.(${ENDS.film.join('|')})$`, 'i'), shown = new WeakMap<object, { films: string[]; loud: boolean }>();
/** The films that stand in it as they are, and whether a Timeline lets one hear any. One that only a value leads to is read when it plays. */
const filmsIn = (g: Graph) => { let x = shown.get(g); if (!x) { const films = new Set<string>(), look = (v: unknown): void => { if (typeof v === 'string') { if (v.startsWith('assets/') && FILM.test(v)) films.add(v); } else if (Array.isArray(v)) v.forEach(look); }; for (const n of Object.values(g.nodes)) { for (const v of Object.values(n.set ?? {})) look(v); for (const i of Object.values(n.in ?? {})) if ('value' in i) look(i.value); } shown.set(g, x = { films: [...films], loud: Object.values(g.nodes).some(n => n.use === TIMELINE && n.set?.Sound === true) }); } return x; };
/** Null: no Timeline has its sound on, and then no film is even looked at. */
const filmsOf = (p: Project): string[] | null => { const l = graphsOf(p).map(filmsIn); return l.some(x => x.loud) ? [...new Set(l.flatMap(x => x.films))] : null; };

/** Does it compute a sound? The thread of the sound card reads its code before somebody touches. */
const made = new WeakMap<object, boolean>(), makesSound = (g: Graph): boolean => { let x = made.get(g); if (x === undefined) made.set(g, x = Object.values(g.nodes).some(n => Object.hasOwn(MAKES, n.use))); return x; };

interface One { who: Who; session: number }
const visits = new Set<One>();
/** The room is open, so visitors may hear. */
let live = false;
export const roomLive = (on: boolean): void => { live = on; };
/** One project is heard once. What the author only tries is heard beside the piece while nobody is in the room, and never when it is open; a proposal takes the place of the piece meanwhile. */
const heard = (v: One): boolean => (v.who === 'help' ? !live : live || ![...visits].some(x => x !== v && x.who === 'help' && x.session === v.session));

export function createAv(who: Who, session: number) {
  const me: One = { who, session }, url = urlOf(session);
  let bus: Bus | null = null, maker: Makers | null = null, of: Project | null = null, files: string[] = [], known: Map<string, { ms: number; wrong?: string }> | null = null, turn = 0, over = false;
  let reel: Films | null = null, films = '', voices: ReadonlyMap<string, FilmVoice> = new Map(), both: { a: unknown; b: unknown; is: NonNullable<AvFacts['sounds']> } = { a: null, b: null, is: {} };
  const patches = createPatches(); visits.add(me);
  const cast = (p: Project) => {
    const l = filmsOf(p), text = l ? JSON.stringify(l) : ''; if (text === films) return; films = text;
    if (!l) { if (reel) { reels.delete(reel); reel.stop(0.2); reel = null; voices = new Map(); letGo(); } return; }
    if (!reel) { reel = createFilms(card(), { look: f => window.ix.filmSound(session, f), part: (f, a, z) => window.ix.filmSoundPart(session, f, a, z) }); reels.add(reel); shifted(); }
    reel.files(l);
  };
  const makers = (p: Project) => { const want = graphsOf(p).some(makesSound); if (want && !maker) makes.add(maker = createMakers(card())); else if (!want && maker) { makes.delete(maker); maker.stop(0.2); maker = null; letGo(); } };
  /** Of the sounds and of the films: one object as long as nothing changes. */
  const known2 = () => { const a = bus?.facts, b = reel?.facts; if (both.a !== a || both.b !== b) both = { a, b, is: { ...a, ...b } }; return both.is; };
  /** What the disk says of them. A list that is read in the background has no lengths yet: then a very long one would be decoded whole. */
  const learn = async () => {
    const mine = ++turn; await ready;
    for (let i = 0; !over && mine === turn; i++) {
      const items = await window.ix.content.list(session).then(r => r.items, () => []); if (over || mine !== turn) return;
      const its = files.map(f => items.find(x => x.file.toLowerCase() === f.toLowerCase()));
      if (i < MOST && its.some(x => x && x.ms === undefined && x.wrong === undefined)) { await new Promise(r => setTimeout(r, AGAIN_MS)); continue; }
      known = new Map(its.flatMap(x => (x ? [[x.file.toLowerCase(), { ms: x.ms ?? 0, ...(x.wrong && { wrong: x.wrong }) }] as const] : [])));
      if (!bus) { bus = createBus(card(), { url, facts: f => known?.get(f.toLowerCase()) }); buses.add(bus); }
      bus.files(files); return;
    }
  };
  const rests = () => { if (bus) { buses.delete(bus); bus.stop(0.6); bus = null; letGo(); } };
  return {
    /** Read once for each version of it. */
    project(p: Project) { if (p === of) return; of = p; cast(p); makers(p); const next = [...new Set(soundsOf(p))]; if (next.join('\n') === files.join('\n')) return; files = next; if (files.length) void learn(); else { turn++; known = null; rests(); } },
    /** For the next image. */
    get facts(): AvFacts { return { sounds: known2(), ...capture.facts(), ...(maker?.wrong && { maker: maker.wrong }), patches: patchFaults() }; },
    /** After each image. `air`: its pictures are in the room. `speed`: of a replay; another one than that of the clock is not heard. */
    image(out: PlayOut, memory: FrameState['memory'], air: boolean, speed: number | null) {
      const w = wantsOf(out.values, memory), loud = air && (speed === null || speed === 1) && heard(me); bus?.play(w.sounds, loud); maker?.play(w.made, loud); patches.play(w.patches, loud);
      if (reel) { voices = filmSoundsOf(out.visit, out.values, memory, out.room.t, voices); reel.play(voices, loud); }
      capture.want(me, w.cameras.values(), w.mics.values());
    },
    changed(list: readonly string[]) { reel?.changed(list); if (!files.some(f => among(f, list))) return; void learn().then(() => bus?.changed(list)); },
    /** What is still being read, for a show that waits with its first image. */
    get waits(): string[] { return !files.length ? [] : bus ? bus.waits : files; },
    stop() { if (over) return; over = true; patches.stop(); visits.delete(me); capture.leave(me); rests(); if (maker) { makes.delete(maker); maker.stop(0.6); maker = null; letGo(); } if (reel) { reels.delete(reel); reel.stop(0.6); reel = null; letGo(); } },
  };
}
export type Av = ReturnType<typeof createAv>;
/** For the tests and the numbers. */
export const state = () => ({ ctx, quiet, sink, open: capture.open, buses: [...buses].map(b => ({ playing: b.playing, waits: b.waits, bytes: b.bytes })), made: [...makes].map(m => m.playing), films: [...reels].map(r => ({ playing: r.playing, blocks: r.blocks })), hush });
