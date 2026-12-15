import type { AmbiencePresetId } from '../../types';
import { startProceduralPreset, type ProceduralHandle } from './proceduralAmbience';

const FADE_TIME_SEC = 0.65;

export interface AmbientTrackHost {
  getContext: () => AudioContext | null;
  ensureContext: () => AudioContext | null;
  getAmbientGain: () => GainNode | null;
  applyTrackGain: (node: GainNode | null, value: number, fadeSec?: number) => void;
  onTrackIdle?: () => void;
}

export class AmbientTrackController {
  private readonly host: AmbientTrackHost;

  private playing = false;
  private presetId: AmbiencePresetId = 'none';
  private volume = 0.45;

  private proceduralHandle: ProceduralHandle | null = null;
  private customAmbientEl: HTMLAudioElement | null = null;
  private customAmbientUrl: string | null = null;
  private customAmbientSource: MediaElementAudioSourceNode | null = null;
  private fadeTimerId: number | null = null;
  private hasCustomAmbient = false;

  constructor(host: AmbientTrackHost) {
    this.host = host;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  async setPlaying(playing: boolean): Promise<void> {
    this.playing = playing;
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }

    if (!playing) {
      this.fadeOut();
      return;
    }

    const ctx = this.host.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.playing) return;

    this.syncSource();
    this.host.applyTrackGain(this.host.getAmbientGain(), this.volume, 0.45);
  }

  setPreset(presetId: AmbiencePresetId): void {
    const changed = this.presetId !== presetId;
    this.presetId = presetId;
    if (changed && this.playing && !this.hasCustomAmbient) {
      this.syncSource();
      this.host.applyTrackGain(this.host.getAmbientGain(), this.volume);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.playing) {
      this.host.applyTrackGain(this.host.getAmbientGain(), this.volume);
    }
  }

  setCustomBlob(blob: Blob | null): void {
    this.releaseCustomAmbient();
    this.hasCustomAmbient = blob !== null;

    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      this.customAmbientUrl = url;
      this.customAmbientEl = audio;
    }

    if (this.playing) {
      this.syncSource();
      this.host.applyTrackGain(this.host.getAmbientGain(), this.volume);
    }
  }

  dispose(): void {
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    this.stopProcedural();
    this.releaseCustomAmbient();
  }

  private syncSource(): void {
    const ctx = this.host.getContext();
    const ambientGain = this.host.getAmbientGain();
    if (!ctx || !ambientGain) return;

    if (this.hasCustomAmbient && this.customAmbientEl) {
      this.stopProcedural();
      if (!this.customAmbientSource) {
        this.customAmbientSource = ctx.createMediaElementSource(this.customAmbientEl);
        this.customAmbientSource.connect(ambientGain);
      }
      void this.customAmbientEl.play().catch(() => {});
      return;
    }

    if (this.customAmbientEl) {
      this.customAmbientEl.pause();
    }

    this.stopProcedural();
    if (this.presetId !== 'none') {
      this.proceduralHandle = startProceduralPreset(ctx, ambientGain, this.presetId);
    }
  }

  private fadeOut(): void {
    const ctx = this.host.getContext();
    const ambientGain = this.host.getAmbientGain();
    if (!ctx) {
      this.stopProcedural();
      this.customAmbientEl?.pause();
      return;
    }
    const now = ctx.currentTime;
    if (ambientGain) {
      ambientGain.gain.cancelScheduledValues(now);
      ambientGain.gain.setValueAtTime(ambientGain.gain.value, now);
      ambientGain.gain.linearRampToValueAtTime(0, now + FADE_TIME_SEC);
    }

    this.fadeTimerId = window.setTimeout(() => {
      this.fadeTimerId = null;
      if (this.playing) return;
      this.stopProcedural();
      this.customAmbientEl?.pause();
      this.host.onTrackIdle?.();
    }, FADE_TIME_SEC * 1000 + 80);
  }

  private stopProcedural(): void {
    if (this.proceduralHandle) {
      this.proceduralHandle.stop();
      this.proceduralHandle = null;
    }
  }

  private releaseCustomAmbient(): void {
    if (this.customAmbientEl) {
      this.customAmbientEl.pause();
      this.customAmbientEl.src = '';
    }
    this.customAmbientSource?.disconnect();
    this.customAmbientSource = null;
    this.customAmbientEl = null;
    if (this.customAmbientUrl) {
      URL.revokeObjectURL(this.customAmbientUrl);
      this.customAmbientUrl = null;
    }
  }
}
