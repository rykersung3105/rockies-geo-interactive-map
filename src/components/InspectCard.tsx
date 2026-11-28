import type { GeologicUnitInfo, MountainWeatherInfo } from '../lib/apis';

export interface InspectedLandmark {
  name: string;
  category: 'town' | 'peak' | 'water';
  elevationM?: number;
}

export interface InspectionState {
  lngLat: [number, number];
  elevationM: number | null;
  landmark?: InspectedLandmark | null;
  geologyStatus: 'loading' | 'ready' | 'empty' | 'error';
  geology: GeologicUnitInfo | null;
  geologyError?: string;
  weatherStatus: 'loading' | 'ready' | 'error';
  weather: MountainWeatherInfo | null;
  weatherError?: string;
}

export interface InspectCardProps {
  inspection: InspectionState;
  onClose: () => void;
}

function weatherGlyph(category: MountainWeatherInfo['conditionCategory']): string {
  switch (category) {
    case 'clear':
      return '☀';
    case 'cloudy':
      return '⛅';
    case 'fog':
      return '🌫';
    case 'rain':
      return '🌧';
    case 'snow':
      return '❄';
    case 'storm':
      return '⛈';
  }
}

export function InspectCard({ inspection, onClose }: InspectCardProps) {
  const [lng, lat] = inspection.lngLat;
  const elevM = inspection.elevationM;
  const elevFt = elevM !== null ? Math.round(elevM * 3.28084) : null;

  return (
    <section className="inspect-card" aria-label="Peak and Valley Inspection">
      <header className="inspect-card__header">
        <div>
          <span className="inspect-card__badge">
            {inspection.landmark
              ? inspection.landmark.category === 'peak'
                ? '▲ ALPINE SUMMIT'
                : inspection.landmark.category === 'town'
                  ? '● TOWNSHIP'
                  : 'WATER BODY'
              : 'POINT INSPECTION'}
          </span>
          {inspection.landmark ? (
            <div className="inspect-card__title">{inspection.landmark.name}</div>
          ) : null}
          <div className="inspect-card__coords">
            {Math.abs(lat).toFixed(4)}° {lat >= 0 ? 'N' : 'S'},{' '}
            {Math.abs(lng).toFixed(4)}° {lng >= 0 ? 'E' : 'W'}
          </div>
        </div>
        <button
          type="button"
          className="icon-close-btn"
          onClick={onClose}
          aria-label="Close inspection panel"
          title="Close"
        >
          ×
        </button>
      </header>

      {/* Elevation Metric */}
      <div className="inspect-elev-box">
        <div className="inspect-elev-box__primary">
          <span className="inspect-elev-box__label">DEM Elevation</span>
          <span className="inspect-elev-box__value">
            {elevM !== null ? `${Math.round(elevM).toLocaleString()} m` : 'Loading tile…'}
          </span>
        </div>
        {elevFt !== null ? (
          <span className="inspect-elev-box__secondary">{elevFt.toLocaleString()} ft ASL</span>
        ) : null}
      </div>

      {/* Live Mountain Weather (Open-Meteo) */}
      <div className="inspect-block">
        <h3 className="inspect-block__title">Live Conditions · Open-Meteo</h3>
        {inspection.weatherStatus === 'loading' ? (
          <div className="skeleton-row">Querying alpine weather station grid…</div>
        ) : inspection.weatherStatus === 'error' || !inspection.weather ? (
          <div className="inspect-error">
            {inspection.weatherError ?? 'Weather forecast unavailable'}
          </div>
        ) : (
          <div className="weather-grid">
            <div className="weather-stat">
              <span className="weather-stat__label">Temp (2m)</span>
              <span className="weather-stat__val">
                {inspection.weather.temperatureC.toFixed(1)}°C
              </span>
            </div>
            <div className="weather-stat">
              <span className="weather-stat__label">Wind (10m)</span>
              <span className="weather-stat__val">
                {inspection.weather.windSpeedKmh.toFixed(1)} km/h
              </span>
            </div>
            <div className="weather-stat weather-stat--wide">
              <span className="weather-stat__glyph" aria-hidden="true">
                {weatherGlyph(inspection.weather.conditionCategory)}
              </span>
              <span className="weather-stat__cond">{inspection.weather.conditionLabel}</span>
            </div>
          </div>
        )}
      </div>

      {/* Macrostrat Bedrock Geology */}
      <div className="inspect-block">
        <h3 className="inspect-block__title">Bedrock Unit · Macrostrat</h3>
        {inspection.geologyStatus === 'loading' ? (
          <div className="skeleton-row">Querying stratigraphic column…</div>
        ) : inspection.geologyStatus === 'error' ? (
          <div className="inspect-error">
            {inspection.geologyError ?? 'Macrostrat service unavailable'}
          </div>
        ) : inspection.geologyStatus === 'empty' || !inspection.geology ? (
          <p className="inspect-muted">No mapped bedrock unit returned at this coordinate.</p>
        ) : (
          <div className="geology-details">
            <div className="geology-unit-header">
              <span
                className="geology-swatch"
                style={{ backgroundColor: inspection.geology.color }}
                aria-hidden="true"
              />
              <div>
                <div className="geology-unit-name">{inspection.geology.unitName}</div>
                {inspection.geology.stratName ? (
                  <div className="geology-strat-sub">{inspection.geology.stratName}</div>
                ) : null}
              </div>
            </div>

            <dl className="geology-meta">
              <div>
                <dt>Age / Interval</dt>
                <dd>
                  {inspection.geology.ageInterval}
                  {inspection.geology.ageRangeMa ? (
                    <span className="geology-ma"> · {inspection.geology.ageRangeMa}</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Lithology</dt>
                <dd>{inspection.geology.lithology}</dd>
              </div>
            </dl>

            <p className="geology-desc">{inspection.geology.description}</p>
          </div>
        )}
      </div>
    </section>
  );
}
