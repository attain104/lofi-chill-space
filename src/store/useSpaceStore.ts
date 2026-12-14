import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_WEATHER_CITY } from '../engines/weatherThemeEngine';
import type { RigHairstyleId, SpaceSettings, VoiceSettings } from '../types';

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
            voice: {
              ...DEFAULT_VOICE_SETTINGS,
              ...(persistedSettings.voice ?? {}),
            },
          },
        };
      },
    },
  ),
);
