// What `make` is given as `stage`: how large the picture is, and a sheet to draw on.
import * as THREE from 'three';
import type { Space } from '@artlux/ix-contracts';

/** `mesh`: put it in the group. After drawing: `changed()`. */
export interface Paper { ctx: CanvasRenderingContext2D; width: number; height: number; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; texture: THREE.CanvasTexture; changed(): void }
/** On the table `width` and `height` are its size in mm. */
export interface Stage { width: number; height: number; space: Space; paper(width?: number, height?: number): Paper }

const MOST = 4096, side = (v: number, or: number): number => Math.round(Math.min(MOST, Math.max(1, Number.isFinite(v) ? v : or)));
/** 2D: one unit is one pixel. 3D: it stands upright, 1 unit high. Table: it lies in the middle, one pixel is one mm. */
export function stageOf(space: Space, width: number, height: number): Stage {
  return { width, height, space, paper(w = width, h = height) {
    const c = document.createElement('canvas');
    c.width = side(w, width); c.height = side(h, height);
    const ctx = c.getContext('2d')!, texture = new THREE.CanvasTexture(c), shape = new THREE.PlaneGeometry(space === '3D' ? c.width / c.height : c.width, space === '3D' ? 1 : c.height);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    // Seen at its own size nothing is lost, and it is drawn in each image: smaller copies would cost more than the drawing.
    if (space === '2D') { texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; }
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, side: space === '3D' ? THREE.DoubleSide : THREE.FrontSide }));
    if (space === 'Table') { shape.rotateX(-Math.PI / 2); mesh.position.set(width / 2, 1, height / 2); }
    return { ctx, width: c.width, height: c.height, mesh, texture, changed() { texture.needsUpdate = true; } };
  } };
}
