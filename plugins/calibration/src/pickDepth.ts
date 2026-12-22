// Do a projector's picks have enough DEPTH to constrain the lens? Pure, so scripts/test-recal.ts can drive it.

type Vec3 = readonly [number, number, number];

// Thickness of the points across their own best-fit plane ÷ their longest extent. Measured in the points' OWN axes
// (eigenvectors of their covariance), never the venue's: an axis-aligned box gives a flat wall turned 30° a depth it
// does not have, and the lens was then re-estimated from picks that cannot tell the focal from the distance: a right
// lens replaced by a wrong one, with a BETTER RMS.
export function depthRatio(points: readonly Vec3[]): number {
  const n = points.length;
  if (n < 4) return 0; // three points always lie on a plane
  const mean = [0, 1, 2].map((a) => points.reduce((s, p) => s + p[a], 0) / n);
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => points.reduce((s, p) => s + (p[i] - mean[i]) * (p[j] - mean[j]), 0) / n));
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; // columns become the eigenvectors
  // Cyclic Jacobi: a 3×3 symmetric matrix is diagonal to double precision well within 12 sweeps.
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (m[p][q] === 0) continue;
      const theta = (m[q][q] - m[p][p]) / (2 * m[p][q]);
      const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.hypot(theta, 1));
      const c = 1 / Math.hypot(t, 1), s = t * c;
      for (let k = 0; k < 3; k++) { const a = m[k][p], b = m[k][q]; m[k][p] = c * a - s * b; m[k][q] = s * a + c * b; }
      for (let k = 0; k < 3; k++) { const a = m[p][k], b = m[q][k]; m[p][k] = c * a - s * b; m[q][k] = s * a + c * b; }
      for (let k = 0; k < 3; k++) { const a = v[k][p], b = v[k][q]; v[k][p] = c * a - s * b; v[k][q] = s * a + c * b; }
    }
  }
  const extent = (axis: number): number => {
    let lo = Infinity, hi = -Infinity;
    for (const p of points) {
      const d = (p[0] - mean[0]) * v[0][axis] + (p[1] - mean[1]) * v[1][axis] + (p[2] - mean[2]) * v[2][axis];
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return hi - lo;
  };
  const byVariance = [0, 1, 2].sort((a, b) => m[a][a] - m[b][b]);
  const longest = Math.max(...byVariance.map(extent));
  return longest > 1e-6 ? extent(byVariance[0]) / longest : 0;
}

// A set lying on one wall is ~0, and any cx/cy the solver reports there is fitted noise; points taken around a real
// 3D object clear this easily. A crude threshold on purpose: the fit comparison still judges the candidate.
export const hasDepth = (points: readonly Vec3[]): boolean => depthRatio(points) >= 0.08;
