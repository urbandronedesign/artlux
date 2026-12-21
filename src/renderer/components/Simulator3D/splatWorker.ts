// A SCAN'S ARRAYS, OFF THE PAGE (splatPrep.ts) — the editor's splats and its picking preview (2026-12-21).
//
// `cut` READS the editor's cut itself where it can: main answers splatEditorPlan with the byte ranges of its own cache
// file (a local scan), and they are fetched here through main's streaming scheme (artlux-media://, Range) — the ~100 MB
// of a 1 M-splat cut never crosses the page (through IPC it was most of a 184 ms page task). A hosted scan, or a read
// that fails, comes as `bytes` (the old IPC path) and is only prepared here. Bundled inline, as panoramaWorker.ts.
import { splatArrays, previewArrays, previewPositions, SPLAT_BYTES, type SplatArrays, type PreviewArrays, type Crop } from './splatPrep';

/** main's splatEditorPlan, with the file's artlux-media URL. */
export interface CutPlan { url: string; gpuAt: number; shAt: number | null; shd: number; shDegree: number; ranges: Array<[number, number]>; n: number; albedoK: number }
export type CutJob = { kind: 'cut'; id: number; plan?: CutPlan; gpu?: Uint8Array; sh?: Uint8Array | null; shDegree?: number; shBytes?: number; albedoK?: number };
/** The preview mesh's arrays (unless `mesh: false`) and, with `positions`, every point's position (the panel's tools). */
export type PreviewJob = { kind: 'preview'; id: number; bytes: Uint8Array; crop?: Crop; positions?: boolean; mesh?: boolean };
export type Job = CutJob | PreviewJob;
export type Answer =
  | { id: number; ok: true; cut?: SplatArrays; preview?: PreviewArrays; positions?: Float32Array }
  | { id: number; ok: false; error: string; readFailed?: boolean };

const post = (a: Answer, t: Transferable[] = []) => (self as unknown as Worker).postMessage(a, t);

/** The plan's ranges, read into one buffer each (gpu, sh) — six reads at a time, adjacent ranges as one. */
async function read(plan: CutPlan): Promise<{ gpu: Uint8Array; sh: Uint8Array | null }> {
  const merged: Array<[number, number, number]> = [];   // [first splat, count, offset in the cut]
  let at = 0;
  for (const [s, c] of plan.ranges) {
    const last = merged[merged.length - 1];
    if (last && last[0] + last[1] === s) last[1] += c; else merged.push([s, c, at]);
    at += c;
  }
  const gpu = new Uint8Array(plan.n * SPLAT_BYTES);
  const sh = plan.shAt !== null && plan.shd > 0 ? new Uint8Array(plan.n * plan.shd) : null;
  const one = async (base: number, size: number, s: number, c: number, into: Uint8Array, off: number) => {
    const a = base + s * size, b = a + c * size - 1;
    const r = await fetch(plan.url, { headers: { Range: `bytes=${a}-${b}` } });
    if (r.status !== 206 && !(r.status === 200 && a === 0)) throw new Error(`HTTP ${r.status} for bytes ${a}-${b}`);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength !== c * size) throw new Error(`read ${buf.byteLength} of ${c * size} bytes`);
    into.set(buf, off * size);
  };
  const tasks: Array<() => Promise<void>> = [];
  for (const [s, c, off] of merged) {
    tasks.push(() => one(plan.gpuAt, SPLAT_BYTES, s, c, gpu, off));
    if (sh) tasks.push(() => one(plan.shAt!, plan.shd, s, c, sh, off));
  }
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < tasks.length) await tasks[next++](); }));
  return { gpu, sh };
}

self.onmessage = async (e: MessageEvent<Job>) => {
  const j = e.data;
  try {
    if (j.kind === 'preview') {
      const preview = j.mesh === false ? undefined : previewArrays(j.bytes, j.crop);
      const positions = j.positions ? previewPositions(j.bytes) : undefined;
      post({ id: j.id, ok: true, preview, positions }, [...(preview ? [preview.matrices.buffer, preview.colors.buffer] : []), ...(positions ? [positions.buffer] : [])]);
      return;
    }
    let gpu: Uint8Array, sh: Uint8Array | null, deg: number, shBytes: number, albedoK: number;
    if (j.plan) {
      try { ({ gpu, sh } = await read(j.plan)); }
      catch (err) { post({ id: j.id, ok: false, error: String((err as Error)?.message ?? err), readFailed: true }); return; }
      deg = j.plan.shDegree; shBytes = j.plan.shd; albedoK = j.plan.albedoK;
    } else {
      gpu = j.gpu!; sh = j.sh ?? null; deg = j.shDegree ?? 0; shBytes = j.shBytes ?? 0; albedoK = j.albedoK ?? 1;
    }
    const cut = splatArrays(gpu, sh, deg, shBytes, albedoK);
    post({ id: j.id, ok: true, cut }, [cut.data.buffer, cut.centres.buffer, cut.shWords.buffer]);
  } catch (err) {
    post({ id: j.id, ok: false, error: String((err as Error)?.message ?? err) });
  }
};
