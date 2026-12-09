import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({
  listAmbienceAssetMetas: vi.fn(async () => []),
}));

import { DEFAULT_AMBIENCE_SETTINGS, useAmbienceStore } from './useAmbienceStore';

describe('useAmbienceStore (decoupled ambient & music tracks)', () => {
  beforeEach(() => {
    useAmbienceStore.setState({
      settings: { ...DEFAULT_AMBIENCE_SETTINGS },
      customMusicTracks: [],
      lastActiveTracks: { ambient: true, music: true },
    });
  });

  it('toggles music independently without enabling ambient white noise', () => {
    useAmbienceStore.getState().toggleMusicPlaying();

    const s1 = useAmbienceStore.getState().settings;
    expect(s1.musicPlaying).toBe(true);
    expect(s1.ambientPlaying).toBe(false);

    useAmbienceStore.getState().selectMusicTrack('builtin:rainy-jazz', true);
    const s2 = useAmbienceStore.getState().settings;
    expect(s2.musicPlaying).toBe(true);
    expect(s2.ambientPlaying).toBe(false);
  });

  it('toggles ambient independently and auto-selects rain if preset was none', () => {
    useAmbienceStore.getState().setPreset('none');
    useAmbienceStore.getState().toggleAmbientPlaying();

    const s = useAmbienceStore.getState().settings;
    expect(s.ambientPlaying).toBe(true);
    expect(s.presetId).toBe('rain');
    expect(s.musicPlaying).toBe(false);
  });

  it('remembers which tracks were active across global mute/unmute', () => {
    // Only music is playing
    useAmbienceStore.getState().toggleMusicPlaying();
    expect(useAmbienceStore.getState().settings.musicPlaying).toBe(true);
    expect(useAmbienceStore.getState().settings.ambientPlaying).toBe(false);

    // Global mute stops everything
    useAmbienceStore.getState().toggleAllAudio();
    expect(useAmbienceStore.getState().settings.musicPlaying).toBe(false);
    expect(useAmbienceStore.getState().settings.ambientPlaying).toBe(false);

    // Global unmute restores ONLY music (does not unexpectedly turn on ambient)
    useAmbienceStore.getState().toggleAllAudio();
    expect(useAmbienceStore.getState().settings.musicPlaying).toBe(true);
    expect(useAmbienceStore.getState().settings.ambientPlaying).toBe(false);
  });
});
