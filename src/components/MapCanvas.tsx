import { useEffect, useRef } from 'react';
import maplibregl, {
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  type MapOptions,
} from 'maplibre-gl';
import { config } from '../config';
import { attachDeckOverlay, type AttachedDeckOverlay } from '../lib/deck';
import { debounce } from '../utils/debounce';

export interface HoverPayload {
  lngLat: [number, number];
  feature: MapGeoJSONFeature | null;
}

export interface MapCanvasProps {
  enableDeckGl: boolean;
  onMapReady?: (map: MapLibreMap) => void;
  onHover?: (payload: HoverPayload | null) => void;
  onDeckStatusChange?: (status: 'idle' | 'loading' | 'ready' | 'error', error?: string) => void;
}

function buildMapOptions(container: HTMLElement): MapOptions {
  const { initialViewport, style } = config.map;
  const options: MapOptions = {
    container,
    style,
  };

  if (initialViewport.center) options.center = initialViewport.center;
  if (initialViewport.zoom !== undefined) options.zoom = initialViewport.zoom;
  if (initialViewport.bounds) options.bounds = initialViewport.bounds;
  if (initialViewport.bearing !== undefined) options.bearing = initialViewport.bearing;
  if (initialViewport.pitch !== undefined) options.pitch = initialViewport.pitch;

  return options;
}

function releaseWebGLContext(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const gl =
    canvas.getContext('webgl2') ??
    canvas.getContext('webgl') ??
    canvas.getContext('experimental-webgl');

  if (gl && 'getExtension' in gl) {
    (gl as WebGLRenderingContext | WebGL2RenderingContext)
      .getExtension('WEBGL_lose_context')
      ?.loseContext();
  }
}

export function MapCanvas({
  enableDeckGl,
  onMapReady,
  onHover,
  onDeckStatusChange,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const deckOverlayRef = useRef<AttachedDeckOverlay | null>(null);

  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;

  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const onDeckStatusChangeRef = useRef(onDeckStatusChange);
  onDeckStatusChangeRef.current = onDeckStatusChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map(buildMapOptions(container));
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120 }), 'bottom-right');

    const handleLoad = () => {
      onMapReadyRef.current?.(map);
    };

    const debouncedHover = debounce((event: MapMouseEvent) => {
      if (!mapRef.current) return;
      const activeLayers = config.map.interactiveLayerIds.filter((id) => Boolean(map.getLayer(id)));
      const features =
        activeLayers.length > 0
          ? map.queryRenderedFeatures(event.point, { layers: activeLayers })
          : [];

      map.getCanvas().style.cursor = features.length > 0 ? 'pointer' : '';
      onHoverRef.current?.({
        lngLat: [event.lngLat.lng, event.lngLat.lat],
        feature: features[0] ?? null,
      });
    }, config.map.hoverDebounceMs);

    const handleMouseMove = (event: MapMouseEvent) => {
      debouncedHover(event);
    };

    const handleMouseLeave = () => {
      debouncedHover.cancel();
      map.getCanvas().style.cursor = '';
      onHoverRef.current?.(null);
    };

    map.on('load', handleLoad);
    map.on('mousemove', handleMouseMove);
    map.on('mouseout', handleMouseLeave);

    return () => {
      debouncedHover.cancel();
      map.off('load', handleLoad);
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', handleMouseLeave);

      if (deckOverlayRef.current) {
        deckOverlayRef.current.dispose();
        deckOverlayRef.current = null;
      }

      const canvas = map.getCanvas();
      map.remove();
      releaseWebGLContext(canvas);
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!enableDeckGl) {
      if (deckOverlayRef.current) {
        deckOverlayRef.current.dispose();
        deckOverlayRef.current = null;
      }
      onDeckStatusChangeRef.current?.('idle');
      return;
    }

    let cancelled = false;
    onDeckStatusChangeRef.current?.('loading');

    attachDeckOverlay(map)
      .then((attached) => {
        if (cancelled) {
          attached.dispose();
          return;
        }
        deckOverlayRef.current = attached;
        onDeckStatusChangeRef.current?.('ready');
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Failed to load deck.gl';
          onDeckStatusChangeRef.current?.('error', message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enableDeckGl]);

  return <div ref={containerRef} className="map-canvas" role="region" aria-label="Interactive map" />;
}
