import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_WEATHER_CITY } from '../engines/weatherThemeEngine';
import type { SpaceSettings, VoiceSettings } from '../types';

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
  deskLampMode: 'auto',
  voice: DEFAULT_VOICE_SETTINGS,
};

interface SpaceStoreState {
  settings: SpaceSettings;
  updateSettings: (partial: Partial<SpaceSettings>) => void;
  updateVoiceSettings: (partial: Partial<VoiceSettings>) => void;
  resetSettings: () => void;
}

export const useSpaceStore = create<SpaceStoreState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SPACE_SETTINGS,
      updateSettings: (partial) =>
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
        })),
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
        return {
          ...current,
          settings: {
            ...DEFAULT_SPACE_SETTINGS,
            ...persistedSettings,
            weatherCity: mergedCity,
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
