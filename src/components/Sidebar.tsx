import type { CameraPreset } from '../config';
import { GeologyLegend } from './GeologyLegend';

export interface SidebarProps {
  title: string;
  subtitle: string;
  isOpen: boolean;
  onToggle: () => void;
  terrainExaggeration: number;
  onTerrainExaggerationChange: (value: number) => void;
  aoEnabled: boolean;
  onAoToggle: (enabled: boolean) => void;
  aoOpacity: number;
  onAoOpacityChange: (value: number) => void;
  landmarksEnabled: boolean;
  onLandmarksToggle: (enabled: boolean) => void;
  sunAzimuth: number;
  onSunAzimuthChange: (value: number) => void;
  sunAltitude: number;
  onSunAltitudeChange: (value: number) => void;
  onApplyLightingPreset: (azimuth: number, altitude: number) => void;
  onResetControls: () => void;
  geologyEnabled: boolean;
  onGeologyToggle: (enabled: boolean) => void;
  geologyOpacity: number;
  onGeologyOpacityChange: (value: number) => void;
  activeGeologyAge?: string | null;
  drawProfileMode: boolean;
  profileStepCount: number;
  onToggleDrawProfile: () => void;
  onRunSampleProfile: () => void;
  onClearProfile: () => void;
  hasProfile: boolean;
  cameraPresets: CameraPreset[];
  activePresetId: string | null;
  onSelectPreset: (preset: CameraPreset) => void;
  usingLocalFallback: boolean;
}

function azimuthToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function Sidebar({
  title,
  subtitle,
  isOpen,
  onToggle,
  terrainExaggeration,
  onTerrainExaggerationChange,
  aoEnabled,
  onAoToggle,
  aoOpacity,
  onAoOpacityChange,
  landmarksEnabled,
  onLandmarksToggle,
  sunAzimuth,
  onSunAzimuthChange,
  sunAltitude,
  onSunAltitudeChange,
  onApplyLightingPreset,
  onResetControls,
  geologyEnabled,
  onGeologyToggle,
  geologyOpacity,
  onGeologyOpacityChange,
  activeGeologyAge,
  drawProfileMode,
  profileStepCount,
  onToggleDrawProfile,
  onRunSampleProfile,
  onClearProfile,
  hasProfile,
  cameraPresets,
  activePresetId,
  onSelectPreset,
  usingLocalFallback,
}: SidebarProps) {
  const rad = ((sunAzimuth - 90) * Math.PI) / 180;
  const radiusScale = Math.cos((sunAltitude * Math.PI) / 180) * 18;
  const sunDotX = 24 + Math.cos(rad) * radiusScale;
  const sunDotY = 24 + Math.sin(rad) * radiusScale;

  return (
    <aside
      className={`sidebar ${isOpen ? 'sidebar--open' : 'sidebar--collapsed'}`}
      aria-label="3D Terrain and Geology Controls"
    >
      <button
        type="button"
        className="sidebar__toggle"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls="sidebar-panel"
        title={isOpen ? 'Collapse control sidebar' : 'Expand control sidebar'}
      >
        {isOpen ? '⟨' : '⟩'}
      </button>

      <div id="sidebar-panel" className="sidebar__content" hidden={!isOpen}>
        <header className="sidebar__header">
          <div className="sidebar__eyebrow">
            <span className="sidebar__dot" />
            <span>ALBERTA CORDILLERA · EPSG:3857</span>
          </div>
          <h1 className="sidebar__title">{title}</h1>
          <p className="sidebar__subtitle">{subtitle}</p>
        </header>

        {/* Elevation Profile Tool */}
        <section className="sidebar__section" aria-labelledby="tools-heading">
          <div className="sidebar__section-head">
            <h2 id="tools-heading" className="sidebar__heading">
              Transect &amp; Inspection
            </h2>
          </div>

          <div className="tool-card">
            <div className="tool-card__actions">
              <button
                type="button"
                className={`btn-tool ${drawProfileMode ? 'btn-tool--active' : ''}`}
                onClick={onToggleDrawProfile}
                aria-pressed={drawProfileMode}
              >
                <span className="btn-tool__icon">⛰</span>
                <span>{drawProfileMode ? 'Drawing Profile (Active)' : 'Draw Elevation Profile'}</span>
              </button>

              {hasProfile ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onClearProfile}
                  title="Clear current elevation transect"
                >
                  Clear
                </button>
              ) : null}
            </div>

            <p className="tool-card__hint">
              {drawProfileMode
                ? profileStepCount === 0
                  ? 'Step 1 of 2: Click start point (A) on any ridge or valley.'
                  : profileStepCount === 1
                    ? 'Step 2 of 2: Click end point (B) to sample 50 terrain points.'
                    : 'Transect plotted! Click anywhere on the map to start a new profile.'
                : 'Click any peak or valley on the 3D map to inspect elevation, bedrock geology, and live alpine weather.'}
            </p>

            <button
              type="button"
              className="btn-preset-transect"
              onClick={onRunSampleProfile}
            >
              Sample Mt. Rundle → Sulphur Mtn Transect
            </button>
          </div>
        </section>

        {/* 3D Terrain Exaggeration */}
        <section className="sidebar__section" aria-labelledby="terrain-heading">
          <div className="sidebar__section-head">
            <h2 id="terrain-heading" className="sidebar__heading">
              3D Terrain Relief
            </h2>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="exaggeration-slider" className="control-label">
                Vertical Exaggeration
              </label>
              <span className="control-value">{terrainExaggeration.toFixed(2)}×</span>
            </div>
            <input
              id="exaggeration-slider"
              type="range"
              className="range-slider"
              min={0.5}
              max={2.5}
              step={0.05}
              value={terrainExaggeration}
              onChange={(e) => onTerrainExaggerationChange(Number.parseFloat(e.target.value))}
            />
            <div className="control-ticks">
              <span>0.5× Flat</span>
              <span>1.0× True</span>
              <span>2.5× Dramatic</span>
            </div>
          </div>

          <div className="ao-card">
            <label className="toggle-row toggle-row--compact" htmlFor="ao-toggle">
              <span className="toggle-row__meta">
                <span className="toggle-row__title">Studio Ambient Occlusion</span>
                <span className="toggle-row__desc">Sky-View cavity shading in cirques &amp; valleys</span>
              </span>
              <input
                id="ao-toggle"
                type="checkbox"
                className="toggle-checkbox"
                checked={aoEnabled}
                onChange={(e) => onAoToggle(e.target.checked)}
              />
            </label>

            <div className={`control-group ${!aoEnabled ? 'control-group--disabled' : ''}`}>
              <div className="control-label-row">
                <label htmlFor="ao-opacity-slider" className="control-label">
                  Cavity Depth
                </label>
                <span className="control-value">{Math.round(aoOpacity * 100)}%</span>
              </div>
              <input
                id="ao-opacity-slider"
                type="range"
                className="range-slider"
                min={0.15}
                max={1.0}
                step={0.05}
                disabled={!aoEnabled}
                value={aoOpacity}
                onChange={(e) => onAoOpacityChange(Number.parseFloat(e.target.value))}
              />
            </div>
          </div>

          <div className="ao-card">
            <label className="toggle-row toggle-row--compact" style={{ marginBottom: 0 }} htmlFor="landmarks-toggle">
              <span className="toggle-row__meta">
                <span className="toggle-row__title">Peaks, Towns &amp; Lakes</span>
                <span className="toggle-row__desc">Summit markers (▲) &amp; prominent labels</span>
              </span>
              <input
                id="landmarks-toggle"
                type="checkbox"
                className="toggle-checkbox"
                checked={landmarksEnabled}
                onChange={(e) => onLandmarksToggle(e.target.checked)}
              />
            </label>
          </div>
        </section>

        {/* Sun Illumination */}
        <section className="sidebar__section" aria-labelledby="sun-heading">
          <div className="sidebar__section-head">
            <div className="sidebar__heading-group">
              <h2 id="sun-heading" className="sidebar__heading">
                Sun Illumination
              </h2>
              <button
                type="button"
                className="btn-reset-link"
                onClick={onResetControls}
                title="Reset relief and lighting sliders to defaults"
              >
                Reset
              </button>
            </div>
            <svg
              width="48"
              height="48"
              viewBox="0 0 48 48"
              className="sun-compass"
              aria-hidden="true"
            >
              <circle cx="24" cy="24" r="20" className="sun-compass__ring" />
              <circle cx="24" cy="24" r="10" className="sun-compass__inner" />
              <line x1="24" y1="24" x2={sunDotX} y2={sunDotY} className="sun-compass__ray" />
              <circle cx={sunDotX} cy={sunDotY} r="4" className="sun-compass__sun" />
              <text x="24" y="9" textAnchor="middle" className="sun-compass__north">
                N
              </text>
            </svg>
          </div>

          <div className="lighting-presets" role="group" aria-label="Lighting presets">
            <button
              type="button"
              className={`lighting-chip ${sunAzimuth === 105 && sunAltitude === 16 ? 'lighting-chip--active' : ''}`}
              onClick={() => onApplyLightingPreset(105, 16)}
            >
              Dawn
            </button>
            <button
              type="button"
              className={`lighting-chip ${sunAzimuth === 295 && sunAltitude === 22 ? 'lighting-chip--active' : ''}`}
              onClick={() => onApplyLightingPreset(295, 22)}
            >
              Golden Hr
            </button>
            <button
              type="button"
              className={`lighting-chip ${sunAzimuth === 185 && sunAltitude === 66 ? 'lighting-chip--active' : ''}`}
              onClick={() => onApplyLightingPreset(185, 66)}
            >
              High Noon
            </button>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="azimuth-slider" className="control-label">
                Sun Azimuth
              </label>
              <span className="control-value">
                {sunAzimuth}° {azimuthToCardinal(sunAzimuth)}
              </span>
            </div>
            <input
              id="azimuth-slider"
              type="range"
              className="range-slider"
              min={0}
              max={360}
              step={1}
              value={sunAzimuth}
              onChange={(e) => onSunAzimuthChange(Number.parseInt(e.target.value, 10))}
            />
            <div className="control-ticks">
              <span>0° N</span>
              <span>180° S</span>
              <span>315° NW</span>
            </div>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="altitude-slider" className="control-label">
                Sun Altitude
              </label>
              <span className="control-value">{sunAltitude}°</span>
            </div>
            <input
              id="altitude-slider"
              type="range"
              className="range-slider"
              min={5}
              max={85}
              step={1}
              value={sunAltitude}
              onChange={(e) => onSunAltitudeChange(Number.parseInt(e.target.value, 10))}
            />
            <div className="control-ticks">
              <span>5° Alpine Glow</span>
              <span>45° Mid</span>
              <span>85° Noon</span>
            </div>
          </div>
        </section>

        {/* Macrostrat Geology Overlay */}
        <section className="sidebar__section" aria-labelledby="geology-heading">
          <div className="sidebar__section-head">
            <h2 id="geology-heading" className="sidebar__heading">
              Bedrock Geology
            </h2>
          </div>

          <div className="geology-card">
            <label className="toggle-row" htmlFor="geology-toggle">
              <span className="toggle-row__meta">
                <span className="toggle-row__title">Macrostrat Carto Overlay</span>
                <span className="toggle-row__desc">
                  Paleozoic thrust sheets &amp; Mesozoic foreland units
                </span>
              </span>
              <input
                id="geology-toggle"
                type="checkbox"
                className="toggle-checkbox"
                checked={geologyEnabled}
                onChange={(e) => onGeologyToggle(e.target.checked)}
              />
            </label>

            <div className={`control-group ${!geologyEnabled ? 'control-group--disabled' : ''}`}>
              <div className="control-label-row">
                <label htmlFor="geology-opacity-slider" className="control-label">
                  Overlay Opacity
                </label>
                <span className="control-value">{Math.round(geologyOpacity * 100)}%</span>
              </div>
              <input
                id="geology-opacity-slider"
                type="range"
                className="range-slider"
                min={0.1}
                max={0.95}
                step={0.05}
                disabled={!geologyEnabled}
                value={geologyOpacity}
                onChange={(e) => onGeologyOpacityChange(Number.parseFloat(e.target.value))}
              />
            </div>

            {geologyEnabled ? <GeologyLegend activeAgeText={activeGeologyAge} /> : null}
          </div>
        </section>

        {/* Camera Landmarks */}
        <section className="sidebar__section" aria-labelledby="landmarks-heading">
          <div className="sidebar__section-head">
            <h2 id="landmarks-heading" className="sidebar__heading">
              Alpine Viewpoints
            </h2>
          </div>
          <div className="preset-grid">
            {cameraPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn ${activePresetId === preset.id ? 'preset-btn--active' : ''}`}
                onClick={() => onSelectPreset(preset)}
              >
                <span className="preset-btn__name">{preset.label}</span>
                <span className="preset-btn__sub">{preset.subtitle}</span>
              </button>
            ))}
          </div>
        </section>

        <footer className="sidebar__footer">
          <div className="source-pill">
            <span className="source-pill__label">DEM Source</span>
            <span className="source-pill__val">
              {usingLocalFallback ? 'PMTiles (Local Dev Stream)' : 'Cloudflare R2 PMTiles'}
            </span>
          </div>
          <p className="sidebar__credits">
            NRCan MRDEM-30 (778–3,545 m) · Macrostrat v2 · Open-Meteo
          </p>
        </footer>
      </div>
    </aside>
  );
}
