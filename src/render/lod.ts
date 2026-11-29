/**
 * Zoom-aware level of detail (PRD RW-46). Detail is chosen by how big an error would look on screen,
 * using the field of view of the camera that is actually drawing, scope included: at 20× an animal or a
 * ridge 400 m away is as big on screen as one 20 m away without the scope. Pure, so it is unit-tested.
 */

/** Screen pixels per radian for a vertical field of view (degrees) and a viewport height (px). */
export const pixelsPerRadian = (fovYDeg: number, screenH: number): number => screenH / (2 * Math.tan((fovYDeg * Math.PI) / 360));

/** How many pixels a geometric error of `errorM` metres covers at `distM`. */
export function screenError(errorM: number, distM: number, fovYDeg: number, screenH: number): number {
  return (errorM / Math.max(distM, 1)) * pixelsPerRadian(fovYDeg, screenH);
}

/**
 * The coarsest level whose error stays within `maxPx` on screen. `errorsM` is ordered from the finest
 * level (index 0) to the coarsest; if even the finest is too coarse, the finest is used.
 */
export function chooseLod(errorsM: readonly number[], distM: number, fovYDeg: number, screenH: number, maxPx: number): number {
  for (let i = errorsM.length - 1; i > 0; i--) {
    if (screenError(errorsM[i] ?? 0, distM, fovYDeg, screenH) <= maxPx) return i;
  }
  return 0;
}

/** The vertical field of view through a scope of magnification `mag` on top of a base view. */
export function scopeFov(baseFovDeg: number, mag: number): number {
  const half = (baseFovDeg * Math.PI) / 360;
  return (Math.atan(Math.tan(half) / Math.max(1, mag)) * 360) / Math.PI;
}
