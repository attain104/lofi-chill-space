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
  applyVoiceVendorPreset,
  base64ToBlob,
  buildStaticBubbleClipUrl,
  buildStaticStoryClipUrl,
  buildVoiceCacheKey,
  normalizeLegacyVoiceProvider,
  resolveEffectiveVoiceSettings,
  splitIntoSentences,
  VOICE_VENDOR_PRESETS,
  voiceEngine,
} from './voiceEngine';

const OPENAI_VOICE_SETTINGS: VoiceSettings = {
  ...DEFAULT_VOICE_SETTINGS,
  provider: 'openai',
  presetVendor: 'siliconflow-cosyvoice2',
  customEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
  customApiKey: 'sk-test-key',
  customModel: 'FunAudioLLM/CosyVoice2-0.5B',
  customVoice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
};

describe('voiceEngine utilities & orchestration', () => {
  beforeEach(() => {
    cacheStore.clear();
    playSpeechBlobMock.mockReset();
    stopSpeechMock.mockReset();
    setDuckingMock.mockReset();
    voiceEngine.clearStaticMissCache();
    voiceEngine.stop();
    vi.restoreAllMocks();
  });

  it('normalizes deprecated legacy edge provider cleanly to offline-pack', () => {
    expect(normalizeLegacyVoiceProvider('edge')).toBe('offline-pack');
    expect(normalizeLegacyVoiceProvider('openai')).toBe('openai');
    expect(normalizeLegacyVoiceProvider(undefined)).toBe('offline-pack');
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

  it('differentiates cache keys across emotion styles and instruct hints', () => {
    const warmKey = buildVoiceCacheKey('晚安，早点休息。', OPENAI_VOICE_SETTINGS, {
      emotion: 'warm',
      instruct: '用温柔语气',
    });
    const coolKey = buildVoiceCacheKey('晚安，早点休息。', OPENAI_VOICE_SETTINGS, {
      emotion: 'cool',
      instruct: '用冷静语气',
    });
    const whisperKey = buildVoiceCacheKey('晚安，早点休息。', OPENAI_VOICE_SETTINGS, {
      emotion: 'whisper',
      instruct: '用轻语语气',
    });
    expect(warmKey).not.toBe(coolKey);
    expect(warmKey).not.toBe(whisperKey);
    expect(coolKey).not.toBe(whisperKey);
  });

  it('plays offline CosyVoice2 clips in default offline-pack mode and never falls back to Edge TTS', async () => {
    expect(DEFAULT_VOICE_SETTINGS.provider).toBe('offline-pack');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(new Uint8Array([0x49, 0x44, 0x33, 0x04]), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      }),
    );
    playSpeechBlobMock.mockImplementation(async (_blob: Blob, onEnded?: () => void) => {
      onEnded?.();
    });

    // Built-in prop / focus clip plays directly via static offline pack
    const staticRes = await voiceEngine.speak('新的一轮开始啦', DEFAULT_VOICE_SETTINGS, {
      packId: 'xiaoyu',
      dialogueClip: { packId: 'xiaoyu', dialogueId: 'focus-start-0' },
    });
    expect(staticRes).toEqual({ ok: true, source: 'static' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Dynamic line without static clip skips silently (zero Edge TTS calls!)
    const dynamicRes = await voiceEngine.speak('完成了自定义待办任务', DEFAULT_VOICE_SETTINGS, {
      packId: 'xiaoyu',
    });
    expect(dynamicRes).toEqual({ ok: false, source: 'skipped' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('resolves per-character voice settings cleanly without mutating user settings', () => {
    const snapshot = JSON.stringify(DEFAULT_VOICE_SETTINGS);

    const xiaoyu = resolveEffectiveVoiceSettings(DEFAULT_VOICE_SETTINGS, 'xiaoyu', 'warm');
    expect(xiaoyu.settings.customVoice).toBe('FunAudioLLM/CosyVoice2-0.5B:anna');
    expect(xiaoyu.pitch).toBe('+2Hz');
    expect(xiaoyu.instruct).toContain('温柔');

    const eri = resolveEffectiveVoiceSettings(DEFAULT_VOICE_SETTINGS, 'eri', 'cool');
    expect(eri.settings.customVoice).toBe('FunAudioLLM/CosyVoice2-0.5B:claire');
    expect(eri.pitch).toBe('-4Hz');
    expect(eri.instruct).toContain('冷静');

    // Original settings object must remain completely unmutated
    expect(JSON.stringify(DEFAULT_VOICE_SETTINGS)).toBe(snapshot);
  });

  it('exposes complete Route A/B/C vendor presets with ready templates', () => {
    const ids = VOICE_VENDOR_PRESETS.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'offline-pack',
        'siliconflow-cosyvoice2',
        'doubao-seed',
        'minimax-speech',
        'fish-audio',
        'gpt-sovits',
        'cosyvoice-local',
        'indextts-local',
        'browser',
      ]),
    );
    expect(ids).not.toContain('edge');

    const sovitsPatch = applyVoiceVendorPreset(DEFAULT_VOICE_SETTINGS, 'gpt-sovits');
    expect(sovitsPatch.provider).toBe('custom-post');
    expect(sovitsPatch.customBodyTemplate).toContain('{{text}}');
    expect(sovitsPatch.customBodyTemplate).toContain('{{emotion}}');
    expect(sovitsPatch.customBodyTemplate).toContain('{{ref_audio}}');
    expect(sovitsPatch.customBodyTemplate).toContain('{{ref_text}}');

    const sfPatch = applyVoiceVendorPreset(DEFAULT_VOICE_SETTINGS, 'siliconflow-cosyvoice2');
    expect(sfPatch.provider).toBe('openai');
    expect(sfPatch.customEndpoint).toContain('siliconflow.cn');
  });

  it('splits longer multi-sentence lines naturally while keeping short lines intact', () => {
    expect(splitIntoSentences('嗨，今天也在窗边开工吗？')).toEqual(['嗨，今天也在窗边开工吗？']);

    const longLine =
      '高架桥上的末班电车刚滑过去，对面楼顶那块旧影院灯牌还亮着。雨夜果然最适合戴上耳机写点东西，我们慢慢推进吧！';
    const parts = splitIntoSentences(longLine);
    expect(parts.length).toBe(2);
    expect(parts[0]).toBe('高架桥上的末班电车刚滑过去，对面楼顶那块旧影院灯牌还亮着。');
    expect(parts[1]).toBe('雨夜果然最适合戴上耳机写点东西，我们慢慢推进吧！');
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

  it('synthesizes via HTTP TTS proxy, caches clip, and replays second call from IndexedDB cache', async () => {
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

    const first = await voiceEngine.speak('嗨，今天也在窗边开工吗？', OPENAI_VOICE_SETTINGS);
    expect(first).toEqual({ ok: true, source: 'http' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(playSpeechBlobMock).toHaveBeenCalledTimes(1);

    // Second call with identical text & settings must hit cache (0 network calls)
    const second = await voiceEngine.speak('嗨，今天也在窗边开工吗？', OPENAI_VOICE_SETTINGS);
    expect(second).toEqual({ ok: true, source: 'cache' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(playSpeechBlobMock).toHaveBeenCalledTimes(2);
  });

  it('plays Route D static story voice pack directly and negative-caches 404 misses with seamless fallback', async () => {
    const staticAudioBytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/audio/story/xiaoyu/ch1-rain-window/1.mp3') {
        return new Response(staticAudioBytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }
      if (url === '/audio/story/xiaoyu/ch1-rain-window/99.mp3') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({ mimeType: 'audio/mpeg', audioBase64: btoa('HTTP_FALLBACK_MP3') }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    playSpeechBlobMock.mockImplementation(async (_blob: Blob, onEnded?: () => void) => {
      onEnded?.();
    });

    // Hit static pack directly
    const hit = await voiceEngine.speak('雨声里的第一句台词', OPENAI_VOICE_SETTINGS, {
      packId: 'xiaoyu',
      storyClip: { packId: 'xiaoyu', chapterId: 'ch1-rain-window', lineIndex: 1 },
    });
    expect(hit).toEqual({ ok: true, source: 'static' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Miss static pack (404) -> falls through cleanly to HTTP TTS
    const missFirst = await voiceEngine.speak('不存在静态音轨的句子', OPENAI_VOICE_SETTINGS, {
      packId: 'xiaoyu',
      storyClip: { packId: 'xiaoyu', chapterId: 'ch1-rain-window', lineIndex: 99 },
    });
    expect(missFirst).toEqual({ ok: true, source: 'http' });
    // 1 static 404 probe + 1 HTTP TTS proxy call = 3 total calls so far
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Repeat missing clip -> negative cache skips static probe (0ms) and hits IndexedDB cache (0 fetch)
    const missSecond = await voiceEngine.speak('不存在静态音轨的句子', OPENAI_VOICE_SETTINGS, {
      packId: 'xiaoyu',
      storyClip: { packId: 'xiaoyu', chapterId: 'ch1-rain-window', lineIndex: 99 },
    });
    expect(missSecond).toEqual({ ok: true, source: 'cache' });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('streams multi-sentence lines with lookahead prefetching while chunk 1 plays', async () => {
    const fetchOrder: string[] = [];
    let finishFirstPlayback!: () => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { text?: string };
      fetchOrder.push(parsed.text ?? '');
      return new Response(
        JSON.stringify({ mimeType: 'audio/mpeg', audioBase64: btoa(`MP3_CHUNK_${fetchOrder.length}`) }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    let playCallCount = 0;
    playSpeechBlobMock.mockImplementation(async (_blob: Blob, onEnded?: () => void) => {
      playCallCount += 1;
      if (playCallCount === 1) {
        finishFirstPlayback = () => onEnded?.();
      } else {
        onEnded?.();
      }
    });

    const longText =
      '高架桥上的末班电车刚滑过去，对面楼顶那块旧影院灯牌还亮着。雨夜果然最适合戴上耳机写点东西，我们慢慢推进吧！';

    const speakPromise = voiceEngine.speak(longText, OPENAI_VOICE_SETTINGS, {
      packId: 'eri',
      emotion: 'cool',
    });

    // Wait microtasks for chunk 1 playback to start and chunk 2 prefetch to kick off
    await vi.waitFor(() => {
      expect(playCallCount).toBe(1);
      expect(fetchOrder).toHaveLength(2);
    });

    // Chunk 2 was already prefetched BEFORE chunk 1 finished playing!
    finishFirstPlayback();
    const res = await speakPromise;
    expect(res).toEqual({ ok: true, source: 'http' });
    expect(playCallCount).toBe(2);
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

    const pending = voiceEngine.speak('第一句尚未返回', OPENAI_VOICE_SETTINGS);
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

  it('resolves Route D static URLs for story choice replies and built-in desk bubbles', async () => {
    expect(
      buildStaticStoryClipUrl({
        packId: 'xiaoyu',
        chapterId: 'ch1-rain-window',
        lineIndex: 2,
        choiceIndex: 1,
        replyIndex: 0,
      }),
    ).toBe('/audio/story/xiaoyu/ch1-rain-window/2-c1-r0.mp3');

    expect(
      buildStaticBubbleClipUrl({
        packId: 'eri',
        dialogueId: 'eri-break-latte',
      }),
    ).toBe('/audio/bubbles/eri/eri-break-latte.mp3');

    expect(
      buildStaticBubbleClipUrl({
        packId: 'eri',
        dialogueId: 'eri-break-latte',
        replyChoiceIndex: 0,
      }),
    ).toBe('/audio/bubbles/eri/eri-break-latte-r0.mp3');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(new Uint8Array([0x49, 0x44, 0x33, 0x03]), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      }),
    );

    const res = await voiceEngine.speak('这一轮先停在这儿吧。', DEFAULT_VOICE_SETTINGS, {
      packId: 'eri',
      dialogueClip: { packId: 'eri', dialogueId: 'eri-break-latte' },
    });
    expect(res).toEqual({ ok: true, source: 'static' });
    expect(fetchSpy).toHaveBeenCalledWith('/audio/bubbles/eri/eri-break-latte.mp3');
  });
});
