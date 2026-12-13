import { useEffect, useState } from 'react';
import { CloudSun, Palette, RefreshCw } from 'lucide-react';
import { SPACE_THEMES, type ThemePalette } from '../../config/themes';
import {
  DEFAULT_WEATHER_CITY,
  type WeatherSnapshot,
} from '../../engines/weatherThemeEngine';
import { useSpaceStore } from '../../store';
import type { SpaceTheme, ThemeAutoMode } from '../../types';

const THEME_LIST: SpaceTheme[] = ['paper', 'sage', 'dusk', 'night'];

const AUTO_MODE_OPTIONS: Array<{
  id: ThemeAutoMode;
  label: string;
  desc: string;
}> = [
  { id: 'manual', label: '手动', desc: '固定使用下方自选色温' },
  { id: 'time', label: '跟随时间', desc: '按本地晨昼 / 黄昏 / 深夜自动切换' },
  { id: 'weather', label: '跟随天气', desc: '按城市实时晴雨雪雾联动色温与窗景' },
];

interface ThemeWeatherSectionProps {
  palette: ThemePalette;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: (city: string) => void;
}

export function ThemeWeatherSection({
  palette,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
}: ThemeWeatherSectionProps) {
  const settings = useSpaceStore((s) => s.settings);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  const [cityDraft, setCityDraft] = useState(settings.weatherCity || DEFAULT_WEATHER_CITY);

  useEffect(() => {
    setCityDraft(settings.weatherCity || DEFAULT_WEATHER_CITY);
  }, [settings.weatherCity]);

  const handleApplyCity = () => {
    const trimmed = cityDraft.trim() || DEFAULT_WEATHER_CITY;
    setCityDraft(trimmed);
    updateSettings({ weatherCity: trimmed, themeAutoMode: 'weather' });
    onRefreshWeather(trimmed);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs" style={{ color: palette.muted }}>
        <Palette className="w-3.5 h-3.5" style={{ color: palette.accent }} />
        <span>室内光影色温</span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {AUTO_MODE_OPTIONS.map((opt) => {
          const active = settings.themeAutoMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                if (opt.id === 'weather') {
                  const targetCity = settings.weatherCity.trim() || DEFAULT_WEATHER_CITY;
                  setCityDraft(targetCity);
                  updateSettings({ themeAutoMode: 'weather', weatherCity: targetCity });
                } else {
                  updateSettings({ themeAutoMode: opt.id });
                }
              }}
              className="rounded-lg border py-1.5 text-xs transition-colors"
              style={{
                borderColor: active ? palette.accent : palette.border,
                backgroundColor: active ? palette.bg : 'transparent',
                color: active ? palette.ink : palette.muted,
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-[11px]" style={{ color: palette.muted }}>
        {AUTO_MODE_OPTIONS.find((m) => m.id === settings.themeAutoMode)?.desc}
      </p>

      {/* Weather City Config */}
      {settings.themeAutoMode === 'weather' && (
        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{ borderColor: palette.border, backgroundColor: palette.bg }}
        >
          <div className="flex items-center gap-1.5">
            <input
              value={cityDraft}
              onChange={(e) => setCityDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleApplyCity();
                }
              }}
              placeholder="默认：上海（可改其他城市）"
              className="min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none"
              style={{ borderColor: palette.border, color: palette.ink }}
              aria-label="天气联动城市"
            />
            <button
              type="button"
              onClick={handleApplyCity}
              disabled={weatherLoading || !cityDraft.trim()}
              className="cs-brass-btn shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
              style={{ backgroundColor: palette.accent }}
            >
              <RefreshCw className={`w-3 h-3 ${weatherLoading ? 'animate-spin' : ''}`} />
              同步
            </button>
          </div>

          {weather && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <CloudSun className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                <span>
                  {weather.city} · {weather.conditionLabel} {weather.temperatureC}°C
                </span>
              </span>
              <span style={{ color: palette.muted }}>
                {weather.isDay ? '白昼' : '夜间'}
              </span>
            </div>
          )}

          {weatherError && (
            <p className="text-[11px]" style={{ color: '#c85b45' }}>
              {weatherError}（已自动回退为本地时间色温）
            </p>
          )}

          <label className="flex items-center justify-between pt-1 cursor-pointer text-[11px]">
            <span style={{ color: palette.muted }}>同时联动切换窗外风景与白噪音</span>
            <input
              type="checkbox"
              checked={settings.autoSceneWithWeather}
              onChange={(e) =>
                updateSettings({ autoSceneWithWeather: e.target.checked })
              }
              className="rounded cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>
        </div>
      )}

      {/* 4 Palette Swatches */}
      <div className="grid grid-cols-2 gap-1.5">
        {THEME_LIST.map((id) => {
          const t = SPACE_THEMES[id];
          const active = settings.theme === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => updateSettings({ theme: id, themeAutoMode: 'manual' })}
              className="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors"
              style={{
                borderColor: active ? palette.accent : palette.border,
                backgroundColor: active ? palette.bg : 'transparent',
              }}
            >
              <span
                className="w-4 h-4 rounded-full border shrink-0"
                style={{ backgroundColor: t.bg, borderColor: t.accent }}
              />
              <span className="font-serif truncate">{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
