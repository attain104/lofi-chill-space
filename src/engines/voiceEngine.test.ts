import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VOICE_SETTINGS } from '../store/useSpaceStore';
import type { VoiceSettings } from '../types';

const cacheStore = vi.hoisted(() => new Map<string, { key: string; mimeType: string; blob: Blob; createdAt: number }>());
const playSpeechBlobMock = vi.hoisted(() => vi.fn());
const stopSpeechMock = vi.hoisted(() => vi.fn());
const setDuckingMock = vi.hoisted(() => vi.fn());

vi.mock('../db', () => ({
  getCachedVoiceClip: vi.fn(async (key: string) => cacheStore.get(key)),
  putCachedVoiceClip: vi.fn(async (key: string, mimeType: string, blob: Blob) => {
    cacheStore.set(key, { key, mimeType, blob, createdAt: Date.now() });
  }),
}));

vi.mock('./audioEngine', () => ({
  audioEngine: {
    playSpeechBlob: playSpeechBlobMock,
    stopSpeech: stopSpeechMock,
    setDucking: setDuckingMock,
  },
}));

vi.mock('../utils/desktopWindow', () => ({
  isDesktopRuntime: () => false,
}));

import {
  base64ToBlob,
  buildVoiceCacheKey,
  formatEdgeRate,
  voiceEngine,
} from './voiceEngine';

describe('voiceEngine utilities & orchestration', () => {
  beforeEach(() => {
    cacheStore.clear();
    playSpeechBlobMock.mockReset();
    stopSpeechMock.mockReset();
    setDuckingMock.mockReset();
    voiceEngine.stop();
    vi.restoreAllMocks();
  });

  it('formats Edge SSML rate percentages accurately', () => {
    expect(formatEdgeRate(1)).toBe('+0%');
    expect(formatEdgeRate(0.98)).toBe('-2%');
    expect(formatEdgeRate(1.15)).toBe('+15%');
    expect(formatEdgeRate(0.2)).toBe('-50%');
    expect(formatEdgeRate(3)).toBe('+50%');
  });

  it('produces deterministic cache keys without including API keys', () => {
    const s1: VoiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      provider: 'openai',
      customApiKey: 'sk-secret-1',
    };
    const s2: VoiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      provider: 'openai',
      customApiKey: 'sk-secret-2',
    };
    const k1 = buildVoiceCacheKey('  泡杯热茶  ', s1);
    const k2 = buildVoiceCacheKey('泡杯热茶', s2);
    expect(k1).toBe(k2);
    expect(k1).not.toContain('sk-secret');
  });

  it('decodes base64 payloads into non-empty Blobs', () => {
    const b64 = btoa('ID3-mock-mp3-bytes');
    const blob = base64ToBlob(b64, 'audio/mpeg');
    expect(blob.size).toBe('ID3-mock-mp3-bytes'.length);
    expect(blob.type).toBe('audio/mpeg');
  });

  it('skips synthesis when disabled unless forced', async () => {
    const disabled: VoiceSettings = { ...DEFAULT_VOICE_SETTINGS, enabled: false };
    const res = await voiceEngine.speak('测试文本', disabled);
    expect(res).toEqual({ ok: false, source: 'skipped' });
    expect(playSpeechBlobMock).not.toHaveBeenCalled();
  });

  it('synthesizes via Edge proxy, caches clip, and replays second call from IndexedDB cache', async () => {
    const mockB64 = btoa('FAKE_MP3_AUDIO_FRAME');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ mimeType: 'audio/mpeg', audioBase64: mockB64 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    playSpeechBlobMock.mockImplementation(async (_blob: Blob, onEnded?: () => void) => {
      onEnded?.();
    });

    const first = await voiceEngine.speak('嗨，今天也在窗边开工吗？', DEFAULT_VOICE_SETTINGS);
    expect(first).toEqual({ ok: true, source: 'edge' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(playSpeechBlobMock).toHaveBeenCalledTimes(1);

    // Second call with identical text & settings must hit cache (0 network calls)
    const second = await voiceEngine.speak('嗨，今天也在窗边开工吗？', DEFAULT_VOICE_SETTINGS);
    expect(second).toEqual({ ok: true, source: 'cache' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(playSpeechBlobMock).toHaveBeenCalledTimes(2);
  });

  it('cancels stale in-flight synthesis when stop() or a newer speak() is invoked', async () => {
    let resolveFetch!: (value: Response) => void;
    let notifyFetchStarted!: () => void;
    const fetchStarted = new Promise<void>((r) => {
      notifyFetchStarted = r;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
          notifyFetchStarted();
        }),
    );

    const pending = voiceEngine.speak('第一句尚未返回', DEFAULT_VOICE_SETTINGS);
    await fetchStarted;
    // Cancel while fetch is actively in flight
    voiceEngine.stop();
    resolveFetch(
      new Response(
        JSON.stringify({ mimeType: 'audio/mpeg', audioBase64: btoa('STALE_MP3') }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await pending;
    expect(res).toEqual({ ok: false, source: 'skipped' });
    expect(playSpeechBlobMock).not.toHaveBeenCalled();
  });
});
