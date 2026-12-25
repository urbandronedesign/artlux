// The fingers on one Touchable. A tap counts when the finger leaves the thing it came down on, as in 2D.
import type { Ctx } from '../api.ts';

export class Fingers {
  private readonly held = new Map<number, number>();
  private readonly ctx: Ctx;
  constructor(ctx: Ctx) { this.ctx = ctx; }
  down(finger: number, which: number): void { this.held.set(finger, which); this.ctx.out('Which', which); this.ctx.out('Down', true); }
  /** `over`: what is under it now; −1: something else. */
  up(finger: number, over: number): void {
    const was = this.held.get(finger);
    if (was === undefined) return;
    this.held.delete(finger); this.ctx.out('Down', this.held.size > 0);
    if (over === was) { this.ctx.out('Which', was); this.ctx.emit('Tapped'); }
  }
  drop(): void { if (this.held.size) { this.held.clear(); this.ctx.out('Down', false); } }
}
