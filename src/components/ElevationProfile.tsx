import { useId, useState } from 'react';
import type { ElevationProfileResult, ProfileSamplePoint } from '../lib/elevationProfile';

export interface ElevationProfileProps {
  profile: ElevationProfileResult;
  onHoverSample: (sample: ProfileSamplePoint | null) => void;
  onClose: () => void;
}

export function ElevationProfile({ profile, onHoverSample, onClose }: ElevationProfileProps) {
  const gradientId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const svgWidth = 680;
  const svgHeight = 165;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 26;

  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const elevSpan = Math.max(40, profile.maxElevationM - profile.minElevationM);
  const yMin = Math.floor((profile.minElevationM - elevSpan * 0.08) / 10) * 10;
  const yMax = Math.ceil((profile.maxElevationM + elevSpan * 0.08) / 10) * 10;
  const yRange = Math.max(1, yMax - yMin);
  const distRange = Math.max(0.001, profile.totalDistanceKm);

  const toX = (distKm: number) => padLeft + (distKm / distRange) * plotW;
  const toY = (elevM: number) => padTop + plotH - ((elevM - yMin) / yRange) * plotH;

  const linePath = profile.samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${toX(s.distanceKm).toFixed(2)},${toY(s.elevationM).toFixed(2)}`)
    .join(' ');

  const areaPath = `${linePath} L${(padLeft + plotW).toFixed(2)},${(padTop + plotH).toFixed(2)} L${padLeft.toFixed(2)},${(padTop + plotH).toFixed(2)} Z`;

  const yTicks = [yMin, yMin + yRange * 0.5, yMax];
  const xTicks = [0, distRange * 0.25, distRange * 0.5, distRange * 0.75, distRange];

  const activeSample = hoveredIdx !== null ? profile.samples[hoveredIdx] ?? null : null;
  const peakSample = profile.samples[profile.peakSampleIndex] ?? null;

  const handleExportCsv = () => {
    const header = 'sample,distance_km,latitude,longitude,elevation_m,grade_pct';
    const rows = profile.samples.map(
      (s) =>
        `${s.index},${s.distanceKm.toFixed(4)},${s.lngLat[1].toFixed(6)},${s.lngLat[0].toFixed(6)},${s.elevationM.toFixed(2)},${s.gradePct.toFixed(2)}`,
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rockies-elevation-profile.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePointerMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = ((event.clientX - rect.left) / rect.width) * svgWidth;
    const clampedPlotX = Math.max(0, Math.min(plotW, relX - padLeft));
    const idx = Math.round((clampedPlotX / plotW) * (profile.samples.length - 1));
    const sample = profile.samples[idx] ?? null;
    setHoveredIdx(idx);
    onHoverSample(sample);
  };

  const handlePointerLeave = () => {
    setHoveredIdx(null);
    onHoverSample(null);
  };

  return (
    <section className="profile-dock" aria-label="Elevation Profile Chart">
      <div className="profile-dock__header">
        <div className="profile-dock__title-group">
          <span className="profile-dock__badge">ELEVATION TRANSECT (50 SAMPLES)</span>
          <div className="profile-stats">
            <div className="profile-stat">
              <span className="profile-stat__label">Distance</span>
              <span className="profile-stat__val">
                {profile.totalDistanceKm >= 1
                  ? `${profile.totalDistanceKm.toFixed(2)} km`
                  : `${Math.round(profile.totalDistanceKm * 1000)} m`}
              </span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__label">Min / Max</span>
              <span className="profile-stat__val">
                {Math.round(profile.minElevationM).toLocaleString()} –{' '}
                {Math.round(profile.maxElevationM).toLocaleString()} m
              </span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__label">Elev. Gain</span>
              <span className="profile-stat__val profile-stat__val--gain">
                +{Math.round(profile.totalGainM).toLocaleString()} m
              </span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__label">Elev. Loss</span>
              <span className="profile-stat__val profile-stat__val--loss">
                −{Math.round(profile.totalLossM).toLocaleString()} m
              </span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__label">Max Grade</span>
              <span className="profile-stat__val">{profile.maxGradePct.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        <div className="profile-dock__right">
          {activeSample ? (
            <div className="profile-readout">
              <strong>{Math.round(activeSample.elevationM).toLocaleString()} m</strong>
              <span>@ {activeSample.distanceKm.toFixed(2)} km</span>
              <span>({activeSample.gradePct >= 0 ? '+' : ''}{activeSample.gradePct.toFixed(1)}%)</span>
            </div>
          ) : (
            <span className="profile-hint">Hover chart to scrub 3D ridge</span>
          )}
          <button
            type="button"
            className="btn-export-csv"
            onClick={handleExportCsv}
            title="Download 50-sample transect as CSV"
          >
            CSV ↓
          </button>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close elevation profile"
            title="Close profile"
          >
            ×
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="profile-svg"
        role="img"
        aria-label={`Elevation profile spanning ${profile.totalDistanceKm.toFixed(2)} kilometers`}
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.03" />
          </linearGradient>
        </defs>

        {/* Horizontal elevation grid lines */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                className="profile-svg__grid"
              />
              <text x={padLeft - 6} y={y + 3.5} textAnchor="end" className="profile-svg__axis-text">
                {Math.round(tick)}m
              </text>
            </g>
          );
        })}

        {/* Distance ticks */}
        {xTicks.map((d, idx) => {
          const x = toX(d);
          return (
            <text
              key={idx}
              x={x}
              y={svgHeight - 6}
              textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
              className="profile-svg__axis-text"
            >
              {d.toFixed(1)} km
            </text>
          );
        })}

        {/* Filled profile area & ridge line */}
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} className="profile-svg__line" />

        {/* Start (A) and End (B) markers */}
        {profile.samples.length > 1 ? (
          <>
            <circle
              cx={toX(profile.samples[0].distanceKm)}
              cy={toY(profile.samples[0].elevationM)}
              r={4}
              fill="#22d3ee"
              stroke="#090d16"
              strokeWidth={1.8}
            />
            <circle
              cx={toX(profile.samples[profile.samples.length - 1].distanceKm)}
              cy={toY(profile.samples[profile.samples.length - 1].elevationM)}
              r={4}
              fill="#f59e0b"
              stroke="#090d16"
              strokeWidth={1.8}
            />
          </>
        ) : null}

        {/* Highest point callout marker */}
        {peakSample ? (
          <g>
            <circle
              cx={toX(peakSample.distanceKm)}
              cy={toY(peakSample.elevationM)}
              r={4.2}
              fill="#fbbf24"
              stroke="#090d16"
              strokeWidth={1.6}
            />
            <text
              x={Math.min(padLeft + plotW - 36, Math.max(padLeft + 36, toX(peakSample.distanceKm)))}
              y={Math.max(padTop + 9, toY(peakSample.elevationM) - 8)}
              textAnchor="middle"
              className="profile-svg__peak-label"
            >
              ▲ {Math.round(peakSample.elevationM).toLocaleString()}m
            </text>
          </g>
        ) : null}

        {/* Interactive hover crosshair */}
        {activeSample ? (
          <g>
            <line
              x1={toX(activeSample.distanceKm)}
              y1={padTop}
              x2={toX(activeSample.distanceKm)}
              y2={padTop + plotH}
              className="profile-svg__crosshair"
            />
            <circle
              cx={toX(activeSample.distanceKm)}
              cy={toY(activeSample.elevationM)}
              r={5}
              fill="#f8fafc"
              stroke="#0284c7"
              strokeWidth={2.5}
            />
          </g>
        ) : null}
      </svg>
    </section>
  );
}
