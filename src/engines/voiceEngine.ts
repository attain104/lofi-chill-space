import { invoke } from '@tauri-apps/api/core';
import { getCachedVoiceClip, putCachedVoiceClip } from '../db';
import type { VoiceProvider, VoiceSettings } from '../types';
import { isDesktopRuntime } from '../utils/desktopWindow';
import { audioEngine } from './audioEngine';

export interface EdgeVoicePreset {
  id: string;
  label: string;
  tag: string;
  description: string;
}

export const EDGE_VOICE_PRESETS: EdgeVoicePreset[] = [
  {
    id: 'zh-CN-XiaoyiNeural',
    label: '晓伊 · 温柔少女',
    tag: '推荐',
    description: '清甜自然、轻声陪伴感，最贴合小屿的书桌氛围',
  },
  {
    id: 'zh-CN-XiaoxiaoNeural',
    label: '晓晓 · 温暖知性',
    tag: '自然',
    description: '吐字圆润细腻，适合较长的故事章节朗读',
  },
  {
    id: 'zh-TW-HsiaoChenNeural',
    label: '晓臻 · 软糯轻语',
    tag: '治愈',
    description: '语调柔和舒缓，深夜和雨天特别解压',
  },
  {
    id: 'zh-CN-YunxiNeural',
    label: '云希 · 温和少年',
    tag: '清澈',
    description: '干净沉稳的清澈声线，适合换换风格',
  },
];

export interface VoiceRuntimeState {
  speaking: boolean;
  loading: boolean;
  activeText: string | null;
  lastError: string | null;
}

export interface SpeakOptions {
  /** Bypass settings.enabled check (e.g. manual replay, preview button, or StoryModal toggle) */
  force?: boolean;
  /** Fall back to browser window.speechSynthesis if online neural synthesis fails */
  allowBrowserFallback?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface SpeakResult {
  ok: boolean;
  source: 'cache' | 'edge' | 'http' | 'browser' | 'skipped';
  error?: string;
}

interface TtsAudioPayload {
  mimeType: string;
  audioBase64: string;
}

export function formatEdgeRate(rate: number): string {
  const clamped = Math.min(1.5, Math.max(0.5, Number.isFinite(rate) ? rate : 1));
  const pct = Math.round((clamped - 1) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

export function buildVoiceCacheKey(text: string, settings: VoiceSettings): string {
  const normalized = text.trim().replace(/\s+/g, ' ');
  const rateTag = Math.round((Number.isFinite(settings.rate) ? settings.rate : 1) * 100);
  if (settings.provider === 'edge') {
    return `v1|edge|${settings.edgeVoice}|${rateTag}|${normalized}`;
  }
  const ep = settings.customEndpoint.trim();
  const model = settings.customModel.trim();
  const voice = settings.customVoice.trim();
  return `v1|${settings.provider}|${ep}|${model}|${voice}|${rateTag}|${normalized}`;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/mpeg' });
}

function normalizeSpokenText(raw: string): string {
  return raw
    .replace(/\r?\n+/g, '，')
    .replace(/\s+/g, ' ')
    .trim();
}

async function synthesizeViaEdge(text: string, settings: VoiceSettings): Promise<TtsAudioPayload> {
  const payload = {
    text,
    voice: settings.edgeVoice || 'zh-CN-XiaoyiNeural',
    rate: formatEdgeRate(settings.rate),
    pitch: '+0Hz',
  };

  if (isDesktopRuntime()) {
    return invoke<TtsAudioPayload>('synthesize_edge_tts', { req: payload });
  }

  const res = await fetch('/__tts/edge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({} as { error?: string }));
    throw new Error(errBody.error || `本地语音代理不可用 (HTTP ${res.status})`);
  }
  return (await res.json()) as TtsAudioPayload;
}

async function synthesizeViaHttp(
  mode: Extract<VoiceProvider, 'openai' | 'custom-get' | 'custom-post'>,
  text: string,
  settings: VoiceSettings,
): Promise<TtsAudioPayload> {
  const endpoint = settings.customEndpoint.trim();
  if (!endpoint) {
    throw new Error('请先在设置中填写 TTS 接口地址');
  }

  const payload = {
    mode,
    endpoint,
    apiKey: settings.customApiKey.trim() || undefined,
    model: settings.customModel.trim() || undefined,
    voice: settings.customVoice.trim() || undefined,
    text,
    speed: Math.min(2, Math.max(0.5, settings.rate || 1)),
    customBodyTemplate: settings.customBodyTemplate.trim() || undefined,
  };

  if (isDesktopRuntime()) {
    return invoke<TtsAudioPayload>('synthesize_http_tts', { req: payload });
  }

  const res = await fetch('/__tts/http', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({} as { error?: string }));
    throw new Error(errBody.error || `自定义 TTS 请求失败 (HTTP ${res.status})`);
  }
  return (await res.json()) as TtsAudioPayload;
}

class VoiceEngine {
  private seq = 0;
  private state: VoiceRuntimeState = {
    speaking: false,
    loading: false,
    activeText: null,
    lastError: null,
  };
  private listeners = new Set<(state: VoiceRuntimeState) => void>();

  getState(): VoiceRuntimeState {
    return { ...this.state };
  }

  subscribe(listener: (state: VoiceRuntimeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<VoiceRuntimeState>): void {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  stop(): void {
    this.seq += 1;
    audioEngine.stopSpeech();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    audioEngine.setDucking(false);
    if (this.state.speaking || this.state.loading || this.state.activeText !== null) {
      this.setState({ speaking: false, loading: false, activeText: null });
    }
  }

  async speak(
    rawText: string,
    settings: VoiceSettings,
    options: SpeakOptions = {},
  ): Promise<SpeakResult> {
    const text = normalizeSpokenText(rawText);
    if (!text) {
      return { ok: false, source: 'skipped' };
    }
    if (settings.provider === 'off') {
      return { ok: false, source: 'skipped' };
    }
    if (!options.force && !settings.enabled) {
      return { ok: false, source: 'skipped' };
    }

    this.stop();
    const mySeq = ++this.seq;
    this.setState({ activeText: text, lastError: null });

    if (settings.provider === 'browser') {
      return this.speakWithBrowser(text, settings, mySeq, options);
    }

    const cacheKey = buildVoiceCacheKey(text, settings);

    // 1) Try local IndexedDB cache first (0ms offline playback)
    const cached = await getCachedVoiceClip(cacheKey);
    if (mySeq !== this.seq) {
      return { ok: false, source: 'skipped' };
    }
    if (cached && cached.blob.size > 0) {
      const played = await this.playAudioBlob(cached.blob, mySeq, options);
      if (played) {
        return { ok: true, source: 'cache' };
      }
      return { ok: false, source: 'cache', error: this.state.lastError ?? undefined };
    }

    // 2) Synthesize via Edge Neural TTS or OpenAI/Custom HTTP TTS
    this.setState({ loading: true });
    try {
      const result =
        settings.provider === 'edge'
          ? await synthesizeViaEdge(text, settings)
          : await synthesizeViaHttp(settings.provider, text, settings);

      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }

      const blob = base64ToBlob(result.audioBase64, result.mimeType);
      if (blob.size === 0) {
        throw new Error('合成结果为空音频');
      }

      void putCachedVoiceClip(cacheKey, result.mimeType || 'audio/mpeg', blob);
      this.setState({ loading: false });

      const played = await this.playAudioBlob(blob, mySeq, options);
      const source = settings.provider === 'edge' ? 'edge' : 'http';
      return played
        ? { ok: true, source }
        : { ok: false, source, error: this.state.lastError ?? undefined };
    } catch (err) {
      if (mySeq !== this.seq) {
        return { ok: false, source: 'skipped' };
      }
      const message = err instanceof Error ? err.message : 'AI 语音合成失败';
      this.setState({ loading: false, lastError: message });

      if (options.allowBrowserFallback !== false) {
        const fb = await this.speakWithBrowser(text, settings, mySeq, options);
        if (fb.ok) {
          return fb;
        }
      }

      this.setState({ speaking: false, activeText: null });
      options.onError?.(message);
      options.onEnd?.();
      return { ok: false, source: settings.provider === 'edge' ? 'edge' : 'http', error: message };
    }
  }

  private async playAudioBlob(
    blob: Blob,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<boolean> {
    if (mySeq !== this.seq) return false;
    this.setState({ speaking: true, loading: false });
    options.onStart?.();
    try {
      await audioEngine.playSpeechBlob(blob, () => {
        if (mySeq === this.seq) {
          this.setState({ speaking: false, activeText: null });
          options.onEnd?.();
        }
      });
      return true;
    } catch (err) {
      if (mySeq === this.seq) {
        const message =
          err instanceof Error
            ? `浏览器暂未允许自动播放音频（点击页面任意处后即可恢复）：${err.message}`
            : '音频播放被拦截';
        audioEngine.stopSpeech();
        this.setState({ speaking: false, loading: false, activeText: null, lastError: message });
        options.onError?.(message);
        options.onEnd?.();
      }
      return false;
    }
  }

  private speakWithBrowser(
    text: string,
    settings: VoiceSettings,
    mySeq: number,
    options: SpeakOptions,
  ): Promise<SpeakResult> {
    return new Promise((resolve) => {
      const synth =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : null;

      if (!synth) {
        if (mySeq === this.seq) {
          this.setState({ speaking: false, loading: false, activeText: null });
          options.onEnd?.();
        }
        resolve({ ok: false, source: 'browser', error: '当前运行环境不支持系统朗读' });
        return;
      }

      try {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = Math.min(1.5, Math.max(0.6, settings.rate || 0.98));

        // Prefer a gentle Chinese female system voice if available
        const voices = synth.getVoices();
        const preferred =
          voices.find((v) => /zh/i.test(v.lang) && /(xiaoyi|xiaoxiao|yaoyao|huihui|tingting)/i.test(v.name)) ||
          voices.find((v) => /^zh(-CN)?/i.test(v.lang));
        if (preferred) {
          utter.voice = preferred;
        }

        let started = false;
        const markStarted = () => {
          if (started || mySeq !== this.seq) return;
          started = true;
          audioEngine.setDucking(true);
          this.setState({ speaking: true, loading: false });
          options.onStart?.();
        };
        const finish = () => {
          if (mySeq === this.seq) {
            audioEngine.setDucking(false);
            this.setState({ speaking: false, loading: false, activeText: null });
            options.onEnd?.();
          }
        };

        utter.onstart = markStarted;
        utter.onend = finish;
        utter.onerror = finish;

        markStarted();
        synth.speak(utter);
        resolve({ ok: true, source: 'browser' });
      } catch (err) {
        if (mySeq === this.seq) {
          audioEngine.setDucking(false);
          this.setState({ speaking: false, loading: false, activeText: null });
          options.onEnd?.();
        }
        resolve({
          ok: false,
          source: 'browser',
          error: err instanceof Error ? err.message : '系统朗读失败',
        });
      }
    });
  }
}

export const voiceEngine = new VoiceEngine();
