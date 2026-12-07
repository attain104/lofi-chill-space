import type { AmbiencePresetId } from '../types';

const FADE_TIME_SEC = 0.65;

interface ProceduralHandle {
  stop: () => void;
}

/**
 * Pure Web Audio API multi-track mixer (React-free).
 * Tracks:
 * - ambient: procedural natural soundscape OR custom uploaded ambient audio Blob
 * - music: Lo-Fi music track (custom uploaded Blob / playlist item)
 * - speech: companion voice / story narration track + automatic Audio Ducking
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private speechGain: GainNode | null = null;
  private duckingGain: GainNode | null = null;

  private isPlaying = false;
  private presetId: AmbiencePresetId = 'none';
  private ambientVolume = 0.45;
  private musicVolume = 0.35;
  private speechVolume = 0.9;
  private duckingRatio = 0.3;
  private isDucked = false;

  private proceduralHandle: ProceduralHandle | null = null;

  private customAmbientEl: HTMLAudioElement | null = null;
  private customAmbientUrl: string | null = null;
  private customAmbientSource: MediaElementAudioSourceNode | null = null;

  private customMusicEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;
  private customMusicSource: MediaElementAudioSourceNode | null = null;

  private speechSource: MediaElementAudioSourceNode | null = null;
  private fadeOutTimerId: number | null = null;

  private hasCustomAmbient = false;
  private hasCustomMusic = false;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    const duckingGain = ctx.createGain();
    const ambientGain = ctx.createGain();
    const musicGain = ctx.createGain();
    const speechGain = ctx.createGain();

    masterGain.gain.value = 1;
    duckingGain.gain.value = this.isDucked ? this.duckingRatio : 1;
    ambientGain.gain.value = 0;
    musicGain.gain.value = 0;
    speechGain.gain.value = this.speechVolume;

    ambientGain.connect(duckingGain);
    musicGain.connect(duckingGain);
    duckingGain.connect(masterGain);
    speechGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.duckingGain = duckingGain;
    this.ambientGain = ambientGain;
    this.musicGain = musicGain;
    this.speechGain = speechGain;

    return ctx;
  }

  async setPlaying(playing: boolean): Promise<void> {
    this.isPlaying = playing;
    if (this.fadeOutTimerId !== null) {
      window.clearTimeout(this.fadeOutTimerId);
      this.fadeOutTimerId = null;
    }

    if (!playing) {
      this.fadeOutAll();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    this.syncAmbientSource();
    this.syncMusicPlayback();
    this.fadeInAll();
  }

  setPreset(presetId: AmbiencePresetId): void {
    const changed = this.presetId !== presetId;
    this.presetId = presetId;
    if (changed && this.isPlaying && !this.hasCustomAmbient) {
      this.syncAmbientSource();
      this.applyTrackGain(this.ambientGain, this.ambientVolume);
    }
  }

  setVolumes(volumes: {
    ambientVolume?: number;
    musicVolume?: number;
    speechVolume?: number;
    duckingRatio?: number;
  }): void {
    if (typeof volumes.ambientVolume === 'number') {
      this.ambientVolume = clamp01(volumes.ambientVolume);
      if (this.isPlaying) {
        this.applyTrackGain(this.ambientGain, this.ambientVolume);
      }
    }
    if (typeof volumes.musicVolume === 'number') {
      this.musicVolume = clamp01(volumes.musicVolume);
      if (this.isPlaying) {
        this.applyTrackGain(this.musicGain, this.musicVolume);
      }
    }
    if (typeof volumes.speechVolume === 'number') {
      this.speechVolume = clamp01(volumes.speechVolume);
      this.applyTrackGain(this.speechGain, this.speechVolume);
    }
    if (typeof volumes.duckingRatio === 'number') {
      this.duckingRatio = clamp01(volumes.duckingRatio);
      if (this.isDucked) {
        this.applyTrackGain(this.duckingGain, this.duckingRatio);
      }
    }
  }

  setCustomAmbientBlob(blob: Blob | null): void {
    this.releaseCustomTrack('ambient');
    this.hasCustomAmbient = blob !== null;

    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      this.customAmbientUrl = url;
      this.customAmbientEl = audio;
    }

    if (this.isPlaying) {
      this.syncAmbientSource();
      this.applyTrackGain(this.ambientGain, this.ambientVolume);
    }
  }

  setCustomMusicBlob(blob: Blob | null): void {
    this.releaseCustomTrack('music');
    this.hasCustomMusic = blob !== null;

    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      this.customMusicUrl = url;
      this.customMusicEl = audio;
    }

    if (this.isPlaying) {
      this.syncMusicPlayback();
      this.applyTrackGain(this.musicGain, this.musicVolume);
    }
  }

  /**
   * Attaches a companion voice / story audio element to the dedicated speech track.
   */
  attachSpeechElement(audio: HTMLAudioElement | null): void {
    if (this.speechSource) {
      this.speechSource.disconnect();
      this.speechSource = null;
    }

    if (!audio) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.speechGain) return;

    this.speechSource = ctx.createMediaElementSource(audio);
    this.speechSource.connect(this.speechGain);
  }

  /**
   * Smoothly lowers ambient + Lo-Fi music while companion voice is speaking.
   */
  setDucking(active: boolean, ratio?: number): void {
    this.isDucked = active;
    if (typeof ratio === 'number') {
      this.duckingRatio = clamp01(ratio);
    }
    if (!this.ctx || !this.duckingGain) return;

    const target = active ? this.duckingRatio : 1;
    this.applyTrackGain(this.duckingGain, target, 0.35);
  }

  /**
   * Non-verbal gentle cue: briefly dips and swells ambience when a Pomodoro cycle completes.
   */
  pulseGentleCue(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const g = this.masterGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.42, now + 0.6);
    g.linearRampToValueAtTime(1.0, now + 2.2);
  }

  dispose(): void {
    if (this.fadeOutTimerId !== null) {
      window.clearTimeout(this.fadeOutTimerId);
      this.fadeOutTimerId = null;
    }
    this.stopProcedural();
    this.releaseCustomTrack('ambient');
    this.releaseCustomTrack('music');
    if (this.speechSource) {
      this.speechSource.disconnect();
      this.speechSource = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private syncAmbientSource(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientGain) return;

    if (this.hasCustomAmbient && this.customAmbientEl) {
      this.stopProcedural();
      if (!this.customAmbientSource) {
        this.customAmbientSource = ctx.createMediaElementSource(this.customAmbientEl);
        this.customAmbientSource.connect(this.ambientGain);
      }
      void this.customAmbientEl.play().catch(() => {});
      return;
    }

    if (this.customAmbientEl) {
      this.customAmbientEl.pause();
    }

    this.stopProcedural();
    if (this.presetId !== 'none') {
      this.proceduralHandle = startProceduralPreset(ctx, this.ambientGain, this.presetId);
    }
  }

  private syncMusicPlayback(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;

    if (this.hasCustomMusic && this.customMusicEl) {
      if (!this.customMusicSource) {
        this.customMusicSource = ctx.createMediaElementSource(this.customMusicEl);
        this.customMusicSource.connect(this.musicGain);
      }
      void this.customMusicEl.play().catch(() => {});
    }
  }

  private fadeInAll(): void {
    this.applyTrackGain(this.ambientGain, this.ambientVolume);
    this.applyTrackGain(this.musicGain, this.musicVolume);
  }

  private fadeOutAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.ambientGain) {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(0, now + FADE_TIME_SEC);
    }
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0, now + FADE_TIME_SEC);
    }

    this.fadeOutTimerId = window.setTimeout(() => {
      this.fadeOutTimerId = null;
      if (this.isPlaying) return;
      this.stopProcedural();
      this.customAmbientEl?.pause();
      this.customMusicEl?.pause();
    }, FADE_TIME_SEC * 1000 + 80);
  }

  private applyTrackGain(node: GainNode | null, value: number, fadeSec = 0.25): void {
    if (!this.ctx || !node) return;
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(clamp01(value), now + fadeSec);
  }

  private stopProcedural(): void {
    if (this.proceduralHandle) {
      this.proceduralHandle.stop();
      this.proceduralHandle = null;
    }
  }

  private releaseCustomTrack(kind: 'ambient' | 'music'): void {
    if (kind === 'ambient') {
      this.customAmbientEl?.pause();
      this.customAmbientSource?.disconnect();
      this.customAmbientSource = null;
      this.customAmbientEl = null;
      if (this.customAmbientUrl) {
        URL.revokeObjectURL(this.customAmbientUrl);
        this.customAmbientUrl = null;
      }
    } else {
      this.customMusicEl?.pause();
      this.customMusicSource?.disconnect();
      this.customMusicSource = null;
      this.customMusicEl = null;
      if (this.customMusicUrl) {
        URL.revokeObjectURL(this.customMusicUrl);
        this.customMusicUrl = null;
      }
    }
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function createNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Pink-ish smoothed noise for warm natural soundscapes
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
  }
  return buffer;
}

function startProceduralPreset(
  ctx: AudioContext,
  destination: AudioNode,
  preset: Exclude<AmbiencePresetId, 'none'>,
): ProceduralHandle {
  const source = ctx.createBufferSource();
  source.buffer = createNoiseBuffer(ctx, 5);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const presetGain = ctx.createGain();

  if (preset === 'rain') {
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.45;
    lfo.frequency.value = 0.12;
    lfoGain.gain.value = 180;
    presetGain.gain.value = 0.65;
  } else if (preset === 'forest') {
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.8;
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 260;
    presetGain.gain.value = 0.72;
  } else if (preset === 'fireplace') {
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.1;
    lfo.frequency.value = 0.45;
    lfoGain.gain.value = 95;
    presetGain.gain.value = 0.9;
  } else {
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.6;
    lfo.frequency.value = 0.06;
    lfoGain.gain.value = 190;
    presetGain.gain.value = 0.6;
  }

  lfo.type = 'sine';
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  source.connect(filter);
  filter.connect(presetGain);
  presetGain.connect(destination);

  source.start();
  lfo.start();

  return {
    stop: () => {
      try {
        source.stop();
        lfo.stop();
      } catch {
        // already stopped
      }
      source.disconnect();
      lfo.disconnect();
      lfoGain.disconnect();
      filter.disconnect();
      presetGain.disconnect();
    },
  };
}

export const audioEngine = new AudioEngine();
