import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_WEATHER_CITY } from '../engines/weatherThemeEngine';
import type { SpaceSettings } from '../types';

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
};

interface SpaceStoreState {
  settings: SpaceSettings;
  updateSettings: (partial: Partial<SpaceSettings>) => void;
  resetSettings: () => void;
}

export const useSpaceStore = create<SpaceStoreState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SPACE_SETTINGS,
      updateSettings: (partial) =>
        set((state) => ({
          settings: { ...state.settings, ...partial },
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
          },
        };
      },
    },
  ),
);
