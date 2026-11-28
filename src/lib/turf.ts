export type TurfModule = typeof import('@turf/turf');

let turfPromise: Promise<TurfModule> | null = null;

/**
 * Lazily downloads @turf/turf only when spatial geometry operations are enabled.
 */
export function loadTurf(): Promise<TurfModule> {
  if (!turfPromise) {
    turfPromise = import('@turf/turf');
  }
  return turfPromise;
}
