export interface GeologicUnitInfo {
  unitName: string;
  stratName: string | null;
  ageInterval: string;
  ageRangeMa: string | null;
  lithology: string;
  description: string;
  color: string;
  mapId: number | null;
}

export interface MountainWeatherInfo {
  temperatureC: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionLabel: string;
  conditionCategory: 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
  modelElevationM: number | null;
}

interface RawMacrostratUnit {
  map_id?: number;
  name?: string;
  strat_name?: string;
  strat_name_long?: string;
  age?: string;
  t_int_name?: string;
  b_int_name?: string;
  t_int_age?: number;
  b_int_age?: number;
  lith?: unknown;
  liths?: unknown;
  descrip?: string;
  comments?: string;
  color?: string;
}

function cleanMacrostratLithology(raw: unknown): string {
  if (!raw) return 'Undifferentiated sedimentary / metamorphic rock';

  if (typeof raw === 'string') {
    // Convert Macrostrat "Major:{limestone,dolostone}, Minor:{shale}" into clean prose
    const cleaned = raw
      .replace(/Major:\s*\{([^}]*)\}/gi, 'Major: $1')
      .replace(/Minor:\s*\{([^}]*)\}/gi, 'Minor: $1')
      .replace(/Incidental:\s*\{([^}]*)\}/gi, 'Trace: $1')
      .replace(/[{}]/g, '')
      .replace(/,\s*/g, ', ')
      .trim();
    return cleaned || 'Carbonate & clastic strata';
  }

  if (Array.isArray(raw)) {
    const names = raw
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          return String(obj.lith ?? obj.name ?? '').trim();
        }
        return '';
      })
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }

  return 'Carbonate & clastic strata';
}

function buildAgeInterval(unit: RawMacrostratUnit): {
  ageInterval: string;
  ageRangeMa: string | null;
} {
  const topName = unit.t_int_name?.trim();
  const botName = unit.b_int_name?.trim();
  const baseAge = unit.age?.trim();

  let ageInterval = baseAge || '';
  if (botName && topName) {
    const span = botName === topName ? botName : `${botName} – ${topName}`;
    ageInterval = baseAge && !span.toLowerCase().includes(baseAge.toLowerCase())
      ? `${baseAge} (${span})`
      : span;
  } else if (!ageInterval) {
    ageInterval = topName || botName || 'Phanerozoic';
  }

  let ageRangeMa: string | null = null;
  if (typeof unit.b_int_age === 'number' && typeof unit.t_int_age === 'number') {
    const older = Math.max(unit.b_int_age, unit.t_int_age);
    const younger = Math.min(unit.b_int_age, unit.t_int_age);
    ageRangeMa =
      Math.abs(older - younger) < 0.05
        ? `${older.toFixed(1)} Ma`
        : `${older.toFixed(1)} – ${younger.toFixed(1)} Ma`;
  }

  return { ageInterval, ageRangeMa };
}

async function queryMacrostratUrl(
  url: string,
  signal?: AbortSignal,
): Promise<RawMacrostratUnit[]> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Macrostrat HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    success?: { data?: RawMacrostratUnit[] };
  };
  return Array.isArray(payload?.success?.data) ? payload.success.data : [];
}

export async function fetchMacrostratUnit(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<GeologicUnitInfo | null> {
  const primaryUrl = `https://macrostrat.org/api/v2/geologic_units/map?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&scale=medium`;
  let units = await queryMacrostratUrl(primaryUrl, signal);

  if (units.length === 0) {
    const fallbackUrl = `https://macrostrat.org/api/v2/geologic_units/map?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`;
    units = await queryMacrostratUrl(fallbackUrl, signal);
  }

  if (units.length === 0) {
    return null;
  }

  const chosen =
    units.find((u) => Boolean(u.strat_name_long || u.name || u.strat_name || u.descrip)) ?? units[0];

  const unitName =
    chosen.strat_name_long?.trim() ||
    chosen.name?.trim() ||
    chosen.strat_name?.trim() ||
    'Mapped Cordilleran Unit';

  const stratName =
    chosen.strat_name?.trim() && chosen.strat_name.trim() !== unitName
      ? chosen.strat_name.trim()
      : null;

  const { ageInterval, ageRangeMa } = buildAgeInterval(chosen);
  const lithology = cleanMacrostratLithology(chosen.lith ?? chosen.liths);
  const description =
    chosen.descrip?.trim() ||
    chosen.comments?.trim() ||
    'Bedrock unit mapped within the Canadian Rockies Foreland Thrust and Fold Belt.';

  return {
    unitName,
    stratName,
    ageInterval,
    ageRangeMa,
    lithology,
    description,
    color: chosen.color?.trim() || '#38bdf8',
    mapId: chosen.map_id ?? null,
  };
}

export function decodeWmoWeather(code: number): {
  label: string;
  category: MountainWeatherInfo['conditionCategory'];
} {
  if (code === 0) return { label: 'Clear Alpine Sky', category: 'clear' };
  if (code === 1) return { label: 'Mainly Clear', category: 'clear' };
  if (code === 2) return { label: 'Partly Cloudy', category: 'cloudy' };
  if (code === 3) return { label: 'Overcast', category: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Freezing Fog / Rime', category: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle / Freezing Drizzle', category: 'rain' };
  if (code >= 61 && code <= 67) return { label: 'Mountain Rain', category: 'rain' };
  if (code === 71) return { label: 'Light Snowfall', category: 'snow' };
  if (code === 73) return { label: 'Moderate Snowfall', category: 'snow' };
  if (code === 75) return { label: 'Heavy Alpine Snow', category: 'snow' };
  if (code === 77) return { label: 'Snow Grains', category: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Rain Showers', category: 'rain' };
  if (code === 85 || code === 86) return { label: 'Snow Showers / Squalls', category: 'snow' };
  if (code >= 95) return { label: 'Alpine Thunderstorm', category: 'storm' };
  return { label: `WMO Code ${code}`, category: 'cloudy' };
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<MountainWeatherInfo> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}&current=temperature_2m,wind_speed_10m,weather_code`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    elevation?: number;
    current?: {
      temperature_2m?: number;
      wind_speed_10m?: number;
      weather_code?: number;
    };
  };

  const current = data.current;
  if (!current || typeof current.temperature_2m !== 'number') {
    throw new Error('Malformed Open-Meteo response');
  }

  const weatherCode = current.weather_code ?? 0;
  const decoded = decodeWmoWeather(weatherCode);

  return {
    temperatureC: current.temperature_2m,
    windSpeedKmh: current.wind_speed_10m ?? 0,
    weatherCode,
    conditionLabel: decoded.label,
    conditionCategory: decoded.category,
    modelElevationM: typeof data.elevation === 'number' ? data.elevation : null,
  };
}
