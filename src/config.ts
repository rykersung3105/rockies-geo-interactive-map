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
    macrostratTiles: string;
  };
  defaults: {
    terrainExaggeration: number;
    sunAzimuth: number;
    sunAltitude: number;
    geologyEnabled: boolean;
    geologyOpacity: number;
  };
  map: {
    initialViewport: ViewportConfig;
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
 * Falls back cleanly to `<origin>/dist-data/<filename>` when VITE_R2_BASE_URL is unset in local dev.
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
export const HILLSHADE_LAYER_ID = 'rockies-hillshade';
export const GEOLOGY_SOURCE_ID = 'macrostrat-geology';
export const GEOLOGY_LAYER_ID = 'macrostrat-geology-layer';

export const MACROSTRAT_TILE_URL = 'https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png';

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
    center: [-115.15, 50.64],
    zoom: 11.3,
    pitch: 60,
    bearing: -45,
  },
];

export function createRockiesMapStyle(options: {
  terrainPmtilesUrl: string;
  demBounds: [number, number, number, number];
  sunAzimuth: number;
  sunAltitude: number;
  geologyEnabled: boolean;
  geologyOpacity: number;
  terrainExaggeration: number;
}): StyleSpecification {
  const {
    terrainPmtilesUrl,
    demBounds,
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
        attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
      },
      [GEOLOGY_SOURCE_ID]: {
        type: 'raster',
        tiles: [MACROSTRAT_TILE_URL],
        tileSize: 256,
        maxzoom: 16,
        attribution: '&copy; <a href="https://macrostrat.org" target="_blank" rel="noreferrer">Macrostrat</a>',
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
      'esri-dark-labels': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#090d16',
        },
      },
      {
        id: 'basemap-dark',
        type: 'raster',
        source: 'esri-dark-base',
        paint: {
          'raster-opacity': 0.95,
          'raster-contrast': 0.1,
          'raster-brightness-max': 0.85,
        },
      },
      {
        id: 'rockies-hypsometric-tint',
        type: 'color-relief',
        source: DEM_SOURCE_ID,
        paint: {
          'color-relief-opacity': 0.55,
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            780,
            '#0b1523',
            1380,
            '#122336',
            1900,
            '#1d354c',
            2400,
            '#334e68',
            2850,
            '#5b7087',
            3250,
            '#9fb0c2',
            3550,
            '#e2e8f0',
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
          'raster-saturation': 0.12,
        },
      },
      {
        id: HILLSHADE_LAYER_ID,
        type: 'hillshade',
        source: DEM_SOURCE_ID,
        paint: {
          'hillshade-illumination-anchor': 'map',
          'hillshade-illumination-direction': sunAzimuth,
          'hillshade-illumination-altitude': sunAltitude,
          'hillshade-exaggeration': 0.72,
          'hillshade-shadow-color': '#03060d',
          'hillshade-highlight-color': '#f1f5f9',
          'hillshade-accent-color': '#38bdf8',
        },
      },
      {
        id: 'basemap-labels',
        type: 'raster',
        source: 'esri-dark-labels',
        paint: {
          'raster-opacity': 0.88,
        },
      },
    ],
    terrain: {
      source: DEM_SOURCE_ID,
      exaggeration: terrainExaggeration,
    },
    sky: {
      'sky-color': '#060a14',
      'horizon-color': '#1e293b',
      'fog-color': '#0b1120',
      'sky-horizon-blend': 0.45,
      'horizon-fog-blend': 0.58,
      'fog-ground-blend': 0.32,
    },
    light: {
      anchor: 'map',
      color: '#f8fafc',
      intensity: 0.45,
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
  projectBbox: [-116.65, 50.6, -114.85, 51.65],
  demBounds: [-116.71875, 50.513427, -114.609375, 51.835777],
  assets: {
    terrainPmtiles: buildPmtilesUrl('rockies_terrain.pmtiles'),
    macrostratTiles: MACROSTRAT_TILE_URL,
  },
  defaults: {
    terrainExaggeration: 1.35,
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
    hoverDebounceMs: 40,
  },
  cameraPresets: CAMERA_PRESETS,
};
