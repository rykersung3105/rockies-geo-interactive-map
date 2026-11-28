import type { StyleSpecification } from 'maplibre-gl';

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
 * Falls back cleanly to `<origin>/dist-data/<filename>` when VITE_R2_BASE_URL is unset.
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

/**
 * In local dev preview, stream newly baked local AO tiles before R2 sync;
 * in production builds, stream directly from Cloudflare R2.
 */
function resolveAoPmtilesUrl(): string {
  if (import.meta.env.DEV) {
    return `pmtiles://${getOriginFallbackBase()}/rockies_ao.pmtiles`;
  }
  return buildPmtilesUrl('rockies_ao.pmtiles');
}

export const DEM_SOURCE_ID = 'rockies-dem';
export const AO_SOURCE_ID = 'rockies-ao';
export const AO_LAYER_ID = 'rockies-ao-layer';
export const HILLSHADE_AMBIENT_LAYER_ID = 'rockies-hillshade-ambient';
export const HILLSHADE_LAYER_ID = 'rockies-hillshade';
export const GEOLOGY_SOURCE_ID = 'macrostrat-geology';
export const GEOLOGY_LAYER_ID = 'macrostrat-geology-layer';
export const EXTENT_MASK_SOURCE_ID = 'study-extent-mask';
export const EXTENT_MASK_LAYER_ID = 'outside-extent-mask';
export const EXTENT_BORDER_LAYER_ID = 'study-area-border';

export const MACROSTRAT_TILE_URL = 'https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png';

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
            // Outer world ring (counter-clockwise)
            [
              [-180, -85],
              [180, -85],
              [180, 85],
              [-180, 85],
              [-180, -85],
            ],
            // Inner study-area cutout hole (clockwise)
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
    sunAzimuth,
    sunAltitude,
    geologyEnabled,
    geologyOpacity,
    terrainExaggeration,
  } = options;

  return {
    version: 8,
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
      'esri-dark-labels': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
        bounds: projectBbox,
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
        // Imhof-inspired dark studio alpine hypsometric palette
        id: 'rockies-hypsometric-tint',
        type: 'color-relief',
        source: DEM_SOURCE_ID,
        paint: {
          'color-relief-opacity': 0.7,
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
        id: GEOLOGY_LAYER_ID,
        type: 'raster',
        source: GEOLOGY_SOURCE_ID,
        layout: {
          visibility: geologyEnabled ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': geologyOpacity,
          'raster-saturation': 0.14,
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
          'hillshade-exaggeration': 0.36,
          'hillshade-shadow-color': '#040916',
          'hillshade-highlight-color': '#e2e8f0',
        },
      },
      {
        // Warm-key / cool-fill directional studio sun illumination
        id: HILLSHADE_LAYER_ID,
        type: 'hillshade',
        source: DEM_SOURCE_ID,
        paint: {
          'hillshade-method': 'standard',
          'hillshade-illumination-anchor': 'map',
          'hillshade-illumination-direction': sunAzimuth,
          'hillshade-illumination-altitude': sunAltitude,
          'hillshade-exaggeration': 0.68,
          'hillshade-shadow-color': '#060e20',
          'hillshade-highlight-color': '#fff1d6',
          'hillshade-accent-color': '#38bdf8',
        },
      },
      {
        id: 'basemap-labels',
        type: 'raster',
        source: 'esri-dark-labels',
        paint: {
          'raster-opacity': 0.85,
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
    aoPmtiles: resolveAoPmtilesUrl(),
    macrostratTiles: MACROSTRAT_TILE_URL,
  },
  defaults: {
    terrainExaggeration: 1.35,
    aoEnabled: true,
    aoOpacity: 0.72,
    sunAzimuth: 315,
    sunAltitude: 38,
    geologyEnabled: false,
    geologyOpacity: 0.55,
  },
  map: {
    initialViewport: {
      center: [-115.57, 51.18],
      zoom: 11,
      pitch: 60,
      bearing: -30,
    },
    // Tight drag bounds around Banff & Kananaskis with slight 3D tilt margin
    maxBounds: [
      [PROJECT_BBOX[0] - 0.04, PROJECT_BBOX[1] - 0.04],
      [PROJECT_BBOX[2] + 0.04, PROJECT_BBOX[3] + 0.04],
    ],
    hoverDebounceMs: 40,
  },
  cameraPresets: CAMERA_PRESETS,
};
