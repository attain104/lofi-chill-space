import { useEffect, useState } from 'react';
import { Loader2, Play, Square, Trash2, Volume2 } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { clearVoiceCache, countVoiceCache } from '../../db';
import {
  EDGE_VOICE_PRESETS,
  voiceEngine,
  type VoiceRuntimeState,
} from '../../engines/voiceEngine';
import { useAmbienceStore, useSpaceStore } from '../../store';
import type { VoiceProvider } from '../../types';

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

export function VoiceSettingsSection({ palette }: { palette: ThemePalette }) {
  const voice = useSpaceStore((s) => s.settings.voice);
  const updateVoiceSettings = useSpaceStore((s) => s.updateVoiceSettings);
  const speechVolume = useAmbienceStore((s) => s.settings.speechVolume);
  const updateAmbienceSettings = useAmbienceStore((s) => s.updateSettings);

  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const [voiceNotice, setVoiceNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [voiceCacheCount, setVoiceCacheCount] = useState<number>(0);

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  useEffect(() => {
    void countVoiceCache().then(setVoiceCacheCount);
  }, []);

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

  return (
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
              provider: nextEnabled && voice.provider === 'off' ? 'edge' : voice.provider,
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
                        provider: voice.provider === 'custom-get' ? 'custom-get' : 'custom-post',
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
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[11px] outline-none"
                  style={{ borderColor: palette.border, color: palette.ink }}
                />
                <input
                  value={voice.customVoice}
                  onChange={(e) => updateVoiceSettings({ customVoice: e.target.value })}
                  placeholder="音色 ID"
                  aria-label="TTS 音色 ID"
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-[11px] outline-none"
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
  );
}
