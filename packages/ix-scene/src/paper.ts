// What `make` is given as `stage`: how large the picture is, and a sheet to draw on.
import * as THREE from 'three';
import type { Space } from '@artlux/ix-contracts';

/** `mesh`: put it in the group. After drawing: `changed()`. */
export interface Paper { ctx: CanvasRenderingContext2D; width: number; height: number; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; texture: THREE.CanvasTexture; changed(): void }
/** On the table `width` and `height` are its size in mm. */
export interface Stage { width: number; height: number; space: Space; paper(width?: number, height?: number): Paper }

const MOST = 4096, side = (v: number, or: number): number => Math.max(1, Number.isFinite(v) ? v : or);
/** 2D: one unit is one pixel. 3D: it stands upright, 1 unit high. Table: it lies in the middle, one pixel is one mm. */
export function stageOf(space: Space, width: number, height: number, say: (text: string) => void = () => {}): Stage {
  return { width, height, space, paper(w = width, h = height) {
    const c = document.createElement('canvas');
    // Both sides by the same, so that a circle stays round, and it still covers what it was made for.
    const wide = side(w, width), high = side(h, height), k = Math.min(1, MOST / Math.max(wide, high));
    if (k < 1) say(`A sheet has at most ${MOST} pixels on its long side: this one of ${Math.round(wide)} × ${Math.round(high)} is drawn with fewer. Draw with the width and height of the sheet, not with those of the stage.`);
    c.width = Math.max(1, Math.round(wide * k)); c.height = Math.max(1, Math.round(high * k));
    const ctx = c.getContext('2d')!, texture = new THREE.CanvasTexture(c), shape = new THREE.PlaneGeometry(space === '3D' ? c.width / c.height : Math.round(wide), space === '3D' ? 1 : Math.round(high));
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    // Seen at its own size nothing is lost, and it is drawn in each image: smaller copies would cost more than the drawing.
    if (space === '2D') { texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; }
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, side: space === '3D' ? THREE.DoubleSide : THREE.FrontSide }));
    // A tap on a drawing has no thing to meet but the sheet.
    if (space === '2D') mesh.userData.touch = true;
    if (space === 'Table') { shape.rotateX(-Math.PI / 2); mesh.position.set(width / 2, 1, height / 2); }
    return { ctx, width: c.width, height: c.height, mesh, texture, changed() { texture.needsUpdate = true; } };
  } };
}
