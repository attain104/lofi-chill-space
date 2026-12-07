import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AmbiencePresetId, AmbienceSettings } from '../types';

export const DEFAULT_AMBIENCE_SETTINGS: AmbienceSettings = {
  presetId: 'rain',
  builtinImageId: 'window-rain',
  customImageAssetId: null,
  customAmbientAssetId: null,
  customMusicAssetId: null,
  ambientVolume: 0.45,
  musicVolume: 0.35,
  speechVolume: 0.9,
  duckingRatio: 0.3,
  backgroundOpacity: 0.92,
  backgroundBlur: 0,
  interactiveBackground: true,
  isPlaying: false,
};

interface AmbienceStoreState {
  settings: AmbienceSettings;
  updateSettings: (partial: Partial<AmbienceSettings>) => void;
  setPreset: (presetId: AmbiencePresetId) => void;
  togglePlaying: () => void;
}

export const useAmbienceStore = create<AmbienceStoreState>()(
  persist(
    (set) => ({
      settings: DEFAULT_AMBIENCE_SETTINGS,

      updateSettings: (partial) =>
        set((state) => ({
          settings: { ...state.settings, ...partial },
        })),

      setPreset: (presetId) =>
        set((state) => ({
          settings: { ...state.settings, presetId },
        })),

      togglePlaying: () =>
        set((state) => ({
          settings: { ...state.settings, isPlaying: !state.settings.isPlaying },
        })),
    }),
    {
      name: 'chillspace-ambience-settings',
      partialize: (state) => ({
        settings: {
          ...state.settings,
          // Never auto-start audio on fresh page reload (browser autoplay policy + calm UX)
          isPlaying: false,
        },
      }),
    },
  ),
);
