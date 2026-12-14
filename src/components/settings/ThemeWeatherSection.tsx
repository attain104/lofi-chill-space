import { useEffect, useState } from 'react';
import { CloudSun, Palette, RefreshCw } from 'lucide-react';
import { SPACE_THEMES, type ThemePalette } from '../../config/themes';
import {
  DEFAULT_WEATHER_CITY,
  type WeatherSnapshot,
} from '../../engines/weatherThemeEngine';
import { useSpaceStore } from '../../store';
import type { SpaceTheme, ThemeAutoMode } from '../../types';
import { Button, cn, SegmentedControl, TactileSwitch } from '../ui';

const THEME_LIST: SpaceTheme[] = ['paper', 'sage', 'dusk', 'night'];

const AUTO_MODE_OPTIONS: Array<{
  value: ThemeAutoMode;
  label: string;
  desc: string;
}> = [
  { value: 'manual', label: '手动', desc: '固定使用下方自选色温' },
  { value: 'time', label: '跟随时间', desc: '按本地晨昼 / 黄昏 / 深夜自动切换' },
  { value: 'weather', label: '跟随天气', desc: '按城市实时晴雨雪雾联动色温与窗景' },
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
  void palette;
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
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <Palette className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
        <span>室内光影色温</span>
      </div>

      <SegmentedControl
        value={settings.themeAutoMode}
        onChange={(mode) => {
          if (mode === 'weather') {
            const targetCity = settings.weatherCity.trim() || DEFAULT_WEATHER_CITY;
            setCityDraft(targetCity);
            updateSettings({ themeAutoMode: 'weather', weatherCity: targetCity });
          } else {
            updateSettings({ themeAutoMode: mode });
          }
        }}
        options={AUTO_MODE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        variant="groove"
        size="md"
        block
        aria-label="色温自动模式"
      />

      <p className="text-[11px] text-muted">
        {AUTO_MODE_OPTIONS.find((m) => m.value === settings.themeAutoMode)?.desc}
      </p>

      {/* Weather City Config */}
      {settings.themeAutoMode === 'weather' && (
        <div className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2.5">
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
              className="min-w-0 flex-1 h-7 rounded-ctl border border-edge-strong bg-surface/50 px-2.5 text-xs text-ink outline-none placeholder:text-muted/70"
              aria-label="天气联动城市"
            />
            <Button
              variant="primary"
              size="sm"
              leading={RefreshCw}
              loading={weatherLoading}
              disabled={!cityDraft.trim()}
              onClick={handleApplyCity}
              className="shrink-0"
            >
              同步
            </Button>
          </div>

          {weather && (
            <div className="flex items-center justify-between text-[11px] text-ink">
              <span className="inline-flex items-center gap-1.5">
                <CloudSun className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
                <span>
                  {weather.city} · {weather.conditionLabel} {weather.temperatureC}°C
                </span>
              </span>
              <span className="text-muted">{weather.isDay ? '白昼' : '夜间'}</span>
            </div>
          )}

          {weatherError && (
            <p className="text-[11px] text-danger">
              {weatherError}（已自动回退为本地时间色温）
            </p>
          )}

          <div className="pt-1">
            <TactileSwitch
              label="同时联动切换窗外风景与白噪音"
              size="sm"
              checked={settings.autoSceneWithWeather}
              onChange={(v) => updateSettings({ autoSceneWithWeather: v })}
            />
          </div>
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
              className={cn(
                'cs-tactile-press flex items-center gap-2 rounded-ctl border px-2.5 py-2 text-xs transition-colors',
                active
                  ? 'border-accent bg-selected text-ink font-medium'
                  : 'border-edge bg-transparent text-ink/85 hover:bg-hover',
              )}
            >
              <span
                className="w-4 h-4 rounded-full border shrink-0"
                // keep: dynamic — previews each theme swatch palette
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
