// G1-3d (plans/engine-g-gaussian-splats.md) — DRAG HANDLES THE EDITOR OWNS, wherever they are dragged. A crop box's
// face handles are drawn in the editor's 3D view AND in the engine's window (the owner: "handles on the crop box …
// realtime feedback … in the 3D views", 2026-12-02); whichever view the press is in, the drag is the same three calls,
// with the pointer's WORLD ray: start, move, end. The editor's own pointer drives them directly (SplatObject); the
// engine's window sends its ray (view3dHandle) and Simulator3D drives them through this registry by the handle's id.
export type Ray = { o: [number, number, number]; d: [number, number, number] };
export interface DragHandle { start(r: Ray): void; move(r: Ray): void; end(): void }
const handles = new Map<string, DragHandle>();
export const dragHandles = {
  set(id: string, h: DragHandle | null) { if (h) handles.set(id, h); else handles.delete(id); },
  get(id: string): DragHandle | undefined { return handles.get(id); },
};
