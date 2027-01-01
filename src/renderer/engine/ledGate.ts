// D2 (plans/engine-optimisation-and-deferred-3d.md §5, R6) — WHEN THE APP'S OWN LED SAMPLING MAY STOP.
//
// Pure and import-free on purpose: scripts/test-led-pipeline-gate.cjs runs it under Node.

export interface LedGateInput {
  /** The native engine is on for this run (nativeLink.isEnabled). */
  engineOn: boolean;
  /** The document revision main says the engine OWNS THE WIRE for; null: it owns none. */
  ownedRev: number | null;
  /** The revision of the last document this renderer sent. */
  docRev: number;
  /** Is anything in this window reading the sampled result? undefined: we cannot tell. */
  watched: boolean | undefined;
}

/**
 * IDLE ONLY WHEN NOBODY CAN USE THE RESULT, and every doubt answers "keep working" — a wasted frame costs a few
 * milliseconds, a frame missing in an emergency costs a dark rig. So:
 *  - the engine owns the wire for THIS document, not merely for an earlier one. While an answer is pending, the app is
 *    already sampling when a refusal arrives (the emergency), instead of starting cold after it;
 *  - ownership lost for any reason (death, hang, stall, refusal, restart) is ownedRev null: run. That is earlier than
 *    strictly needed (main keeps the app off the wire across a restart), which is what keeps the sampler warm for the
 *    restart that turns into "given up";
 *  - `watched` must be a definite false. A monitor or a 3D view is somebody looking.
 */
export function ledSamplerIdle(i: LedGateInput): boolean {
  return i.engineOn && i.ownedRev !== null && i.ownedRev === i.docRev && i.watched === false;
}

/**
 * IS THE NEXT READ-BACK NEW? The WebGPU mapper's read() returns the last read-back that LANDED, which after an idle
 * spell is from before it: publishing that would put an old picture on the wire. So after idling nothing is published
 * until a submission made since has finished on the GPU (`fence`: the queue's onSubmittedWorkDone, which settles after
 * the mapAsync requested before it) and the mapper still holds the same buffer (a new one is zeros: a black frame).
 */
export class SamplerWarmth {
  private state: 'warm' | 'cold' | 'warming' = 'warm';   // warm from the start: with no engine nothing ever changes it
  private turn = 0;

  /** May this frame's read() be published? */
  get fresh(): boolean { return this.state === 'warm'; }
  /** After this frame's submission: is a fence wanted? */
  get wantsFence(): boolean { return this.state === 'cold'; }

  /** This frame did not sample (or the sampler was replaced): whatever read() holds is old. */
  cool(): void { this.state = 'cold'; this.turn++; }

  /** `buffer` is what read() hands out, asked when the fence is issued and again when it lands. */
  fence(done: Promise<unknown>, buffer: () => unknown): void {
    this.state = 'warming';
    const turn = ++this.turn, at = buffer();
    done.then(
      () => { if (turn === this.turn) this.state = buffer() === at ? 'warm' : 'cold'; },
      () => { if (turn === this.turn) this.state = 'cold'; },
    );
  }

  /** A sampler with a synchronous read (WebGL) is never stale. */
  synchronous(): void { this.state = 'warm'; this.turn++; }
}
