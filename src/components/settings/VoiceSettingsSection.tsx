import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Square,
  Trash2,
  UserRound,
  Volume2,
} from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { clearVoiceCache, countVoiceCache } from '../../db';
import {
  applyVoiceVendorPreset,
  DEFAULT_PER_PACK_VOICE,
  EDGE_PITCH_OPTIONS,
  EDGE_STYLE_OPTIONS,
  EDGE_VOICE_PRESETS,
  getVoiceVendorPreset,
  VOICE_VENDOR_PRESETS,
  voiceEngine,
  type VoiceRuntimeState,
} from '../../engines/voiceEngine';
import { useAmbienceStore, useSpaceStore } from '../../store';
import type { PerPackVoiceOverride, VoiceEmotion, VoicePresetVendor } from '../../types';
import { AnalogSlider, Button, cn, SegmentedControl, Select, TactileSwitch } from '../ui';

type VoiceRouteTab = 'A' | 'B' | 'C';

const ROUTE_TABS: Array<{ value: VoiceRouteTab; label: string }> = [
  { value: 'A', label: 'A 零配免费' },
  { value: 'B', label: 'B 云端高表现' },
  { value: 'C', label: 'C 本地开源' },
];

const REST_METHOD_OPTIONS: Array<{ value: 'custom-post' | 'custom-get'; label: string }> = [
  { value: 'custom-post', label: 'POST JSON' },
  { value: 'custom-get', label: 'GET URL' },
];

const PACK_TUNING_TABS: Array<{ value: 'xiaoyu' | 'eri'; label: string }> = [
  { value: 'xiaoyu', label: '小屿声线' },
  { value: 'eri', label: '绘里声线' },
];

const PACK_PREVIEW_SAMPLES: Record<'xiaoyu' | 'eri', { text: string; emotion: VoiceEmotion }> = {
  xiaoyu: {
    text: '嗨，今天也在窗边开工吗？泡杯热茶，我们一起专注吧。',
    emotion: 'warm',
  },
  eri: {
    text: '高架桥上的雨刚停。耳机戴好，我们把这一段安静收完。',
    emotion: 'cool',
  },
};

export function VoiceSettingsSection({ palette }: { palette: ThemePalette }) {
  void palette;
  const voice = useSpaceStore((s) => s.settings.voice);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const updateVoiceSettings = useSpaceStore((s) => s.updateVoiceSettings);
  const speechVolume = useAmbienceStore((s) => s.settings.speechVolume);
  const updateAmbienceSettings = useAmbienceStore((s) => s.updateSettings);

  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const [voiceNotice, setVoiceNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [voiceCacheCount, setVoiceCacheCount] = useState<number>(0);
  const [perPackOpen, setPerPackOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<'xiaoyu' | 'eri'>(
    companionPack === 'eri' ? 'eri' : 'xiaoyu',
  );

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  useEffect(() => {
    void countVoiceCache().then(setVoiceCacheCount);
  }, []);

  useEffect(() => {
    setEditingPack(companionPack === 'eri' ? 'eri' : 'xiaoyu');
  }, [companionPack]);

  const currentVendor: VoicePresetVendor =
    voice.presetVendor ??
    (voice.provider === 'edge'
      ? 'edge'
      : voice.provider === 'browser'
        ? 'browser'
        : voice.provider === 'openai'
          ? 'siliconflow-cosyvoice2'
          : 'gpt-sovits');

  const activePreset = getVoiceVendorPreset(currentVendor);
  const [routeTab, setRouteTab] = useState<VoiceRouteTab>(activePreset.route);

  useEffect(() => {
    setRouteTab(activePreset.route);
  }, [activePreset.route]);

  const visibleVendorPresets = VOICE_VENDOR_PRESETS.filter((p) => p.route === routeTab);

  const activePackOverride: PerPackVoiceOverride = {
    ...DEFAULT_PER_PACK_VOICE[editingPack],
    ...(voice.perPackVoice?.[editingPack] ?? {}),
  };

  const updatePackVoiceOverride = (patch: Partial<PerPackVoiceOverride>) => {
    updateVoiceSettings({
      perPackVoice: {
        ...(voice.perPackVoice ?? {}),
        [editingPack]: {
          ...activePackOverride,
          ...patch,
        },
      },
    });
  };

  const handleResetPackVoice = () => {
    updateVoiceSettings({
      perPackVoice: {
        ...(voice.perPackVoice ?? {}),
        [editingPack]: { ...DEFAULT_PER_PACK_VOICE[editingPack] },
      },
    });
    setVoiceNotice({
      kind: 'ok',
      text: `已恢复「${editingPack === 'eri' ? '绘里' : '小屿'}」默认推荐声线`,
    });
  };

  const handleSelectVendor = (vendorId: VoicePresetVendor) => {
    setVoiceNotice(null);
    updateVoiceSettings(applyVoiceVendorPreset(voice, vendorId));
  };

  const handlePreviewVoice = async () => {
    if (voiceRuntime.speaking || voiceRuntime.loading) {
      voiceEngine.stop();
      setVoiceNotice(null);
      return;
    }
    setVoiceNotice(null);
    const activePackKey: 'xiaoyu' | 'eri' = companionPack === 'eri' ? 'eri' : 'xiaoyu';
    const sample = PACK_PREVIEW_SAMPLES[activePackKey];
    const effective =
      voice.provider === 'off' ? { ...voice, enabled: true, provider: 'edge' as const } : voice;

    const res = await voiceEngine.speak(sample.text, effective, {
      force: true,
      packId: activePackKey,
      emotion: sample.emotion,
      allowBrowserFallback: effective.provider === 'browser',
    });
    void countVoiceCache().then(setVoiceCacheCount);
    if (res.ok) {
      const sourceLabel =
        res.source === 'static'
          ? '静态剧情语音包 (路线 D)'
          : res.source === 'cache'
            ? '本地缓存秒播'
            : res.source === 'edge'
              ? '微软 Edge 增强 SSML'
              : res.source === 'http'
                ? activePreset.label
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

  const voiceEnabled = voice.enabled && voice.provider !== 'off';
  const activeCompanionName = companionPack === 'eri' ? '绘里' : '小屿';

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <TactileSwitch
        label="AI 语音陪伴朗读"
        icon={Volume2}
        size="sm"
        checked={voiceEnabled}
        onChange={(nextEnabled) => {
          if (!nextEnabled) voiceEngine.stop();
          updateVoiceSettings({
            enabled: nextEnabled,
            provider: nextEnabled && voice.provider === 'off' ? 'edge' : voice.provider,
          });
        }}
      />

      {voiceEnabled && (
        <div className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2.5">
          <TactileSwitch
            label="自动朗读对话气泡与专注提醒"
            size="sm"
            checked={voice.autoSpeakBubbles}
            onChange={(v) => updateVoiceSettings({ autoSpeakBubbles: v })}
          />

          {/* ABCD Route Tabs */}
          <div className="space-y-1.5">
            <SegmentedControl
              value={routeTab}
              onChange={(nextRoute) => {
                setRouteTab(nextRoute);
                const firstInRoute = VOICE_VENDOR_PRESETS.find((p) => p.route === nextRoute);
                if (firstInRoute && activePreset.route !== nextRoute) {
                  handleSelectVendor(firstInRoute.id);
                }
              }}
              options={ROUTE_TABS}
              variant="groove"
              size="xs"
              block
              aria-label="选择 AI 语音升级路线"
            />

            {/* Vendor Preset Cards within active route */}
            <div className="grid grid-cols-2 gap-1.5">
              {visibleVendorPresets.map((preset) => {
                const active = activePreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => handleSelectVendor(preset.id)}
                    className={cn(
                      'cs-tactile-press rounded-ctl border px-2 py-1.5 text-left transition-colors',
                      active
                        ? 'border-accent bg-selected text-ink'
                        : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium truncate">{preset.label}</span>
                    </div>
                    <div className="text-[9.5px] text-accent-ink truncate mt-0.5">{preset.tag}</div>
                  </button>
                );
              })}
            </div>

            <p className="text-[10.5px] leading-relaxed text-muted">{activePreset.description}</p>
          </div>

          {/* Route A: Enhanced Edge Neural Voice Presets + Global Pitch */}
          {voice.provider === 'edge' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {EDGE_VOICE_PRESETS.map((preset) => {
                  const active = voice.edgeVoice === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateVoiceSettings({ edgeVoice: preset.id })}
                      title={preset.description}
                      className={cn(
                        'cs-tactile-press rounded-ctl border px-2 py-1.5 text-left transition-colors',
                        active
                          ? 'border-accent bg-surface/80 text-ink'
                          : 'border-edge bg-transparent text-ink/85 hover:bg-hover',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-medium truncate">
                          {preset.label.split(' · ')[0]}
                        </span>
                        <span className="text-[9.5px] px-1 rounded bg-selected text-accent-ink shrink-0">
                          {preset.tag}
                        </span>
                      </div>
                      <div className="text-[10px] truncate mt-0.5 text-muted">
                        {preset.label.split(' · ')[1]}
                      </div>
                    </button>
                  );
                })}
              </div>

              <Select
                label="全局音高"
                value={voice.pitch || '+0Hz'}
                options={EDGE_PITCH_OPTIONS}
                onChange={(val) => updateVoiceSettings({ pitch: val })}
              />
            </div>
          )}

          {/* Route B: OpenAI-Compatible Cloud Config */}
          {voice.provider === 'openai' && (
            <div className="space-y-2">
              <input
                value={voice.customEndpoint}
                onChange={(e) => updateVoiceSettings({ customEndpoint: e.target.value })}
                placeholder="接口 URL（如 https://api.siliconflow.cn/v1/audio/speech）"
                aria-label="OpenAI 兼容 TTS 接口地址"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
              />
              <input
                type="password"
                value={voice.customApiKey}
                onChange={(e) => updateVoiceSettings({ customApiKey: e.target.value })}
                placeholder="API Key（仅保存在本地，不会随备份导出）"
                aria-label="TTS API Key"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voice.customModel}
                  onChange={(e) => updateVoiceSettings({ customModel: e.target.value })}
                  placeholder="模型名"
                  aria-label="TTS 模型名称"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
                <input
                  value={voice.customVoice}
                  onChange={(e) => updateVoiceSettings({ customVoice: e.target.value })}
                  placeholder="音色 ID"
                  aria-label="TTS 音色 ID"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
              </div>
            </div>
          )}

          {/* Route B/C: Custom REST (Doubao / MiniMax / Fish / GPT-SoVITS / CosyVoice / IndexTTS) */}
          {(voice.provider === 'custom-post' || voice.provider === 'custom-get') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">请求方式</span>
                <SegmentedControl
                  value={voice.provider}
                  onChange={(m) => updateVoiceSettings({ provider: m })}
                  options={REST_METHOD_OPTIONS}
                  variant="groove"
                  size="xs"
                  aria-label="REST 请求方式"
                />
              </div>

              <input
                value={voice.customEndpoint}
                onChange={(e) => updateVoiceSettings({ customEndpoint: e.target.value })}
                placeholder={
                  voice.provider === 'custom-get'
                    ? 'http://127.0.0.1:9880/tts?text={{text}}&emotion={{emotion}}'
                    : 'http://127.0.0.1:9880/tts'
                }
                aria-label="自定义 REST TTS 接口地址"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
              />

              {activePreset.requiresApiKey && (
                <input
                  type="password"
                  value={voice.customApiKey}
                  onChange={(e) => updateVoiceSettings({ customApiKey: e.target.value })}
                  placeholder="API Key（Bearer Token，仅存本地）"
                  aria-label="云端 TTS API Key"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voice.customModel}
                  onChange={(e) => updateVoiceSettings({ customModel: e.target.value })}
                  placeholder="模型 ID"
                  aria-label="TTS 模型 ID"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
                <input
                  value={voice.customVoice}
                  onChange={(e) => updateVoiceSettings({ customVoice: e.target.value })}
                  placeholder="音色 / Speaker ID"
                  aria-label="TTS 音色或说话人 ID"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
              </div>

              {voice.provider === 'custom-post' && (
                <textarea
                  rows={2}
                  value={voice.customBodyTemplate}
                  onChange={(e) => updateVoiceSettings({ customBodyTemplate: e.target.value })}
                  placeholder='支持占位符：{{text}} {{emotion}} {{instruct}} {{voice}} {{ref_audio}} {{ref_text}}'
                  aria-label="自定义 POST JSON 模板"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[10.5px] font-mono text-ink outline-none resize-y placeholder:text-muted/70"
                />
              )}
            </div>
          )}

          {/* Per-Character Voice Tuning (小屿 / 绘里) */}
          <div className="rounded-ctl border border-edge bg-surface/50 p-2 space-y-2">
            <button
              type="button"
              onClick={() => setPerPackOpen((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] text-ink"
            >
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
                <span>分角色独立声线调校（小屿 / 绘里）</span>
              </span>
              {perPackOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-muted" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-muted" />
              )}
            </button>

            {perPackOpen && (
              <div className="space-y-2 pt-1 border-t border-edge">
                <div className="flex items-center justify-between gap-1.5">
                  <SegmentedControl
                    value={editingPack}
                    onChange={setEditingPack}
                    options={PACK_TUNING_TABS}
                    variant="groove"
                    size="xs"
                    aria-label="选择要调校的伴学角色"
                  />
                  <Button
                    variant="ghost"
                    size="xs"
                    leading={RotateCcw}
                    onClick={handleResetPackVoice}
                    title="重置该角色默认推荐声线"
                  >
                    默认
                  </Button>
                </div>

                {voice.provider === 'edge' ? (
                  <div className="space-y-1.5">
                    <Select
                      label="Edge 音色"
                      value={activePackOverride.edgeVoice || 'zh-CN-XiaoyiNeural'}
                      options={EDGE_VOICE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                      onChange={(val) => updatePackVoiceOverride({ edgeVoice: val })}
                    />
                    <Select
                      label="角色音高"
                      value={activePackOverride.pitch || '+0Hz'}
                      options={EDGE_PITCH_OPTIONS}
                      onChange={(val) => updatePackVoiceOverride({ pitch: val })}
                    />
                    <Select
                      label="默认语气"
                      value={activePackOverride.style || 'gentle'}
                      options={EDGE_STYLE_OPTIONS}
                      onChange={(val) => updatePackVoiceOverride({ style: val })}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      value={activePackOverride.customVoice ?? ''}
                      onChange={(e) => updatePackVoiceOverride({ customVoice: e.target.value })}
                      placeholder={`${editingPack === 'eri' ? '绘里' : '小屿'}专属音色 ID（留空用全局）`}
                      aria-label="角色专属音色 ID"
                      className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1 text-[11px] text-ink outline-none placeholder:text-muted/70"
                    />
                    {routeTab === 'C' && (
                      <>
                        <input
                          value={activePackOverride.refAudioPath ?? ''}
                          onChange={(e) => updatePackVoiceOverride({ refAudioPath: e.target.value })}
                          placeholder="参考音频路径 {{ref_audio}}（如 voices/eri_ref.wav）"
                          aria-label="本地克隆参考音频路径"
                          className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1 text-[10.5px] font-mono text-ink outline-none placeholder:text-muted/70"
                        />
                        <input
                          value={activePackOverride.refText ?? ''}
                          onChange={(e) => updatePackVoiceOverride({ refText: e.target.value })}
                          placeholder="参考音频对应台词 {{ref_text}}"
                          aria-label="本地克隆参考音频文本"
                          className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1 text-[10.5px] text-ink outline-none placeholder:text-muted/70"
                        />
                      </>
                    )}
                  </div>
                )}

                <AnalogSlider
                  label={`${editingPack === 'eri' ? '绘里' : '小屿'}独立语速`}
                  min={0.78}
                  max={1.26}
                  step={0.02}
                  value={activePackOverride.rate ?? voice.rate}
                  format={(v) => `${v.toFixed(2)}x`}
                  onChange={(v) => updatePackVoiceOverride({ rate: v })}
                />
              </div>
            )}
          </div>

          {/* ABCD Enhancement Feature Toggles */}
          <div className="space-y-1.5 pt-0.5">
            <TactileSwitch
              label="情绪语气增强（SSML / Instruct）"
              size="sm"
              checked={voice.enableEmotionStyle !== false}
              onChange={(v) => updateVoiceSettings({ enableEmotionStyle: v })}
            />
            <TactileSwitch
              label="长句流式切分与预取（无缝连读）"
              size="sm"
              checked={voice.enableSentenceStreaming !== false}
              onChange={(v) => updateVoiceSettings({ enableSentenceStreaming: v })}
            />
            <TactileSwitch
              label="优先播放静态剧情语音包（路线 D）"
              size="sm"
              checked={voice.enableStaticStoryPack !== false}
              onChange={(v) => updateVoiceSettings({ enableStaticStoryPack: v })}
            />
          </div>

          {/* Global Rate & Speech Volume Sliders */}
          <div className="space-y-2.5 pt-0.5">
            <AnalogSlider
              label="默认语音语速"
              min={0.76}
              max={1.3}
              step={0.02}
              value={voice.rate}
              format={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => updateVoiceSettings({ rate: v })}
            />

            <AnalogSlider
              label="语音音量（播报时自动压低背景乐）"
              min={0}
              max={1}
              step={0.05}
              value={speechVolume}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateAmbienceSettings({ speechVolume: v })}
            />
          </div>

          {/* Preview & Local Cache Actions */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Button
              variant="tonal"
              size="sm"
              leading={voiceRuntime.speaking ? Square : Play}
              loading={voiceRuntime.loading}
              onClick={() => void handlePreviewVoice()}
            >
              {voiceRuntime.loading
                ? '合成中...'
                : voiceRuntime.speaking
                  ? '停止试听'
                  : `试听${activeCompanionName}声音`}
            </Button>

            <Button
              variant="danger"
              size="xs"
              leading={Trash2}
              disabled={voiceCacheCount === 0}
              onClick={() => void handleClearVoiceCache()}
              title="清空本地已缓存的 AI 语音 MP3 文件"
            >
              缓存 {voiceCacheCount} 条
            </Button>
          </div>

          {voiceNotice && (
            <p
              className={cn(
                'rounded-ctl border px-2 py-1 text-[10.5px] leading-relaxed',
                voiceNotice.kind === 'ok'
                  ? 'border-accent/60 bg-selected text-ink'
                  : 'border-danger/60 bg-danger/10 text-danger',
              )}
            >
              {voiceNotice.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
