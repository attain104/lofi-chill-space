import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_WEATHER_CITY } from '../engines/weatherThemeEngine';
import type { AiDialogueSettings, RigHairstyleId, SpaceSettings, VoiceSettings } from '../types';

export const LEGACY_HAIR_STORAGE_KEY = 'lofi-space-xiaoyu-hair';
export const LEGACY_GLASSES_STORAGE_KEY = 'lofi-space-xiaoyu-glasses';

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  enabled: true,
  provider: 'edge',
  edgeVoice: 'zh-CN-XiaoyiNeural',
  rate: 0.98,
  autoSpeakBubbles: true,
  customEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
  customApiKey: '',
  customModel: 'FunAudioLLM/CosyVoice2-0.5B',
  customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
  customBodyTemplate: '',
  presetVendor: 'edge',
  pitch: '+0Hz',
  perPackVoice: {
    xiaoyu: { edgeVoice: 'zh-CN-XiaoyiNeural', rate: 0.98, pitch: '+0Hz', style: 'gentle' },
    eri: { edgeVoice: 'zh-CN-XiaoxiaoNeural', rate: 0.96, pitch: '-4Hz', style: 'calm' },
  },
  useIndependentPackVoice: true,
  enableEmotionStyle: true,
  enableSentenceStreaming: true,
  enableStaticStoryPack: true,
};

export const DEFAULT_AI_SETTINGS: AiDialogueSettings = {
  enabled: false,
  endpoint: 'https://api.siliconflow.cn/v1/chat/completions',
  apiKey: '',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  temperature: 0.78,
  maxTokens: 220,
  timeoutMs: 8000,
  autoTriggerOnBreak: true,
  autoTriggerOnFocusComplete: true,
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
};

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
            voice: partial.voice
              ? {
                  ...state.settings.voice,
                  ...partial.voice,
                  // Preserve existing local API key if an imported backup redacted it
                  customApiKey:
                    partial.voice.customApiKey || state.settings.voice.customApiKey,
                }
              : state.settings.voice,
            ai: partial.ai
              ? {
                  ...(state.settings.ai ?? DEFAULT_AI_SETTINGS),
                  ...partial.ai,
                  // Preserve existing local AI API key if an imported backup redacted it
                  apiKey: partial.ai.apiKey || state.settings.ai?.apiKey || '',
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
            deskPropStates: {
              ...(persistedSettings.deskPropStates ?? {}),
            },
            voice: {
              ...DEFAULT_VOICE_SETTINGS,
              ...(persistedSettings.voice ?? {}),
              perPackVoice: {
                ...(DEFAULT_VOICE_SETTINGS.perPackVoice ?? {}),
                ...(persistedSettings.voice?.perPackVoice ?? {}),
              },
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
