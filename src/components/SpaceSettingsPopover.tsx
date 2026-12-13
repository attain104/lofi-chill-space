import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Clock,
  CloudSun,
  Database,
  Download,
  LampDesk,
  Loader2,
  Palette,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  UserRound,
  Volume2,
} from 'lucide-react';
import { SPACE_THEMES, type ThemePalette } from '../config/themes';
import {
  clearVoiceCache,
  countVoiceCache,
  exportLocalBackup,
  importLocalBackup,
  parseAndValidateBackup,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import {
  EDGE_VOICE_PRESETS,
  voiceEngine,
  type VoiceRuntimeState,
} from '../engines/voiceEngine';
import {
  DEFAULT_WEATHER_CITY,
  type WeatherSnapshot,
} from '../engines/weatherThemeEngine';
import {
  useAmbienceStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from '../store';
import type {
  CornerPosition,
  DeskLampMode,
  SpaceTheme,
  ThemeAutoMode,
  VoiceProvider,
} from '../types';
import { toLocalDateKey } from '../utils/date';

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

const VOICE_PROVIDER_OPTIONS: Array<{
  id: Exclude<VoiceProvider, 'off' | 'custom-get'>;
  label: string;
  hint: string;
}> = [
  { id: 'edge', label: 'Edge 神经音', hint: '免费免 Key · 微软高清中文女声（支持本地缓存）' },
  { id: 'openai', label: 'OpenAI 兼容', hint: '支持硅基流动 CosyVoice2 / OpenAI / 中转 API' },
  { id: 'custom-post', label: '本地 REST', hint: '直连 GPT-SoVITS / CosyVoice / IndexTTS 本地服务' },
  { id: 'browser', label: '系统语音', hint: '纯离线调用操作系统内置朗读引擎' },
];

const VOICE_PREVIEW_SAMPLE = '嗨，今天也在窗边开工吗？泡杯热茶，我们一起专注吧。';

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
  const updateVoiceSettings = useSpaceStore((s) => s.updateVoiceSettings);
  const timerSettings = useTimerStore((s) => s.settings);
  const updateTimerSettings = useTimerStore((s) => s.updateSettings);
  const speechVolume = useAmbienceStore((s) => s.settings.speechVolume);
  const updateAmbienceSettings = useAmbienceStore((s) => s.updateSettings);

  const [cityDraft, setCityDraft] = useState(settings.weatherCity || DEFAULT_WEATHER_CITY);
  const [backupNotice, setBackupNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const [voiceNotice, setVoiceNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [voiceCacheCount, setVoiceCacheCount] = useState<number>(0);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCityDraft(settings.weatherCity || DEFAULT_WEATHER_CITY);
  }, [settings.weatherCity]);

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  useEffect(() => {
    void countVoiceCache().then(setVoiceCacheCount);
  }, []);

  const voice = settings.voice;
  const activeProviderCard: Exclude<VoiceProvider, 'off' | 'custom-get'> =
    voice.provider === 'custom-get'
      ? 'custom-post'
      : voice.provider === 'off'
        ? 'edge'
        : voice.provider;

  const handlePreviewVoice = async () => {
    if (voiceRuntime.speaking || voiceRuntime.loading) {
      voiceEngine.stop();
      setVoiceNotice(null);
      return;
    }
    setVoiceNotice(null);
    const effective =
      voice.provider === 'off' ? { ...voice, enabled: true, provider: 'edge' as const } : voice;
    const res = await voiceEngine.speak(VOICE_PREVIEW_SAMPLE, effective, {
      force: true,
      allowBrowserFallback: effective.provider === 'browser',
    });
    void countVoiceCache().then(setVoiceCacheCount);
    if (res.ok) {
      const sourceLabel =
        res.source === 'cache'
          ? '本地缓存秒播'
          : res.source === 'edge'
            ? '微软 Edge 神经音'
            : res.source === 'http'
              ? '自定义 AI 语音接口'
              : '系统内置语音';
      setVoiceNotice({ kind: 'ok', text: `正在试听（${sourceLabel}）` });
    } else if (res.error) {
      setVoiceNotice({ kind: 'err', text: res.error });
    }
  };

  const handleClearVoiceCache = async () => {
    await clearVoiceCache();
    setVoiceCacheCount(0);
    setVoiceNotice({ kind: 'ok', text: '已清空本地 AI 语音缓存' });
  };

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
      useProductivityStore.getState().cancelPendingBuffers();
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

        {/* AI Companion Voice Settings */}
        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
          <label className="flex items-center justify-between cursor-pointer text-xs">
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
              <Volume2 className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              小屿 AI 语音朗读
            </span>
            <input
              type="checkbox"
              checked={voice.enabled && voice.provider !== 'off'}
              onChange={(e) => {
                const nextEnabled = e.target.checked;
                if (!nextEnabled) voiceEngine.stop();
                updateVoiceSettings({
                  enabled: nextEnabled,
                  provider:
                    nextEnabled && voice.provider === 'off' ? 'edge' : voice.provider,
                });
              }}
              className="rounded cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>

          {voice.enabled && voice.provider !== 'off' && (
            <div
              className="rounded-xl border p-3 space-y-2.5"
              style={{ borderColor: palette.border, backgroundColor: palette.bg }}
            >
              <label className="flex items-center justify-between cursor-pointer text-[11px]">
                <span style={{ color: palette.muted }}>自动朗读对话气泡与专注提醒</span>
                <input
                  type="checkbox"
                  checked={voice.autoSpeakBubbles}
                  onChange={(e) => updateVoiceSettings({ autoSpeakBubbles: e.target.checked })}
                  className="rounded cursor-pointer"
                  style={{ accentColor: palette.accent }}
                />
              </label>

              {/* Provider selector */}
              <div className="grid grid-cols-2 gap-1.5">
                {VOICE_PROVIDER_OPTIONS.map((opt) => {
                  const active = activeProviderCard === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVoiceNotice(null);
                        if (opt.id === 'custom-post') {
                          updateVoiceSettings({
                            provider:
                              voice.provider === 'custom-get' ? 'custom-get' : 'custom-post',
                          });
                        } else {
                          updateVoiceSettings({ provider: opt.id });
                        }
                      }}
                      className="rounded-lg border py-1.5 px-2 text-[11px] transition-colors truncate"
                      style={{
                        borderColor: active ? palette.accent : palette.border,
                        backgroundColor: active ? `${palette.accent}18` : 'transparent',
                        color: active ? palette.ink : palette.muted,
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-[10.5px] leading-relaxed" style={{ color: palette.muted }}>
                {VOICE_PROVIDER_OPTIONS.find((o) => o.id === activeProviderCard)?.hint}
              </p>

              {/* Edge Neural Voice Presets */}
              {voice.provider === 'edge' && (
                <div className="grid grid-cols-2 gap-1.5">
                  {EDGE_VOICE_PRESETS.map((preset) => {
                    const active = voice.edgeVoice === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateVoiceSettings({ edgeVoice: preset.id })}
                        title={preset.description}
                        className="rounded-lg border px-2 py-1.5 text-left transition-colors"
                        style={{
                          borderColor: active ? palette.accent : palette.border,
                          backgroundColor: active ? palette.surface : 'transparent',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium truncate">
                            {preset.label.split(' · ')[0]}
                          </span>
                          <span
                            className="text-[9.5px] px-1 rounded"
                            style={{
                              backgroundColor: `${palette.accent}1a`,
                              color: palette.accent,
                            }}
                          >
                            {preset.tag}
                          </span>
                        </div>
                        <div className="text-[10px] truncate mt-0.5" style={{ color: palette.muted }}>
                          {preset.label.split(' · ')[1]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* OpenAI-Compatible TTS Config */}
              {voice.provider === 'openai' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateVoiceSettings({
                          customEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
                          customModel: 'FunAudioLLM/CosyVoice2-0.5B',
                          customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
                        })
                      }
                      className="rounded-md border px-2 py-0.5 text-[10px] hover:bg-black/5"
                      style={{ borderColor: palette.border, color: palette.accent }}
                    >
                      填入硅基流动 CosyVoice2
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateVoiceSettings({
                          customEndpoint: 'https://api.openai.com/v1/audio/speech',
                          customModel: 'gpt-4o-mini-tts',
                          customVoice: 'nova',
                        })
                      }
                      className="rounded-md border px-2 py-0.5 text-[10px] hover:bg-black/5"
                      style={{ borderColor: palette.border, color: palette.muted }}
                    >
                      填入 OpenAI
                    </button>
                  </div>

                  <input
                    value={voice.customEndpoint}
                    onChange={(e) => updateVoiceSettings({ customEndpoint: e.target.value })}
                    placeholder="接口 URL（如 https://api.siliconflow.cn/v1/audio/speech）"
                    aria-label="OpenAI 兼容 TTS 接口地址"
                    className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[11px] outline-none"
                    style={{ borderColor: palette.border, color: palette.ink }}
                  />
                  <input
                    type="password"
                    value={voice.customApiKey}
                    onChange={(e) => updateVoiceSettings({ customApiKey: e.target.value })}
                    placeholder="API Key（仅保存在本地，不会随备份导出）"
                    aria-label="TTS API Key"
                    className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[11px] outline-none"
                    style={{ borderColor: palette.border, color: palette.ink }}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={voice.customModel}
                      onChange={(e) => updateVoiceSettings({ customModel: e.target.value })}
                      placeholder="模型名"
                      aria-label="TTS 模型名称"
                      className="w-full rounded-lg border bg-transparent px-2 py-1.5 text-[11px] outline-none"
                      style={{ borderColor: palette.border, color: palette.ink }}
                    />
                    <input
                      value={voice.customVoice}
                      onChange={(e) => updateVoiceSettings({ customVoice: e.target.value })}
                      placeholder="音色 ID"
                      aria-label="TTS 音色 ID"
                      className="w-full rounded-lg border bg-transparent px-2 py-1.5 text-[11px] outline-none"
                      style={{ borderColor: palette.border, color: palette.ink }}
                    />
                  </div>
                </div>
              )}

              {/* Local Custom REST (GPT-SoVITS / CosyVoice / IndexTTS) */}
              {(voice.provider === 'custom-post' || voice.provider === 'custom-get') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: palette.muted }}>请求方式</span>
                    <div className="inline-flex gap-1">
                      {(['custom-post', 'custom-get'] as const).map((m) => {
                        const active = voice.provider === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => updateVoiceSettings({ provider: m })}
                            className="rounded-md border px-2 py-0.5 text-[10.5px]"
                            style={{
                              borderColor: active ? palette.accent : palette.border,
                              backgroundColor: active ? palette.surface : 'transparent',
                            }}
                          >
                            {m === 'custom-post' ? 'POST JSON' : 'GET URL'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <input
                    value={voice.customEndpoint}
                    onChange={(e) => updateVoiceSettings({ customEndpoint: e.target.value })}
                    placeholder={
                      voice.provider === 'custom-get'
                        ? 'http://127.0.0.1:9880/tts?text={{text}}&text_lang=zh'
                        : 'http://127.0.0.1:9880/tts'
                    }
                    aria-label="本地 REST TTS 接口地址"
                    className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[11px] outline-none"
                    style={{ borderColor: palette.border, color: palette.ink }}
                  />
                  {voice.provider === 'custom-post' && (
                    <textarea
                      rows={2}
                      value={voice.customBodyTemplate}
                      onChange={(e) => updateVoiceSettings({ customBodyTemplate: e.target.value })}
                      placeholder='可选 JSON 模板，如 {"text":"{{text}}","text_lang":"zh"}（留空发默认字段）'
                      aria-label="自定义 POST JSON 模板"
                      className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[10.5px] font-mono outline-none resize-none"
                      style={{ borderColor: palette.border, color: palette.ink }}
                    />
                  )}
                </div>
              )}

              {/* Rate & Speech Volume Sliders */}
              <div className="space-y-2 pt-0.5">
                <label className="block">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span style={{ color: palette.muted }}>语音语速</span>
                    <span className="font-mono tabular-nums">{voice.rate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.76}
                    max={1.3}
                    step={0.02}
                    value={voice.rate}
                    onChange={(e) => updateVoiceSettings({ rate: Number(e.target.value) })}
                    className="cs-range w-full"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span style={{ color: palette.muted }}>语音音量（播报时自动压低背景乐）</span>
                    <span className="font-mono tabular-nums">{Math.round(speechVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={speechVolume}
                    onChange={(e) =>
                      updateAmbienceSettings({ speechVolume: Number(e.target.value) })
                    }
                    className="cs-range w-full"
                  />
                </label>
              </div>

              {/* Preview & Local Cache Actions */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handlePreviewVoice()}
                  className="cs-brass-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                  style={{ backgroundColor: palette.accent }}
                >
                  {voiceRuntime.loading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : voiceRuntime.speaking ? (
                    <Square className="w-3 h-3" />
                  ) : (
                    <Play className="w-3 h-3" />
                  )}
                  {voiceRuntime.loading
                    ? '合成中...'
                    : voiceRuntime.speaking
                      ? '停止试听'
                      : '试听小屿声音'}
                </button>

                <button
                  type="button"
                  disabled={voiceCacheCount === 0}
                  onClick={() => void handleClearVoiceCache()}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[10.5px] hover:bg-black/5 disabled:opacity-40"
                  style={{ borderColor: palette.border, color: palette.muted }}
                  title="清空本地已缓存的 AI 语音 MP3 文件"
                >
                  <Trash2 className="w-3 h-3" />
                  缓存 {voiceCacheCount} 条
                </button>
              </div>

              {voiceNotice && (
                <p
                  className="rounded-lg border px-2 py-1 text-[10.5px] leading-relaxed"
                  style={{
                    borderColor: voiceNotice.kind === 'ok' ? palette.accent : '#c85b45',
                    backgroundColor:
                      voiceNotice.kind === 'ok'
                        ? `${palette.accent}14`
                        : 'rgba(200, 91, 69, 0.12)',
                    color: voiceNotice.kind === 'ok' ? palette.ink : '#c85b45',
                  }}
                >
                  {voiceNotice.text}
                </p>
              )}
            </div>
          )}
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
