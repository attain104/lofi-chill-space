import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SPACE_SETTINGS,
  LEGACY_GLASSES_STORAGE_KEY,
  LEGACY_HAIR_STORAGE_KEY,
} from './useSpaceStore';

const SPACE_STORAGE_KEY = 'chillspace-space-settings';

describe('useSpaceStore outfit migration & API key preservation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  it('automatically migrates legacy localStorage outfit keys on first load when store key is absent', async () => {
    window.localStorage.setItem(LEGACY_HAIR_STORAGE_KEY, 'long');
    window.localStorage.setItem(LEGACY_GLASSES_STORAGE_KEY, '1');

    const { useSpaceStore } = await import('./useSpaceStore');
    const settings = useSpaceStore.getState().settings;

    expect(settings.companionHairstyle).toBe('long');
    expect(settings.companionGlasses).toBe(true);
  });

  it('migrates legacy outfit keys during persist merge when existing persisted payload lacks outfit fields', async () => {
    window.localStorage.setItem(LEGACY_HAIR_STORAGE_KEY, 'long');
    window.localStorage.setItem(LEGACY_GLASSES_STORAGE_KEY, '1');
    window.localStorage.setItem(
      SPACE_STORAGE_KEY,
      JSON.stringify({
        state: {
          settings: {
            theme: 'night',
            weatherCity: '杭州',
          },
        },
        version: 0,
      }),
    );

    const { useSpaceStore } = await import('./useSpaceStore');
    const settings = useSpaceStore.getState().settings;

    expect(settings.theme).toBe('night');
    expect(settings.weatherCity).toBe('杭州');
    expect(settings.companionHairstyle).toBe('long');
    expect(settings.companionGlasses).toBe(true);
  });

  it('prefers persisted chillspace-space-settings outfit fields over legacy keys when both exist', async () => {
    window.localStorage.setItem(LEGACY_HAIR_STORAGE_KEY, 'long');
    window.localStorage.setItem(LEGACY_GLASSES_STORAGE_KEY, '1');
    window.localStorage.setItem(
      SPACE_STORAGE_KEY,
      JSON.stringify({
        state: {
          settings: {
            ...DEFAULT_SPACE_SETTINGS,
            companionHairstyle: 'bun',
            companionGlasses: false,
          },
        },
        version: 0,
      }),
    );

    const { useSpaceStore } = await import('./useSpaceStore');
    const settings = useSpaceStore.getState().settings;

    expect(settings.companionHairstyle).toBe('bun');
    expect(settings.companionGlasses).toBe(false);
  });

  it('preserves existing local customApiKey when applying a redacted backup and mirrors outfit updates to legacy keys', async () => {
    const { useSpaceStore } = await import('./useSpaceStore');

    useSpaceStore.getState().updateVoiceSettings({ customApiKey: 'sk-local-secret' });
    expect(useSpaceStore.getState().settings.voice.customApiKey).toBe('sk-local-secret');

    useSpaceStore.getState().updateSettings({
      companionHairstyle: 'long',
      companionGlasses: true,
      voice: {
        ...DEFAULT_SPACE_SETTINGS.voice,
        provider: 'openai',
        customApiKey: '',
      },
    });

    const updated = useSpaceStore.getState().settings;
    expect(updated.voice.provider).toBe('openai');
    expect(updated.voice.customApiKey).toBe('sk-local-secret');
    expect(updated.companionHairstyle).toBe('long');
    expect(updated.companionGlasses).toBe(true);
    expect(window.localStorage.getItem(LEGACY_HAIR_STORAGE_KEY)).toBe('long');
    expect(window.localStorage.getItem(LEGACY_GLASSES_STORAGE_KEY)).toBe('1');
    expect(updated.ai?.speakReplies).toBe(false);
    expect(updated.quickTranslateEnabled).toBe(true);
  });

  it('migrates untouched legacy Xiaoyu default voice even when upgrading from Eri theme, while preserving custom overrides', async () => {
    window.localStorage.setItem(
      SPACE_STORAGE_KEY,
      JSON.stringify({
        state: {
          settings: {
            ...DEFAULT_SPACE_SETTINGS,
            companionPack: 'eri',
            voice: {
              ...DEFAULT_SPACE_SETTINGS.voice,
              provider: 'edge',
              presetVendor: 'edge',
              edgeVoice: 'zh-CN-XiaoxiaoNeural',
              voiceDefaultVersion: 2,
              perPackVoice: {
                xiaoyu: { edgeVoice: 'zh-CN-XiaoyiNeural', rate: 0.98, pitch: '+0Hz', style: 'gentle' },
                eri: { edgeVoice: 'zh-CN-XiaoxiaoNeural', rate: 1.08, pitch: '-2Hz', style: 'calm' },
              },
            },
          },
        },
        version: 0,
      }),
    );

    const { useSpaceStore } = await import('./useSpaceStore');
    const voice = useSpaceStore.getState().settings.voice;

    // Legacy Edge default migrates cleanly to built-in offline CosyVoice2 pack (no mechanical Edge speech)
    expect(voice.provider).toBe('offline-pack');
    expect(voice.presetVendor).toBe('offline-pack');
    // Untouched legacy Xiaoyu default migrates cleanly to XiaoxiaoNeural (+2Hz / 0.96x)
    expect(voice.perPackVoice?.xiaoyu?.edgeVoice).toBe('zh-CN-XiaoxiaoNeural');
    expect(voice.perPackVoice?.xiaoyu?.pitch).toBe('+2Hz');
    expect(voice.perPackVoice?.xiaoyu?.rate).toBe(0.96);
    // Customized Eri rate/pitch must remain completely untouched
    expect(voice.perPackVoice?.eri?.rate).toBe(1.08);
    expect(voice.perPackVoice?.eri?.pitch).toBe('-2Hz');
    expect(voice.voiceDefaultVersion).toBe(4);
  });
});
