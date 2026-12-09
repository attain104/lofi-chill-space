import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Clock,
  CloudSun,
  Database,
  Download,
  LampDesk,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  UserRound,
} from 'lucide-react';
import { SPACE_THEMES, type ThemePalette } from '../config/themes';
import {
  exportLocalBackup,
  importLocalBackup,
  parseAndValidateBackup,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import {
  DEFAULT_WEATHER_CITY,
  type WeatherSnapshot,
} from '../engines/weatherThemeEngine';
import { useProductivityStore, useSpaceStore, useTimerStore } from '../store';
import type {
  CornerPosition,
  DeskLampMode,
  SpaceTheme,
  ThemeAutoMode,
} from '../types';
import { toLocalDateKey } from './ProductivityDrawer';

interface SpaceSettingsPopoverProps {
  palette: ThemePalette;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: (city: string) => void;
  onDataRestored: () => Promise<void>;
  onClose: () => void;
}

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

const LAMP_MODES: Array<{ id: DeskLampMode; label: string }> = [
  { id: 'auto', label: '自动' },
  { id: 'on', label: '常亮' },
  { id: 'off', label: '关闭' },
];

const CLOCK_POSITIONS: Array<{ id: CornerPosition; label: string }> = [
  { id: 'bottom-right', label: '右下角' },
  { id: 'bottom-left', label: '左下角' },
];

export function SpaceSettingsPopover({
  palette,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  onDataRestored,
  onClose,
}: SpaceSettingsPopoverProps) {
  const settings = useSpaceStore((s) => s.settings);
  const updateSettings = useSpaceStore((s) => s.updateSettings);
  const timerSettings = useTimerStore((s) => s.settings);
  const updateTimerSettings = useTimerStore((s) => s.updateSettings);

  const [cityDraft, setCityDraft] = useState(settings.weatherCity || DEFAULT_WEATHER_CITY);
  const [backupNotice, setBackupNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCityDraft(settings.weatherCity || DEFAULT_WEATHER_CITY);
  }, [settings.weatherCity]);

  const handleApplyCity = () => {
    const trimmed = cityDraft.trim() || DEFAULT_WEATHER_CITY;
    setCityDraft(trimmed);
    updateSettings({ weatherCity: trimmed, themeAutoMode: 'weather' });
    onRefreshWeather(trimmed);
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const prod = useProductivityStore.getState();
      await Promise.all([
        prod.flushFocus(),
        prod.flushMemos(),
        prod.flushDiaries(),
        sessionTracker.flush(true),
      ]);
      const payload = await exportLocalBackup({
        spaceSettings: settings,
        timerSettings,
      });
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const filename = `lofi-chill-space-backup-${toLocalDateKey()}.json`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setBackupNotice({
        kind: 'ok',
        text: `已导出 ${filename}（${payload.data.sessions.length} 条记录 · ${payload.data.todos.length} 条待办 · ${payload.data.diaries.length} 篇日记）`,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导出备份失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const text = await file.text();
      const payload = parseAndValidateBackup(text);
      const summary = await importLocalBackup(payload);

      if (payload.preferences?.spaceSettings) {
        updateSettings(payload.preferences.spaceSettings);
      }
      if (payload.preferences?.timerSettings) {
        updateTimerSettings(payload.preferences.timerSettings);
      }

      await onDataRestored();
      setBackupNotice({
        kind: 'ok',
        text: `已恢复 ${summary.sessionsCount} 条专注记录、${summary.todosCount} 条待办、${summary.memosCount} 条便签、${summary.diariesCount} 篇日记`,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导入备份失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="空间氛围与偏好设置"
        className="cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11rem)] overflow-y-auto rounded-2xl border p-5 backdrop-blur-xl space-y-4"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" style={{ color: palette.accent }} />
          <h2 className="font-serif text-[15px] font-medium tracking-wider">空间与氛围设置</h2>
        </div>

        {/* Auto Theme Mode: Manual / Time / Weather */}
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

        {/* Companion & Lamp */}
        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
          <label className="flex items-center justify-between cursor-pointer text-xs">
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
              <UserRound className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              书桌伙伴「小屿」在席
            </span>
            <input
              type="checkbox"
              checked={settings.companionVisible}
              onChange={(e) => updateSettings({ companionVisible: e.target.checked })}
              className="rounded cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>

          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
              <LampDesk className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              黄铜台灯
            </span>
            <div className="inline-flex gap-1">
              {LAMP_MODES.map((m) => {
                const active = settings.deskLampMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateSettings({ deskLampMode: m.id })}
                    className="rounded-md border px-2 py-0.5 text-[11px]"
                    style={{
                      borderColor: active ? palette.accent : palette.border,
                      backgroundColor: active ? palette.bg : 'transparent',
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Clock & Idle Fade */}
        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
              <Clock className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              时钟卡片位置
            </span>
            <div className="inline-flex gap-1">
              {CLOCK_POSITIONS.map((pos) => {
                const active = settings.clockPosition === pos.id;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => updateSettings({ clockPosition: pos.id })}
                    className="rounded-md border px-2 py-0.5 text-[11px]"
                    style={{
                      borderColor: active ? palette.accent : palette.border,
                      backgroundColor: active ? palette.bg : 'transparent',
                    }}
                  >
                    {pos.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span style={{ color: palette.muted }}>静默自动淡出（0 为常显）</span>
              <span className="font-mono tabular-nums">
                {settings.idleFadeSeconds > 0 ? `${settings.idleFadeSeconds} 秒` : '常显'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={20}
              step={2}
              value={settings.idleFadeSeconds}
              onChange={(e) => updateSettings({ idleFadeSeconds: Number(e.target.value) })}
              className="cs-range w-full"
            />
          </label>
        </div>

        {/* Local Data JSON Backup & Restore */}
        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
          <div className="flex items-center gap-1.5 text-xs" style={{ color: palette.muted }}>
            <Database className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            <span>本地数据备份与迁移</span>
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void handleImportBackup(e);
            }}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleExportBackup()}
              className="cs-tactile-press inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs hover:bg-black/5 disabled:opacity-50"
              style={{ borderColor: palette.border }}
            >
              <Download className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              导出 JSON
            </button>
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => importInputRef.current?.click()}
              className="cs-tactile-press inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs hover:bg-black/5 disabled:opacity-50"
              style={{ borderColor: palette.border }}
            >
              <Upload className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              导入恢复
            </button>
          </div>

          <p className="text-[10.5px] leading-relaxed" style={{ color: palette.muted }}>
            纯本地存储，备份含专注记录、待办、便签、日记、羁绊与成就（不含本地导入的大体积音频/壁纸）。
          </p>

          {backupNotice && (
            <p
              className="rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed"
              style={{
                borderColor: backupNotice.kind === 'ok' ? palette.accent : '#c85b45',
                backgroundColor:
                  backupNotice.kind === 'ok' ? `${palette.accent}14` : 'rgba(200, 91, 69, 0.12)',
                color: backupNotice.kind === 'ok' ? palette.ink : '#c85b45',
              }}
            >
              {backupNotice.text}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
