import type { Map as MapLibreMap } from 'maplibre-gl';
import type { MapboxOverlayProps } from '@deck.gl/mapbox';

export interface DeckGlModules {
  core: typeof import('@deck.gl/core');
  layers: typeof import('@deck.gl/layers');
  mapbox: typeof import('@deck.gl/mapbox');
}

export interface AttachedDeckOverlay {
  setProps: (props: MapboxOverlayProps) => void;
  dispose: () => void;
}

let deckPromise: Promise<DeckGlModules> | null = null;

/**
 * Lazily downloads deck.gl modules only when explicitly enabled.
 */
export function loadDeckGl(): Promise<DeckGlModules> {
  if (!deckPromise) {
    deckPromise = Promise.all([
      import('@deck.gl/core'),
      import('@deck.gl/layers'),
      import('@deck.gl/mapbox'),
    ]).then(([core, layers, mapbox]) => ({ core, layers, mapbox }));
  }
  return deckPromise;
}

/**
 * Attaches a deck.gl MapboxOverlay to a MapLibre map and returns a cleanup handle.
 */
export async function attachDeckOverlay(
  map: MapLibreMap,
  initialProps: MapboxOverlayProps = {},
): Promise<AttachedDeckOverlay> {
  const { mapbox } = await loadDeckGl();
  const overlay = new mapbox.MapboxOverlay({
    interleaved: true,
    layers: [],
    ...initialProps,
  });

  map.addControl(overlay);

  let disposed = false;
  return {
    setProps(props: MapboxOverlayProps) {
      if (!disposed) {
        overlay.setProps(props);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (map.hasControl(overlay)) {
        map.removeControl(overlay);
      }
      overlay.finalize();
    },
  };
}
