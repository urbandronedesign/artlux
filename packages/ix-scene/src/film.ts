// A film as a texture. The scene says which moment it wants to see; the film follows. So it is right again after a reload.
// The page's own player, muted: the sound of the piece goes through the room, never through a scene.
import * as THREE from 'three';

/** Seconds. Below: the speed is changed a little, which nobody sees. Above: a jump. */
const JUMP = 0.2, FASTER = 0.3;
const SAME = 3;

/** One film on one card, for one layer. */
export class Screen {
  readonly texture: THREE.Texture;
  readonly duration: number;
  /** An image near the first moment asked for has been shown: before that the layer waits. */
  seen = false;
  /** How far from the moment asked, in seconds. */
  off = 0;
  private want = NaN;
  private same = 0;
  /** The last moment looked for while it stands still. */
  private sought = NaN;
  /** A jump takes a while, and the film goes on meanwhile: so we jump a little further. Learned from the last one. */
  private lead = 0.05;
  private jumped = -Infinity;
  private callback = 0;
  /** When the browser last said that there is a new image, and the moment that was taken without its word. */
  private told = performance.now();
  private taken = NaN;
  private closed = false;
  private readonly film: Film;
  readonly video: HTMLVideoElement;

  constructor(film: Film, video: HTMLVideoElement) {
    this.film = film; this.video = video; this.duration = film.duration;
    // Not THREE.VideoTexture: it would also send the images of a film that is looking for its place.
    const t = this.texture = new THREE.Texture(video as unknown as HTMLImageElement);
    Object.assign(t, { isVideoTexture: true, update() {} });
    t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace;
    if (video.readyState >= 2 && !video.seeking) t.needsUpdate = true;
    video.addEventListener('seeked', this.found);
    const image = () => { if (this.closed) return; this.told = performance.now(); if (!video.seeking) this.texture.needsUpdate = true; this.callback = video.requestVideoFrameCallback(image); };
    this.callback = video.requestVideoFrameCallback(image);
  }
  private readonly found = () => { this.texture.needsUpdate = true; if (this.jumped > -Infinity && !this.video.paused) this.lead = Math.min(0.5, Math.max(0, this.lead + (performance.now() - this.jumped) / 1000 * 0.5 - this.lead * 0.5)); };

  /** Call it in every update: the moment to show, in seconds, and whether the film runs. Before the start and after the end it stands on the first and last image. */
  at(seconds: number, playing = true): void {
    if (this.closed) return;
    if (!Number.isFinite(seconds)) throw new Error('at() of a film needs a number of seconds.');
    const v = this.video, end = Math.max(0, this.duration - 0.02), want = Math.min(end, Math.max(0, seconds));
    this.same = want === this.want ? this.same + 1 : 0;
    this.want = want;
    this.off = Math.abs(v.currentTime - want);
    // When the clock stands still, so does the film, on the exact image. (Twice the same moment can also be one image computed twice.)
    if (!playing || seconds < 0 || want >= end || this.same >= SAME) {
      if (!v.paused) v.pause();
      if (v.playbackRate !== 1) v.playbackRate = 1;
      if (!v.seeking && this.off > 1e-3 && this.sought !== want) { this.sought = want; v.currentTime = want; }
    } else {
      this.sought = NaN;
      const miss = want - v.currentTime, now = performance.now();
      if (Math.abs(miss) > JUMP) {
        // One jump at a time: a new one would cut the one before, and nothing would ever be shown.
        if (!v.seeking && now - this.jumped > 500) { this.jumped = now; v.currentTime = Math.min(end, want + (v.paused ? 0 : this.lead)); }
      } else if (!v.seeking) {
        const rate = Math.abs(miss) < 0.01 ? 1 : 1 + Math.min(FASTER, Math.max(-FASTER, miss * 2));
        if (Math.abs(rate - v.playbackRate) > 0.01) v.playbackRate = rate;
      }
      // Refused only if the film was stopped meanwhile; a film that cannot play says so by itself (`wrong`).
      if (v.paused) v.play().catch(() => {});
    }
    // In a window that nobody sees it says nothing, and the film would stand on one image.
    if (!v.paused && !v.seeking && performance.now() - this.told > 100 && v.currentTime !== this.taken) { this.taken = v.currentTime; this.texture.needsUpdate = true; }
    if (!this.seen && v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - want) < 0.1) this.seen = true;
  }
  /** It stands on the exact image that was asked for. */
  get still(): boolean { return this.video.paused && !this.video.seeking && this.video.readyState >= 2 && Math.abs(this.video.currentTime - this.want) <= 1e-3; }
  get wrong(): string | null { return this.film.wrong; }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.video.cancelVideoFrameCallback(this.callback);
    this.video.removeEventListener('seeked', this.found);
    this.texture.dispose();
    this.film.back(this.video);
  }
}

/**
 * A film of a scene file. Players are few and slow to start, so they are lent to the layers and come back. One is always ready
 * on the first image: a block that starts shows its film at once.
 */
export class Film {
  duration = 0; width = 0; height = 0;
  wrong: string | null = null;
  private readonly all = new Set<HTMLVideoElement>();
  private readonly free: HTMLVideoElement[] = [];
  private readonly url: string;
  private readonly name: string;
  private readonly lent: (s: Screen) => void;
  constructor(url: string, name: string, lent: (s: Screen) => void) { this.url = url; this.name = name; this.lent = lent; }

  async open(): Promise<this> {
    const v = this.player();
    await new Promise<void>((ok, no) => { v.addEventListener('canplaythrough', () => ok(), { once: true }); v.addEventListener('error', () => no(new Error(this.wrong!)), { once: true }); });
    if (!Number.isFinite(v.duration)) throw new Error(`The film ${this.name} does not say how long it is. Save it again as MP4 (H.264).`);
    this.duration = v.duration; this.width = v.videoWidth; this.height = v.videoHeight;
    this.free.push(v);
    return this;
  }
  private player(): HTMLVideoElement {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => { this.wrong = `The film ${this.name} cannot be played: ${v.error?.message || 'unknown format'}. MP4 (H.264) always works.`; };
    v.src = this.url;
    this.all.add(v);
    return v;
  }
  /** A screen of this film for one layer: call it in layer(). It is given back with the layer. */
  screen(): Screen {
    const good = this.free.findIndex(v => v.readyState >= 2 && !v.seeking), v = this.free.splice(Math.max(0, good), 1)[0] ?? this.player();
    if (!this.free.length) this.free.push(this.player());
    const s = new Screen(this, v);
    try { this.lent(s); } catch (e) { s.close(); throw e; }
    return s;
  }
  back(v: HTMLVideoElement): void {
    if (!this.all.has(v)) return;
    v.pause(); v.playbackRate = 1;
    if (v.currentTime !== 0) v.currentTime = 0;
    this.free.push(v);
  }
  /** Without this a page keeps the player and its film in memory. */
  dispose(): void { for (const v of this.all) { v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); } this.all.clear(); this.free.length = 0; }
}
