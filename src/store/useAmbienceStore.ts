import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createDedupedStorage } from './dedupedStorage';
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
  BuiltinBackgroundId,
  MusicRepeatMode,
  SceneSoundMemory,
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
  ambientPlaying: false,
  musicPlaying: false,
  ambientVolume: 0.45,
  musicVolume: 0.35,
  speechVolume: 0.9,
  duckingRatio: 0.3,
  duckAmbient: false,
  sceneSoundMemories: {},
  backgroundOpacity: 0.92,
  backgroundBlur: 0,
  interactiveBackground: true,
};

interface LastActiveTracks {
  ambient: boolean;
  music: boolean;
}

interface AmbienceStoreState {
  settings: AmbienceSettings;
  customMusicTracks: AmbienceAssetMeta[];
  lastActiveTracks: LastActiveTracks;

  updateSettings: (partial: Partial<AmbienceSettings>) => void;
  setPreset: (presetId: AmbiencePresetId) => void;
  toggleAmbientPlaying: () => void;
  toggleMusicPlaying: () => void;
  toggleAllAudio: () => void;

  refreshMusicTracks: () => Promise<void>;
  selectMusicTrack: (trackId: string, autoPlay?: boolean) => void;
  nextMusicTrack: (fromAutoEnd?: boolean) => void;
  prevMusicTrack: () => void;
  cycleMusicRepeatMode: () => void;
  saveSceneSoundMemory: (sceneId: BuiltinBackgroundId) => void;
  clearSceneSoundMemory: (sceneId: BuiltinBackgroundId) => void;
  applySceneSoundMemoryIfSaved: (sceneId: BuiltinBackgroundId) => boolean;
}

export function isMusicTrackUnlocked(
  track: ReturnType<typeof buildMusicPlaylist>[number],
  progress: ReturnType<typeof useBondStore.getState>['progress'],
): boolean {
  if (!track.unlockLevel && !track.unlockMilestoneId) return true;
  if ((progress.unlockedTracks ?? []).includes(track.id)) return true;
  if (track.unlockMilestoneId && (progress.unlockedMilestones ?? []).includes(track.unlockMilestoneId)) {
    return true;
  }
  if (track.unlockLevel && progress.bondLevel >= track.unlockLevel) {
    return true;
  }
  return false;
}

export const useAmbienceStore = create<AmbienceStoreState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_AMBIENCE_SETTINGS,
      customMusicTracks: [],
      lastActiveTracks: { ambient: true, music: true },

      updateSettings: (partial) =>
        set((state) => ({
          settings: { ...state.settings, ...partial },
        })),

      setPreset: (presetId) =>
        set((state) => {
          const hasCustom = Boolean(state.settings.customAmbientAssetId);
          return {
            settings: {
              ...state.settings,
              presetId,
              // Selecting 'none' without custom ambient cleanly stops the ambient track
              ambientPlaying:
                presetId === 'none' && !hasCustom ? false : state.settings.ambientPlaying,
            },
          };
        }),

      toggleAmbientPlaying: () =>
        set((state) => {
          const nextPlaying = !state.settings.ambientPlaying;
          const needsPreset =
            nextPlaying &&
            state.settings.presetId === 'none' &&
            !state.settings.customAmbientAssetId;
          return {
            settings: {
              ...state.settings,
              presetId: needsPreset ? 'rain' : state.settings.presetId,
              ambientPlaying: nextPlaying,
            },
          };
        }),

      toggleMusicPlaying: () =>
        set((state) => ({
          settings: {
            ...state.settings,
            musicPlaying: !state.settings.musicPlaying,
          },
        })),

      toggleAllAudio: () =>
        set((state) => {
          const { ambientPlaying, musicPlaying, presetId, customAmbientAssetId } =
            state.settings;
          const anyPlaying = ambientPlaying || musicPlaying;
          if (anyPlaying) {
            return {
              lastActiveTracks: { ambient: ambientPlaying, music: musicPlaying },
              settings: {
                ...state.settings,
                ambientPlaying: false,
                musicPlaying: false,
              },
            };
          }

          const hasAmbientSource = presetId !== 'none' || Boolean(customAmbientAssetId);
          const restoreAmbient = state.lastActiveTracks.ambient && hasAmbientSource;
          const restoreMusic = state.lastActiveTracks.music || !restoreAmbient;
          return {
            settings: {
              ...state.settings,
              ambientPlaying: restoreAmbient,
              musicPlaying: restoreMusic,
            },
          };
        }),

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
            musicPlaying: autoPlay ? true : state.settings.musicPlaying,
          },
        })),

      nextMusicTrack: (fromAutoEnd = false) => {
        const { settings, customMusicTracks } = get();
        const bondProgress = useBondStore.getState().progress;
        const playlist = buildMusicPlaylist(customMusicTracks).filter((t) =>
          isMusicTrackUnlocked(t, bondProgress),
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
            musicPlaying: fromAutoEnd ? state.settings.musicPlaying : true,
          },
        }));
      },

      prevMusicTrack: () => {
        const { settings, customMusicTracks } = get();
        const bondProgress = useBondStore.getState().progress;
        const playlist = buildMusicPlaylist(customMusicTracks).filter((t) =>
          isMusicTrackUnlocked(t, bondProgress),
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
            musicPlaying: true,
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

      saveSceneSoundMemory: (sceneId) =>
        set((state) => {
          const s = state.settings;
          const mem: SceneSoundMemory = {
            presetId: s.presetId,
            ambientPlaying: s.ambientPlaying,
            ambientVolume: s.ambientVolume,
            musicPlaying: s.musicPlaying,
            musicVolume: s.musicVolume,
            musicTrackId: s.musicTrackId,
          };
          return {
            settings: {
              ...s,
              sceneSoundMemories: {
                ...(s.sceneSoundMemories ?? {}),
                [sceneId]: mem,
              },
            },
          };
        }),

      clearSceneSoundMemory: (sceneId) =>
        set((state) => {
          const nextMemories = { ...(state.settings.sceneSoundMemories ?? {}) };
          delete nextMemories[sceneId];
          return {
            settings: {
              ...state.settings,
              sceneSoundMemories: nextMemories,
            },
          };
        }),

      applySceneSoundMemoryIfSaved: (sceneId) => {
        const mem = get().settings.sceneSoundMemories?.[sceneId];
        if (!mem) return false;
        set((state) => ({
          settings: {
            ...state.settings,
            presetId: mem.presetId,
            ambientPlaying: mem.ambientPlaying,
            ambientVolume: mem.ambientVolume,
            musicPlaying: mem.musicPlaying,
            musicVolume: mem.musicVolume,
            ...(mem.musicTrackId ? { musicTrackId: mem.musicTrackId } : {}),
          },
        }));
        return true;
      },
    }),
    {
      name: 'chillspace-ambience-settings',
      storage: createDedupedStorage(),
      partialize: (state) => ({
        settings: {
          ...state.settings,
          // Never auto-start audio on fresh page reload (browser autoplay policy + calm UX)
          ambientPlaying: false,
          musicPlaying: false,
        },
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<AmbienceStoreState> | undefined;
        const raw = (p?.settings ?? {}) as Partial<AmbienceSettings> & {
          isPlaying?: boolean;
          musicPaused?: boolean;
        };
        const { isPlaying: _legacyPlaying, musicPaused: _legacyPaused, ...rest } = raw;
        void _legacyPlaying;
        void _legacyPaused;

        const migratedTrackId =
          rest.musicTrackId !== undefined
            ? rest.musicTrackId
            : rest.customMusicAssetId ?? DEFAULT_BUILTIN_TRACK_ID;

        return {
          ...current,
          settings: {
            ...DEFAULT_AMBIENCE_SETTINGS,
            ...rest,
            musicTrackId: migratedTrackId,
            ambientPlaying: false,
            musicPlaying: false,
          },
        };
      },
    },
  ),
);
