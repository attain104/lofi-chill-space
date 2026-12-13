import { useEffect } from 'react';
import { getBuiltinTrack, isBuiltinTrackId } from '../config/lofiTracks';
import { getAmbienceAsset } from '../db';
import { audioEngine } from '../engines/audioEngine';
import { sessionTracker } from '../engines/sessionTracker';
import { useAmbienceStore } from '../store';

export function useAudioSync(): void {
  const ambienceSettings = useAmbienceStore((s) => s.settings);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);

  // Sync active window scene with sessionTracker
  useEffect(() => {
    sessionTracker.setSceneId(ambienceSettings.builtinImageId);
  }, [ambienceSettings.builtinImageId]);

  // Sync decoupled audioEngine tracks, volumes, and presets
  useEffect(() => {
    audioEngine.setPreset(ambienceSettings.presetId);
  }, [ambienceSettings.presetId]);

  useEffect(() => {
    audioEngine.setVolumes({
      ambientVolume: ambienceSettings.ambientVolume,
      musicVolume: ambienceSettings.musicVolume,
      speechVolume: ambienceSettings.speechVolume,
      duckingRatio: ambienceSettings.duckingRatio,
    });
  }, [
    ambienceSettings.ambientVolume,
    ambienceSettings.musicVolume,
    ambienceSettings.speechVolume,
    ambienceSettings.duckingRatio,
  ]);

  useEffect(() => {
    void audioEngine.setAmbientPlaying(ambienceSettings.ambientPlaying);
  }, [ambienceSettings.ambientPlaying]);

  useEffect(() => {
    void audioEngine.setMusicPlaying(ambienceSettings.musicPlaying);
  }, [ambienceSettings.musicPlaying]);

  useEffect(() => {
    let active = true;
    async function loadCustomAmbient() {
      if (!ambienceSettings.customAmbientAssetId) {
        audioEngine.setCustomAmbientBlob(null);
        return;
      }
      const asset = await getAmbienceAsset(ambienceSettings.customAmbientAssetId);
      if (active) {
        audioEngine.setCustomAmbientBlob(asset?.blob ?? null);
      }
    }
    void loadCustomAmbient();
    return () => {
      active = false;
    };
  }, [ambienceSettings.customAmbientAssetId]);

  useEffect(() => {
    let active = true;
    async function loadSelectedMusic() {
      const trackId = ambienceSettings.musicTrackId;
      if (!trackId) {
        audioEngine.setMusicTrack(null);
        return;
      }

      if (isBuiltinTrackId(trackId)) {
        const builtin = getBuiltinTrack(trackId);
        if (builtin) {
          audioEngine.setMusicTrack({ kind: 'builtin', track: builtin });
          return;
        }
      }

      const asset = await getAmbienceAsset(trackId);
      if (!active) return;
      if (asset?.blob) {
        audioEngine.setMusicTrack({ kind: 'custom', id: asset.id, blob: asset.blob });
      } else {
        const fallback = getBuiltinTrack('warm-rhodes');
        audioEngine.setMusicTrack(fallback ? { kind: 'builtin', track: fallback } : null);
      }
    }
    void loadSelectedMusic();
    return () => {
      active = false;
    };
  }, [ambienceSettings.musicTrackId]);

  useEffect(() => {
    audioEngine.setMusicLoop(ambienceSettings.musicRepeatMode === 'single');
  }, [ambienceSettings.musicRepeatMode]);

  useEffect(() => {
    return audioEngine.onMusicEnded(() => {
      nextMusicTrack(true);
    });
  }, [nextMusicTrack]);
}
