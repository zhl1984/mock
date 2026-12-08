export const MIN_ANNOTATION_ZOOM = 0.1;
export const MAX_ANNOTATION_ZOOM = 40;

/** Limit the zoom factor relative to the fitted or initial view. */
export function clampAnnotationZoom(zoom: number): number {
  return Math.min(MAX_ANNOTATION_ZOOM, Math.max(MIN_ANNOTATION_ZOOM, zoom));
}

/** Scale the current zoom by 10% per step, using reciprocal steps to zoom out. */
export function stepAnnotationZoom(zoom: number, steps: number): number {
  return clampAnnotationZoom(zoom * 1.1 ** steps);
}

/** Treat a wheel delta of 100 as one zoom step, allowing fractional steps. */
export function wheelAnnotationZoom(zoom: number, deltaY: number): number {
  return stepAnnotationZoom(zoom, -deltaY / 100);
}
