import maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';

let registeredProtocol: Protocol | null = null;

/**
 * Registers the `pmtiles://` protocol with MapLibre once at application startup.
 */
export function registerPmtilesProtocol(): Protocol {
  if (!registeredProtocol) {
    registeredProtocol = new Protocol();
    maplibregl.addProtocol('pmtiles', registeredProtocol.tile);
  }
  return registeredProtocol;
}

/**
 * Unregisters the `pmtiles://` protocol if needed during teardown or testing.
 */
export function unregisterPmtilesProtocol(): void {
  if (registeredProtocol) {
    maplibregl.removeProtocol('pmtiles');
    registeredProtocol = null;
  }
}
