import { useEffect, useId, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { timeline as engine, PROGRAM_LAYER_ID } from '../../services/timeline';
import { matchBitmapOrientation } from './bitmapFlip';
import { atFirstSize, type FirstSize } from './surfaceTextureCache';

// Keeps a THREE.Texture bound to a timeline layer's live frame — a streamed ImageBitmap in the Scene
// window (decoded once in main), or a <video> on the legacy path. `layerId === PROGRAM_LAYER_ID`
// binds the whole-timeline program composite instead of a single layer. `onTexture` fires whenever
// the bound texture's identity changes (new source kind, or cleared to null) so the consumer can
// (re)assign material.map; the per-frame dirty flag is handled here. Extracted from PlaneObject so
// both projection planes and GLB meshes texture from the timeline through one path.
export function useLayerTexture(
  layerId: string | undefined | null,
  onTexture: (tex: THREE.Texture | null) => void,
): void {
  const texRef = useRef<THREE.Texture | null>(null);
  const curVid = useRef<HTMLVideoElement | null>(null);
  const lastGen = useRef<number | undefined>(undefined);
  // The texture's first size (surfaceTextureCache atFirstSize): reset with the texture.
  const size = useRef<FirstSize>({ w: 0, h: 0 });
  const cbRef = useRef(onTexture);
  cbRef.current = onTexture;
  const uid = useId();

  // Keep the program composite alive while a plane is bound to it (refcounted with surfaces).
  useEffect(() => {
    if (layerId !== PROGRAM_LAYER_ID) return;
    engine.retainProgram(`tex:${uid}`);
    return () => engine.releaseProgram(`tex:${uid}`);
  }, [layerId, uid]);

  useEffect(() => () => { texRef.current?.dispose(); texRef.current = null; curVid.current = null; }, []);

  useFrame(() => {
    const d = layerId === PROGRAM_LAYER_ID ? engine.getProgramDrawable() : layerId ? engine.getLayerDrawable(layerId) : null;

    if (!d) {
      if (texRef.current || curVid.current) {
        texRef.current?.dispose(); texRef.current = null; curVid.current = null;
        lastGen.current = undefined;
        cbRef.current(null);
      }
      return;
    }

    if (d instanceof HTMLVideoElement) {
      if (d !== curVid.current) {
        curVid.current = d;
        texRef.current?.dispose();
        const t = new THREE.VideoTexture(d);
        t.colorSpace = THREE.SRGBColorSpace;
        texRef.current = t;
        cbRef.current(t);
      }
      texRef.current!.needsUpdate = true;
    } else {
      // Streamed ImageBitmap: reuse one plain texture, swap its image each frame (a new transferred
      // bitmap arrives per frame). Match VideoTexture filtering (no mipmaps, linear) — cheap + NPOT-safe.
      curVid.current = null;
      // SKIP REPEATS — same reasoning as useSurfaceTexture: `needsUpdate` re-uploads the whole texture
      // whether or not the pixels moved, so a 25 fps clip on a mesh paid a full-resolution upload at
      // display rate, per view showing it. In a MIRROR window the generation is deliberately undefined
      // (a fresh bitmap really does arrive every frame), so this costs those windows nothing.
      const gen = engine.getLayerGeneration(layerId ?? undefined);
      if (gen !== undefined && gen === lastGen.current && texRef.current) return;
      lastGen.current = gen;
      let t = texRef.current;
      const fresh = !t || t instanceof THREE.VideoTexture;
      if (!t || t instanceof THREE.VideoTexture) {
        t?.dispose();
        t = new THREE.Texture();
        t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        texRef.current = t;
        size.current = { w: 0, h: 0 };
      }
      // AT THE TEXTURE'S FIRST SIZE. An MP4 layer hands back the engine's film preview (1024 px) while its time is
      // near the layer's, else a frame of its own decoder — another size. On WebGPU (the Rendered look) that frame
      // landed in the 1024 px storage as its top-left corner: a one-frame flash of magnified sky every few seconds
      // on the video screens (owner, 2026-12-21). Shaded (WebGL) re-specifies the texture and never showed it.
      t.image = atFirstSize(size.current, d) as HTMLImageElement;
      matchBitmapOrientation(t); // a mirror window is fed ImageBitmaps, which ignore flipY
      t.needsUpdate = true;
      // Handed over ORIENTED — a projected material copies repeat/offset only when handed a texture (see
      // plugins/calibration useStreamedSurfaceTexture: the same order put projected content upside down).
      if (fresh) cbRef.current(t);
    }
  });
}
