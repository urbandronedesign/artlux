// How large the 3D pictures are drawn, so that a small card keeps up: smaller when it is too slow, larger again when there is room. Only numbers go in and a scale comes out, so all of it is tested without a card.
// Every step is seen for a moment. So it goes down after many slow images and not after one, up only with room to spare, and what did not help is not tried again soon.

/** Of each side. */
export const SCALES = [1, 0.85, 0.7, 0.5] as const;
const FRAME = 1000 / 60, LAST = SCALES.length - 1;
/** In ms for one image on the card: more than an image has; so near to it that a late image can be its fault; what a step down aims at; what a step up may cost. */
const OVER = FRAME * 1.05, TIGHT = 13, AIM = 14.5, ROOM = 12;
/** Another page or program shares the card: it is the reason for late images already from here on. */ const SHARED = 8;
/** An image comes late, and so many of them count. */ const LATE = FRAME * 1.5, SOME = 0.15;
/** Longer is no slow image: nobody looked, or the clock stood still. */ const PAUSE = 250;
/** After a step the first images say nothing yet: new targets are made. */ const SETTLE = 300;
/** Before it goes up again, and at most; without the clock of the card it can only be tried. */ const REST = 4000, REST_BLIND = 30_000, REST_MOST = 120_000;
/** Who went up and must go down so soon after it was wrong. */ const SOON = 30_000;
/** What did not help is left alone for so long, each time twice as long. */ const SHUT = 60_000, SHUT_MOST = 3_600_000;
/** Of the work of a 3D picture, what does not get less with its pixels: a first guess, then measured. */ const FIXED = 0.25;

interface Card { t: number; /** All that the card did. */ all: number; /** For pictures that can be smaller. */ mine: number }
interface Gap { t: number; ms: number; /** Our processor. */ cpu: number; drew: boolean; busy: boolean }
interface Seen { all: number; mine: number; high: number; gap: number; late: number; cpu: number; busy: number }
const middle = (l: number[], at = 0.5): number => l.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * at))]! : NaN;

export class Fit {
  private k = 0; private cards: Card[] = []; private gaps: Gap[] = [];
  /** Our processor, for the images of late, also for those that did more than usual. */ private cpus: number[] = [];
  /** What is older counts for another size. */ private since = -Infinity;
  private last = NaN; private clean = false; private wait = 0; private upAt = -Infinity; private shut = -Infinity; private shutFor = SHUT; private fixed = FIXED;
  /** The last step, until it is known what it brought. `down`: it has to help. `back`: it did not seem to, and now it is seen whether full size is any slower: in a flight the scene itself gets heavier, and that hides what was won. */ private step: { from: number; seen: Seen; kind: 'down' | 'up' | 'back' } | null = null;
  /** The card is too slow, and nothing of it can be smaller. */ stuck = false;
  get scale(): number { return SCALES[this.k]!; }
  /** Another piece: nothing of what was learned is true for it. */
  forget(): void { this.k = 0; this.wait = 0; this.upAt = this.shut = -Infinity; this.shutFor = SHUT; this.fixed = FIXED; this.step = null; this.stuck = false; this.last = NaN; this.clean = false; this.empty(-Infinity); }
  private empty(since: number): void { this.cards = []; this.gaps = []; this.cpus = []; this.since = since; }

  /** What the card needed for an image that was drawn at `t`. Not for one in which a shader was made or a file was sent. */
  card(t: number, all: number, mine: number): void { if (t < this.since || !(all >= 0)) return; this.cards.push({ t, all, mine }); if (this.cards.length > 240) this.cards.shift(); }
  /** An image begins at `t`. Of the one before: our processor, whether it did only what it always does, and whether a 3D picture that can be smaller was drawn. `clock`: the card says how long it needs. `busy`: it had not finished that image when this one began. Then an image that comes late is its fault, and not that of something else in the page, of which we know nothing. */
  image(t: number, cpu: number, clean: boolean, drew: boolean, clock: boolean, busy: boolean): void {
    const ms = t - this.last, ok = clean && this.clean && ms <= PAUSE; this.last = t; this.clean = clean;
    if (!(t >= this.since + ms)) return; this.cpus.push(cpu); if (this.cpus.length > 60) this.cpus.shift();
    if (ok) { this.gaps.push({ t, ms, cpu, drew, busy }); if (this.gaps.length > 240) this.gaps.shift(); } else if (!clock) return;
    const now = clock ? this.seen() : this.blind(); if (now) this.decide(t, now, clock);
  }
  /** The last second, or more when images are rare. Null: too few to say anything. */
  private seen(): Seen | null {
    const c = this.cards, end = c.at(-1)?.t ?? 0; let n = c.length; while (n > 12 && c[c.length - n]!.t < end - 1000) n--;
    const l = c.slice(-n), long = end - (l[0]?.t ?? 0); if (!(n >= 12 && long >= 750 || n >= 6 && long >= 1500)) return null;
    const g = this.gaps.filter(x => x.t >= l[0]!.t);
    // While other views are made ready no image is like the next. The card is still asked for each drawing by itself, so a slow one need not wait for the end of that.
    return { all: middle(l.map(x => x.all)), mine: middle(l.map(x => x.mine)), high: middle(l.map(x => x.all), 0.9), ...(g.length < 6 ? { gap: NaN, late: 0, cpu: middle(this.cpus), busy: 0 } : this.pace(g)) };
  }
  private blind(): Seen | null {
    const g = this.gaps.slice(-90), long = g.length ? g.at(-1)!.t - g[0]!.t : 0;
    return g.length >= 45 && long >= 1000 || g.length >= 12 && long >= 2000 ? { all: NaN, mine: NaN, high: NaN, ...this.pace(g) } : null;
  }
  private pace(g: Gap[]): Pick<Seen, 'gap' | 'late' | 'cpu' | 'busy'> { const late = g.filter(x => x.ms > LATE).length; return { gap: g.reduce((s, x) => s + x.ms, 0) / g.length, late: late < 4 ? 0 : late / g.length, cpu: middle(g.map(x => x.cpu)), busy: g.filter(x => x.busy).length / g.length }; }

  /** Of the whole cost of a picture, at this scale. */
  private part(k: number): number { return this.fixed + (1 - this.fixed) * SCALES[k]! ** 2; }
  /** What the card would need at another size. */
  private guess(all: number, mine: number, k: number): number { return all - mine + mine * this.part(k) / this.part(this.k); }
  private learn(was: number, before: number, now: number): void {
    const a = SCALES[was]! ** 2, b = SCALES[this.k]! ** 2, q = now / before, f = (q * a - b) / (1 - b - q * (1 - a)); if (Number.isFinite(f)) this.fixed = Math.min(0.9, Math.max(0, f));
  }
  private go(t: number, to: number, seen: Seen): void { this.step = { from: this.k, seen, kind: to > this.k ? 'down' : 'up' }; if (to < this.k) this.upAt = t; this.k = to; this.empty(t + SETTLE); }

  private decide(t: number, s: Seen, clock: boolean): void {
    const last = this.step; this.step = null;
    if (last) {
      const b = last.seen, byImages = !clock || b.late > SOME;
      if (last.kind === 'back') {
        if (byImages ? s.gap > b.gap * 1.1 : s.all > b.all * 1.05) { this.k = last.from; this.empty(t + SETTLE); return; }
        // The card had less to do, and it was not enough for an image: the smallest tells.
        if (clock && last.from < LAST && s.all > b.all * 1.1) { this.go(t, LAST, s); return; }
        this.shut = t + this.shutFor; this.shutFor = Math.min(SHUT_MOST, this.shutFor * 2); return;
      }
      if (clock && b.mine > 0 && s.mine > 0) this.learn(last.from, b.mine, s.mine);
      // Were images late, then fewer have to be. Else it is enough that the card has less to do. When it has more to do than before, the scene has changed: that says nothing.
      if (last.kind === 'down' && !(s.all > b.all * 1.1) && (byImages ? s.gap > b.gap * 0.9 && s.late > b.late / 2 : s.all > b.all * 0.9)) {
        // Half a step may not be enough to save an image. The smallest tells.
        if (this.k < LAST && (!clock || s.all > AIM && s.all <= b.all * 0.9)) { this.k++; this.empty(t + SETTLE); this.step = last; return; }
        // Judged at full size by the same measure as here.
        this.step = { from: this.k, seen: { ...s, late: b.late }, kind: 'back' }; this.k = 0; this.empty(t + SETTLE); return;
      }
    }
    this.stuck = false; if (t < this.shut) return;
    const slow = clock ? this.slow(s) : s.gap > 20 && s.cpu < 6 && s.busy > 0.6;
    if (slow) {
      const can = clock ? s.mine >= s.all * 0.3 : this.gaps.filter(g => g.drew).length > this.gaps.length / 2;
      if (!can) { this.stuck = true; return; } if (this.k === LAST) return;
      let to = this.k + 1; if (clock) while (to < LAST && this.guess(s.all, s.mine, to) > AIM) to++;
      this.wait = t - this.upAt < SOON ? Math.min(REST_MOST, Math.max(this.wait, clock ? REST : REST_BLIND) * 2) : 0;
      this.go(t, to, s); return;
    }
    if (!this.k || t < this.since + Math.max(this.wait, clock ? REST : REST_BLIND)) return;
    const next = this.k - 1, cost = clock ? this.guess(s.all, s.mine, next) * 1.05 : 0;
    // Late images that are not the fault of the card say nothing against it when there is much room.
    if (clock ? cost <= ROOM && this.guess(s.high, s.mine * s.high / s.all, next) <= 14 && (s.late < 0.05 || cost <= SHARED) : s.gap < 18) this.go(t, next, s);
  }
  /** Is it the card? A strong one that rests runs slower, and still comes in time: that is no reason. */
  private slow(s: Seen): boolean {
    if (s.cpu >= Math.max(s.all, 14)) return false; if (s.all > OVER) return true;
    return s.late > SOME && s.busy > SOME && s.gap < FRAME * 2.8 && (s.all > TIGHT || s.all > SHARED && s.late > 0.5 && s.cpu < 6);
  }
}
