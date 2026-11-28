import { useCallback, useEffect, useState } from 'react';
import { config } from './config';
import { MapCanvas, type HoverPayload } from './components/MapCanvas';
import { Sidebar, type ModuleStatus, type ModuleToggleItem } from './components/Sidebar';
import { disposeDuckDb, loadDuckDb } from './lib/duckdb';
import { loadTurf } from './lib/turf';

interface ModuleState {
  enabled: boolean;
  status: ModuleStatus;
  error?: string;
}

export function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);

  const [deckState, setDeckState] = useState<ModuleState>({
    enabled: config.modules.deckGl,
    status: 'idle',
  });
  const [turfState, setTurfState] = useState<ModuleState>({
    enabled: config.modules.turf,
    status: 'idle',
  });
  const [duckDbState, setDuckDbState] = useState<ModuleState>({
    enabled: config.modules.duckDb,
    status: 'idle',
  });

  useEffect(() => {
    if (!turfState.enabled) {
      setTurfState((prev) => ({ ...prev, status: 'idle', error: undefined }));
      return;
    }

    let cancelled = false;
    setTurfState((prev) => ({ ...prev, status: 'loading', error: undefined }));

    loadTurf()
      .then(() => {
        if (!cancelled) {
          setTurfState((prev) => ({ ...prev, status: 'ready' }));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTurfState((prev) => ({
            ...prev,
            status: 'error',
            error: error instanceof Error ? error.message : 'Failed to load @turf/turf',
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [turfState.enabled]);

  useEffect(() => {
    if (!duckDbState.enabled) {
      void disposeDuckDb();
      setDuckDbState((prev) => ({ ...prev, status: 'idle', error: undefined }));
      return;
    }

    let cancelled = false;
    setDuckDbState((prev) => ({ ...prev, status: 'loading', error: undefined }));

    loadDuckDb()
      .then(() => {
        if (!cancelled) {
          setDuckDbState((prev) => ({ ...prev, status: 'ready' }));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setDuckDbState((prev) => ({
            ...prev,
            status: 'error',
            error: error instanceof Error ? error.message : 'Failed to load DuckDB-Wasm',
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [duckDbState.enabled]);

  useEffect(() => {
    return () => {
      void disposeDuckDb();
    };
  }, []);

  const handleDeckStatusChange = useCallback((status: ModuleStatus, error?: string) => {
    setDeckState((prev) => ({ ...prev, status, error }));
  }, []);

  const handleToggleModule = useCallback((id: ModuleToggleItem['id']) => {
    if (id === 'deckGl') {
      setDeckState((prev) => ({ ...prev, enabled: !prev.enabled }));
    } else if (id === 'turf') {
      setTurfState((prev) => ({ ...prev, enabled: !prev.enabled }));
    } else if (id === 'duckDb') {
      setDuckDbState((prev) => ({ ...prev, enabled: !prev.enabled }));
    }
  }, []);

  const modules: ModuleToggleItem[] = [
    {
      id: 'deckGl',
      label: 'deck.gl',
      description: 'GPU-accelerated WebGL overlay',
      ...deckState,
    },
    {
      id: 'turf',
      label: '@turf/turf',
      description: 'Client-side geometry analysis',
      ...turfState,
    },
    {
      id: 'duckDb',
      label: 'DuckDB-Wasm',
      description: 'In-browser GeoParquet SQL',
      ...duckDbState,
    },
  ];

  return (
    <div className="app-shell">
      <Sidebar
        title={config.projectTitle}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((open) => !open)}
        modules={modules}
        onToggleModule={handleToggleModule}
      />

      <main className="map-stage">
        <MapCanvas
          enableDeckGl={deckState.enabled}
          onHover={setHoverInfo}
          onDeckStatusChange={handleDeckStatusChange}
        />

        {hoverInfo ? (
          <div className="hover-readout" aria-live="polite">
            <span>
              {hoverInfo.lngLat[0].toFixed(4)}, {hoverInfo.lngLat[1].toFixed(4)}
            </span>
            {hoverInfo.feature?.layer.id ? (
              <span className="hover-readout__layer">{hoverInfo.feature.layer.id}</span>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
