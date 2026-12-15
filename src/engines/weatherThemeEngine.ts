import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  CompanionPackId,
  SpaceTheme,
  WeatherCondition,
} from '../types';

export interface WeatherSnapshot {
  city: string;
  temperatureC: number;
  weatherCode: number;
  condition: WeatherCondition;
  conditionLabel: string;
  isDay: boolean;
  fetchedAt: number;
}

export interface AutoAtmosphereRecommendation {
  theme: SpaceTheme;
  sceneId: BuiltinBackgroundId;
  presetId: AmbiencePresetId;
}

const WEATHER_CACHE_KEY = 'chillspace-weather-cache-v1';
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_WEATHER_CITY = '上海';

const BUILTIN_CITY_COORDS: Record<
  string,
  { name: string; latitude: number; longitude: number }
> = {
  上海: { name: '上海', latitude: 31.2304, longitude: 121.4737 },
  上海市: { name: '上海', latitude: 31.2304, longitude: 121.4737 },
  shanghai: { name: '上海', latitude: 31.2304, longitude: 121.4737 },
};

/**
 * Pure local-time theme mapping (works 100% offline):
 * - 06:00–16:59 -> paper (晴昼暖纸)
 * - 17:00–19:59 -> dusk (黄昏暖灯)
 * - 20:00–05:59 -> night (深夜星窗)
 */
export function resolveThemeByTime(date = new Date()): SpaceTheme {
  const hour = date.getHours();
  if (hour >= 6 && hour < 17) return 'paper';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export function mapWmoCodeToCondition(code: number): {
  condition: WeatherCondition;
  label: string;
} {
  if (code === 0 || code === 1) {
    return { condition: 'clear', label: '晴朗' };
  }
  if (code === 2 || code === 3) {
    return { condition: 'cloudy', label: '多云' };
  }
  if (code === 45 || code === 48) {
    return { condition: 'fog', label: '薄雾' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: '降雪' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return { condition: 'rain', label: code >= 95 ? '雷雨' : '细雨' };
  }
  return { condition: 'cloudy', label: '阴天' };
}

/**
 * Maps real weather + local hour + unlocked scenes into an appropriate theme, scenery, and soundscape.
 */
export function resolveAtmosphereByWeather(
  weather: Pick<WeatherSnapshot, 'condition' | 'isDay'>,
  unlockedScenes: string[],
  date = new Date(),
  companionPack: CompanionPackId = 'xiaoyu',
): AutoAtmosphereRecommendation {
  const hour = date.getHours();
  const isDusk = hour >= 17 && hour < 20;
  const isNight = !weather.isDay || hour >= 20 || hour < 6;
  const unlocked = new Set(unlockedScenes);
  const isUrbanPack = companionPack === 'eri';

  if (weather.condition === 'rain') {
    return {
      theme: isNight ? 'night' : isDusk ? 'dusk' : 'sage',
      sceneId: isUrbanPack ? 'urban-neon-rain' : 'window-rain',
      presetId: 'rain',
    };
  }

  if (weather.condition === 'snow') {
    const snowScene: BuiltinBackgroundId = isUrbanPack
      ? 'midnight-snow-tower'
      : unlocked.has('hearth-cabin')
        ? 'hearth-cabin'
        : isNight
          ? 'starlit-horizon'
          : 'misty-hills';
    return {
      theme: isNight ? 'night' : 'dusk',
      sceneId: snowScene,
      presetId: isUrbanPack ? 'night-wind' : 'fireplace',
    };
  }

  if (weather.condition === 'fog' || weather.condition === 'cloudy') {
    return {
      theme: isNight ? 'night' : isDusk ? 'dusk' : 'sage',
      sceneId: isUrbanPack
        ? isNight
          ? 'urban-neon-rain'
          : isDusk
            ? 'cinema-dusk-rooftop'
            : 'dawn-metro-bay'
        : isNight
          ? 'starlit-horizon'
          : weather.condition === 'fog'
            ? 'misty-hills'
            : 'bamboo-courtyard',
      presetId: isNight ? 'night-wind' : 'forest',
    };
  }

  // Clear sky
  if (isNight) {
    return {
      theme: 'night',
      sceneId: isUrbanPack ? 'midnight-snow-tower' : 'starlit-horizon',
      presetId: 'night-wind',
    };
  }

  if (isDusk) {
    return {
      theme: 'dusk',
      sceneId: isUrbanPack
        ? 'cinema-dusk-rooftop'
        : unlocked.has('sakura-dusk')
          ? 'sakura-dusk'
          : 'misty-hills',
      presetId: 'forest',
    };
  }

  return {
    theme: 'paper',
    sceneId: isUrbanPack ? 'dawn-metro-bay' : 'misty-hills',
    presetId: 'forest',
  };
}

export function readCachedWeather(city: string): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (
      parsed.city.toLowerCase() !== city.trim().toLowerCase() ||
      Date.now() - parsed.fetchedAt > WEATHER_CACHE_TTL_MS
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches live current weather for a city name via keyless Open-Meteo APIs.
 * Falls back cleanly (throws descriptive Chinese error) when offline or city not found.
 */
export async function fetchCityWeather(
  rawCity: string,
  forceRefresh = false,
): Promise<WeatherSnapshot> {
  const city = rawCity.trim();
  if (!city) {
    throw new Error('请先输入城市名称');
  }

  if (!forceRefresh) {
    const cached = readCachedWeather(city);
    if (cached) return cached;
  }

  let location = BUILTIN_CITY_COORDS[city.toLowerCase()] ?? BUILTIN_CITY_COORDS[city];
  if (!location) {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) {
      throw new Error('天气定位服务暂不可用');
    }
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ name: string; latitude: number; longitude: number }>;
    };
    const hit = geoJson.results?.[0];
    if (!hit) {
      throw new Error(`未找到城市「${city}」`);
    }
    location = {
      name: hit.name || city,
      latitude: hit.latitude,
      longitude: hit.longitude,
    };
  }

  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,weather_code,is_day&timezone=auto`;
  const weatherRes = await fetch(weatherUrl);
  if (!weatherRes.ok) {
    throw new Error('获取实时天气失败');
  }
  const weatherJson = (await weatherRes.json()) as {
    current?: {
      temperature_2m?: number;
      weather_code?: number;
      is_day?: number;
    };
  };

  const code = weatherJson.current?.weather_code ?? 0;
  const temp = Math.round(weatherJson.current?.temperature_2m ?? 20);
  const isDay = (weatherJson.current?.is_day ?? 1) === 1;
  const mapped = mapWmoCodeToCondition(code);

  const snapshot: WeatherSnapshot = {
    city: location.name,
    temperatureC: temp,
    weatherCode: code,
    condition: mapped.condition,
    conditionLabel: mapped.label,
    isDay,
    fetchedAt: Date.now(),
  };

  writeCachedWeather(snapshot);
  return snapshot;
}
