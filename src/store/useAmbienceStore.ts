import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  BUILTIN_LOFI_TRACKS,
  buildMusicPlaylist,
  isBuiltinTrackId,
} from '../config/lofiTracks';
import { listAmbienceAssetMetas } from '../db';
import type {
  AmbienceAssetMeta,
  AmbiencePresetId,
  AmbienceSettings,
  MusicRepeatMode,
} from '../types';
import { useBondStore } from './useBondStore';

const DEFAULT_BUILTIN_TRACK_ID = BUILTIN_LOFI_TRACKS[0]?.trackId ?? 'builtin:warm-rhodes';
const REPEAT_ORDER: MusicRepeatMode[] = ['list', 'single', 'shuffle'];

export const DEFAULT_AMBIENCE_SETTINGS: AmbienceSettings = {
  presetId: 'rain',
  builtinImageId: 'window-rain',
  customImageAssetId: null,
  customAmbientAssetId: null,
  customMusicAssetId: null,
  musicTrackId: DEFAULT_BUILTIN_TRACK_ID,
  musicRepeatMode: 'list',
  musicPaused: false,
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
  customMusicTracks: AmbienceAssetMeta[];

  updateSettings: (partial: Partial<AmbienceSettings>) => void;
  setPreset: (presetId: AmbiencePresetId) => void;
  togglePlaying: () => void;

  refreshMusicTracks: () => Promise<void>;
  selectMusicTrack: (trackId: string, autoPlay?: boolean) => void;
  nextMusicTrack: (fromAutoEnd?: boolean) => void;
  prevMusicTrack: () => void;
  cycleMusicRepeatMode: () => void;
  toggleMusicPlayPause: () => void;
}

export const useAmbienceStore = create<AmbienceStoreState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_AMBIENCE_SETTINGS,
      customMusicTracks: [],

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

      refreshMusicTracks: async () => {
        const metas = await listAmbienceAssetMetas('audio');
        const musicMetas = metas.filter((a) => a.track === 'music');
        const { settings } = get();
        const currentId = settings.musicTrackId;
        const stillValid =
          currentId &&
          (isBuiltinTrackId(currentId) || musicMetas.some((m) => m.id === currentId));

        set({
          customMusicTracks: musicMetas,
          settings: stillValid
            ? settings
            : {
                ...settings,
                musicTrackId: DEFAULT_BUILTIN_TRACK_ID,
                customMusicAssetId: null,
              },
        });
      },

      selectMusicTrack: (trackId, autoPlay = true) =>
        set((state) => ({
          settings: {
            ...state.settings,
            musicTrackId: trackId,
            customMusicAssetId: isBuiltinTrackId(trackId) ? null : trackId,
            musicPaused: autoPlay ? false : state.settings.musicPaused,
            isPlaying: autoPlay ? true : state.settings.isPlaying,
          },
        })),

      nextMusicTrack: (fromAutoEnd = false) => {
        const { settings, customMusicTracks } = get();
        const bondLevel = useBondStore.getState().progress.bondLevel;
        const playlist = buildMusicPlaylist(customMusicTracks).filter(
          (t) => !t.unlockLevel || bondLevel >= t.unlockLevel,
        );
        if (playlist.length === 0) return;

        const currentIdx = Math.max(
          0,
          playlist.findIndex((t) => t.id === settings.musicTrackId),
        );

        let nextIdx = (currentIdx + 1) % playlist.length;
        if (settings.musicRepeatMode === 'shuffle' && playlist.length > 1) {
          let randomIdx = Math.floor(Math.random() * playlist.length);
          if (randomIdx === currentIdx) {
            randomIdx = (currentIdx + 1) % playlist.length;
          }
          nextIdx = randomIdx;
        }

        const nextTrack = playlist[nextIdx];
        if (!nextTrack) return;

        set((state) => ({
          settings: {
            ...state.settings,
            musicTrackId: nextTrack.id,
            customMusicAssetId: nextTrack.kind === 'custom' ? nextTrack.id : null,
            musicPaused: fromAutoEnd ? state.settings.musicPaused : false,
            isPlaying: fromAutoEnd ? state.settings.isPlaying : true,
          },
        }));
      },

      prevMusicTrack: () => {
        const { settings, customMusicTracks } = get();
        const bondLevel = useBondStore.getState().progress.bondLevel;
        const playlist = buildMusicPlaylist(customMusicTracks).filter(
          (t) => !t.unlockLevel || bondLevel >= t.unlockLevel,
        );
        if (playlist.length === 0) return;

        const currentIdx = Math.max(
          0,
          playlist.findIndex((t) => t.id === settings.musicTrackId),
        );
        const prevIdx = (currentIdx - 1 + playlist.length) % playlist.length;
        const prevTrack = playlist[prevIdx];
        if (!prevTrack) return;

        set((state) => ({
          settings: {
            ...state.settings,
            musicTrackId: prevTrack.id,
            customMusicAssetId: prevTrack.kind === 'custom' ? prevTrack.id : null,
            musicPaused: false,
            isPlaying: true,
          },
        }));
      },

      cycleMusicRepeatMode: () =>
        set((state) => {
          const idx = REPEAT_ORDER.indexOf(state.settings.musicRepeatMode);
          const next = REPEAT_ORDER[(idx + 1) % REPEAT_ORDER.length] ?? 'list';
          return {
            settings: { ...state.settings, musicRepeatMode: next },
          };
        }),

      toggleMusicPlayPause: () =>
        set((state) => {
          if (!state.settings.isPlaying) {
            return {
              settings: { ...state.settings, isPlaying: true, musicPaused: false },
            };
          }
          return {
            settings: { ...state.settings, musicPaused: !state.settings.musicPaused },
          };
        }),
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
      merge: (persisted, current) => {
        const p = persisted as Partial<AmbienceStoreState> | undefined;
        const persistedSettings = (p?.settings ?? {}) as Partial<AmbienceSettings>;
        const migratedTrackId =
          persistedSettings.musicTrackId !== undefined
            ? persistedSettings.musicTrackId
            : persistedSettings.customMusicAssetId ?? DEFAULT_BUILTIN_TRACK_ID;

        return {
          ...current,
          settings: {
            ...DEFAULT_AMBIENCE_SETTINGS,
            ...persistedSettings,
            musicTrackId: migratedTrackId,
            isPlaying: false,
          },
        };
      },
    },
  ),
);
