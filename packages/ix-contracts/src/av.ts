// Sound, camera and microphone: pins, texts and search words of the three nodes in one place, and what the app tells the graph about the world outside.
// The graph never touches a device or a sound card. It is told lengths and levels, and it says what it wants; the window that runs the visit does it (src/interactive/renderer/sound.ts, devices.ts).
import type { DrawNode } from './draw.ts';
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { PinKind, Value } from './values.ts';

export const AUDIO_PLAYER = 'artlux/audio-player@1', VIDEO_IN = 'artlux/video-in@1', AUDIO_IN = 'artlux/audio-in@1';
/** The levels of a sound are given so many times a second. */
export const LEVEL_HZ = 50;
/** One node never has more voices than this: the oldest one gives way. */
export const MAX_VOICES = 16;

export interface SoundFact { /** 0: nobody knows it yet. */ ms: number; /** In words: it cannot be played. */ wrong?: string; /** How loud it is, 0 to 1, `LEVEL_HZ` times a second. Absent: not read yet. */ level?: ArrayLike<number>; /** A film without a sound. Then there is nothing `wrong` either. */ none?: true }
/** `opening`: the system asks the person, or the device starts. `gone`: it was there, and was pulled out. */
export type DeviceIs = 'opening' | 'running' | 'missing' | 'gone' | 'busy' | 'refused' | 'broken';
export interface CameraFact { is: DeviceIs; width: number; height: number }
export interface MicFact { is: DeviceIs; level: number; bass: number; middle: number; treble: number }
/** Given by the caller, never read by a node: so a visit that is played again is the same. By file in small letters, and by the name that the node asks for ('' is the first one). Absent: a preview or a test, and nobody is told that a device is missing. */
export interface AvFacts { sounds?: Readonly<Record<string, SoundFact>>; cameras?: Readonly<Record<string, CameraFact>>; mics?: Readonly<Record<string, MicFact>>; /** In words: the sounds that are computed cannot be heard on this PC. */ maker?: string; /** Of Pure Data: '' stands for all of them, else the text of the patch. In words. */ patches?: Readonly<Record<string, string>> }

type More = Partial<PinSpec>;
const EMPTY: Partial<Record<PinKind, Value>> = { number: 0, switch: false, text: '', point: { x: 0, y: 0 } };
const pin = (name: string, kind: PinKind, about: string, more: More = {}): PinSpec => (kind === 'event' ? { name, kind, about, ...more } : { name, kind, value: EMPTY[kind] ?? null, about, ...more });
const n = (name: string, value: number, about: string, more: More = {}) => pin(name, 'number', about, { value, ...more });
const seldom = { optional: true } as const, share = { min: 0, max: 1 }, s = { min: 0, unit: 's' };

export const SOUND: Record<string, LibraryPins> = {
  [AUDIO_PLAYER]: {
    name: 'AudioPlayer', category: 'Sound', tags: 'sound, audio, music, sample, sampler, play sound, noise, wav, mp3, ogg, m4a, flac, playback, filestream, audiofile, wavetable, voice, speech, effect, ambience, loudness, volume, level, meter'.split(', '),
    about: 'Plays a sound file of the project through the speakers. A Button can start it; with nothing wired to Play it begins with its block, and it ends softly with it.',
    in: [
      pin('Play', 'event', 'Starts the sound. Nothing wired: it begins with its block.'), pin('Stop', 'event', 'Ends it, softly. Finished does not fire then.'),
      n('Volume', 1, 'How loud it is: 0 is silent, 1 is as loud as the file.', share), n('Speed', 1, 'Faster is also higher, slower is also deeper. 1 is as recorded.', { min: 0.25, max: 4, ...seldom }),
      n('Pan', 0, 'Left or right: -1 is left, 0 the middle, 1 right.', { min: -1, max: 1, ...seldom }), n('Start', 0, 'Begins so far inside the file. A loop comes back to this place.', { ...s, ...seldom }),
      n('Fade In', 0, 'How long it takes to become as loud as Volume.', { ...s, max: 60, ...seldom }), n('Fade Out', 0.2, 'How long it takes to fall silent after Stop, and at the end of its block.', { ...s, max: 60, ...seldom }),
      pin('Enabled', 'switch', 'Off: it fades out, and Play does nothing.', { value: true, ...seldom }),
    ],
    out: [
      pin('Playing', 'switch', 'On while one hears it.'), n('Position', 0, 'Where it is in the file.', { unit: 's' }), n('Duration', 0, 'How long the file is.', { unit: 's' }),
      pin('Finished', 'event', 'Fires when it has played to its end. With Loop it never fires.'), n('Level', 0, 'How loud it is at this moment, 0 to 1. Wire it to a light or to the size of a thing.'),
    ],
    set: [
      pin('File', 'content', 'A sound of the project: wav, mp3, ogg, m4a or flac.', { value: null }), pin('Loop', 'switch', 'Begins again at its end, without a gap.'),
      pin('Again', 'choice', 'What Play does while it plays already: From the beginning, or Over it, so that one hears both.', { value: 'From the beginning', choices: ['From the beginning', 'Over it'] }),
    ],
  },
  [AUDIO_IN]: {
    name: 'AudioIn', category: 'Sound', tags: 'microphone, mic, listen, hear, voice, clap, sound input, line in, audio input, level, loudness, volume, meter, fft, fft4bands, spectrum, bands, bass, treble, beat, beat detector, audio analyzer, audioanalyzer, reactive'.split(', '),
    about: 'Listens to a microphone, and says how loud it is. It plays nothing, and nothing is recorded or sent. The microphone is open only while this node runs.',
    in: [n('Gain', 1, 'Makes a quiet microphone stronger.', { min: 0, max: 20 }), n('Smooth', 0.15, 'How slowly the numbers fall. They always rise quickly.', { ...s, max: 5 }), pin('Enabled', 'switch', 'Off: the microphone is closed.', { value: true, ...seldom })],
    out: [
      n('Level', 0, 'How loud it is, 0 to 1.'), n('Bass', 0, 'How loud the deep tones are: a drum, a bass.'), n('Middle', 0, 'How loud the middle tones are: a voice.'), n('Treble', 0, 'How loud the high tones are: a hiss, a cymbal.'),
      pin('Running', 'switch', 'On while the microphone is heard.'),
    ],
    set: [pin('Microphone', 'text', 'The name of the microphone. Empty: the first one of this PC.')],
  },
};

/** A picture of its own, so that it goes wherever one goes: the page that draws makes it (ix-draw/shaders/video-in.ts). */
export const CAMERA_NODES: Record<string, DrawNode> = {
  [VIDEO_IN]: {
    name: 'VideoIn', category: 'Video', group: 'Live', picture: true, tags: 'webcam, camera, camera picture, videoin, capture, usb camera, live, mirror, selfie, video input, directshow, webcamtexture, feed'.split(', '),
    about: 'The picture of a camera on this PC. Nothing is recorded or sent. The camera is open only while this node runs, and several nodes share one.',
    in: [pin('Enabled', 'switch', 'Off: no picture, and the camera is closed.', { value: true, ...seldom })],
    out: [pin('Picture', 'picture', 'The picture now. It has the size of Width and Height; what is too much at the sides is cut.'), pin('Size', 'point', 'What the camera really gives: X is its width, Y its height.', { unit: 'px' }), pin('Running', 'switch', 'On while pictures arrive.')],
    set: [
      pin('Camera', 'text', 'The name of the camera. Empty: the first one of this PC.'), n('Width', 1280, 'How wide the picture is, in pixels. The camera is asked for this size.', { min: 16, max: 4096, unit: 'px' }), n('Height', 720, 'How high the picture is, in pixels.', { min: 16, max: 4096, unit: 'px' }),
      pin('Mirror', 'switch', 'Turns left and right round, as in a mirror. People expect it when they see themselves.', { value: true }),
    ],
  },
};
/** A setting that names a device of this PC: chosen from a list, and kept as a name, for a number would mean another device tomorrow. */
export const deviceOf = (use: string, setting: string): 'camera' | 'microphone' | null => (use === VIDEO_IN && setting === 'Camera' ? 'camera' : use === AUDIO_IN && setting === 'Microphone' ? 'microphone' : null);
/** A device of this PC, as the inspector lists it. */
export interface DeviceList { names: string[]; /** Why there is none, in words. */ why: string | null }

/** What an AudioPlayer remembers. The window plays exactly these. */
export interface Voice { n: number; file: string; /** Where it is in the file, in ms. */ pos: number; /** Ms since it began, and since it was told to end. */ age: number; gone?: number }
/** What a *Timeline* remembers of the sound of one film, while its setting *Sound* is on. The window plays exactly these (src/interactive/renderer/film-sound.ts); the pages and engines that show the film never do. */
export interface FilmSound {
  /** As `player` of the film in the picture: one sound, on however many screens the film is. */ id: string; file: string; /** Where the film is, in ms. */ time: number; playing: boolean;
  /** 0 to 1: *Volume*, that of the clip, its fades, and what films in front of it leave. */ gain: number;
  /** In `in` ms the film goes on at `to`: it begins then, or begins again. Told ahead, so that nobody hears the seam. */ next?: { in: number; to: number };
}
export interface Playing { is: 'sound'; next: number; voices: Voice[]; /** It has begun by itself, for nothing is wired to Play. */ begun: boolean; volume: number; pan: number; speed: number; loop: boolean; /** Ms. */ start: number; fadeIn: number; fadeOut: number }
/** What a VideoIn and an AudioIn remember. `on`: the device must be open. */
export interface Filming { is: 'camera'; on: boolean; name: string; width: number; height: number }
export interface Listening { is: 'mic'; on: boolean; name: string; now: [level: number, bass: number, middle: number, treble: number] }
