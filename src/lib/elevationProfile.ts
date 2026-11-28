import type { Map as MapLibreMap } from 'maplibre-gl';
import { loadTurf } from './turf';

export interface ProfileSamplePoint {
  index: number;
  lngLat: [number, number];
  distanceKm: number;
  elevationM: number;
  gradePct: number;
}

export interface ElevationProfileResult {
  start: [number, number];
  end: [number, number];
  samples: ProfileSamplePoint[];
  totalDistanceKm: number;
  minElevationM: number;
  maxElevationM: number;
  peakSampleIndex: number;
  maxGradePct: number;
  totalGainM: number;
  totalLossM: number;
  hadUnloadedSamples: boolean;
}

/**
 * Queries true orthometric elevation in meters above sea level from MapLibre 3D terrain,
 * dividing out the active visual terrain exaggeration factor.
 */
export function getTrueTerrainElevation(
  map: MapLibreMap,
  lngLat: [number, number] | { lng: number; lat: number },
): number | null {
  const raw = map.queryTerrainElevation(lngLat);
  if (raw === null || !Number.isFinite(raw)) return null;
  const exag = map.getTerrain()?.exaggeration ?? 1;
  return exag > 0 ? raw / exag : raw;
}

function interpolateMissingElevations(values: Array<number | null>): number[] {
  const result = values.slice();
  const validIndices: number[] = [];
  for (let i = 0; i < result.length; i += 1) {
    if (result[i] !== null && Number.isFinite(result[i])) {
      validIndices.push(i);
    }
  }

  if (validIndices.length === 0) {
    return result.map(() => 0);
  }

  const firstValidIdx = validIndices[0];
  const firstVal = result[firstValidIdx] as number;
  for (let i = 0; i < firstValidIdx; i += 1) {
    result[i] = firstVal;
  }

  const lastValidIdx = validIndices[validIndices.length - 1];
  const lastVal = result[lastValidIdx] as number;
  for (let i = lastValidIdx + 1; i < result.length; i += 1) {
    result[i] = lastVal;
  }

  for (let k = 0; k < validIndices.length - 1; k += 1) {
    const startIdx = validIndices[k];
    const endIdx = validIndices[k + 1];
    if (endIdx - startIdx > 1) {
      const startElev = result[startIdx] as number;
      const endElev = result[endIdx] as number;
      for (let i = startIdx + 1; i < endIdx; i += 1) {
        const t = (i - startIdx) / (endIdx - startIdx);
        result[i] = startElev + t * (endElev - startElev);
      }
    }
  }

  return result as number[];
}

/**
 * Samples 50 intermediate intervals (51 vertices) along a two-point transect using
 * @turf/turf (`lineString`, `length`, `along`) + `map.queryTerrainElevation()`.
 */
export async function computeElevationProfile(
  map: MapLibreMap,
  start: [number, number],
  end: [number, number],
  steps = 50,
): Promise<ElevationProfileResult> {
  const turf = await loadTurf();
  const line = turf.lineString([start, end]);
  const totalDistanceKm = turf.length(line, { units: 'kilometers' });

  const coords: Array<[number, number]> = [];
  const distancesKm: number[] = [];
  const rawElevations: Array<number | null> = [];

  for (let i = 0; i <= steps; i += 1) {
    const distKm = (totalDistanceKm * i) / steps;
    const pt = turf.along(line, distKm, { units: 'kilometers' });
    const [lng, lat] = pt.geometry.coordinates as [number, number];
    coords.push([lng, lat]);
    distancesKm.push(distKm);
    rawElevations.push(getTrueTerrainElevation(map, [lng, lat]));
  }

  const hadUnloadedSamples = rawElevations.some((v) => v === null);
  const elevations = interpolateMissingElevations(rawElevations);

  let minElevationM = Infinity;
  let maxElevationM = -Infinity;
  let peakSampleIndex = 0;
  let maxGradePct = 0;
  let totalGainM = 0;
  let totalLossM = 0;

  const samples: ProfileSamplePoint[] = elevations.map((elev, idx) => {
    if (elev < minElevationM) minElevationM = elev;
    if (elev > maxElevationM) {
      maxElevationM = elev;
      peakSampleIndex = idx;
    }

    let gradePct = 0;
    if (idx > 0) {
      const dElev = elev - elevations[idx - 1];
      if (dElev > 0) totalGainM += dElev;
      else totalLossM += Math.abs(dElev);

      const dHorizM = (distancesKm[idx] - distancesKm[idx - 1]) * 1000;
      if (dHorizM > 0.1) {
        gradePct = (dElev / dHorizM) * 100;
        if (Math.abs(gradePct) > maxGradePct) {
          maxGradePct = Math.abs(gradePct);
        }
      }
    }

    return {
      index: idx,
      lngLat: coords[idx],
      distanceKm: distancesKm[idx],
      elevationM: elev,
      gradePct,
    };
  });

  return {
    start,
    end,
    samples,
    totalDistanceKm,
    minElevationM: Number.isFinite(minElevationM) ? minElevationM : 0,
    maxElevationM: Number.isFinite(maxElevationM) ? maxElevationM : 0,
    peakSampleIndex,
    maxGradePct,
    totalGainM,
    totalLossM,
    hadUnloadedSamples,
  };
}
