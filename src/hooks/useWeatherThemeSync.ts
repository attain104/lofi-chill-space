import { useCallback, useEffect, useState } from 'react';
import { SPACE_THEMES, type ThemePalette } from '../config/themes';
import {
  fetchCityWeather,
  resolveAtmosphereByWeather,
  resolveThemeByTime,
  type WeatherSnapshot,
} from '../engines/weatherThemeEngine';
import { useAmbienceStore, useBondStore, useSpaceStore } from '../store';

export interface WeatherThemeSyncResult {
  palette: ThemePalette;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  weatherBadge: string | null;
  syncWeatherAtmosphere: (city: string, forceRefresh?: boolean) => Promise<void>;
}

export function useWeatherThemeSync(): WeatherThemeSyncResult {
  const theme = useSpaceStore((s) => s.settings.theme);
  const themeAutoMode = useSpaceStore((s) => s.settings.themeAutoMode);
  const weatherCity = useSpaceStore((s) => s.settings.weatherCity);
  const autoSceneWithWeather = useSpaceStore((s) => s.settings.autoSceneWithWeather);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);
  const updateAmbienceSettings = useAmbienceStore((s) => s.updateSettings);

  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const palette = SPACE_THEMES[theme];

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--cs-selection-bg', palette.selectionBg);
    root.setProperty('--cs-scrollbar-thumb', `${palette.muted}38`);
    root.setProperty('--cs-scrollbar-thumb-hover', `${palette.muted}70`);
    root.setProperty('--cs-accent', palette.accent);
  }, [palette.selectionBg, palette.muted, palette.accent]);

  const syncWeatherAtmosphere = useCallback(
    async (city: string, forceRefresh = false) => {
      if (!city.trim()) {
        setWeather(null);
        setWeatherError(null);
        const fallbackTheme = resolveThemeByTime();
        if (useSpaceStore.getState().settings.theme !== fallbackTheme) {
          updateSpaceSettings({ theme: fallbackTheme });
        }
        return;
      }

      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const snap = await fetchCityWeather(city, forceRefresh);
        setWeather(snap);

        const curSpace = useSpaceStore.getState().settings;
        const unlocked = useBondStore.getState().progress.unlockedScenes;
        const rec = resolveAtmosphereByWeather(snap, unlocked);

        if (curSpace.theme !== rec.theme) {
          updateSpaceSettings({ theme: rec.theme });
        }
        if (curSpace.autoSceneWithWeather) {
          const curAmb = useAmbienceStore.getState().settings;
          if (!curAmb.customImageAssetId) {
            updateAmbienceSettings({
              builtinImageId: rec.sceneId,
              presetId: curAmb.customAmbientAssetId ? curAmb.presetId : rec.presetId,
            });
          }
        }
      } catch (err) {
        setWeatherError(err instanceof Error ? err.message : '天气同步失败');
        const fallbackTheme = resolveThemeByTime();
        if (useSpaceStore.getState().settings.theme !== fallbackTheme) {
          updateSpaceSettings({ theme: fallbackTheme });
        }
      } finally {
        setWeatherLoading(false);
      }
    },
    [updateSpaceSettings, updateAmbienceSettings],
  );

  useEffect(() => {
    if (themeAutoMode === 'manual') {
      setWeatherError(null);
      return;
    }

    if (themeAutoMode === 'time') {
      const applyTimeTheme = () => {
        const nextTheme = resolveThemeByTime();
        if (useSpaceStore.getState().settings.theme !== nextTheme) {
          updateSpaceSettings({ theme: nextTheme });
        }
      };
      applyTimeTheme();
      const id = window.setInterval(applyTimeTheme, 60_000);
      return () => window.clearInterval(id);
    }

    // Weather auto mode
    void syncWeatherAtmosphere(weatherCity, false);
    const id = window.setInterval(() => {
      void syncWeatherAtmosphere(useSpaceStore.getState().settings.weatherCity, true);
    }, 30 * 60_000);
    return () => window.clearInterval(id);
  }, [
    themeAutoMode,
    weatherCity,
    autoSceneWithWeather,
    syncWeatherAtmosphere,
    updateSpaceSettings,
  ]);

  const weatherBadge =
    themeAutoMode === 'weather' && weather
      ? `${weather.city} ${weather.conditionLabel} ${weather.temperatureC}°`
      : null;

  return {
    palette,
    weather,
    weatherLoading,
    weatherError,
    weatherBadge,
    syncWeatherAtmosphere,
  };
}
