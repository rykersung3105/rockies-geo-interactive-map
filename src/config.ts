import type { LngLatBoundsLike, StyleSpecification } from 'maplibre-gl';

export interface ViewportConfig {
  center?: [number, number];
  zoom?: number;
  bounds?: LngLatBoundsLike;
  bearing?: number;
  pitch?: number;
}

export interface ProjectAssetsConfig {
  /** Example: buildPmtilesUrl('layers.pmtiles') */
  vectorPmtiles: string | null;
  /** Example: buildPmtilesUrl('dem-terrarium.pmtiles') */
  terrainPmtiles: string | null;
  /** Example: buildAssetUrl('raster.tif') */
  cog: string | null;
  /** Example: buildAssetUrl('features.parquet') */
  geoparquet: string | null;
}

export interface OptionalModulesConfig {
  deckGl: boolean;
  turf: boolean;
  duckDb: boolean;
}

export interface AppConfig {
  projectTitle: string;
  r2BaseUrl: string;
  projectSlug: string;
  assets: ProjectAssetsConfig;
  map: {
    style: string | StyleSpecification;
    initialViewport: ViewportConfig;
    /** Layer IDs to query on debounced pointer hover. Leave empty until layers are added. */
    interactiveLayerIds: string[];
    hoverDebounceMs: number;
  };
  modules: OptionalModulesConfig;
}

const r2BaseUrl = (import.meta.env.VITE_R2_BASE_URL ?? '').replace(/\/+$/, '');
const projectSlug = (import.meta.env.VITE_PROJECT_SLUG ?? 'your-project-slug').replace(/^\/+|\/+$/g, '');

/**
 * Resolves a processed asset filename hosted in Cloudflare R2 under:
 * `<VITE_R2_BASE_URL>/<VITE_PROJECT_SLUG>/<filename>`
 */
export function buildAssetUrl(filename: string): string {
  const cleanName = filename.replace(/^\/+/, '');
  if (!r2BaseUrl) return cleanName;
  return `${r2BaseUrl}/${projectSlug}/${cleanName}`;
}

/**
 * Resolves a PMTiles asset URL using the registered `pmtiles://` protocol.
 */
export function buildPmtilesUrl(filename: string): string {
  return `pmtiles://${buildAssetUrl(filename)}`;
}

/**
 * Neutral blank MapLibre style used when VITE_BASEMAP_STYLE_URL is not set.
 */
export const DEFAULT_NEUTRAL_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#f4f4f5',
      },
    },
  ],
};

export const config: AppConfig = {
  projectTitle: 'GIS Portfolio Map',
  r2BaseUrl,
  projectSlug,
  assets: {
    vectorPmtiles: null,
    terrainPmtiles: null,
    cog: null,
    geoparquet: null,
  },
  map: {
    style: import.meta.env.VITE_BASEMAP_STYLE_URL || DEFAULT_NEUTRAL_STYLE,
    // Populate center/zoom or bounds per project; left unset here to avoid hardcoding viewports.
    initialViewport: {},
    interactiveLayerIds: [],
    hoverDebounceMs: 60,
  },
  modules: {
    deckGl: false,
    turf: false,
    duckDb: false,
  },
};
