// The room, played: translation and process together. The app calls `show` for every frame, engine or no engine.
import type { Problem, Project, RoomFrame } from '@artlux/ix-contracts';
import { statSync } from 'node:fs';
import { mediaIn, probe } from './media.ts';
import { startEngine } from './process.ts';
import { createScenes } from './scenes.ts';
import type { Scenes, Sheet } from './scenes.ts';
import type { EngineEvent, EngineProcess, ProcessOptions } from './process.ts';
import { dress, drawnIn, feedIs, filmFailed, filmIsReady, fit, frameToEngine, layersOn, left, opening, startMemory, toEngine, wires, without } from './translate.ts';
import { atRest, dimmed } from '@artlux/ix-room';
import type { Aid, Base, Calibration, EngineOptions, FrameMessages, Wire } from './translate.ts';

export interface RoomEngineOptions extends Omit<ProcessOptions, 'greet'>, Omit<EngineOptions, 'media' | 'scenes'> { /** The project folder. */ folder: string; /** Beside another engine: the sheet of that one (scenes.ts). */ follow?: () => Sheet | null; numbers?: { n: number } }
export interface RoomEngine {
  readonly engine: EngineProcess;
  /** Problems to show on the outputs. The same ones come back in every frame while they last. */
  show(project: Project, frame: RoomFrame): Problem[];
  /** The pictures that a hidden page of the app draws: what it must draw, and what it has painted. */
  readonly scenes: Scenes;
  /** Other displays: `show` uses them from the next frame. */
  displays(d: EngineOptions['displays']): void;
  /** The test pictures that are on now, by screen; none: the piece again. A file that cannot be shown is left out, and is given back with the reason. */
  aids(a: Record<string, Aid>): Record<string, string>;
  /** The calibration files of this PC, by screen. The engine reads one when the window of its screen opens; a new one opens the window again. Given back: those that are left out, with the reason. */
  calibrations(c: Record<string, Calibration>): Record<string, string>;
  /** Which screens are sent to other programs, how, and by which name (only the browser output can). Those need no window. */
  sends?(s: NonNullable<EngineOptions['sends']>): void;
  /** The serial port of each DMX box on USB, by the name it has in the room. */
  ports?(p: Record<string, string>): void;
  /** Another project, in the folder `dir`. The engine and its windows stay; no picture, film or fault of the one before is known any more. The next `show` brings the first image. */
  folder(dir: string): void;
  /** What the last image still waits for, in words for a log: films without their first picture, drawn pictures that have not come, the engine itself. Empty: all of it can be seen. */
  readonly waits: string[];
  /** The window of a screen above all others. False: it is not open, or no engine runs. */
  front(screen: string): boolean;
  /** `dark`: lamps and screens go black first. Otherwise lamps keep their last light, as their own boxes decide.
   * An engine that is just starting again is waited for, some seconds; if it does not come, a `problem` says so. `show` does nothing from here on. */
  stop(how?: { dark?: boolean }): Promise<void>;
}

/** Every lamp dark, and each head where it was. */
const darkLamps = (b: Base, f: RoomFrame) => Object.fromEntries(b.strips.map(s => [s.id, dimmed(s.output, f.strips[s.id] ?? atRest(s.output), 0)]));
const SOON = 3000, FALLS = 3, GOODBYE = 1000, DARK = 150, DARK_LIMIT = 5000, CORRECTIONS = 5, IN_A_ROW = 1500, ANSWER = 3000;

export function startRoomEngine(o: RoomEngineOptions): RoomEngine {
  const now = o.clock?.now ?? (() => performance.now()), after = o.clock?.after ?? ((ms: number, f: () => void) => { setTimeout(f, ms); });
  let media = mediaIn(o.folder, now);
  const scenes = createScenes({ now, send: m => engine.can.includes('scene') && engine.send(m), ...o.follow && { follow: o.follow }, ...o.numbers && { numbers: o.numbers } });
  let options: EngineOptions = { ...o, media, scenes: scenes.look }, base: Base | null = null, stale = false, of: Project | null = null, memory = startMemory(), last: { frame: RoomFrame; sent: FrameMessages } | null = null;
  const corrected = new Map<string, { n: number; at: number }>();
  // Lamps that left the room, still to be darkened.
  let old: Wire[] = [];
  // What the engine answered about the objects of each projector, and since when an answer is owed.
  const answered = new Map<string, Record<string, string>>(), owed = new Map<string, number>();
  // Files with which the engine fell again and again: with exactly those it gets the lamps alone.
  const deadly = new Set<string>(), /** Test pictures that vanished, by screen: said until the next ones come. */ lostAids = new Map<string, string>(); let falls = 0, fell = false, /** It fell without pictures as well: they are not the cause. */ innocent = false, triedAt = -Infinity, stopped: Promise<void> | null = null, upSince: number | null = null, cured = false, stopping = false;
  let dressed: { base: Base; old: Wire[]; bare: boolean; is: Base } | null = null, sentAt = 0, statsThen: unknown = null;

  // Where a window stands, and how its picture is mapped, is no other room.
  const shape = (b: Base) => JSON.stringify([b.screens, (b.fixed.projectors as { window?: object }[]).map(p => ({ ...p, output: null, pieces: null, ...p.window && { window: true, css: null } }))]);
  const files = (f: RoomFrame) => [...new Set([...base!.screens.flatMap(s => layersOn(f, s)), ...base!.strips.flatMap(s => f.sampled?.[s.id]?.layers ?? [])].map(l => l.picture.kind === 'film' || l.picture.kind === 'image' ? media(l.picture.file) : '').map(m => typeof m === 'string' ? '' : m.path))].sort().join('|');
  const tell = o.on;
  const renew = (project: Project) => {
    // The author gave a screen other proportions: its window follows, at the largest that goes inside the old one.
    for (const { id, width, height } of base?.walls ?? []) {
      const at = options.displays?.[id], o = project.room.outputs[id];
      if (!at?.window || o?.kind !== 'screen' || !(o.width > 0 && o.height > 0) || (o.width === width && o.height === height)) continue;
      const { window: _, ...rect } = at, place = fit(rect, o, { x: rect.x, y: rect.y, width: 0, height: 0 });
      options = { ...options, displays: { ...options.displays, [id]: { ...place, window: true } } };
      tell({ kind: 'place', screen: id, place, text: 'The window took the new shape of its screen.' });
    }
    const b = toEngine(project, options), was = base ? wires(base, now() + GOODBYE, last?.frame.strips) : [];
    if (engine.state === 'up') engine.send(b.output);
    if (base && shape(b) !== shape(base)) deadly.clear();
    const asks = new Set((b.fixed.projectors as { id: string; pieces?: object; output: { projMask?: object } }[]).filter(p => p.pieces || p.output.projMask).map(p => p.id));
    for (const id of new Set([...answered.keys(), ...owed.keys()])) if (!asks.has(id)) { answered.delete(id); owed.delete(id); }
    for (const id of asks) if (!answered.has(id) && !owed.has(id)) owed.set(id, now());
    base = b; stale = false; old = left([...was, ...old], b);
  };
  const translate = (frame: RoomFrame) => {
    // Also for a new engine that comes before the next `show`: a window closed meanwhile stays closed.
    if (stale && of) renew(of);
    const bare = deadly.size > 0 && deadly.has(files(frame));
    if (dressed?.bare && !bare) triedAt = now();
    if (dressed?.base !== base || dressed!.old !== old || dressed!.bare !== bare) dressed = { base: base!, old, bare, is: dress(base!, old, bare) };
    const sent = frameToEngine(dressed!.is, memory, frame, now(), options); memory = sent.memory; last = { frame, sent }; return sent;
  };
  /** One bad file would stop every screen: it never gets to the engine. */
  const sound = <T>(all: Record<string, T>, why: (x: T) => string): [Record<string, T>, Record<string, string>] => {
    const bad = Object.fromEntries(Object.entries(all).map(([id, x]) => [id, why(x)]).filter(([, w]) => w));
    return [Object.fromEntries(Object.entries(all).filter(([id]) => !(id in bad))), bad];
  };
  const long = (path: string, bytes: number) => { try { return statSync(path).size === bytes; } catch { return false; } };
  /** An object that is left out must never just be dark: the author would look for the fault in the piece. */
  const objects = (project: Project): Problem[] => {
    const name = (id: string) => project.room.outputs[id]?.name ?? id, error = (output: string, text: string): Problem => ({ level: 'error', text, output });
    return [...[...answered].flatMap(([id, why]) => Object.entries(why).map(([what, text]) => error(id, what === '' ? `"${name(id)}": ${text}` : what === 'mask' ? `The mask of "${name(id)}" is not used: ${text}` : `"${what}" on "${name(id)}" is not as you made it: ${text}`))),
      ...[...owed].filter(([, since]) => engine.state === 'up' && now() - since > ANSWER).map(([id]) => error(id, `The engine does not say whether it lights the objects of "${name(id)}".`))];
  };
  const push = (frame: RoomFrame) => {
    const sent = translate(frame);
    if (sent.doc) engine.send(sent.doc);
    engine.tick(sent.tick);
    return sent;
  };

  const on = (e: EngineEvent): unknown => {
    if (e.kind === 'state') {
      if (e.state !== 'up') scenes.down();
      if (e.state === 'up') { upSince = sentAt = now(); cured = false; }
      else if (upSince !== null) {
        const soon = now() - Math.max(upSince, triedAt) < SOON; upSince = null;
        if (e.state === 'restarting' && !cured) falls = soon ? falls + 1 : 0;
        if (!soon) innocent = false;
        // It falls without them too. They come back, and it is tried as after any other death: the pauses grow, and the author reads the true reason.
        else if (dressed?.bare && e.state === 'restarting' && !cured) { if (last) deadly.delete(files(last.frame)); fell = false; innocent = true; }
        // Something of the pictures kills it at each start. The lamps can go on without them. Once that was so, one more fall is enough.
        if (!innocent && falls >= (fell ? 1 : FALLS) && last) { deadly.add(files(last.frame)); falls = 0; fell = true; o.on({ ...e, text: 'The engine stopped by itself. It starts again now, without pictures.' }); o.on({ kind: 'problem', text: 'The engine falls each time it shows these pictures. The lamps go on without them, until the pictures change.' }); return true; }
      }
    }
    if (e.kind === 'film') { memory = e.failed ? filmFailed(memory, e.source, e.path, e.text) : filmIsReady(memory, e.source, e.path); return; }
    if (e.kind === 'feed') { memory = feedIs(memory, e.source, e.there, e.text); return; }
    if (e.kind === 'scene') { scenes.free(e.n, e.why); return; }
    if (e.kind === 'pieces') { if (owed.has(e.screen) || answered.has(e.screen)) { owed.delete(e.screen); answered.set(e.screen, e.why); } return; }
    if (e.kind === 'place') {
      const { [e.screen]: was, ...others } = options.displays ?? {}, size = base?.walls.find(s => s.id === e.screen);
      // Late news of a window that is not wanted any more, or is a whole monitor now.
      if (!was?.window || !size) return;
      // Something that always answers with another size would never end: after some corrections in a row it stays as it is.
      const c = corrected.get(e.screen), n = c && now() - c.at < IN_A_ROW ? c.n : 0;
      const place = e.place && (n < CORRECTIONS ? fit(e.place, size, was) : e.place);
      if (place && (place !== e.place || n >= CORRECTIONS)) corrected.set(e.screen, { n: n + 1, at: now() });
      // The engine opens again what the next document still asks for, so a closed window leaves it here.
      options = { ...options, displays: place ? { ...others, [e.screen]: { ...place, window: true } } : others }; stale = true;
      return o.on({ ...e, place });
    }
    // The engine opens some files of a strip while it reads the document, and then gives up the lamps instead of the frame.
    if (e.kind === 'failed' || (e.kind === 'lamps' && !e.owns && engine.state === 'up')) {
      // A test picture that vanished is taken away, and the piece goes on.
      const aid = Object.entries(options.aids ?? {}).find(([id, a]) => e.text.includes(a.path) || e.text.includes(`surface layer:aid:${id}`));
      if (aid && last) {
        const { [aid[0]]: _, ...aids } = options.aids!, text = `The test picture cannot be shown (${e.text}): it is taken away.`;
        options = { ...options, aids }; stale = true; lostAids.set(aid[0], text); cured = true; push(last.frame); o.on({ kind: 'problem', text }); return true;
      }
      // One file that cannot be opened stops every screen and every lamp, so it is taken out, and the last frame goes again without it.
      const sent = last?.sent.memory, bad = (sent ? drawnIn(sent) : []).find(d => d.path && (e.text.includes(d.path) || e.text.includes(`surface layer:${d.key}:`)));
      if (bad) {
        /* The name is enough: the path is long, may be spelled with dots (media.ts), and this text goes to others. */ media.mark(bad.path, `${bad.path.split(/[\\/]/).at(-1)} cannot be shown: ${e.text.replace(`${bad.path}: `, '')}`); cured = true;
        memory = without(memory, bad.path);
        push(last!.frame);
        o.on({ kind: 'problem', text: `The engine cannot open ${bad.path}: ${e.text}. It is left out.` }); return true;
      }
    }
    return o.on(e);
  };
  const engine = startEngine({ ...o, on, greet: () => {
    // Each engine may know something else than the one before it.
    if (!options.can || engine.can.join() !== options.can.join()) { options = { ...options, can: engine.can }; stale = true; }
    answered.clear(); for (const id of owed.keys()) owed.set(id, now());
    if (!base || !last) return [];
    // A new engine has no film open: what it hears is made new, from the frame that was on the screens.
    memory = startMemory(memory); statsThen = engine.stats;
    // Black that was not sent yet is still owed.
    if (old.length) old = old.map(w => ({ ...w, until: now() + GOODBYE }));
    const sent = translate(last.frame);
    return [base.output, sent.doc!, sent.tick];
  } });
  engine.start();

  const end = async (dark: boolean) => {
    if (dark && last && base && !await goDark()) o.on({ kind: 'problem', text: 'The lamps could not be darkened: the engine did not run. They may keep their last light.' });
    return engine.stop();
  };
  const goDark = () => new Promise<boolean>(res => {
    const from = now(), b = base!;
    last = { ...last!, frame: { t: last!.frame.t, screens: {}, strips: darkLamps(b, last!.frame), problems: [] } };
    // An engine that is not up hears this frame first when it comes.
    if (engine.state === 'up') { statsThen = engine.stats; push(last.frame); sentAt = now(); }
    const look = (): void => {
      if (engine.state === 'off' || engine.state === 'missing' || engine.state === 'refused') return res(false);
      // Its sender has a pace of its own; quitting at once would throw the dark image away.
      if (engine.state === 'up' && engine.stats !== statsThen && now() - sentAt >= DARK) return res(true);
      if (now() - from >= DARK_LIMIT) return res(false);
      after(50, look);
    };
    look();
  });

  return {
    engine, scenes,
    show(project, frame) {
      if (stopping) return [];
      if (project !== of || !base || stale) {
        // Films and values change all the time; only the outputs count here.
        if (!base || !of || stale || project.room !== of.room) renew(project);
        of = project;
      }
      if (engine.state === 'up' && old.some(w => w.until <= now())) old = old.filter(w => w.until > now());
      // An engine that cannot show them: no page has to draw. Before the first one is up nobody knows, and the page may get ready.
      scenes.want(options.can && !options.can.includes('scene') ? [] : frame.scenes ?? []);
      const sent = push(frame), bare = dressed!.bare;
      return [...base!.problems, ...sent.problems, ...objects(project), ...[...lostAids].filter(([id]) => project.room.outputs[id]).map(([output, text]): Problem => ({ level: 'error', text, output })), ...bare ? base!.walls.map((s): Problem => ({ level: 'error', text: 'The engine falls each time it shows these pictures: black until they change.', output: s.id })) : [],
        ...bare ? Object.keys(frame.sampled ?? {}).map((output): Problem => ({ level: 'error', text: 'The engine falls each time it shows these pictures: the strip shows its colour until they change.', output })) : []];
    },
    front: screen => !!options.displays?.[screen]?.window && engine.send({ type: 'outputFront', id: screen }),
    aids(a) { lostAids.clear(); const [aids, bad] = sound(a, x => { const p = probe(x.path); return typeof p === 'string' ? `The test picture ${p}` : p.kind === 'image' ? '' : 'The test picture is not an image'; }); options = { ...options, aids }; stale = true; return bad; },
    calibrations(c) { const [calibrations, bad] = sound(c, x => Math.max(x.w, x.h, x.alpha?.w ?? 1, x.alpha?.h ?? 1) > 8192 ? 'The calibration file is too large: 8192 points each way are the most' : long(x.uv, x.w * x.h * 12) && (!x.alpha || long(x.alpha.file, x.alpha.w * x.alpha.h)) ? '' : 'The calibration file is not complete'); options = { ...options, calibrations }; stale = true; return bad; },
    sends(s) { if (JSON.stringify(s) === JSON.stringify(options.sends ?? {})) return; options = { ...options, sends: { ...s } }; stale = true; },
    ports(p) { if (JSON.stringify(p) === JSON.stringify(options.ports ?? {})) return; options = { ...options, ports: { ...p } }; stale = true; },
    folder(dir) {
      media = mediaIn(dir, now); scenes.end(); options = { ...options, media, aids: {}, calibrations: {} }; stale = true;
      // Nothing under a film that opens: that would be the last picture of the project before. A start of the engine now begins with black as well.
      memory = startMemory(memory); deadly.clear(); lostAids.clear(); falls = 0; fell = innocent = false;
      if (last) last = { ...last, frame: { t: last.frame.t, screens: {}, strips: base ? darkLamps(base, last.frame) : {}, problems: [] } };
    },
    get waits() { return engine.state !== 'up' ? ['the engine'] : [...opening(memory), ...options.can?.includes('scene') === false ? [] : scenes.missing]; },
    displays(d) { options = { ...options, displays: d ?? {} }; stale = true; },
    stop(how) { stopping = true; scenes.end(); return stopped ??= end(!!how?.dark); },
  };
}
