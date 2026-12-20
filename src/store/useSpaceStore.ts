import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_WEATHER_CITY } from '../engines/weatherThemeEngine';
import type {
  AiDialogueSettings,
  RigHairstyleId,
  RigRenderMode,
  SpaceSettings,
  VoiceSettings,
} from '../types';
import { createDedupedStorage } from './dedupedStorage';

export const LEGACY_HAIR_STORAGE_KEY = 'lofi-space-xiaoyu-hair';
export const LEGACY_GLASSES_STORAGE_KEY = 'lofi-space-xiaoyu-glasses';

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  enabled: true,
  provider: 'offline-pack',
  rate: 0.96,
  autoSpeakBubbles: true,
  customEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
  customApiKey: '',
  customModel: 'FunAudioLLM/CosyVoice2-0.5B',
  customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
  customBodyTemplate: '',
  presetVendor: 'offline-pack',
  pitch: '+0Hz',
  perPackVoice: {
    xiaoyu: {
      customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
      rate: 0.96,
      pitch: '+2Hz',
      style: 'gentle',
    },
    eri: {
      customVoice: 'FunAudioLLM/CosyVoice2-0.5B:claire',
      rate: 0.94,
      pitch: '-4Hz',
      style: 'calm',
    },
  },
  useIndependentPackVoice: true,
  enableEmotionStyle: true,
  enableSentenceStreaming: true,
  enableStaticStoryPack: true,
  voiceDefaultVersion: 5,
};

export const DEFAULT_AI_SETTINGS: AiDialogueSettings = {
  enabled: false,
  endpoint: 'https://api.deepseek.com/v1/chat/completions',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.78,
  maxTokens: 220,
  timeoutMs: 10000,
  autoTriggerOnBreak: true,
  autoTriggerOnFocusComplete: true,
  speakReplies: false,
};

export const DEFAULT_SPACE_SETTINGS: SpaceSettings = {
  theme: 'dusk',
  themeAutoMode: 'weather',
  weatherCity: DEFAULT_WEATHER_CITY,
  autoSceneWithWeather: true,
  clockPosition: 'bottom-right',
  clockVisible: true,
  idleFadeSeconds: 6,
  companionVisible: true,
  companionPack: 'xiaoyu',
  companionHairstyle: 'bun',
  companionGlasses: false,
  deskLampMode: 'auto',
  voice: DEFAULT_VOICE_SETTINGS,
  closeBehavior: 'pet',
  petSize: 'md',
  deskPropStates: {},
  ai: DEFAULT_AI_SETTINGS,
  storySpoilerShield: false,
  storyUnlockNoticeMode: 'instant',
  gentleNoNumberMode: false,
  hiddenStoryKeepsakes: [],
  quickTranslateEnabled: true,
  developerMode: false,
  powerSaveMode: 'auto',
  rigRenderMode: 'classic',
};

export function isValidRigRenderMode(value: unknown): value is RigRenderMode {
  return value === 'classic' || value === 'canvas-enhanced' || value === 'webgl-mesh';
}

function readLegacyHairstyle(): RigHairstyleId {
  if (typeof window === 'undefined') return DEFAULT_SPACE_SETTINGS.companionHairstyle;
  try {
    return window.localStorage.getItem(LEGACY_HAIR_STORAGE_KEY) === 'long' ? 'long' : 'bun';
  } catch {
    return DEFAULT_SPACE_SETTINGS.companionHairstyle;
  }
}

function readLegacyGlasses(): boolean {
  if (typeof window === 'undefined') return DEFAULT_SPACE_SETTINGS.companionGlasses;
  try {
    return window.localStorage.getItem(LEGACY_GLASSES_STORAGE_KEY) === '1';
  } catch {
    return DEFAULT_SPACE_SETTINGS.companionGlasses;
  }
}

function createInitialSpaceSettings(): SpaceSettings {
  return {
    ...DEFAULT_SPACE_SETTINGS,
    companionHairstyle: readLegacyHairstyle(),
    companionGlasses: readLegacyGlasses(),
  };
}

interface SpaceStoreState {
  settings: SpaceSettings;
  updateSettings: (partial: Partial<SpaceSettings>) => void;
  updateVoiceSettings: (partial: Partial<VoiceSettings>) => void;
  updateAiSettings: (partial: Partial<AiDialogueSettings>) => void;
  setDeskPropState: (packId: string, propId: string, stateKey: string) => void;
  resetSettings: () => void;
}

function normalizeEndpointForKeyGuard(rawUrl?: string | null): string {
  return (rawUrl ?? '').trim();
}

function extractHttpOrigin(rawUrl?: string | null): string | null {
  const trimmed = normalizeEndpointForKeyGuard(rawUrl);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function shouldPreserveLocalApiKey(
  existingEndpoint: string | undefined,
  incomingEndpoint: string | undefined,
): boolean {
  if (incomingEndpoint === undefined) return true;
  const prevRaw = normalizeEndpointForKeyGuard(existingEndpoint);
  const nextRaw = normalizeEndpointForKeyGuard(incomingEndpoint);
  if (prevRaw === nextRaw) return true;
  const prevOrigin = extractHttpOrigin(prevRaw);
  const nextOrigin = extractHttpOrigin(nextRaw);
  return Boolean(prevOrigin && nextOrigin && prevOrigin === nextOrigin);
}

export const useSpaceStore = create<SpaceStoreState>()(
  persist(
    (set) => ({
      settings: createInitialSpaceSettings(),
      updateSettings: (partial) => {
        if (typeof window !== 'undefined') {
          try {
            if (partial.companionHairstyle !== undefined) {
              window.localStorage.setItem(LEGACY_HAIR_STORAGE_KEY, partial.companionHairstyle);
            }
            if (partial.companionGlasses !== undefined) {
              window.localStorage.setItem(
                LEGACY_GLASSES_STORAGE_KEY,
                partial.companionGlasses ? '1' : '0',
              );
            }
          } catch {
            // ignore storage errors
          }
        }
        set((state) => ({
          settings: {
            ...state.settings,
            ...partial,
            rigRenderMode:
              partial.rigRenderMode !== undefined
                ? isValidRigRenderMode(partial.rigRenderMode)
                  ? partial.rigRenderMode
                  : (state.settings.rigRenderMode ?? DEFAULT_SPACE_SETTINGS.rigRenderMode)
                : (state.settings.rigRenderMode ?? DEFAULT_SPACE_SETTINGS.rigRenderMode),
            voice: partial.voice
              ? {
                  ...state.settings.voice,
                  ...partial.voice,
                  // Migrate any deprecated legacy Edge provider from older backups cleanly to offline-pack
                  ...((partial.voice.provider as string | undefined) === 'edge'
                    ? {
                        provider: 'offline-pack' as const,
                        presetVendor: 'offline-pack' as const,
                        enableStaticStoryPack: true,
                      }
                    : (partial.voice.presetVendor as string | undefined) === 'edge'
                      ? { presetVendor: 'offline-pack' as const }
                      : {}),
                  // Preserve local TTS key on redacted backup ONLY when endpoint origin stays identical;
                  // clear on cross-origin change to prevent leaking credentials to another host.
                  customApiKey:
                    partial.voice.customApiKey ||
                    (shouldPreserveLocalApiKey(
                      state.settings.voice.customEndpoint,
                      partial.voice.customEndpoint,
                    )
                      ? state.settings.voice.customApiKey
                      : ''),
                }
              : state.settings.voice,
            ai: partial.ai
              ? {
                  ...(state.settings.ai ?? DEFAULT_AI_SETTINGS),
                  ...partial.ai,
                  // Preserve local AI key on redacted backup ONLY when endpoint origin stays identical;
                  // clear on cross-origin change to prevent leaking credentials to another host.
                  apiKey:
                    partial.ai.apiKey ||
                    (shouldPreserveLocalApiKey(
                      state.settings.ai?.endpoint,
                      partial.ai.endpoint,
                    )
                      ? state.settings.ai?.apiKey || ''
                      : ''),
                }
              : state.settings.ai,
          },
        }));
      },
      updateVoiceSettings: (partial) =>
        set((state) => ({
          settings: {
            ...state.settings,
            voice: { ...state.settings.voice, ...partial },
          },
        })),
      updateAiSettings: (partial) =>
        set((state) => ({
          settings: {
            ...state.settings,
            ai: { ...(state.settings.ai ?? DEFAULT_AI_SETTINGS), ...partial },
          },
        })),
      setDeskPropState: (packId, propId, stateKey) =>
        set((state) => ({
          settings: {
            ...state.settings,
            deskPropStates: {
              ...(state.settings.deskPropStates ?? {}),
              [`${packId}:${propId}`]: stateKey,
            },
          },
        })),
      resetSettings: () => set({ settings: DEFAULT_SPACE_SETTINGS }),
    }),
    {
      name: 'chillspace-space-settings',
      storage: createDedupedStorage(),
      merge: (persisted, current) => {
        const p = persisted as Partial<SpaceStoreState> | undefined;
        const persistedSettings: Partial<SpaceSettings> = p?.settings ?? {};
        const mergedCity =
          typeof persistedSettings.weatherCity === 'string' &&
          persistedSettings.weatherCity.trim().length > 0
            ? persistedSettings.weatherCity
            : DEFAULT_WEATHER_CITY;
        const mergedHairstyle: RigHairstyleId =
          persistedSettings.companionHairstyle !== undefined
            ? persistedSettings.companionHairstyle === 'long'
              ? 'long'
              : 'bun'
            : readLegacyHairstyle();
        const mergedGlasses: boolean =
          persistedSettings.companionGlasses !== undefined
            ? Boolean(persistedSettings.companionGlasses)
            : readLegacyGlasses();
        const persistedVoice: Partial<VoiceSettings> = persistedSettings.voice ?? {};
        const voiceVersion = persistedVoice.voiceDefaultVersion ?? 1;
        const persistedProviderRaw = persistedVoice.provider as string | undefined;
        const persistedVendorRaw = persistedVoice.presetVendor as string | undefined;
        const shouldMigrateEdgeToOfflinePack =
          persistedProviderRaw === undefined ||
          persistedProviderRaw === 'edge' ||
          persistedVendorRaw === 'edge';
        const legacyXiaoyu = persistedVoice.perPackVoice?.xiaoyu;
        const legacyEri = persistedVoice.perPackVoice?.eri;
        const isUntouchedLegacyGlobal =
          voiceVersion < 4 &&
          persistedVoice.edgeVoice === 'zh-CN-XiaoyiNeural' &&
          (persistedVoice.rate === undefined || persistedVoice.rate === 0.98) &&
          (!persistedVoice.pitch || persistedVoice.pitch === '+0Hz');
        const isUntouchedLegacyXiaoyu =
          voiceVersion < 4 &&
          (!legacyXiaoyu ||
            (legacyXiaoyu.edgeVoice === 'zh-CN-XiaoyiNeural' &&
              (legacyXiaoyu.rate === undefined || legacyXiaoyu.rate === 0.98) &&
              (!legacyXiaoyu.pitch || legacyXiaoyu.pitch === '+0Hz') &&
              (!legacyXiaoyu.style || legacyXiaoyu.style === 'gentle')));
        const isUntouchedLegacyEri =
          voiceVersion < 4 &&
          (!legacyEri ||
            (legacyEri.edgeVoice === 'zh-CN-XiaoxiaoNeural' &&
              (legacyEri.rate === undefined || legacyEri.rate === 0.96) &&
              (!legacyEri.pitch || legacyEri.pitch === '-4Hz') &&
              (!legacyEri.style || legacyEri.style === 'calm')));

        const mergedPerPackVoice = {
          ...(DEFAULT_VOICE_SETTINGS.perPackVoice ?? {}),
          ...(persistedVoice.perPackVoice ?? {}),
        };
        if (isUntouchedLegacyXiaoyu) {
          mergedPerPackVoice.xiaoyu = {
            ...mergedPerPackVoice.xiaoyu,
            ...DEFAULT_VOICE_SETTINGS.perPackVoice?.xiaoyu,
          };
        } else if (!mergedPerPackVoice.xiaoyu?.customVoice) {
          mergedPerPackVoice.xiaoyu = {
            ...mergedPerPackVoice.xiaoyu,
            customVoice: DEFAULT_VOICE_SETTINGS.perPackVoice?.xiaoyu?.customVoice,
          };
        }
        if (isUntouchedLegacyEri) {
          mergedPerPackVoice.eri = {
            ...mergedPerPackVoice.eri,
            ...DEFAULT_VOICE_SETTINGS.perPackVoice?.eri,
          };
        } else if (!mergedPerPackVoice.eri?.customVoice) {
          mergedPerPackVoice.eri = {
            ...mergedPerPackVoice.eri,
            customVoice: DEFAULT_VOICE_SETTINGS.perPackVoice?.eri?.customVoice,
          };
        }
        return {
          ...current,
          settings: {
            ...DEFAULT_SPACE_SETTINGS,
            ...persistedSettings,
            weatherCity: mergedCity,
            companionPack: persistedSettings.companionPack ?? DEFAULT_SPACE_SETTINGS.companionPack,
            companionHairstyle: mergedHairstyle,
            companionGlasses: mergedGlasses,
            closeBehavior: persistedSettings.closeBehavior ?? DEFAULT_SPACE_SETTINGS.closeBehavior,
            petSize: persistedSettings.petSize ?? DEFAULT_SPACE_SETTINGS.petSize,
            developerMode: Boolean(persistedSettings.developerMode ?? false),
            powerSaveMode:
              persistedSettings.powerSaveMode === 'on' ||
              persistedSettings.powerSaveMode === 'off' ||
              persistedSettings.powerSaveMode === 'auto'
                ? persistedSettings.powerSaveMode
                : DEFAULT_SPACE_SETTINGS.powerSaveMode,
            rigRenderMode: isValidRigRenderMode(persistedSettings.rigRenderMode)
              ? persistedSettings.rigRenderMode
              : DEFAULT_SPACE_SETTINGS.rigRenderMode,
            deskPropStates: {
              ...(persistedSettings.deskPropStates ?? {}),
            },
            voice: {
              ...DEFAULT_VOICE_SETTINGS,
              ...persistedVoice,
              ...(shouldMigrateEdgeToOfflinePack
                ? {
                    provider: 'offline-pack' as const,
                    presetVendor: 'offline-pack' as const,
                    enableStaticStoryPack: true,
                  }
                : {}),
              ...(isUntouchedLegacyGlobal
                ? {
                    rate: DEFAULT_VOICE_SETTINGS.rate,
                  }
                : {}),
              perPackVoice: mergedPerPackVoice,
              voiceDefaultVersion: 5,
            },
            ai: {
              ...DEFAULT_AI_SETTINGS,
              ...(persistedSettings.ai ?? {}),
            },
          },
        };
      },
    },
  ),
);
