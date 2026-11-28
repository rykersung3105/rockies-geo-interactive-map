import type { StyleSpecification } from 'maplibre-gl';
import rockiesWaterGeoJson from './data/rockies_water.json';
import { ROCKIES_LANDMARKS_GEOJSON } from './data/rockiesLandmarks';

export interface CameraPreset {
  id: string;
  label: string;
  subtitle: string;
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface ViewportConfig {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

export interface AppConfig {
  projectTitle: string;
  projectSubtitle: string;
  r2BaseUrl: string;
  usingLocalFallback: boolean;
  projectSlug: string;
  projectBbox: [number, number, number, number];
  demBounds: [number, number, number, number];
  assets: {
    terrainPmtiles: string;
    aoPmtiles: string;
    macrostratTiles: string;
  };
  defaults: {
    terrainExaggeration: number;
    aoEnabled: boolean;
    aoOpacity: number;
    landmarksEnabled: boolean;
    sunAzimuth: number;
    sunAltitude: number;
    geologyEnabled: boolean;
    geologyOpacity: number;
  };
  map: {
    initialViewport: ViewportConfig;
    maxBounds: [[number, number], [number, number]];
    hoverDebounceMs: number;
  };
  cameraPresets: CameraPreset[];
}

export const DEFAULT_PUBLIC_R2_BASE_URL =
  'https://pub-7641df3ea7aa424c9b4597ec1f1e8500.r2.dev';

const rawR2Env = (import.meta.env.VITE_R2_BASE_URL ?? '').trim().replace(/\/+$/, '');
const isPrivateR2S3Endpoint = /\.r2\.cloudflarestorage\.com(\/|$)/i.test(rawR2Env);
if (isPrivateR2S3Endpoint && typeof console !== 'undefined') {
  console.warn(
    '[config] VITE_R2_BASE_URL points to the private R2 S3 API endpoint (*.r2.cloudflarestorage.com), which rejects unauthenticated browser requests with HTTP 400. Falling back to DEFAULT_PUBLIC_R2_BASE_URL.',
  );
}
const isPlaceholderR2 =
  !rawR2Env || rawR2Env === 'https://assets.example.com' || isPrivateR2S3Endpoint;
const r2BaseUrl = isPlaceholderR2 ? DEFAULT_PUBLIC_R2_BASE_URL : rawR2Env;

const projectSlug = (import.meta.env.VITE_PROJECT_SLUG || 'rockies-geo-interactive-map')
  .trim()
  .replace(/^\/+|\/+$/g, '');

function getOriginFallbackBase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/dist-data`;
  }
  return 'http://localhost:5173/dist-data';
}

/**
 * Resolves a processed asset filename hosted in Cloudflare R2 under:
 * `<VITE_R2_BASE_URL>/<VITE_PROJECT_SLUG>/<filename>`
 */
export function buildAssetUrl(filename: string): string {
  const cleanName = filename.replace(/^\/+/, '');
  if (r2BaseUrl) {
    return `${r2BaseUrl}/${projectSlug}/${cleanName}`;
  }
  return `${getOriginFallbackBase()}/${cleanName}`;
}

/**
 * Resolves a PMTiles asset URL using the registered `pmtiles://` protocol.
 */
export function buildPmtilesUrl(filename: string): string {
  return `pmtiles://${buildAssetUrl(filename)}`;
}

export const DEM_SOURCE_ID = 'rockies-dem';
export const HYPSOMETRIC_LAYER_ID = 'rockies-hypsometric-tint';
export const AO_SOURCE_ID = 'rockies-ao';
export const AO_LAYER_ID = 'rockies-ao-layer';
export const HILLSHADE_AMBIENT_LAYER_ID = 'rockies-hillshade-ambient';
export const HILLSHADE_LAYER_ID = 'rockies-hillshade';
export const GEOLOGY_SOURCE_ID = 'macrostrat-geology';
export const GEOLOGY_LAYER_ID = 'macrostrat-geology-layer';
export const WATER_SOURCE_ID = 'rockies-water';
export const WATER_LAKE_FILL_LAYER_ID = 'rockies-water-lake-fill';
export const WATER_LAKE_OUTLINE_LAYER_ID = 'rockies-water-lake-outline';
export const WATER_RIVER_LAYER_ID = 'rockies-water-river';
export const LANDMARKS_SOURCE_ID = 'rockies-landmarks';
export const LANDMARK_TOWNS_DOT_LAYER_ID = 'rockies-towns-dot';
export const LANDMARK_TOWNS_LABEL_LAYER_ID = 'rockies-towns-label';
export const LANDMARK_PEAKS_LAYER_ID = 'rockies-peaks-symbol';
export const LANDMARK_WATER_LABEL_LAYER_ID = 'rockies-water-label';
export const EXTENT_MASK_SOURCE_ID = 'study-extent-mask';
export const EXTENT_MASK_LAYER_ID = 'outside-extent-mask';
export const EXTENT_BORDER_LAYER_ID = 'study-area-border';

export const MACROSTRAT_TILE_URL = 'https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export const PROJECT_BBOX: [number, number, number, number] = [-116.65, 50.6, -114.85, 51.65];

export function isWithinProjectBbox(lngLat: [number, number]): boolean {
  const [lng, lat] = lngLat;
  const [west, south, east, north] = PROJECT_BBOX;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

/**
 * Builds a world-covering inverted mask polygon with a cutout for `bbox`,
 * plus a crisp boundary LineString framing the study area.
 */
export function createExtentMaskGeoJson(
  bbox: [number, number, number, number],
): GeoJSON.FeatureCollection {
  const [west, south, east, north] = bbox;
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { role: 'mask' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-180, -85],
              [180, -85],
              [180, 85],
              [-180, 85],
              [-180, -85],
            ],
            [
              [west, south],
              [west, north],
              [east, north],
              [east, south],
              [west, south],
            ],
          ],
        },
      },
      {
        type: 'Feature',
        properties: { role: 'border' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [west, south],
            [east, south],
            [east, north],
            [west, north],
            [west, south],
          ],
        },
      },
    ],
  };
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'banff-rundle',
    label: 'Banff & Mt. Rundle',
    subtitle: '2,948 m · Bow Valley Thrust',
    center: [-115.57, 51.18],
    zoom: 11,
    pitch: 60,
    bearing: -30,
  },
  {
    id: 'lake-louise',
    label: 'Lake Louise & Temple',
    subtitle: '3,544 m · Cambrian Quartzite',
    center: [-116.21, 51.41],
    zoom: 11.6,
    pitch: 63,
    bearing: -145,
  },
  {
    id: 'three-sisters',
    label: 'Canmore & Three Sisters',
    subtitle: '2,936 m · Palliser Limestone',
    center: [-115.36, 51.05],
    zoom: 11.5,
    pitch: 62,
    bearing: -125,
  },
  {
    id: 'kananaskis-lakes',
    label: 'Kananaskis Lakes',
    subtitle: '3,190 m · Opal & Elk Ranges',
    center: [-115.15, 50.68],
    zoom: 11.3,
    pitch: 60,
    bearing: -45,
  },
];

export function createRockiesMapStyle(options: {
  terrainPmtilesUrl: string;
  aoPmtilesUrl: string;
  projectBbox: [number, number, number, number];
  demBounds: [number, number, number, number];
  aoEnabled: boolean;
  aoOpacity: number;
  landmarksEnabled: boolean;
  sunAzimuth: number;
  sunAltitude: number;
  geologyEnabled: boolean;
  geologyOpacity: number;
  terrainExaggeration: number;
}): StyleSpecification {
  const {
    terrainPmtilesUrl,
    aoPmtilesUrl,
    projectBbox,
    demBounds,
    aoEnabled,
    aoOpacity,
    landmarksEnabled,
    sunAzimuth,
    sunAltitude,
    geologyEnabled,
    geologyOpacity,
    terrainExaggeration,
  } = options;

  const landmarkVis = landmarksEnabled ? 'visible' : 'none';

  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {
      'esri-dark-base': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
        bounds: projectBbox,
        attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
      },
      [GEOLOGY_SOURCE_ID]: {
        type: 'raster',
        tiles: [MACROSTRAT_TILE_URL],
        tileSize: 256,
        maxzoom: 16,
        bounds: projectBbox,
        attribution:
          '&copy; <a href="https://macrostrat.org" target="_blank" rel="noreferrer">Macrostrat</a>',
      },
      [DEM_SOURCE_ID]: {
        type: 'raster-dem',
        url: terrainPmtilesUrl,
        encoding: 'terrarium',
        tileSize: 256,
        minzoom: 7,
        maxzoom: 12,
        bounds: demBounds,
        attribution: 'NRCan CanElevation (MRDEM-30)',
      },
      [AO_SOURCE_ID]: {
        type: 'raster',
        url: aoPmtilesUrl,
        tileSize: 256,
        minzoom: 7,
        maxzoom: 12,
        bounds: demBounds,
      },
      [WATER_SOURCE_ID]: {
        type: 'geojson',
        data: rockiesWaterGeoJson as unknown as GeoJSON.FeatureCollection,
      },
      [LANDMARKS_SOURCE_ID]: {
        type: 'geojson',
        data: ROCKIES_LANDMARKS_GEOJSON,
      },
      [EXTENT_MASK_SOURCE_ID]: {
        type: 'geojson',
        data: createExtentMaskGeoJson(projectBbox),
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#070b13',
        },
      },
      {
        id: 'basemap-dark',
        type: 'raster',
        source: 'esri-dark-base',
        paint: {
          'raster-opacity': 0.9,
          'raster-contrast': 0.08,
          'raster-brightness-max': 0.72,
        },
      },
      {
        // Imhof-inspired dark studio alpine hypsometric palette (fades out when Geology is ON)
        id: HYPSOMETRIC_LAYER_ID,
        type: 'color-relief',
        source: DEM_SOURCE_ID,
        paint: {
          'color-relief-opacity': geologyEnabled ? 0 : 0.7,
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            780,
            '#0b191d',
            1350,
            '#13272c',
            1780,
            '#1d353e',
            2150,
            '#334a59',
            2500,
            '#5b6a78',
            2850,
            '#8d9ba8',
            3180,
            '#cbd5e1',
            3550,
            '#f8fafc',
          ],
        },
      },
      {
        // Vivid draped Macrostrat geology layer (molded to 3D mountains, boosted contrast/saturation)
        id: GEOLOGY_LAYER_ID,
        type: 'raster',
        source: GEOLOGY_SOURCE_ID,
        layout: {
          visibility: geologyEnabled ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': geologyOpacity,
          'raster-saturation': 0.35,
          'raster-contrast': 0.14,
        },
      },
      {
        // Tier 2 pre-baked Sky-View Factor / Ambient Occlusion cavity veil
        id: AO_LAYER_ID,
        type: 'raster',
        source: AO_SOURCE_ID,
        layout: {
          visibility: aoEnabled ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': aoOpacity,
          'raster-resampling': 'linear',
        },
      },
      {
        // Soft isotropic micro-ridge sculpting pass
        id: HILLSHADE_AMBIENT_LAYER_ID,
        type: 'hillshade',
        source: DEM_SOURCE_ID,
        paint: {
          'hillshade-method': 'igor',
          'hillshade-exaggeration': geologyEnabled ? 0.24 : 0.36,
          'hillshade-shadow-color': '#040916',
          'hillshade-highlight-color': geologyEnabled ? 'rgba(226, 232, 240, 0.16)' : '#e2e8f0',
        },
      },
      {
        // Directional studio lighting: subtle shadow-sculpted mode when Geology is ON to prevent bleaching
        id: HILLSHADE_LAYER_ID,
        type: 'hillshade',
        source: DEM_SOURCE_ID,
        paint: {
          'hillshade-method': 'standard',
          'hillshade-illumination-anchor': 'map',
          'hillshade-illumination-direction': sunAzimuth,
          'hillshade-illumination-altitude': sunAltitude,
          'hillshade-exaggeration': geologyEnabled ? 0.52 : 0.68,
          'hillshade-shadow-color': geologyEnabled ? '#050a18' : '#060e20',
          'hillshade-highlight-color': geologyEnabled ? 'rgba(255, 248, 235, 0.22)' : '#fff1d6',
          'hillshade-accent-color': '#38bdf8',
        },
      },
      {
        // Glacial-teal highlighted rivers (Bow, Spray, Kananaskis, Cascade, Ghost, Elbow)
        id: WATER_RIVER_LAYER_ID,
        type: 'line',
        source: WATER_SOURCE_ID,
        filter: ['==', ['get', 'kind'], 'river'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#38bdf8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.1, 13, 2.8],
          'line-opacity': 0.72,
        },
      },
      {
        // Vivid glacial turquoise-sapphire lakes (Minnewanka, Louise, Moraine, Spray, Kananaskis)
        id: WATER_LAKE_FILL_LAYER_ID,
        type: 'fill',
        source: WATER_SOURCE_ID,
        filter: ['==', ['get', 'kind'], 'lake'],
        paint: {
          'fill-color': '#0284c7',
          'fill-opacity': 0.82,
        },
      },
      {
        id: WATER_LAKE_OUTLINE_LAYER_ID,
        type: 'line',
        source: WATER_SOURCE_ID,
        filter: ['==', ['get', 'kind'], 'lake'],
        paint: {
          'line-color': '#7dd3fc',
          'line-width': 1.25,
          'line-opacity': 0.85,
        },
      },
      {
        // Strict dark exterior mask hiding all features outside Banff & Kananaskis bbox
        id: EXTENT_MASK_LAYER_ID,
        type: 'fill',
        source: EXTENT_MASK_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'mask'],
        paint: {
          'fill-color': '#070b13',
          'fill-opacity': 1,
        },
      },
      {
        id: EXTENT_BORDER_LAYER_ID,
        type: 'line',
        source: EXTENT_MASK_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'border'],
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.5,
          'line-opacity': 0.45,
        },
      },
      {
        // Prominent water body labels
        id: LANDMARK_WATER_LABEL_LAYER_ID,
        type: 'symbol',
        source: LANDMARKS_SOURCE_ID,
        filter: ['==', ['get', 'category'], 'water'],
        layout: {
          visibility: landmarkVis,
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10.5, 12.5, 13],
          'text-letter-spacing': 0.04,
          'symbol-sort-key': ['get', 'priority'],
        },
        paint: {
          'text-color': '#bae6fd',
          'text-halo-color': '#04101d',
          'text-halo-width': 2.1,
        },
      },
      {
        // Prominent town markers (Banff, Canmore, Lake Louise, Kananaskis)
        id: LANDMARK_TOWNS_DOT_LAYER_ID,
        type: 'circle',
        source: LANDMARKS_SOURCE_ID,
        filter: ['==', ['get', 'category'], 'town'],
        layout: {
          visibility: landmarkVis,
        },
        paint: {
          'circle-radius': 5.5,
          'circle-color': '#f8fafc',
          'circle-stroke-color': '#0ea5e9',
          'circle-stroke-width': 2.5,
        },
      },
      {
        id: LANDMARK_TOWNS_LABEL_LAYER_ID,
        type: 'symbol',
        source: LANDMARKS_SOURCE_ID,
        filter: ['==', ['get', 'category'], 'town'],
        layout: {
          visibility: landmarkVis,
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 12, 12.5, 15],
          'text-letter-spacing': 0.12,
          'text-offset': [0, -1.25],
          'text-anchor': 'bottom',
          'symbol-sort-key': 0,
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#050912',
          'text-halo-width': 2.5,
        },
      },
    ],
    terrain: {
      source: DEM_SOURCE_ID,
      exaggeration: terrainExaggeration,
    },
    sky: {
      'sky-color': '#050912',
      'horizon-color': '#1a2942',
      'fog-color': '#08101e',
      'sky-horizon-blend': 0.5,
      'horizon-fog-blend': 0.65,
      'fog-ground-blend': 0.38,
    },
    light: {
      anchor: 'map',
      color: '#fff4e0',
      intensity: 0.48,
      position: [1.5, sunAzimuth, Math.max(5, 90 - sunAltitude)],
    },
  };
}

export const config: AppConfig = {
  projectTitle: 'Canadian Rockies 3D',
  projectSubtitle: 'Banff & Kananaskis Geo-Elevation Dashboard',
  r2BaseUrl,
  usingLocalFallback: !r2BaseUrl,
  projectSlug,
  projectBbox: PROJECT_BBOX,
  demBounds: [-116.71875, 50.513427, -114.609375, 51.835777],
  assets: {
    terrainPmtiles: buildPmtilesUrl('rockies_terrain.pmtiles'),
    aoPmtiles: buildPmtilesUrl('rockies_ao.pmtiles'),
    macrostratTiles: MACROSTRAT_TILE_URL,
  },
  defaults: {
    terrainExaggeration: 1.35,
    aoEnabled: true,
    aoOpacity: 0.72,
    landmarksEnabled: true,
    sunAzimuth: 315,
    sunAltitude: 38,
    geologyEnabled: false,
    geologyOpacity: 0.82,
  },
  map: {
    initialViewport: {
      center: [-115.57, 51.18],
      zoom: 11,
      pitch: 60,
      bearing: -30,
    },
    maxBounds: [
      [PROJECT_BBOX[0] - 0.04, PROJECT_BBOX[1] - 0.04],
      [PROJECT_BBOX[2] + 0.04, PROJECT_BBOX[3] + 0.04],
    ],
    hoverDebounceMs: 40,
  },
  cameraPresets: CAMERA_PRESETS,
};
