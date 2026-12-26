// The real cameras and microphones, through the browser. What decides is in capture.ts; the door is in main/devices.ts.
import type { Device, Kind, Media, Opened } from './capture.ts';
import { loud } from './sound.ts';

/** Not in the types of the browser yet. */
declare class MediaStreamTrackProcessor { constructor(o: { track: MediaStreamTrack; maxBufferSize?: number }); readonly readable: ReadableStream<VideoFrame> }
const BANDS = [[20, 250], [250, 4000], [4000, 16000]] as const;
/** The power of a tone, as the window of the analyser leaves it: so a band is as loud as the level of the same tone. */
const WINDOW = 2 / 0.3046;

async function camera(id: string, width: number, height: number, ended: () => void): Promise<Opened> {
  const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: id }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30, max: 60 } } }), track = s.getVideoTracks()[0]!;
  // Read as they come, not as a page paints: a window that is minimised paints nothing.
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader(); let now: VideoFrame | null = null, n = 0, over = false;
  const end = () => { if (over) return; over = true; track.stop(); void reader.cancel().catch(() => {}); now?.close(); now = null; };
  track.addEventListener('ended', () => { if (!over) { end(); ended(); } });
  void (async () => { for (;;) { const r = await reader.read(); if (r.done || over) { r.value?.close(); break; } now?.close(); now = r.value; n++; } if (!over) { end(); ended(); } })().catch(() => { if (!over) { end(); ended(); } });
  return { get width() { return now?.displayWidth ?? 0; }, get height() { return now?.displayHeight ?? 0; }, get image() { return now; }, get n() { return n; }, resize(w, h) { void track.applyConstraints({ width: { ideal: w }, height: { ideal: h } }).catch(() => { /* It stays as it is, and the picture is scaled. */ }); }, close: end };
}
async function microphone(id: string, ended: () => void): Promise<Opened> {
  // As it is: a browser would take the music out of it, and make a quiet room loud.
  const s = await navigator.mediaDevices.getUserMedia({ video: false, audio: { deviceId: { exact: id }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), track = s.getAudioTracks()[0]!;
  // It is heard by nobody: this context has no way to a speaker.
  const ctx = new AudioContext({ latencyHint: 'interactive', sinkId: { type: 'none' } } as AudioContextOptions), from = ctx.createMediaStreamSource(s), ear = ctx.createAnalyser(); ear.fftSize = 2048; ear.smoothingTimeConstant = 0; ear.minDecibels = -120; from.connect(ear); void ctx.resume();
  const wave = new Float32Array(ear.fftSize), power = new Float32Array(ear.frequencyBinCount), part = Math.round(ctx.sampleRate * 0.02), bin = ctx.sampleRate / ear.fftSize; let over = false;
  const end = () => { if (over) return; over = true; track.stop(); from.disconnect(); void ctx.close().catch(() => {}); };
  track.addEventListener('ended', () => { if (!over) { end(); ended(); } });
  return { width: 0, height: 0, image: null, n: 1, close: end, hear() {
    if (over) return [0, 0, 0, 0];
    ear.getFloatTimeDomainData(wave); ear.getFloatFrequencyData(power); let q = 0; for (let i = wave.length - part; i < wave.length; i++) q += wave[i]! * wave[i]!;
    const band = ([lo, hi]: readonly [number, number]) => { let p = 0; for (let i = Math.max(1, Math.round(lo / bin)); i < Math.min(power.length, Math.round(hi / bin)); i++) p += 10 ** (power[i]! / 10); return loud(Math.sqrt(p * WINDOW)); };
    return [loud(Math.sqrt(q / part)), band(BANDS[0]), band(BANDS[1]), band(BANDS[2])];
  } };
}
export const media = (permit: Media['permit']): Media => ({
  permit,
  async list(kind: Kind): Promise<Device[]> { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === (kind === 'camera' ? 'videoinput' : 'audioinput') && d.deviceId).map(d => ({ id: d.deviceId, label: d.label, group: d.groupId })); },
  open: (kind, id, o) => (kind === 'camera' ? camera(id, o.width, o.height, o.ended) : microphone(id, o.ended)),
});
