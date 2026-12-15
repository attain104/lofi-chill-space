import { useEffect, useState } from 'react';
import {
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
  describeEffectiveVoiceSource,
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

type VoiceRouteTab = 'A' | 'B' | 'C' | 'D';

const ROUTE_TABS: Array<{ value: VoiceRouteTab; label: string }> = [
  { value: 'A', label: 'A 免费' },
  { value: 'B', label: 'B 云端' },
  { value: 'C', label: 'C 本地' },
  { value: 'D', label: 'D 离线' },
];

const REST_METHOD_OPTIONS: Array<{ value: 'custom-post' | 'custom-get'; label: string }> = [
  { value: 'custom-post', label: 'POST JSON' },
  { value: 'custom-get', label: 'GET URL' },
];

const VOICE_SCOPE_OPTIONS: Array<{ value: 'per-pack' | 'global'; label: string }> = [
  { value: 'per-pack', label: '分角色独立声线' },
  { value: 'global', label: '统一全局声线' },
];

const PACK_TUNING_TABS: Array<{ value: 'xiaoyu' | 'eri'; label: string }> = [
  { value: 'xiaoyu', label: '小屿声线' },
  { value: 'eri', label: '绘里声线' },
];

const PREVIEW_EMOTIONS: Array<{ emotion: VoiceEmotion; label: string }> = [
  { emotion: 'warm', label: '温柔' },
  { emotion: 'cool', label: '冷静' },
  { emotion: 'whisper', label: '轻语' },
];

const PACK_PREVIEW_SAMPLES: Record<'xiaoyu' | 'eri', Partial<Record<VoiceEmotion, string>>> = {
  xiaoyu: {
    warm: '嗨，今天也在窗边开工吗？泡杯热茶，我们一起专注吧。',
    calm: '雨点落在玻璃窗上，我们按自己的节奏稳稳写完这一段。',
    cool: '先把眼前最重要的一件事列出来，剩下的我们慢慢解决。',
    whisper: '夜深了，台灯还暖着，累的话就早点合上笔记本休息哦。',
    happy: '太棒啦！这一轮番茄顺利完成，给自己点个头吧。',
  },
  eri: {
    warm: '这一轮收尾挺干净的，手边拿铁还温着，先歇两分钟吧。',
    calm: '音频正常，画面没掉帧。把注意力留给眼前这一帧就好。',
    cool: '高架桥上的雨刚停。耳机戴好，我们把这一段安静收完。',
    whisper: '写字楼的灯都暗得差不多了，收完这一步就去休息吧。',
    happy: '漂亮，这镜一次过，效率比预想的还要稳。',
  },
};

export function VoiceSettingsSection({
  palette,
  mode,
}: {
  palette: ThemePalette;
  mode: 'core' | 'advanced';
}) {
  void palette;
  const voice = useSpaceStore((s) => s.settings.voice);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const updateVoiceSettings = useSpaceStore((s) => s.updateVoiceSettings);
  const speechVolume = useAmbienceStore((s) => s.settings.speechVolume);
  const duckingRatio = useAmbienceStore((s) => s.settings.duckingRatio);
  const duckAmbient = useAmbienceStore((s) => s.settings.duckAmbient ?? false);
  const updateAmbienceSettings = useAmbienceStore((s) => s.updateSettings);

  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const [voiceNotice, setVoiceNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [voiceCacheCount, setVoiceCacheCount] = useState<number>(0);
  const [editingPack, setEditingPack] = useState<'xiaoyu' | 'eri'>(
    companionPack === 'eri' ? 'eri' : 'xiaoyu',
  );
  const [previewEmotion, setPreviewEmotion] = useState<VoiceEmotion>(
    companionPack === 'eri' ? 'cool' : 'warm',
  );

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  useEffect(() => {
    if (mode === 'advanced') void countVoiceCache().then(setVoiceCacheCount);
  }, [mode, voiceRuntime.speaking]);

  useEffect(() => {
    const nextPack = companionPack === 'eri' ? 'eri' : 'xiaoyu';
    setEditingPack(nextPack);
    setPreviewEmotion(nextPack === 'eri' ? 'cool' : 'warm');
  }, [companionPack]);

  const useIndependent = voice.useIndependentPackVoice !== false;
  const currentVendor: VoicePresetVendor =
    voice.presetVendor ??
    (voice.provider === 'offline-pack'
      ? 'offline-pack'
      : voice.provider === 'edge'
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
          useOverride: true,
          ...patch,
        },
      },
    });
  };

  const handleResetPackVoice = () => {
    updateVoiceSettings({
      perPackVoice: {
        ...(voice.perPackVoice ?? {}),
        [editingPack]: { ...DEFAULT_PER_PACK_VOICE[editingPack], useOverride: true },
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

  const handlePreviewVoice = async (emotionOverride?: VoiceEmotion) => {
    if (!emotionOverride && (voiceRuntime.speaking || voiceRuntime.loading)) {
      voiceEngine.stop();
      setVoiceNotice(null);
      return;
    }
    const chosenEmotion = emotionOverride ?? previewEmotion;
    setPreviewEmotion(chosenEmotion);
    setVoiceNotice(null);
    const targetPack: 'xiaoyu' | 'eri' = useIndependent
      ? editingPack
      : companionPack === 'eri'
        ? 'eri'
        : 'xiaoyu';
    const sampleText =
      PACK_PREVIEW_SAMPLES[targetPack][chosenEmotion] ??
      PACK_PREVIEW_SAMPLES[targetPack].warm ??
      '';
    const effective =
      voice.provider === 'off'
        ? { ...voice, enabled: true, provider: 'offline-pack' as const }
        : voice;
    // Play the built-in SiliconFlow CosyVoice2 offline clip whenever in offline-pack mode;
    // in live cloud/local/Edge modes, synthesize live so key & voice parameter changes are heard immediately.
    const useBuiltInPreviewClip = effective.provider === 'offline-pack';

    const res = await voiceEngine.speak(sampleText, effective, {
      force: true,
      packId: targetPack,
      emotion: chosenEmotion,
      dialogueClip: useBuiltInPreviewClip
        ? {
            packId: targetPack,
            dialogueId: targetPack === 'eri' ? 'eri-break-latte' : 'break-water',
          }
        : undefined,
      allowBrowserFallback: effective.provider === 'browser',
    });
    if (res.ok) {
      const sourceLabel =
        res.source === 'static'
          ? '内置硅基流动 CosyVoice2 离线包'
          : res.source === 'cache'
            ? '本地缓存秒播'
            : res.source === 'edge'
              ? '微软 Edge 增强 SSML'
              : res.source === 'http'
                ? activePreset.label
                : '系统内置语音';
      setVoiceNotice({
        kind: 'ok',
        text: `正在试听${targetPack === 'eri' ? '绘里' : '小屿'}（${sourceLabel}）`,
      });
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
  const targetPackName = (useIndependent ? editingPack : companionPack) === 'eri' ? '绘里' : '小屿';
  const currentEdgeVoiceId = useIndependent
    ? activePackOverride.edgeVoice || voice.edgeVoice
    : voice.edgeVoice;
  const currentPitch = useIndependent ? activePackOverride.pitch || voice.pitch || '+0Hz' : voice.pitch || '+0Hz';
  const currentRate = useIndependent ? activePackOverride.rate ?? voice.rate : voice.rate;
  const provenanceText = describeEffectiveVoiceSource(
    voice,
    useIndependent ? editingPack : companionPack === 'eri' ? 'eri' : 'xiaoyu',
  );

  const status = (
    voiceNotice && (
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
    )
  );

  const edgePresets = (
    <div className="grid grid-cols-2 gap-1.5">
      {EDGE_VOICE_PRESETS.map((preset) => {
        const active = currentEdgeVoiceId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            onClick={() =>
              useIndependent
                ? updatePackVoiceOverride({ edgeVoice: preset.id })
                : updateVoiceSettings({ edgeVoice: preset.id })
            }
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
  );

  if (mode === 'core') {
    const isOfflinePack = voice.provider === 'offline-pack';
    const isSiliconFlowLive =
      voice.provider === 'openai' && currentVendor === 'siliconflow-cosyvoice2';

    return (
      <div className="pt-3 border-t border-edge space-y-2.5">
        <TactileSwitch
          label="陪伴语音朗读"
          icon={Volume2}
          size="sm"
          checked={voiceEnabled}
          onChange={(nextEnabled) => {
            if (!nextEnabled) voiceEngine.stop();
            updateVoiceSettings({
              enabled: nextEnabled,
              provider: nextEnabled && voice.provider === 'off' ? 'offline-pack' : voice.provider,
              ...(nextEnabled && voice.provider === 'off'
                ? { presetVendor: 'offline-pack', enableStaticStoryPack: true }
                : {}),
            });
          }}
        />

        {voiceEnabled && (
          <div className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2.5">
            <TactileSwitch
              label="自动朗读对话气泡与互动台词"
              size="sm"
              checked={voice.autoSpeakBubbles}
              onChange={(v) => updateVoiceSettings({ autoSpeakBubbles: v })}
            />

            {/* Primary CosyVoice2 Mode Cards: Built-in Offline Pack vs SiliconFlow Live */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={isOfflinePack}
                onClick={() => handleSelectVendor('offline-pack')}
                className={cn(
                  'cs-tactile-press rounded-ctl border px-2 py-1.5 text-left transition-colors',
                  isOfflinePack
                    ? 'border-accent bg-surface/80 text-ink'
                    : 'border-edge bg-transparent text-ink/85 hover:bg-hover',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium truncate">内置离线语音</span>
                  <span className="text-[9.5px] px-1 rounded bg-selected text-accent-ink shrink-0">
                    免 Key
                  </span>
                </div>
                <div className="text-[10px] truncate mt-0.5 text-muted">
                  223 条 CosyVoice2
                </div>
              </button>

              <button
                type="button"
                aria-pressed={isSiliconFlowLive}
                onClick={() => handleSelectVendor('siliconflow-cosyvoice2')}
                className={cn(
                  'cs-tactile-press rounded-ctl border px-2 py-1.5 text-left transition-colors',
                  isSiliconFlowLive
                    ? 'border-accent bg-surface/80 text-ink'
                    : 'border-edge bg-transparent text-ink/85 hover:bg-hover',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium truncate">硅基流动实时</span>
                  <span className="text-[9.5px] px-1 rounded bg-selected text-accent-ink shrink-0">
                    全动态
                  </span>
                </div>
                <div className="text-[10px] truncate mt-0.5 text-muted">
                  CosyVoice2-0.5B
                </div>
              </button>
            </div>

            {isOfflinePack && (
              <p className="text-[10px] leading-relaxed text-muted">
                全剧情、闲聊、16 件道具与开场问候已内置硅基流动预录 MP3（0ms 秒播）；其余自定义动态台词仅字幕展示，不再播放机械系统音。
              </p>
            )}

            {isSiliconFlowLive && (
              <div className="space-y-1.5">
                <input
                  type="password"
                  value={voice.customApiKey}
                  onChange={(e) => updateVoiceSettings({ customApiKey: e.target.value })}
                  placeholder="粘贴硅基流动 API Key（仅存本机，不进备份）"
                  aria-label="硅基流动语音 API Key"
                  className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
                />
                <p className="text-[10px] leading-relaxed text-muted">
                  固定台词仍优先 0ms 秒播离线包；自建待办、日程与 AI 回复将实时调用硅基流动（小屿 anna / 绘里 claire）并本地缓存。
                </p>
              </div>
            )}

            {!isOfflinePack && !isSiliconFlowLive && (
              <div className="flex items-center justify-between gap-1.5 rounded bg-selected px-2 py-1 text-[10px] text-accent-ink">
                <span className="truncate" title={activePreset.label}>
                  当前高级引擎：{activePreset.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectVendor('offline-pack')}
                  className="shrink-0 underline underline-offset-2 hover:text-ink"
                >
                  切回离线包
                </button>
              </div>
            )}

            <AnalogSlider
              label="语音音量"
              min={0}
              max={1}
              step={0.05}
              value={speechVolume}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateAmbienceSettings({ speechVolume: v })}
            />

            <Button
              variant="primary"
              block
              size="sm"
              leading={voiceRuntime.speaking ? Square : Play}
              loading={voiceRuntime.loading}
              onClick={() => void handlePreviewVoice()}
            >
              {voiceRuntime.loading
                ? '合成中...'
                : voiceRuntime.speaking
                  ? '停止试听'
                  : `试听${targetPackName}声音`}
            </Button>
            {status}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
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

        {routeTab === 'D' ? (
          <div className="space-y-1.5">
            <TactileSwitch
              label="优先播放内置离线语音包（路线 D · 0ms 秒播）"
              size="sm"
              checked={voice.enableStaticStoryPack !== false}
              onChange={(v) => updateVoiceSettings({ enableStaticStoryPack: v })}
            />
            <p className="text-[10.5px] text-muted">
              内置台词优先使用离线录音，其余内容由当前引擎合成。选择此页不会切换引擎。
            </p>
          </div>
        ) : (
          <>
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
          </>
        )}
      </div>

      {/* Voice Scope (Per-Pack vs Unified Global) + Live Provenance Badge */}
      <div className="rounded-ctl border border-edge bg-surface/55 p-2 space-y-2">
        <div className="flex items-center justify-between gap-1.5 text-[11px] text-ink">
          <span className="inline-flex items-center gap-1.5">
            <UserRound className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            <span>声线作用域</span>
          </span>
          {useIndependent && (
            <Button
              variant="ghost"
              size="xs"
              leading={RotateCcw}
              onClick={handleResetPackVoice}
              title="重置当前角色默认推荐声线"
            >
              重置默认
            </Button>
          )}
        </div>

        <SegmentedControl
          value={useIndependent ? 'per-pack' : 'global'}
          onChange={(mode) =>
            updateVoiceSettings({ useIndependentPackVoice: mode === 'per-pack' })
          }
          options={VOICE_SCOPE_OPTIONS}
          variant="groove"
          size="xs"
          block
          aria-label="选择分角色独立声线或统一全局声线"
        />

        {useIndependent && (
          <SegmentedControl
            value={editingPack}
            onChange={(pack) => {
              setEditingPack(pack);
              setPreviewEmotion(pack === 'eri' ? 'cool' : 'warm');
            }}
            options={PACK_TUNING_TABS}
            variant="groove"
            size="xs"
            block
            aria-label="选择正在调校的伴学角色"
          />
        )}

        <div className="rounded border border-edge/80 bg-bg/70 px-2 py-1 text-[10px] leading-snug text-accent-ink">
          当前生效：{provenanceText}
        </div>
      </div>

      {/* Route A: Enhanced Edge Neural Voice Presets + Pitch + Style (edits active scope directly!) */}
      {voice.provider === 'edge' && (
        <div className="space-y-2">
          {useIndependent && edgePresets}
          <Select
            label={useIndependent ? `${targetPackName}音高` : '全局音高'}
            value={currentPitch}
            options={EDGE_PITCH_OPTIONS}
            onChange={(val) =>
              useIndependent
                ? updatePackVoiceOverride({ pitch: val })
                : updateVoiceSettings({ pitch: val })
            }
          />

          {useIndependent && (
            <Select
              label={`${targetPackName}默认语气`}
              value={activePackOverride.style || 'gentle'}
              options={EDGE_STYLE_OPTIONS}
              onChange={(val) => updatePackVoiceOverride({ style: val })}
            />
          )}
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
              value={
                useIndependent
                  ? (activePackOverride.customVoice ?? '')
                  : voice.customVoice
              }
              onChange={(e) =>
                useIndependent
                  ? updatePackVoiceOverride({ customVoice: e.target.value })
                  : updateVoiceSettings({ customVoice: e.target.value })
              }
              placeholder={useIndependent ? `${targetPackName}音色 ID（留空用全局）` : '音色 ID'}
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
              value={
                useIndependent
                  ? (activePackOverride.customVoice ?? '')
                  : voice.customVoice
              }
              onChange={(e) =>
                useIndependent
                  ? updatePackVoiceOverride({ customVoice: e.target.value })
                  : updateVoiceSettings({ customVoice: e.target.value })
              }
              placeholder={
                useIndependent ? `${targetPackName}音色 ID（留空用全局）` : '音色 / Speaker ID'
              }
              aria-label="TTS 音色或说话人 ID"
              className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
            />
          </div>

          {activePreset.route === 'C' && useIndependent && (
            <div className="space-y-1.5">
              <input
                value={activePackOverride.refAudioPath ?? ''}
                onChange={(e) => updatePackVoiceOverride({ refAudioPath: e.target.value })}
                placeholder={`${targetPackName}参考音频路径 {{ref_audio}}`}
                aria-label="本地克隆参考音频路径"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[10.5px] font-mono text-ink outline-none placeholder:text-muted/70"
              />
              <input
                value={activePackOverride.refText ?? ''}
                onChange={(e) => updatePackVoiceOverride({ refText: e.target.value })}
                placeholder={`${targetPackName}参考音频对应台词 {{ref_text}}`}
                aria-label="本地克隆参考音频文本"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[10.5px] text-ink outline-none placeholder:text-muted/70"
              />
            </div>
          )}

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
          label="说话时保持自然环境声（仅压低音乐）"
          size="sm"
          checked={!duckAmbient}
          onChange={(keepAmbient) => updateAmbienceSettings({ duckAmbient: !keepAmbient })}
        />
      </div>

      {/* Active Scope Rate & Ducking Ratio Sliders */}
      <div className="space-y-2.5 pt-0.5">
        <AnalogSlider
          label={useIndependent ? `${targetPackName}独立语速` : '统一语音语速'}
          min={0.76}
          max={1.3}
          step={0.02}
          value={currentRate}
          format={(v) => `${v.toFixed(2)}x`}
          onChange={(v) =>
            useIndependent
              ? updatePackVoiceOverride({ rate: v })
              : updateVoiceSettings({ rate: v })
          }
        />

        <AnalogSlider
          label="播报时背景乐保留比例（Ducking）"
          min={0.1}
          max={1}
          step={0.05}
          value={duckingRatio}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => updateAmbienceSettings({ duckingRatio: v })}
        />
      </div>

      {/* 3-Emotion A/B Preview & Local Cache Actions */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10.5px] text-muted">情绪试听对比：</span>
          <div className="flex items-center gap-1">
            {PREVIEW_EMOTIONS.map((item) => (
              <button
                key={item.emotion}
                type="button"
                onClick={() => void handlePreviewVoice(item.emotion)}
                className={cn(
                  'cs-tactile-press rounded-full border px-2 py-0.5 text-[10px] transition-colors',
                  previewEmotion === item.emotion
                    ? 'border-accent bg-selected text-accent-ink font-medium'
                    : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          {(voiceRuntime.speaking || voiceRuntime.loading) && (
            <Button size="xs" leading={Square} onClick={() => voiceEngine.stop()}>
              停止试听
            </Button>
          )}
          <Button
            variant="danger"
            size="xs"
            leading={Trash2}
            disabled={voiceCacheCount === 0}
            onClick={() => void handleClearVoiceCache()}
            title="清空本地已缓存的 AI 语音 MP3 文件"
          >
            清空缓存（{voiceCacheCount} 条）
          </Button>
        </div>
      </div>

      {status}
    </div>
  );
}
