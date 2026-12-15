import { invoke } from '@tauri-apps/api/core';
import { getCachedVoiceClip, putCachedVoiceClip } from '../db';
import type {
  CompanionPackId,
  PerPackVoiceOverride,
  VoiceEmotion,
  VoicePresetVendor,
  VoiceProvider,
  VoiceSettings,
} from '../types';
import { isDesktopRuntime } from '../utils/desktopWindow';
import { audioEngine } from './audioEngine';

export interface EdgeVoicePreset {
  id: string;
  label: string;
  tag: string;
  description: string;
}

export const EDGE_VOICE_PRESETS: EdgeVoicePreset[] = [
  {
    id: 'zh-CN-XiaoxiaoNeural',
    label: '晓晓 · 温暖自然',
    tag: '推荐',
    description: '微软旗舰多情绪中文神经音，自然细腻，支持温柔/平静/轻语等全套语气',
  },
  {
    id: 'zh-TW-HsiaoChenNeural',
    label: '晓臻 · 软糯轻语',
    tag: '治愈',
    description: '语调柔和舒缓，深夜和雨天特别解压',
  },
  {
    id: 'zh-CN-XiaoyiNeural',
    label: '晓伊 · 明亮少女',
    tag: '轻快',
    description: '清甜明快的少女音色，适合活泼轻快的节奏',
  },
  {
    id: 'zh-CN-YunxiNeural',
    label: '云希 · 温和少年',
    tag: '清澈',
    description: '干净沉稳的清澈声线，适合换换风格',
  },
];

export const EDGE_PITCH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '-6Hz', label: '-6Hz 沉静低音' },
  { value: '-4Hz', label: '-4Hz 冷静微低（绘里推荐）' },
  { value: '-2Hz', label: '-2Hz 柔和微沉' },
  { value: '+0Hz', label: '+0Hz 自然原声' },
  { value: '+2Hz', label: '+2Hz 轻盈微亮（小屿推荐）' },
  { value: '+4Hz', label: '+4Hz 明亮清甜' },
];

export const EDGE_STYLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'gentle', label: '轻柔温柔 (gentle)' },
  { value: 'calm', label: '平静克制 (calm)' },
  { value: 'cheerful', label: '明快愉悦 (cheerful)' },
  { value: 'affectionate', label: '温暖鼓励 (affectionate)' },
  { value: 'whispering', label: '轻声耳语 (whispering)' },
  { value: 'general', label: '标准中性 (general)' },
];

export const DEFAULT_PER_PACK_VOICE: Record<'xiaoyu' | 'eri', PerPackVoiceOverride> = {
  xiaoyu: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    rate: 0.96,
    pitch: '+2Hz',
    style: 'gentle',
  },
  eri: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    rate: 0.94,
    pitch: '-4Hz',
    style: 'calm',
  },
};

export interface VoiceVendorPreset {
  id: VoicePresetVendor;
  route: 'A' | 'B' | 'C';
  routeLabel: string;
  label: string;
  tag: string;
  description: string;
  provider: Exclude<VoiceProvider, 'off'>;
  defaultEndpoint: string;
  defaultModel: string;
  defaultVoice: string;
  defaultBodyTemplate: string;
  requiresApiKey: boolean;
  supportsEmotion: boolean;
  recommendedPerPack?: Partial<Record<'xiaoyu' | 'eri', PerPackVoiceOverride>>;
}

export const VOICE_VENDOR_PRESETS: VoiceVendorPreset[] = [
  // Default Route: Built-in SiliconFlow CosyVoice2 Offline Pack (0ms, zero Edge/system speech)
  {
    id: 'offline-pack',
    route: 'A',
    routeLabel: '路线 A · 内置免 Key',
    label: '内置 CosyVoice2 离线包',
    tag: '推荐 · 免 Key',
    description:
      '内置 223 条硅基流动 CosyVoice2 预录语音（剧情 / 闲聊 / 道具 / 专注开场），0ms 秒播，不再播放机械 Edge/系统音',
    provider: 'offline-pack',
    defaultEndpoint: '',
    defaultModel: 'FunAudioLLM/CosyVoice2-0.5B',
    defaultVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
    defaultBodyTemplate: '',
    requiresApiKey: false,
    supportsEmotion: false,
  },
  // Optional Route A: Enhanced Edge Neural SSML (opt-in under Advanced)
  {
    id: 'edge',
    route: 'A',
    routeLabel: '路线 A · 零配免费',
    label: 'Edge 神经音 (可选兜底)',
    tag: '免费免 Key',
    description: '微软中文在线神经音，仅在手动选择时用于补全动态台词',
    provider: 'edge',
    defaultEndpoint: '',
    defaultModel: '',
    defaultVoice: 'zh-CN-XiaoxiaoNeural',
    defaultBodyTemplate: '',
    requiresApiKey: false,
    supportsEmotion: true,
    recommendedPerPack: DEFAULT_PER_PACK_VOICE,
  },
  // Route B: Cloud High-Expressiveness Neural TTS
  {
    id: 'siliconflow-cosyvoice2',
    route: 'B',
    routeLabel: '路线 B · 云端高表现',
    label: '硅基流动 CosyVoice2',
    tag: '高性价比',
    description: '国内直连低延迟，自然气口与陪伴感极佳，支持 OpenAI 语音接口格式',
    provider: 'openai',
    defaultEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
    defaultModel: 'FunAudioLLM/CosyVoice2-0.5B',
    defaultVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
    defaultBodyTemplate: '',
    requiresApiKey: true,
    supportsEmotion: true,
    recommendedPerPack: {
      xiaoyu: { customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna', rate: 0.98 },
      eri: { customVoice: 'FunAudioLLM/CosyVoice2-0.5B:claire', rate: 0.96 },
    },
  },
  {
    id: 'doubao-seed',
    route: 'B',
    routeLabel: '路线 B · 云端高表现',
    label: '豆包 Seed-TTS',
    tag: '拟人情绪',
    description: '字节火山高拟真中文情绪语音（可填中转网关或自建代理地址）',
    provider: 'custom-post',
    defaultEndpoint: 'https://openspeech.bytedance.com/api/v1/tts',
    defaultModel: 'seed-tts-2.0',
    defaultVoice: 'zh_female_wanwanxiaohe_moon_bigtts',
    defaultBodyTemplate:
      '{"model":"{{model}}","text":"{{text}}","voice_type":"{{voice}}","emotion":"{{emotion}}","speed_ratio":{{speed}},"encoding":"mp3"}',
    requiresApiKey: true,
    supportsEmotion: true,
    recommendedPerPack: {
      xiaoyu: { customVoice: 'zh_female_wanwanxiaohe_moon_bigtts', rate: 0.98 },
      eri: { customVoice: 'zh_female_shuangkuaisisi_moon_bigtts', rate: 0.96 },
    },
  },
  {
    id: 'minimax-speech',
    route: 'B',
    routeLabel: '路线 B · 云端高表现',
    label: 'MiniMax Speech',
    tag: '细腻情感',
    description: 'MiniMax 高表现力中文人声，情绪细腻、对话停顿自然',
    provider: 'custom-post',
    defaultEndpoint: 'https://api.minimax.chat/v1/t2a_v2',
    defaultModel: 'speech-02-hd',
    defaultVoice: 'female-shaonv',
    defaultBodyTemplate:
      '{"model":"{{model}}","text":"{{text}}","voice_setting":{"voice_id":"{{voice}}","speed":{{speed}},"emotion":"{{emotion}}"},"audio_setting":{"format":"mp3"}}',
    requiresApiKey: true,
    supportsEmotion: true,
    recommendedPerPack: {
      xiaoyu: { customVoice: 'female-shaonv', rate: 0.98 },
      eri: { customVoice: 'female-yujie', rate: 0.96 },
    },
  },
  {
    id: 'fish-audio',
    route: 'B',
    routeLabel: '路线 B · 云端高表现',
    label: 'Fish Audio',
    tag: '动漫声线',
    description: 'Fish Speech 云端/社区定制二次元与轻语声线，支持自定义 reference_id',
    provider: 'custom-post',
    defaultEndpoint: 'https://api.fish.audio/v1/tts',
    defaultModel: 'speech-1.6',
    defaultVoice: '7f92f8afb8ec43bf81429cc1c9199cb1',
    defaultBodyTemplate:
      '{"text":"{{text}}","reference_id":"{{voice}}","format":"mp3","emotion":"{{emotion}}"}',
    requiresApiKey: true,
    supportsEmotion: true,
  },
  {
    id: 'openai-custom',
    route: 'B',
    routeLabel: '路线 B · 云端高表现',
    label: 'OpenAI / 兼容网关',
    tag: '通用',
    description: '支持 OpenAI gpt-4o-mini-tts（含语气 instructions）及各类兼容中转',
    provider: 'openai',
    defaultEndpoint: 'https://api.openai.com/v1/audio/speech',
    defaultModel: 'gpt-4o-mini-tts',
    defaultVoice: 'nova',
    defaultBodyTemplate: '',
    requiresApiKey: true,
    supportsEmotion: true,
  },
  // Route C: Local High-Fidelity Open-Source TTS
  {
    id: 'gpt-sovits',
    route: 'C',
    routeLabel: '路线 C · 本地开源克隆',
    label: 'GPT-SoVITS 本地',
    tag: '声音克隆',
    description: '本机私有推理，支持按角色配置参考音频 {{ref_audio}} 与参考文本 {{ref_text}}',
    provider: 'custom-post',
    defaultEndpoint: 'http://127.0.0.1:9880/tts',
    defaultModel: 'gpt-sovits-v2',
    defaultVoice: 'default',
    defaultBodyTemplate:
      '{"text":"{{text}}","text_lang":"zh","ref_audio_path":"{{ref_audio}}","prompt_text":"{{ref_text}}","prompt_lang":"zh","emotion":"{{emotion}}","speed_factor":{{speed}},"media_type":"mp3"}',
    requiresApiKey: false,
    supportsEmotion: true,
  },
  {
    id: 'cosyvoice-local',
    route: 'C',
    routeLabel: '路线 C · 本地开源克隆',
    label: 'CosyVoice2 本地',
    tag: '指令控情',
    description: '本机运行 CosyVoice2，支持自然语言情绪指令 {{instruct}} 与零样本音色复刻',
    provider: 'custom-post',
    defaultEndpoint: 'http://127.0.0.1:50000/inference_instruct2',
    defaultModel: 'cosyvoice2-0.5b',
    defaultVoice: 'xiaoyu',
    defaultBodyTemplate:
      '{"tts_text":"{{text}}","instruct_text":"{{instruct}}","spk_id":"{{voice}}","prompt_wav":"{{ref_audio}}","prompt_text":"{{ref_text}}"}',
    requiresApiKey: false,
    supportsEmotion: true,
  },
  {
    id: 'indextts-local',
    route: 'C',
    routeLabel: '路线 C · 本地开源克隆',
    label: 'IndexTTS 本地',
    tag: '低幻觉',
    description: 'B站开源 IndexTTS 本地 API，中文断句准确、情绪稳定',
    provider: 'custom-post',
    defaultEndpoint: 'http://127.0.0.1:7860/api/tts',
    defaultModel: 'indextts-1.5',
    defaultVoice: 'default',
    defaultBodyTemplate:
      '{"text":"{{text}}","emotion":"{{emotion}}","speaker":"{{voice}}","ref_audio":"{{ref_audio}}","ref_text":"{{ref_text}}","speed":{{speed}}}',
    requiresApiKey: false,
    supportsEmotion: true,
  },
  // System Offline Fallback
  {
    id: 'browser',
    route: 'A',
    routeLabel: '系统离线兜底',
    label: '操作系统内置语音',
    tag: '纯离线',
    description: '不依赖网络或外部接口，直接调用系统内置语音朗读',
    provider: 'browser',
    defaultEndpoint: '',
    defaultModel: '',
    defaultVoice: '',
    defaultBodyTemplate: '',
    requiresApiKey: false,
    supportsEmotion: false,
  },
];

export function getVoiceVendorPreset(vendor?: VoicePresetVendor): VoiceVendorPreset {
  return (
    VOICE_VENDOR_PRESETS.find((p) => p.id === vendor) ?? VOICE_VENDOR_PRESETS[0]!
  );
}

export function applyVoiceVendorPreset(
  current: VoiceSettings,
  vendor: VoicePresetVendor,
): Partial<VoiceSettings> {
  const preset = getVoiceVendorPreset(vendor);
  const patch: Partial<VoiceSettings> = {
    presetVendor: preset.id,
    provider: preset.provider,
  };

  if (preset.provider === 'offline-pack') {
    patch.enableStaticStoryPack = true;
  } else if (preset.provider === 'edge') {
    patch.edgeVoice = current.edgeVoice || preset.defaultVoice;
  } else if (preset.provider === 'openai' || preset.provider === 'custom-post') {
    patch.customEndpoint = preset.defaultEndpoint;
    patch.customModel = preset.defaultModel;
    patch.customVoice = preset.defaultVoice;
    patch.customBodyTemplate = preset.defaultBodyTemplate;
  }

  if (preset.recommendedPerPack) {
    const mergedPerPack: Record<string, PerPackVoiceOverride> = {
      ...(current.perPackVoice ?? {}),
    };
    for (const [packKey, rec] of Object.entries(preset.recommendedPerPack)) {
      if (!rec) continue;
      mergedPerPack[packKey] = {
        ...mergedPerPack[packKey],
        ...(preset.provider === 'edge'
          ? {
              edgeVoice: mergedPerPack[packKey]?.edgeVoice || rec.edgeVoice,
              pitch: mergedPerPack[packKey]?.pitch || rec.pitch,
              style: mergedPerPack[packKey]?.style || rec.style,
              rate: mergedPerPack[packKey]?.rate ?? rec.rate,
            }
          : {
              customVoice: rec.customVoice ?? mergedPerPack[packKey]?.customVoice,
              rate: mergedPerPack[packKey]?.rate ?? rec.rate,
            }),
      };
    }
    patch.perPackVoice = mergedPerPack;
  }

  return patch;
}

export interface VoiceRuntimeState {
  speaking: boolean;
  loading: boolean;
  activeText: string | null;
  lastError: string | null;
}

export interface StoryClipRef {
  packId: string;
  chapterId: string;
  lineIndex: number;
  choiceIndex?: number;
  replyIndex?: number;
}

export interface BubbleClipRef {
  packId: string;
  dialogueId: string;
  replyChoiceIndex?: number;
}

export interface SpeakOptions {
  /** Bypass settings.enabled check (e.g. manual replay, preview button, or StoryModal toggle) */
  force?: boolean;
  /** Active companion persona ID for per-character voice & pitch tuning */
  packId?: CompanionPackId;
  /** Target vocal emotion for SSML style / cloud instruct / local emotion prompt */
  emotion?: VoiceEmotion;
  /** Optional static pre-rendered story clip reference (Route D) */
  storyClip?: StoryClipRef;
  /** Optional static pre-rendered daily bubble/reply clip reference (Route D) */
  dialogueClip?: BubbleClipRef;
  /** Fall back to browser window.speechSynthesis if online neural synthesis fails */
  allowBrowserFallback?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface SpeakResult {
  ok: boolean;
  source: 'static' | 'cache' | 'edge' | 'http' | 'browser' | 'skipped';
  error?: string;
}

export interface ResolvedVoiceConfig {
  settings: VoiceSettings;
  packId?: CompanionPackId;
  usedPackOverride: boolean;
  emotion: VoiceEmotion;
  pitch: string;
  edgeStyle?: string;
  edgeStyleDegree?: number;
  instruct?: string;
  refAudioPath?: string;
  refText?: string;
}

interface TtsAudioPayload {
  mimeType: string;
  audioBase64: string;
}

export function mapVoiceEmotionToEdgeStyle(
  emotion: VoiceEmotion,
): { style: string; styleDegree: number } {
  switch (emotion) {
    case 'warm':
      return { style: 'gentle', styleDegree: 1.1 };
    case 'calm':
      return { style: 'calm', styleDegree: 1.0 };
    case 'happy':
      return { style: 'cheerful', styleDegree: 1.05 };
    case 'cool':
      return { style: 'calm', styleDegree: 0.9 };
    case 'whisper':
      return { style: 'whispering', styleDegree: 1.05 };
    case 'encouraging':
      return { style: 'affectionate', styleDegree: 1.05 };
    case 'neutral':
    default:
      return { style: 'general', styleDegree: 1.0 };
  }
}

export function mapVoiceEmotionToInstruct(emotion: VoiceEmotion): string | undefined {
  switch (emotion) {
    case 'warm':
      return '用温柔、轻缓、有陪伴感的自然女声朗读';
    case 'calm':
      return '用平静、舒缓、放松的语气朗读';
    case 'happy':
      return '用轻快、带着笑意但不过度夸张的语气朗读';
    case 'cool':
      return '用冷静、克制、略带低沉和疏离感的自然语气朗读';
    case 'whisper':
      return '用轻柔低声、贴近耳边但不含糊的轻语方式朗读';
    case 'encouraging':
      return '用温和、真诚且笃定的鼓励口吻朗读';
    case 'neutral':
    default:
      return undefined;
  }
}

/**
 * Resolves effective voice parameters by overlaying per-character pack settings
 * and emotion style tuning without mutating the source VoiceSettings object.
 */
export function resolveEffectiveVoiceSettings(
  settings: VoiceSettings,
  packId?: CompanionPackId,
  emotion?: VoiceEmotion,
): ResolvedVoiceConfig {
  const rawPackOverride = packId ? settings.perPackVoice?.[packId] : undefined;
  const allowPackOverride =
    settings.useIndependentPackVoice !== false && rawPackOverride?.useOverride !== false;
  const packOverride = allowPackOverride ? rawPackOverride : undefined;
  const usedPackOverride = Boolean(packOverride);
  const resolvedPitch = (packOverride?.pitch || settings.pitch || '+0Hz').trim() || '+0Hz';
  const resolvedRate =
    typeof packOverride?.rate === 'number' && Number.isFinite(packOverride.rate)
      ? packOverride.rate
      : settings.rate;
  const resolvedEdgeVoice =
    (packOverride?.edgeVoice && packOverride.edgeVoice.trim()) ||
    settings.edgeVoice ||
    'zh-CN-XiaoxiaoNeural';
  const resolvedCustomVoice =
    (packOverride?.customVoice && packOverride.customVoice.trim()) || settings.customVoice;

  const effectiveSettings: VoiceSettings = {
    ...settings,
    edgeVoice: resolvedEdgeVoice,
    customVoice: resolvedCustomVoice,
    rate: resolvedRate,
    pitch: resolvedPitch,
  };

  const resolvedEmotion: VoiceEmotion = emotion ?? 'neutral';
  const emotionEnabled = settings.enableEmotionStyle !== false;

  let edgeStyle: string | undefined;
  let edgeStyleDegree: number | undefined;
  let instruct: string | undefined;

  if (emotionEnabled) {
    if (emotion && emotion !== 'neutral') {
      const mapped = mapVoiceEmotionToEdgeStyle(emotion);
      if (mapped.style !== 'general') {
        edgeStyle = mapped.style;
        edgeStyleDegree = mapped.styleDegree;
      }
      instruct = mapVoiceEmotionToInstruct(emotion);
    } else if (packOverride?.style && packOverride.style.trim() && packOverride.style !== 'general') {
      edgeStyle = packOverride.style.trim();
      edgeStyleDegree = 1.0;
    }
  }

  return {
    settings: effectiveSettings,
    packId,
    usedPackOverride,
    emotion: resolvedEmotion,
    pitch: resolvedPitch,
    edgeStyle,
    edgeStyleDegree,
    instruct,
    refAudioPath: packOverride?.refAudioPath?.trim() || undefined,
    refText: packOverride?.refText?.trim() || undefined,
  };
}

/**
 * Produces a concise human-readable provenance badge showing exactly which
 * voice/pitch/rate settings are active for a character (prevents invisible override confusion).
 */
export function describeEffectiveVoiceSource(
  settings: VoiceSettings,
  packId?: CompanionPackId,
  emotion?: VoiceEmotion,
): string {
  const resolved = resolveEffectiveVoiceSettings(settings, packId, emotion);
  const charLabel = packId === 'eri' ? '绘里' : '小屿';
  if (resolved.settings.provider === 'offline-pack') {
    return `${charLabel} · 内置 CosyVoice2 离线语音包（0ms 秒播）`;
  }
  const modeLabel = resolved.usedPackOverride ? '独立声线' : '继承全局';
  const providerLabel =
    resolved.settings.provider === 'edge'
      ? (EDGE_VOICE_PRESETS.find((p) => p.id === resolved.settings.edgeVoice)?.label.split(' · ')[0] ??
        resolved.settings.edgeVoice)
      : resolved.settings.provider === 'browser'
        ? '系统内置'
        : resolved.settings.customVoice || '自定义接口';
  const rateText = `${resolved.settings.rate.toFixed(2)}x`;
  if (resolved.settings.provider === 'edge') {
    return `${charLabel} · ${modeLabel} · ${providerLabel} (${resolved.pitch} / ${rateText})`;
  }
  return `${charLabel} · ${modeLabel} · ${providerLabel} (${rateText})`;
}

export function formatEdgeRate(rate: number): string {
  const clamped = Math.min(1.5, Math.max(0.5, Number.isFinite(rate) ? rate : 1));
  const pct = Math.round((clamped - 1) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

export interface VoiceCacheKeyExtras {
  emotion?: VoiceEmotion;
  style?: string;
  pitch?: string;
  refAudioPath?: string;
  refText?: string;
  instruct?: string;
}

function shortFnvHash(raw: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function buildVoiceCacheKey(
  text: string,
  settings: VoiceSettings,
  extras?: VoiceCacheKeyExtras,
): string {
  const normalized = text.trim().replace(/\s+/g, ' ');
  const rateTag = Math.round((Number.isFinite(settings.rate) ? settings.rate : 1) * 100);
  const pitchTag = (extras?.pitch || settings.pitch || '+0Hz').trim() || '+0Hz';
  const styleTag = (extras?.style || '').trim();
  const emotionTag = extras?.emotion && extras.emotion !== 'neutral' ? extras.emotion : '';
  const refTag = (extras?.refAudioPath || '').trim();
  const refTextTag = (extras?.refText || '').trim();
  const instructTag = (extras?.instruct || '').trim();

  if (settings.provider === 'edge') {
    const suffix =
      pitchTag !== '+0Hz' || styleTag || emotionTag
        ? `|p=${pitchTag}|s=${styleTag}|e=${emotionTag}`
        : '';
    return `v1|edge|${settings.edgeVoice}|${rateTag}${suffix}|${normalized}`;
  }
  const ep = settings.customEndpoint.trim();
  const model = settings.customModel.trim();
  const voice = settings.customVoice.trim();
  const tpl = (settings.customBodyTemplate || '').trim();
  const tplHash = tpl ? `|t=${shortFnvHash(tpl)}` : '';
  const rtHash = refTextTag ? `|rt=${shortFnvHash(refTextTag)}` : '';
  const insHash = instructTag ? `|i=${shortFnvHash(instructTag)}` : '';
  const extraPart = emotionTag || refTag ? `|e=${emotionTag}|r=${refTag}` : '';
  return `v1|${settings.provider}|${ep}|${model}|${voice}|${rateTag}${extraPart}${tplHash}${rtHash}${insHash}|${normalized}`;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/mpeg' });
}

function normalizeSpokenText(raw: string): string {
  return raw
    .replace(/\r?\n+/g, '，')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits longer spoken utterances (> minLengthForSplit chars) along natural
 * Chinese/English sentence boundaries (`。！？；\n`) so chunk 1 can play immediately
 * while chunk 2 is synthesized in the background.
 */
export function splitIntoSentences(raw: string, minLengthForSplit = 38): string[] {
  const cleanedRaw = raw.replace(/\r\n/g, '\n').trim();
  if (!cleanedRaw) return [];

  const flat = normalizeSpokenText(cleanedRaw);
  if (flat.length <= minLengthForSplit) {
    return [flat];
  }

  const chunks: string[] = [];
  const lineParts = cleanedRaw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lineParts) {
    // Capture segments ending in Chinese/Western sentence terminators plus trailing closing quotes
    const regex = /[^。！？；!?;]+(?:[。！？；!?;]+[”’」』"'）)]*)?/g;
    const matched = line.match(regex);
    if (!matched) {
      chunks.push(line);
      continue;
    }
    for (const part of matched) {
      const trimmed = part.replace(/\s+/g, ' ').trim();
      if (!trimmed) continue;
      // Merge orphan punctuation or tiny trailing clauses into the previous sentence
      if (chunks.length > 0 && (trimmed.length <= 6 || !/[\p{L}\p{N}]/u.test(trimmed))) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}${trimmed}`;
      } else {
        chunks.push(trimmed);
      }
    }
  }

  return chunks.length > 0 ? chunks : [flat];
}

export function buildStaticStoryClipUrl(clip: StoryClipRef): string {
  const base = `/audio/story/${encodeURIComponent(clip.packId)}/${encodeURIComponent(clip.chapterId)}/${clip.lineIndex}`;
  if (typeof clip.choiceIndex === 'number' && typeof clip.replyIndex === 'number') {
    return `${base}-c${clip.choiceIndex}-r${clip.replyIndex}.mp3`;
  }
  return `${base}.mp3`;
}

export function buildStaticBubbleClipUrl(clip: BubbleClipRef): string {
  const base = `/audio/bubbles/${encodeURIComponent(clip.packId)}/${encodeURIComponent(clip.dialogueId)}`;
  if (typeof clip.replyChoiceIndex === 'number') {
    return `${base}-r${clip.replyChoiceIndex}.mp3`;
  }
  return `${base}.mp3`;
}

const TTS_FETCH_TIMEOUT_MS = 30_000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('语音合成请求超时（>30s），请稍后重试');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

const STATIC_TTS_PROXY_UNAVAILABLE_MSG =
  '当前为纯静态网页环境，未启用本地在线语音代理（内置离线语音可正常使用，在线语音请使用桌面端）';

async function parseTtsProxyJson<T>(res: Response): Promise<T> {
  const contentType = res.headers?.get?.('content-type')?.toLowerCase() ?? '';
  if (contentType.includes('text/html')) {
    throw new Error(STATIC_TTS_PROXY_UNAVAILABLE_MSG);
  }
  if (typeof res.text === 'function') {
    const raw = await res.text();
    const trimmed = raw.trim();
    if (trimmed.startsWith('<!') || trimmed.toLowerCase().startsWith('<html')) {
      throw new Error(STATIC_TTS_PROXY_UNAVAILABLE_MSG);
    }
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      throw new Error('语音代理返回了无法解析的响应格式');
    }
  }
  return (await res.json()) as T;
}

async function synthesizeViaEdge(
  text: string,
  resolved: ResolvedVoiceConfig,
): Promise<TtsAudioPayload> {
  const payload = {
    text,
    voice: resolved.settings.edgeVoice || 'zh-CN-XiaoxiaoNeural',
    rate: formatEdgeRate(resolved.settings.rate),
    pitch: resolved.pitch || '+0Hz',
    ...(resolved.edgeStyle
      ? {
          style: resolved.edgeStyle,
          styleDegree: resolved.edgeStyleDegree ?? 1.0,
        }
      : {}),
  };

  if (isDesktopRuntime()) {
    return invoke<TtsAudioPayload>('synthesize_edge_tts', { req: payload });
  }

  const res = await fetchWithTimeout('/__tts/edge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let errMsg = '';
    try {
      const errBody = await parseTtsProxyJson<{ error?: string }>(res);
      errMsg = typeof errBody?.error === 'string' ? errBody.error : '';
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message === STATIC_TTS_PROXY_UNAVAILABLE_MSG) {
        throw parseErr;
      }
    }
    throw new Error(
      errMsg ||
        (res.status === 404
          ? STATIC_TTS_PROXY_UNAVAILABLE_MSG
          : `本地语音代理不可用 (HTTP ${res.status})`),
    );
  }
  return await parseTtsProxyJson<TtsAudioPayload>(res);
}

async function synthesizeViaHttp(
  mode: Extract<VoiceProvider, 'openai' | 'custom-get' | 'custom-post'>,
  text: string,
  resolved: ResolvedVoiceConfig,
): Promise<TtsAudioPayload> {
  const { settings } = resolved;
  const endpoint = settings.customEndpoint.trim();
  if (!endpoint) {
    throw new Error('请先在设置中填写 TTS 接口地址');
  }

  const payload = {
    mode,
    endpoint,
    apiKey: settings.customApiKey.trim() || undefined,
    model: settings.customModel.trim() || undefined,
    voice: settings.customVoice.trim() || undefined,
    text,
    speed: Math.min(2, Math.max(0.5, settings.rate || 1)),
    emotion: resolved.emotion !== 'neutral' ? resolved.emotion : undefined,
    instruct: resolved.instruct,
    refAudio: resolved.refAudioPath,
    refText: resolved.refText,
    customBodyTemplate: settings.customBodyTemplate.trim() || undefined,
  };

  if (isDesktopRuntime()) {
    return invoke<TtsAudioPayload>('synthesize_http_tts', { req: payload });
  }

  const res = await fetchWithTimeout('/__tts/http', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let errMsg = '';
    try {
      const errBody = await parseTtsProxyJson<{ error?: string }>(res);
      errMsg = typeof errBody?.error === 'string' ? errBody.error : '';
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message === STATIC_TTS_PROXY_UNAVAILABLE_MSG) {
        throw parseErr;
      }
    }
    throw new Error(
      errMsg ||
        (res.status === 404
          ? STATIC_TTS_PROXY_UNAVAILABLE_MSG
          : `自定义 TTS 请求失败 (HTTP ${res.status})`),
    );
  }
  return await parseTtsProxyJson<TtsAudioPayload>(res);
}

class VoiceEngine {
  private seq = 0;
  private state: VoiceRuntimeState = {
    speaking: false,
    loading: false,
    activeText: null,
    lastError: null,
  };
  private listeners = new Set<(state: VoiceRuntimeState) => void>();
  /**
   * Route D in-memory negative cache:
   * - `Infinity` for deterministic missing clips (404/410/HTML fallback)
   * - epoch ms deadline (30s TTL) for transient network/5xx errors so bursts don't storm fetch
   *   while temporary outages still recover automatically.
   */
  private missingStaticClips = new Map<string, number>();
  /** Bounded LRU cache for frequently played Route D offline clips (max 12 clips / 4 MiB) */
  private staticClipCache = new Map<string, Blob>();
  private staticClipCacheBytes = 0;
  private cancelPlaybackWait: (() => void) | null = null;

  getState(): VoiceRuntimeState {
    return { ...this.state };
  }

  subscribe(listener: (state: VoiceRuntimeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  clearStaticMissCache(): void {
    this.missingStaticClips.clear();
    this.staticClipCache.clear();
    this.staticClipCacheBytes = 0;
  }

  private isMissingStaticUrl(url: string): boolean {
    const expiresAt = this.missingStaticClips.get(url);
    if (expiresAt === undefined) return false;
    if (expiresAt === Number.POSITIVE_INFINITY) return true;
    if (Date.now() < expiresAt) return true;
    this.missingStaticClips.delete(url);
    return false;
  }

  private rememberMissingStaticUrl(url: string, ttlMs?: number): void {
    if (this.missingStaticClips.size >= 256) {
      this.missingStaticClips.clear();
    }
    const expiresAt =
      typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs > 0
        ? Date.now() + ttlMs
        : Number.POSITIVE_INFINITY;
    this.missingStaticClips.set(url, expiresAt);
  }

  private cacheStaticClip(url: string, blob: Blob): void {
    const MAX_CLIPS = 12;
    const MAX_BYTES = 4 * 1024 * 1024;
    if (blob.size <= 0 || blob.size > MAX_BYTES) return;
    const prev = this.staticClipCache.get(url);
    if (prev) {
      this.staticClipCacheBytes -= prev.size;
      this.staticClipCache.delete(url);
    }
    this.staticClipCache.set(url, blob);
    this.staticClipCacheBytes += blob.size;
    while (
      this.staticClipCache.size > MAX_CLIPS ||
      this.staticClipCacheBytes > MAX_BYTES
    ) {
      const oldestKey = this.staticClipCache.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.staticClipCache.get(oldestKey);
      this.staticClipCache.delete(oldestKey);
      if (oldest) this.staticClipCacheBytes -= oldest.size;
    }
  }

  private setState(patch: Partial<VoiceRuntimeState>): void {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  stop(): void {
    this.seq += 1;
    if (this.cancelPlaybackWait) {
      const cancel = this.cancelPlaybackWait;
      this.cancelPlaybackWait = null;
      cancel();
    }
    audioEngine.stopSpeech();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    audioEngine.setDucking(false);
    if (this.state.speaking || this.state.loading || this.state.activeText !== null) {
      this.setState({ speaking: false, loading: false, activeText: null });
    }
  }

  private async tryFetchStaticUrl(url: string): Promise<Blob | null> {
    if (this.isMissingStaticUrl(url)) {
      return null;
    }
    const cached = this.staticClipCache.get(url);
    if (cached) {
      // Refresh LRU recency
      this.staticClipCache.delete(url);
      this.staticClipCache.set(url, cached);
      return cached;
    }

    try {
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 404 || res.status === 410) {
          this.rememberMissingStaticUrl(url);
        } else {
          // Short 30s negative cache for transient 5xx/server errors
          this.rememberMissingStaticUrl(url, 30_000);
        }
        return null;
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        this.rememberMissingStaticUrl(url);
        return null;
      }
      const blob = await res.blob();
      if (blob.size === 0) {
        this.rememberMissingStaticUrl(url);
        return null;
      }
      this.cacheStaticClip(url, blob);
      return blob;
    } catch {
      // Short 30s negative cache for transient network outages (prevents probe storms while recovering cleanly)
      this.rememberMissingStaticUrl(url, 30_000);
      return null;
    }
  }

  private async resolveAudioChunk(
    chunkText: string,
    resolved: ResolvedVoiceConfig,
  ): Promise<{ blob: Blob; source: 'cache' | 'edge' | 'http' }> {
    const cacheKey = buildVoiceCacheKey(chunkText, resolved.settings, {
      emotion: resolved.emotion,
      style: resolved.edgeStyle,
      pitch: resolved.pitch,
      refAudioPath: resolved.refAudioPath,
      refText: resolved.refText,
      instruct: resolved.instruct,
    });

    const cached = await getCachedVoiceClip(cacheKey);
    if (cached && cached.blob.size > 0) {
      return { blob: cached.blob, source: 'cache' };
    }

    const provider = resolved.settings.provider;
    const result =
      provider === 'edge'
        ? await synthesizeViaEdge(chunkText, resolved)
        : await synthesizeViaHttp(
            provider as Extract<VoiceProvider, 'openai' | 'custom-get' | 'custom-post'>,
            chunkText,
            resolved,
          );

    const blob = base64ToBlob(result.audioBase64, result.mimeType);
    if (blob.size === 0) {
      throw new Error('合成结果为空音频');
    }

    void putCachedVoiceClip(cacheKey, result.mimeType || 'audio/mpeg', blob);
    return { blob, source: provider === 'edge' ? 'edge' : 'http' };
  }

  async speak(
    rawText: string,
    settings: VoiceSettings,
    options: SpeakOptions = {},
  ): Promise<SpeakResult> {
    const text = normalizeSpokenText(rawText);
    if (!text) {
      return { ok: false, source: 'skipped' };
    }
    if (settings.provider === 'off') {
      return { ok: false, source: 'skipped' };
    }
    if (!options.force && !settings.enabled) {
      return { ok: false, source: 'skipped' };
    }

    this.stop();
    const mySeq = ++this.seq;
    this.setState({ activeText: text, lastError: null });

    // Route D: Prefer static pre-rendered offline voice pack (story & built-in desk bubbles/props)
    const staticUrl =
      settings.provider === 'offline-pack' || settings.enableStaticStoryPack !== false
        ? options.storyClip
          ? buildStaticStoryClipUrl(options.storyClip)
          : options.dialogueClip
            ? buildStaticBubbleClipUrl(options.dialogueClip)
            : null
        : null;
    if (staticUrl) {
      const staticBlob = await this.tryFetchStaticUrl(staticUrl);
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      if (staticBlob) {
        const played = await this.playAudioBlob(staticBlob, mySeq, options);
        if (mySeq !== this.seq) {
          return { ok: false, source: 'skipped' };
        }
        if (played) {
          return { ok: true, source: 'static' };
        }
        // Playback failure (e.g., browser autoplay policy block) must NOT poison the missing-clip cache
        if (settings.provider === 'offline-pack') {
          return { ok: false, source: 'static', error: this.state.lastError ?? undefined };
        }
      }
    }

    const resolved = resolveEffectiveVoiceSettings(settings, options.packId, options.emotion);

    // Offline CosyVoice2-only mode: never fall back to mechanical Edge TTS or OS speech synthesis
    if (resolved.settings.provider === 'offline-pack') {
      if (mySeq === this.seq) {
        this.setState({ speaking: false, loading: false, activeText: null });
      }
      return { ok: false, source: 'skipped' };
    }

    if (resolved.settings.provider === 'browser') {
      return this.speakWithBrowser(text, resolved.settings, mySeq, options);
    }

    const sentences =
      resolved.settings.enableSentenceStreaming !== false
        ? splitIntoSentences(rawText)
        : [text];

    if (sentences.length > 1) {
      return this.speakStreamingSentences(sentences, text, resolved, mySeq, options);
    }

    const singleText = sentences[0] ?? text;
    const cacheKey = buildVoiceCacheKey(singleText, resolved.settings, {
      emotion: resolved.emotion,
      style: resolved.edgeStyle,
      pitch: resolved.pitch,
      refAudioPath: resolved.refAudioPath,
      refText: resolved.refText,
      instruct: resolved.instruct,
    });

    // 1) Try local IndexedDB cache first (0ms offline playback)
    const cached = await getCachedVoiceClip(cacheKey);
    if (mySeq !== this.seq) {
      return { ok: false, source: 'skipped' };
    }
    if (cached && cached.blob.size > 0) {
      const played = await this.playAudioBlob(cached.blob, mySeq, options);
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      if (played) {
        return { ok: true, source: 'cache' };
      }
      return { ok: false, source: 'cache', error: this.state.lastError ?? undefined };
    }

    // 2) Synthesize via Edge Neural TTS or OpenAI/Custom HTTP TTS
    this.setState({ loading: true });
    try {
      const result =
        resolved.settings.provider === 'edge'
          ? await synthesizeViaEdge(singleText, resolved)
          : await synthesizeViaHttp(
              resolved.settings.provider as Extract<
                VoiceProvider,
                'openai' | 'custom-get' | 'custom-post'
              >,
              singleText,
              resolved,
            );

      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }

      const blob = base64ToBlob(result.audioBase64, result.mimeType);
      if (blob.size === 0) {
        throw new Error('合成结果为空音频');
      }

      void putCachedVoiceClip(cacheKey, result.mimeType || 'audio/mpeg', blob);
      this.setState({ loading: false });

      const played = await this.playAudioBlob(blob, mySeq, options);
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      const source = resolved.settings.provider === 'edge' ? 'edge' : 'http';
      return played
        ? { ok: true, source }
        : { ok: false, source, error: this.state.lastError ?? undefined };
    } catch (err) {
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      const message = err instanceof Error ? err.message : 'AI 语音合成失败';
      this.setState({ loading: false, lastError: message });

      if (options.allowBrowserFallback !== false) {
        const fb = await this.speakWithBrowser(text, resolved.settings, mySeq, options);
        if (fb.ok) {
          return fb;
        }
      }

      this.setState({ speaking: false, activeText: null });
      options.onError?.(message);
      options.onEnd?.();
      return {
        ok: false,
        source: resolved.settings.provider === 'edge' ? 'edge' : 'http',
        error: message,
      };
    }
  }

  private async speakStreamingSentences(
    sentences: string[],
    fullText: string,
    resolved: ResolvedVoiceConfig,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<SpeakResult> {
    this.setState({ loading: true });
    let firstSource: 'cache' | 'edge' | 'http' =
      resolved.settings.provider === 'edge' ? 'edge' : 'http';
    let startedNotified = false;

    try {
      let currentPromise = this.resolveAudioChunk(sentences[0]!, resolved);

      for (let i = 0; i < sentences.length; i += 1) {
        const currentChunk = await currentPromise;
        if (mySeq !== this.seq) {
          return { ok: false, source: 'skipped' };
        }
        if (i === 0) {
          firstSource = currentChunk.source;
        }

        // Lookahead prefetch chunk i+1 while chunk i plays!
        const nextPromise =
          i + 1 < sentences.length
            ? this.resolveAudioChunk(sentences[i + 1]!, resolved)
            : null;
        // Prevent unhandled rejection if canceled before nextPromise is awaited
        if (nextPromise) {
          void nextPromise.catch(() => {});
        }

        if (!startedNotified) {
          startedNotified = true;
          this.setState({ speaking: true, loading: false });
          options.onStart?.();
        } else {
          this.setState({ speaking: true, loading: false });
        }

        const played = await this.playAudioBlobAndWait(currentChunk.blob, mySeq, options);
        if (!played) {
          return mySeq !== this.seq
            ? { ok: false, source: 'skipped' }
            : { ok: false, source: firstSource, error: this.state.lastError ?? undefined };
        }
        if (mySeq !== this.seq) {
          return { ok: false, source: 'skipped' };
        }

        if (nextPromise) {
          currentPromise = nextPromise;
        }
      }

      if (mySeq === this.seq) {
        this.setState({ speaking: false, loading: false, activeText: null });
        options.onEnd?.();
      }
      return { ok: true, source: firstSource };
    } catch (err) {
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      const message = err instanceof Error ? err.message : 'AI 语音合成失败';
      this.setState({ loading: false, lastError: message });

      if (!startedNotified && options.allowBrowserFallback !== false) {
        const fb = await this.speakWithBrowser(fullText, resolved.settings, mySeq, options);
        if (fb.ok) {
          return fb;
        }
      }

      this.setState({ speaking: false, activeText: null });
      options.onError?.(message);
      options.onEnd?.();
      return {
        ok: false,
        source: resolved.settings.provider === 'edge' ? 'edge' : 'http',
        error: message,
      };
    }
  }

  private async playAudioBlobAndWait(
    blob: Blob,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<boolean> {
    if (mySeq !== this.seq) return false;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.cancelPlaybackWait === abortWait) {
          this.cancelPlaybackWait = null;
        }
        resolve(ok);
      };
      const abortWait = () => done(false);
      this.cancelPlaybackWait = abortWait;

      void audioEngine
        .playSpeechBlob(blob, () => {
          done(mySeq === this.seq);
        })
        .catch((err: unknown) => {
          if (mySeq === this.seq) {
            const message =
              err instanceof Error
                ? `浏览器暂未允许自动播放音频（点击页面任意处后即可恢复）：${err.message}`
                : '音频播放被拦截';
            audioEngine.stopSpeech();
            this.setState({
              speaking: false,
              loading: false,
              activeText: null,
              lastError: message,
            });
            options.onError?.(message);
            options.onEnd?.();
          }
          done(false);
        });
    });
  }

  private async playAudioBlob(
    blob: Blob,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<boolean> {
    if (mySeq !== this.seq) return false;
    this.setState({ speaking: true, loading: false });
    options.onStart?.();
    try {
      await audioEngine.playSpeechBlob(blob, () => {
        if (mySeq === this.seq) {
          this.setState({ speaking: false, activeText: null });
          options.onEnd?.();
        }
      });
      return mySeq === this.seq;
    } catch (err) {
      if (mySeq === this.seq) {
        const message =
          err instanceof Error
            ? `浏览器暂未允许自动播放音频（点击页面任意处后即可恢复）：${err.message}`
            : '音频播放被拦截';
        audioEngine.stopSpeech();
        this.setState({ speaking: false, loading: false, activeText: null, lastError: message });
        options.onError?.(message);
        options.onEnd?.();
      }
      return false;
    }
  }

  private speakWithBrowser(
    text: string,
    settings: VoiceSettings,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<SpeakResult> {
    return new Promise((resolve) => {
      const synth =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : null;

      if (!synth) {
        if (mySeq === this.seq) {
          this.setState({ speaking: false, loading: false, activeText: null });
          options.onEnd?.();
        }
        resolve({ ok: false, source: 'browser', error: '当前运行环境不支持系统朗读' });
        return;
      }

      try {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = Math.min(1.5, Math.max(0.6, settings.rate || 0.98));

        // Prefer a gentle Chinese female system voice if available
        const voices = synth.getVoices();
        const preferred =
          voices.find((v) => /zh/i.test(v.lang) && /(xiaoyi|xiaoxiao|yaoyao|huihui|tingting)/i.test(v.name)) ||
          voices.find((v) => /^zh(-CN)?/i.test(v.lang));
        if (preferred) {
          utter.voice = preferred;
        }

        let started = false;
        const markStarted = () => {
          if (started || mySeq !== this.seq) return;
          started = true;
          audioEngine.setDucking(true);
          this.setState({ speaking: true, loading: false });
          options.onStart?.();
        };
        const finish = () => {
          if (mySeq === this.seq) {
            audioEngine.setDucking(false);
            this.setState({ speaking: false, loading: false, activeText: null });
            options.onEnd?.();
          }
        };

        utter.onstart = markStarted;
        utter.onend = finish;
        utter.onerror = finish;

        markStarted();
        synth.speak(utter);
        resolve({ ok: true, source: 'browser' });
      } catch (err) {
        if (mySeq === this.seq) {
          audioEngine.setDucking(false);
          this.setState({ speaking: false, loading: false, activeText: null });
          options.onEnd?.();
        }
        resolve({
          ok: false,
          source: 'browser',
          error: err instanceof Error ? err.message : '系统朗读失败',
        });
      }
    });
  }
}

export const voiceEngine = new VoiceEngine();
