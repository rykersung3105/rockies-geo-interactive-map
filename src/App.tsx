import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { config, type CameraPreset } from './config';
import { ElevationProfile } from './components/ElevationProfile';
import { InspectCard, type InspectionState } from './components/InspectCard';
import { MapCanvas, type ClickedLandmark, type HoverPayload } from './components/MapCanvas';
import { Sidebar } from './components/Sidebar';
import { fetchMacrostratUnit, fetchOpenMeteoWeather } from './lib/apis';
import {
  computeElevationProfile,
  getTrueTerrainElevation,
  type ElevationProfileResult,
  type ProfileSamplePoint,
} from './lib/elevationProfile';
import { loadTurf } from './lib/turf';

const SAMPLE_TRANSECT_START: [number, number] = [-115.495, 51.142]; // Mount Rundle crest
const SAMPLE_TRANSECT_END: [number, number] = [-115.575, 51.145]; // Bow Falls / Sulphur Mountain

function detectEmbedMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('embed') === 'true';
}

function getFullAppUrl(): string {
  if (typeof window === 'undefined') return '/';
  const url = new URL(window.location.href);
  url.searchParams.delete('embed');
  return url.toString();
}

export function App() {
  const [isEmbedMode] = useState(detectEmbedMode);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !detectEmbedMode() && window.innerWidth >= 900;
  });
  const [is3DView, setIs3DView] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);

  const [terrainExaggeration, setTerrainExaggeration] = useState(
    config.defaults.terrainExaggeration,
  );
  const [aoEnabled, setAoEnabled] = useState(config.defaults.aoEnabled);
  const [aoOpacity, setAoOpacity] = useState(config.defaults.aoOpacity);
  const [landmarksEnabled, setLandmarksEnabled] = useState(config.defaults.landmarksEnabled);
  const [sunAzimuth, setSunAzimuth] = useState(config.defaults.sunAzimuth);
  const [sunAltitude, setSunAltitude] = useState(config.defaults.sunAltitude);
  const [geologyEnabled, setGeologyEnabled] = useState(config.defaults.geologyEnabled);
  const [geologyOpacity, setGeologyOpacity] = useState(config.defaults.geologyOpacity);

  const [activePresetId, setActivePresetId] = useState<string | null>(
    config.cameraPresets[0]?.id ?? null,
  );

  const [drawProfileMode, setDrawProfileMode] = useState(false);
  const [profilePoints, setProfilePoints] = useState<Array<[number, number]>>([]);
  const [profileResult, setProfileResult] = useState<ElevationProfileResult | null>(null);
  const [profileHoverLngLat, setProfileHoverLngLat] = useState<[number, number] | null>(null);

  const [inspection, setInspection] = useState<InspectionState | null>(null);

  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const inspectAbortRef = useRef<AbortController | null>(null);

  // Warm up @turf/turf when Draw Profile is enabled
  useEffect(() => {
    if (drawProfileMode) {
      void loadTurf();
    }
  }, [drawProfileMode]);

  useEffect(() => {
    return () => {
      inspectAbortRef.current?.abort();
    };
  }, []);

  const runInspection = useCallback(
    (
      lngLat: [number, number],
      initialElevationM: number | null,
      landmark?: ClickedLandmark | null,
    ) => {
      inspectAbortRef.current?.abort();
      const controller = new AbortController();
      inspectAbortRef.current = controller;

      const [lng, lat] = lngLat;
      setInspection({
        lngLat,
        elevationM: initialElevationM,
        landmark: landmark ?? null,
        geologyStatus: 'loading',
        geology: null,
        weatherStatus: 'loading',
        weather: null,
      });

      // If DEM tile was still decoding on click, re-read on next map idle
      if (initialElevationM === null && mapInstanceRef.current) {
        const map = mapInstanceRef.current;
        map.once('idle', () => {
          if (controller.signal.aborted) return;
          const refreshed = getTrueTerrainElevation(map, lngLat);
          if (refreshed !== null) {
            setInspection((prev) => (prev ? { ...prev, elevationM: refreshed } : prev));
          }
        });
      }

      fetchMacrostratUnit(lat, lng, controller.signal)
        .then((unit) => {
          if (controller.signal.aborted) return;
          setInspection((prev) =>
            prev
              ? {
                  ...prev,
                  geologyStatus: unit ? 'ready' : 'empty',
                  geology: unit,
                }
              : prev,
          );
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setInspection((prev) =>
            prev
              ? {
                  ...prev,
                  geologyStatus: 'error',
                  geologyError: err instanceof Error ? err.message : 'Macrostrat query failed',
                }
              : prev,
          );
        });

      fetchOpenMeteoWeather(lat, lng, controller.signal)
        .then((weather) => {
          if (controller.signal.aborted) return;
          setInspection((prev) =>
            prev
              ? {
                  ...prev,
                  weatherStatus: 'ready',
                  weather,
                }
              : prev,
          );
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setInspection((prev) =>
            prev
              ? {
                  ...prev,
                  weatherStatus: 'error',
                  weatherError: err instanceof Error ? err.message : 'Open-Meteo query failed',
                }
              : prev,
          );
        });
    },
    [],
  );

  const buildProfileBetween = useCallback(
    async (start: [number, number], end: [number, number]) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      const result = await computeElevationProfile(map, start, end, 50);
      setProfileResult(result);

      if (result.hadUnloadedSamples) {
        map.once('idle', () => {
          void computeElevationProfile(map, start, end, 50).then((refreshed) => {
            setProfileResult(refreshed);
          });
        });
      }
    },
    [],
  );

  const handleMapClick = useCallback(
    (
      lngLat: [number, number],
      elevationM: number | null,
      landmark?: ClickedLandmark | null,
    ) => {
      if (drawProfileMode) {
        setProfilePoints((prev) => {
          if (prev.length === 0 || prev.length >= 2) {
            setProfileResult(null);
            setProfileHoverLngLat(null);
            return [lngLat];
          }
          const next: Array<[number, number]> = [prev[0], lngLat];
          void buildProfileBetween(next[0], next[1]);
          return next;
        });
        return;
      }

      runInspection(lngLat, elevationM, landmark);
    },
    [drawProfileMode, buildProfileBetween, runInspection],
  );

  const handleToggle2D3D = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const nextIs3D = !is3DView;
    setIs3DView(nextIs3D);
    map.easeTo({
      pitch: nextIs3D ? 60 : 0,
      bearing: nextIs3D ? -30 : 0,
      duration: 750,
    });
  }, [is3DView]);

  const handleApplyLightingPreset = useCallback((azimuth: number, altitude: number) => {
    setSunAzimuth(azimuth);
    setSunAltitude(altitude);
  }, []);

  const handleResetControls = useCallback(() => {
    setTerrainExaggeration(config.defaults.terrainExaggeration);
    setAoEnabled(config.defaults.aoEnabled);
    setAoOpacity(config.defaults.aoOpacity);
    setSunAzimuth(config.defaults.sunAzimuth);
    setSunAltitude(config.defaults.sunAltitude);
  }, []);

  const handleToggleDrawProfile = useCallback(() => {
    setDrawProfileMode((prev) => !prev);
  }, []);

  const handleClearProfile = useCallback(() => {
    setProfilePoints([]);
    setProfileResult(null);
    setProfileHoverLngLat(null);
  }, []);

  const handleRunSampleProfile = useCallback(() => {
    const map = mapInstanceRef.current;
    setDrawProfileMode(true);
    setProfilePoints([SAMPLE_TRANSECT_START, SAMPLE_TRANSECT_END]);
    setProfileHoverLngLat(null);

    if (map) {
      if (map.areTilesLoaded()) {
        void buildProfileBetween(SAMPLE_TRANSECT_START, SAMPLE_TRANSECT_END);
      } else {
        void buildProfileBetween(SAMPLE_TRANSECT_START, SAMPLE_TRANSECT_END);
        map.once('idle', () => {
          void buildProfileBetween(SAMPLE_TRANSECT_START, SAMPLE_TRANSECT_END);
        });
      }
    }
  }, [buildProfileBetween]);

  const handleSelectPreset = useCallback((preset: CameraPreset) => {
    setActivePresetId(preset.id);
    mapInstanceRef.current?.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: 1600,
      essential: true,
    });
  }, []);

  const handleHoverSample = useCallback((sample: ProfileSamplePoint | null) => {
    setProfileHoverLngLat(sample ? sample.lngLat : null);
  }, []);

  const handleMapReady = useCallback((map: MapLibreMap) => {
    mapInstanceRef.current = map;
  }, []);

  return (
    <div className="app-shell">
      <Sidebar
        title={config.projectTitle}
        subtitle={config.projectSubtitle}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((open) => !open)}
        terrainExaggeration={terrainExaggeration}
        onTerrainExaggerationChange={setTerrainExaggeration}
        aoEnabled={aoEnabled}
        onAoToggle={setAoEnabled}
        aoOpacity={aoOpacity}
        onAoOpacityChange={setAoOpacity}
        landmarksEnabled={landmarksEnabled}
        onLandmarksToggle={setLandmarksEnabled}
        sunAzimuth={sunAzimuth}
        onSunAzimuthChange={setSunAzimuth}
        sunAltitude={sunAltitude}
        onSunAltitudeChange={setSunAltitude}
        onApplyLightingPreset={handleApplyLightingPreset}
        onResetControls={handleResetControls}
        geologyEnabled={geologyEnabled}
        onGeologyToggle={setGeologyEnabled}
        geologyOpacity={geologyOpacity}
        onGeologyOpacityChange={setGeologyOpacity}
        activeGeologyAge={
          inspection?.geology
            ? `${inspection.geology.ageInterval} ${inspection.geology.unitName}`
            : null
        }
        drawProfileMode={drawProfileMode}
        profileStepCount={profilePoints.length}
        onToggleDrawProfile={handleToggleDrawProfile}
        onRunSampleProfile={handleRunSampleProfile}
        onClearProfile={handleClearProfile}
        hasProfile={profilePoints.length > 0}
        cameraPresets={config.cameraPresets}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        usingLocalFallback={config.usingLocalFallback}
      />

      <main className="map-stage">
        <MapCanvas
          terrainExaggeration={terrainExaggeration}
          aoEnabled={aoEnabled}
          aoOpacity={aoOpacity}
          landmarksEnabled={landmarksEnabled}
          sunAzimuth={sunAzimuth}
          sunAltitude={sunAltitude}
          geologyEnabled={geologyEnabled}
          geologyOpacity={geologyOpacity}
          drawProfileMode={drawProfileMode}
          inspectLngLat={inspection ? inspection.lngLat : null}
          profilePoints={profilePoints}
          profileHoverLngLat={profileHoverLngLat}
          onMapReady={handleMapReady}
          onHover={setHoverInfo}
          onPitchModeChange={setIs3DView}
          onMapClick={handleMapClick}
        />

        <button
          type="button"
          className="view-mode-btn"
          onClick={handleToggle2D3D}
          title={is3DView ? 'Switch to 2D Top-Down view' : 'Switch to 3D Perspective view'}
          aria-label={is3DView ? 'Switch to 2D view' : 'Switch to 3D view'}
        >
          {is3DView ? '2D' : '3D'}
        </button>

        {isEmbedMode ? (
          <a
            href={getFullAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="embed-open-pill"
          >
            Open Full App ↗
          </a>
        ) : null}

        {drawProfileMode ? (
          <div className="mode-banner" role="status">
            <span className="mode-banner__pulse" />
            <span>
              <strong>Draw Profile Mode:</strong>{' '}
              {profilePoints.length === 0
                ? 'Click Point A on the 3D terrain'
                : profilePoints.length === 1
                  ? 'Click Point B to compute 50-point elevation transect'
                  : 'Profile rendered — click map to start a new transect'}
            </span>
          </div>
        ) : null}

        {inspection ? (
          <InspectCard
            inspection={inspection}
            onClose={() => {
              inspectAbortRef.current?.abort();
              setInspection(null);
            }}
          />
        ) : null}

        {profileResult ? (
          <ElevationProfile
            profile={profileResult}
            onHoverSample={handleHoverSample}
            onClose={handleClearProfile}
          />
        ) : null}

        {hoverInfo ? (
          <div className="hover-readout" aria-live="polite">
            <span>
              {hoverInfo.lngLat[1].toFixed(4)}° N, {Math.abs(hoverInfo.lngLat[0]).toFixed(4)}° W
            </span>
            {hoverInfo.elevationM !== null ? (
              <span className="hover-readout__elev">
                {Math.round(hoverInfo.elevationM).toLocaleString()} m
              </span>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
