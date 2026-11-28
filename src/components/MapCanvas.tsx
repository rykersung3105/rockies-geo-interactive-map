import { useEffect, useRef } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type MapMouseEvent,
} from 'maplibre-gl';
import {
  AO_LAYER_ID,
  config,
  createRockiesMapStyle,
  DEM_SOURCE_ID,
  GEOLOGY_LAYER_ID,
  HILLSHADE_LAYER_ID,
  isWithinProjectBbox,
} from '../config';
import { getTrueTerrainElevation } from '../lib/elevationProfile';
import { debounce } from '../utils/debounce';

export interface HoverPayload {
  lngLat: [number, number];
  elevationM: number | null;
}

export interface MapCanvasProps {
  terrainExaggeration: number;
  aoEnabled: boolean;
  aoOpacity: number;
  sunAzimuth: number;
  sunAltitude: number;
  geologyEnabled: boolean;
  geologyOpacity: number;
  drawProfileMode: boolean;
  inspectLngLat: [number, number] | null;
  profilePoints: Array<[number, number]>;
  profileHoverLngLat: [number, number] | null;
  onMapReady?: (map: MapLibreMap) => void;
  onHover?: (payload: HoverPayload | null) => void;
  onMapClick?: (lngLat: [number, number], elevationM: number | null) => void;
}

const INSPECT_SOURCE_ID = 'inspect-point-source';
const PROFILE_LINE_SOURCE_ID = 'profile-line-source';
const PROFILE_POINTS_SOURCE_ID = 'profile-points-source';
const PROFILE_HOVER_SOURCE_ID = 'profile-hover-source';

function emptyFeatureCollection(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [],
  };
}

function addOverlayLayers(map: MapLibreMap): void {
  if (!map.getSource(PROFILE_LINE_SOURCE_ID)) {
    map.addSource(PROFILE_LINE_SOURCE_ID, {
      type: 'geojson',
      data: emptyFeatureCollection(),
    });
  }

  if (!map.getSource(PROFILE_POINTS_SOURCE_ID)) {
    map.addSource(PROFILE_POINTS_SOURCE_ID, {
      type: 'geojson',
      data: emptyFeatureCollection(),
    });
  }

  if (!map.getSource(PROFILE_HOVER_SOURCE_ID)) {
    map.addSource(PROFILE_HOVER_SOURCE_ID, {
      type: 'geojson',
      data: emptyFeatureCollection(),
    });
  }

  if (!map.getSource(INSPECT_SOURCE_ID)) {
    map.addSource(INSPECT_SOURCE_ID, {
      type: 'geojson',
      data: emptyFeatureCollection(),
    });
  }

  if (!map.getLayer('profile-line-glow')) {
    map.addLayer({
      id: 'profile-line-glow',
      type: 'line',
      source: PROFILE_LINE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#38bdf8',
        'line-width': 8,
        'line-opacity': 0.28,
        'line-blur': 3,
      },
    });
  }

  if (!map.getLayer('profile-line-core')) {
    map.addLayer({
      id: 'profile-line-core',
      type: 'line',
      source: PROFILE_LINE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#38bdf8',
        'line-width': 3,
        'line-dasharray': [2, 1.2],
      },
    });
  }

  if (!map.getLayer('profile-endpoints-circle')) {
    map.addLayer({
      id: 'profile-endpoints-circle',
      type: 'circle',
      source: PROFILE_POINTS_SOURCE_ID,
      paint: {
        'circle-radius': 7,
        'circle-color': ['match', ['get', 'role'], 'A', '#22d3ee', '#f59e0b'],
        'circle-stroke-color': '#090d16',
        'circle-stroke-width': 2.5,
      },
    });
  }

  if (!map.getLayer('profile-hover-circle')) {
    map.addLayer({
      id: 'profile-hover-circle',
      type: 'circle',
      source: PROFILE_HOVER_SOURCE_ID,
      paint: {
        'circle-radius': 6.5,
        'circle-color': '#f8fafc',
        'circle-stroke-color': '#0284c7',
        'circle-stroke-width': 3,
      },
    });
  }

  if (!map.getLayer('inspect-point-pulse')) {
    map.addLayer({
      id: 'inspect-point-pulse',
      type: 'circle',
      source: INSPECT_SOURCE_ID,
      paint: {
        'circle-radius': 13,
        'circle-color': '#38bdf8',
        'circle-opacity': 0.22,
      },
    });
  }

  if (!map.getLayer('inspect-point-core')) {
    map.addLayer({
      id: 'inspect-point-core',
      type: 'circle',
      source: INSPECT_SOURCE_ID,
      paint: {
        'circle-radius': 5.5,
        'circle-color': '#38bdf8',
        'circle-stroke-color': '#f8fafc',
        'circle-stroke-width': 2.2,
      },
    });
  }
}

export function MapCanvas({
  terrainExaggeration,
  aoEnabled,
  aoOpacity,
  sunAzimuth,
  sunAltitude,
  geologyEnabled,
  geologyOpacity,
  drawProfileMode,
  inspectLngLat,
  profilePoints,
  profileHoverLngLat,
  onMapReady,
  onHover,
  onMapClick,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleLoadedRef = useRef(false);

  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;

  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const drawModeRef = useRef(drawProfileMode);
  drawModeRef.current = drawProfileMode;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialStyle =
      import.meta.env.VITE_BASEMAP_STYLE_URL ||
      createRockiesMapStyle({
        terrainPmtilesUrl: config.assets.terrainPmtiles,
        aoPmtilesUrl: config.assets.aoPmtiles,
        projectBbox: config.projectBbox,
        demBounds: config.demBounds,
        aoEnabled,
        aoOpacity,
        sunAzimuth,
        sunAltitude,
        geologyEnabled,
        geologyOpacity,
        terrainExaggeration,
      });

    const { initialViewport, maxBounds } = config.map;
    const map = new maplibregl.Map({
      container,
      style: initialStyle,
      center: initialViewport.center,
      zoom: initialViewport.zoom,
      pitch: initialViewport.pitch,
      bearing: initialViewport.bearing,
      maxBounds,
      maxPitch: 80,
      minZoom: 9.0,
      maxZoom: 15.5,
    });

    mapRef.current = map;

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }),
      'top-right',
    );
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-right');

    const handleLoad = () => {
      styleLoadedRef.current = true;
      addOverlayLayers(map);
      map.getCanvas().style.cursor = drawModeRef.current ? 'crosshair' : 'grab';
      onMapReadyRef.current?.(map);
    };

    const debouncedHover = debounce((event: MapMouseEvent) => {
      if (!mapRef.current) return;
      const lngLat: [number, number] = [event.lngLat.lng, event.lngLat.lat];
      if (!isWithinProjectBbox(lngLat)) {
        onHoverRef.current?.(null);
        return;
      }
      const elev = getTrueTerrainElevation(mapRef.current, event.lngLat);
      onHoverRef.current?.({
        lngLat,
        elevationM: elev,
      });
    }, config.map.hoverDebounceMs);

    const handleMouseMove = (event: MapMouseEvent) => {
      debouncedHover(event);
    };

    const handleMouseLeave = () => {
      debouncedHover.cancel();
      onHoverRef.current?.(null);
    };

    const handleClick = (event: MapMouseEvent) => {
      const lngLat: [number, number] = [event.lngLat.lng, event.lngLat.lat];
      if (!isWithinProjectBbox(lngLat)) return;
      const elev = getTrueTerrainElevation(map, lngLat);
      onMapClickRef.current?.(lngLat, elev);
    };

    map.on('load', handleLoad);
    map.on('mousemove', handleMouseMove);
    map.on('mouseout', handleMouseLeave);
    map.on('click', handleClick);

    return () => {
      styleLoadedRef.current = false;
      debouncedHover.cancel();
      map.off('load', handleLoad);
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', handleMouseLeave);
      map.off('click', handleClick);
      map.remove();
      mapRef.current = null;
    };
    // Initial map mount only; live state updates handled by dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cursor feedback for Draw Profile mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = drawProfileMode ? 'crosshair' : '';
  }, [drawProfileMode]);

  // Real-time 3D Terrain Exaggeration updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    if (map.getSource(DEM_SOURCE_ID)) {
      map.setTerrain({ source: DEM_SOURCE_ID, exaggeration: terrainExaggeration });
    }
  }, [terrainExaggeration]);

  // Real-time Studio Ambient Occlusion (SVF) toggle & intensity
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    if (map.getLayer(AO_LAYER_ID)) {
      map.setLayoutProperty(AO_LAYER_ID, 'visibility', aoEnabled ? 'visible' : 'none');
      map.setPaintProperty(AO_LAYER_ID, 'raster-opacity', aoOpacity);
    }
  }, [aoEnabled, aoOpacity]);

  // Real-time Sun Azimuth & Altitude Hillshade + Light updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    if (map.getLayer(HILLSHADE_LAYER_ID)) {
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-illumination-direction', sunAzimuth);
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-illumination-altitude', sunAltitude);
    }
    map.setLight({
      anchor: 'map',
      color: '#f8fafc',
      intensity: 0.45,
      position: [1.5, sunAzimuth, Math.max(5, 90 - sunAltitude)],
    });
  }, [sunAzimuth, sunAltitude]);

  // Real-time Macrostrat Geology Overlay visibility & opacity
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    if (map.getLayer(GEOLOGY_LAYER_ID)) {
      map.setLayoutProperty(
        GEOLOGY_LAYER_ID,
        'visibility',
        geologyEnabled ? 'visible' : 'none',
      );
      map.setPaintProperty(GEOLOGY_LAYER_ID, 'raster-opacity', geologyOpacity);
    }
  }, [geologyEnabled, geologyOpacity]);

  // Sync Click-to-Inspect marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const src = map.getSource<GeoJSONSource>(INSPECT_SOURCE_ID);
    if (!src) return;

    if (!inspectLngLat) {
      src.setData(emptyFeatureCollection());
      return;
    }

    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Point',
            coordinates: inspectLngLat,
          },
        },
      ],
    });
  }, [inspectLngLat]);

  // Sync Elevation Profile line & endpoints
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const lineSrc = map.getSource<GeoJSONSource>(PROFILE_LINE_SOURCE_ID);
    const ptsSrc = map.getSource<GeoJSONSource>(PROFILE_POINTS_SOURCE_ID);
    if (!lineSrc || !ptsSrc) return;

    ptsSrc.setData({
      type: 'FeatureCollection',
      features: profilePoints.map((coord, idx) => ({
        type: 'Feature',
        properties: { role: idx === 0 ? 'A' : 'B' },
        geometry: {
          type: 'Point',
          coordinates: coord,
        },
      })),
    });

    if (profilePoints.length >= 2) {
      lineSrc.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: profilePoints.slice(0, 2),
            },
          },
        ],
      });
    } else {
      lineSrc.setData(emptyFeatureCollection());
    }
  }, [profilePoints]);

  // Sync Elevation Profile hover cursor along 3D ridge
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    const hoverSrc = map.getSource<GeoJSONSource>(PROFILE_HOVER_SOURCE_ID);
    if (!hoverSrc) return;

    if (!profileHoverLngLat) {
      hoverSrc.setData(emptyFeatureCollection());
      return;
    }

    hoverSrc.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Point',
            coordinates: profileHoverLngLat,
          },
        },
      ],
    });
  }, [profileHoverLngLat]);

  return (
    <div
      ref={containerRef}
      className="map-canvas"
      role="region"
      aria-label="Interactive 3D Canadian Rockies terrain map"
    />
  );
}
