import type { BuiltinLofiTrack } from '../config/lofiTracks';
import type { AmbiencePresetId } from '../types';
import { startLofiTrackSynth, type LofiSynthHandle } from './lofiSynth';

const FADE_TIME_SEC = 0.65;

interface ProceduralHandle {
  stop: () => void;
}

export type MusicSourceSpec =
  | { kind: 'builtin'; track: BuiltinLofiTrack }
  | { kind: 'custom'; id: string; blob: Blob };

export interface MusicProgressSnapshot {
  currentSec: number;
  durationSec: number | null;
}

type MusicProgressListener = (snapshot: MusicProgressSnapshot) => void;
type MusicEndedListener = () => void;

/**
 * Pure Web Audio API multi-track mixer (React-free).
 * Tracks:
 * - ambient: procedural natural soundscape OR custom uploaded ambient audio Blob
 * - music: Lo-Fi playlist track (built-in synthesized Lo-Fi OR custom uploaded audio Blob)
 * - speech: companion voice / story narration track + automatic Audio Ducking
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private speechGain: GainNode | null = null;
  private duckingGain: GainNode | null = null;

  private ambientPlaying = false;
  private musicPlaying = false;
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

  // Music track state (unified built-in + custom playlist item)
  private musicSpec: MusicSourceSpec | null = null;
  private musicKey: string | null = null;
  private musicLoop = false;
  private builtinSynthHandle: LofiSynthHandle | null = null;
  private builtinOffsetSec = 0;

  private customMusicEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;
  private customMusicSource: MediaElementAudioSourceNode | null = null;
  private customMusicDurationSec: number | null = null;

  private speechSource: MediaElementAudioSourceNode | null = null;
  private ambientFadeTimerId: number | null = null;
  private musicFadeTimerId: number | null = null;
  private progressTimerId: number | null = null;

  private hasCustomAmbient = false;

  private progressListeners = new Set<MusicProgressListener>();
  private endedListeners = new Set<MusicEndedListener>();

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

  subscribeMusicProgress(listener: MusicProgressListener): () => void {
    this.progressListeners.add(listener);
    listener(this.getMusicProgress());
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  onMusicEnded(listener: MusicEndedListener): () => void {
    this.endedListeners.add(listener);
    return () => {
      this.endedListeners.delete(listener);
    };
  }

  getMusicProgress(): MusicProgressSnapshot {
    if (!this.musicSpec) {
      return { currentSec: 0, durationSec: null };
    }
    if (this.musicSpec.kind === 'builtin') {
      const currentSec = this.builtinSynthHandle
        ? this.builtinSynthHandle.getElapsedSec()
        : this.builtinOffsetSec;
      return { currentSec, durationSec: this.musicSpec.track.durationSec };
    }
    const el = this.customMusicEl;
    const duration =
      el && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : this.customMusicDurationSec;
    return {
      currentSec: el ? el.currentTime : 0,
      durationSec: duration,
    };
  }

  async setAmbientPlaying(playing: boolean): Promise<void> {
    this.ambientPlaying = playing;
    if (this.ambientFadeTimerId !== null) {
      window.clearTimeout(this.ambientFadeTimerId);
      this.ambientFadeTimerId = null;
    }

    if (!playing) {
      this.fadeOutAmbient();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.ambientPlaying) return;

    this.syncAmbientSource();
    this.applyTrackGain(this.ambientGain, this.ambientVolume, 0.45);
  }

  async setMusicPlaying(playing: boolean): Promise<void> {
    this.musicPlaying = playing;
    if (this.musicFadeTimerId !== null) {
      window.clearTimeout(this.musicFadeTimerId);
      this.musicFadeTimerId = null;
    }

    if (!playing) {
      this.fadeOutMusic();
      this.stopProgressLoop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.musicPlaying) return;

    this.syncMusicPlayback();
    this.applyTrackGain(this.musicGain, this.musicVolume, 0.35);
    this.ensureProgressLoop();
  }

  /** Convenience master toggle kept for compatibility */
  async setPlaying(playing: boolean): Promise<void> {
    await Promise.all([this.setAmbientPlaying(playing), this.setMusicPlaying(playing)]);
  }

  setPreset(presetId: AmbiencePresetId): void {
    const changed = this.presetId !== presetId;
    this.presetId = presetId;
    if (changed && this.ambientPlaying && !this.hasCustomAmbient) {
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
      if (this.ambientPlaying) {
        this.applyTrackGain(this.ambientGain, this.ambientVolume);
      }
    }
    if (typeof volumes.musicVolume === 'number') {
      this.musicVolume = clamp01(volumes.musicVolume);
      if (this.musicPlaying) {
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

    if (this.ambientPlaying) {
      this.syncAmbientSource();
      this.applyTrackGain(this.ambientGain, this.ambientVolume);
    }
  }

  setMusicTrack(spec: MusicSourceSpec | null, forceRestart = false): void {
    const nextKey = spec
      ? spec.kind === 'builtin'
        ? `builtin:${spec.track.id}`
        : `custom:${spec.id}`
      : null;

    if (!forceRestart && nextKey === this.musicKey) {
      return;
    }

    this.stopMusicSources(true);
    this.musicSpec = spec;
    this.musicKey = nextKey;
    this.builtinOffsetSec = 0;
    this.customMusicDurationSec = spec?.kind === 'builtin' ? spec.track.durationSec : null;

    if (spec?.kind === 'custom') {
      const url = URL.createObjectURL(spec.blob);
      const audio = new Audio(url);
      audio.loop = this.musicLoop;
      audio.preload = 'auto';
      audio.addEventListener('loadedmetadata', () => {
        if (this.customMusicEl === audio && Number.isFinite(audio.duration)) {
          this.customMusicDurationSec = audio.duration;
          this.emitProgress();
        }
      });
      audio.addEventListener('ended', () => {
        if (this.customMusicEl === audio && !this.musicLoop) {
          this.emitEnded();
        }
      });
      this.customMusicUrl = url;
      this.customMusicEl = audio;
    }

    if (this.musicPlaying) {
      this.syncMusicPlayback();
      this.applyTrackGain(this.musicGain, this.musicVolume);
      this.ensureProgressLoop();
    }

    this.emitProgress();
  }

  setCustomMusicBlob(blob: Blob | null): void {
    if (!blob) {
      if (this.musicSpec?.kind === 'custom') {
        this.setMusicTrack(null);
      }
      return;
    }
    this.setMusicTrack({ kind: 'custom', id: 'legacy-custom', blob });
  }

  setMusicLoop(loop: boolean): void {
    this.musicLoop = loop;
    if (this.customMusicEl) {
      this.customMusicEl.loop = loop;
    }
  }

  seekMusic(sec: number): void {
    if (!this.musicSpec) return;
    if (this.musicSpec.kind === 'builtin') {
      const clamped = Math.max(0, Math.min(this.musicSpec.track.durationSec, sec));
      this.builtinOffsetSec = clamped;
      this.builtinSynthHandle?.seek(clamped);
    } else if (this.customMusicEl) {
      const maxDur = Number.isFinite(this.customMusicEl.duration)
        ? this.customMusicEl.duration
        : sec;
      this.customMusicEl.currentTime = Math.max(0, Math.min(maxDur, sec));
    }
    this.emitProgress();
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
    if ((!this.ambientPlaying && !this.musicPlaying) || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const g = this.masterGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.42, now + 0.6);
    g.linearRampToValueAtTime(1.0, now + 2.2);
  }

  dispose(): void {
    if (this.ambientFadeTimerId !== null) {
      window.clearTimeout(this.ambientFadeTimerId);
      this.ambientFadeTimerId = null;
    }
    if (this.musicFadeTimerId !== null) {
      window.clearTimeout(this.musicFadeTimerId);
      this.musicFadeTimerId = null;
    }
    this.stopProgressLoop();
    this.stopProcedural();
    this.releaseCustomAmbient();
    this.stopMusicSources(true);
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
    if (!ctx || !this.musicGain || !this.musicSpec || !this.musicPlaying) return;

    if (this.musicSpec.kind === 'builtin') {
      if (!this.builtinSynthHandle) {
        const spec = this.musicSpec;
        this.builtinSynthHandle = startLofiTrackSynth(ctx, this.musicGain, spec.track, {
          initialOffsetSec: this.builtinOffsetSec,
          isLooping: () => this.musicLoop,
          onEnded: () => {
            if (this.musicSpec?.kind === 'builtin' && this.musicSpec.track.id === spec.track.id) {
              this.emitEnded();
            }
          },
        });
      }
      return;
    }

    if (this.customMusicEl) {
      if (!this.customMusicSource) {
        this.customMusicSource = ctx.createMediaElementSource(this.customMusicEl);
        this.customMusicSource.connect(this.musicGain);
      }
      this.customMusicEl.loop = this.musicLoop;
      void this.customMusicEl.play().catch(() => {});
    }
  }

  private pauseMusicSources(): void {
    if (this.builtinSynthHandle) {
      this.builtinOffsetSec = this.builtinSynthHandle.getElapsedSec();
      this.builtinSynthHandle.stop();
      this.builtinSynthHandle = null;
    }
    this.customMusicEl?.pause();
  }

  private stopMusicSources(releaseCustom: boolean): void {
    if (this.builtinSynthHandle) {
      this.builtinOffsetSec = this.builtinSynthHandle.getElapsedSec();
      this.builtinSynthHandle.stop();
      this.builtinSynthHandle = null;
    }
    if (releaseCustom) {
      this.customMusicEl?.pause();
      this.customMusicSource?.disconnect();
      this.customMusicSource = null;
      this.customMusicEl = null;
      if (this.customMusicUrl) {
        URL.revokeObjectURL(this.customMusicUrl);
        this.customMusicUrl = null;
      }
      this.customMusicDurationSec = null;
    } else {
      this.customMusicEl?.pause();
    }
  }

  private fadeOutAmbient(): void {
    if (!this.ctx) {
      this.stopProcedural();
      this.customAmbientEl?.pause();
      return;
    }
    const now = this.ctx.currentTime;
    if (this.ambientGain) {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(0, now + FADE_TIME_SEC);
    }

    this.ambientFadeTimerId = window.setTimeout(() => {
      this.ambientFadeTimerId = null;
      if (this.ambientPlaying) return;
      this.stopProcedural();
      this.customAmbientEl?.pause();
    }, FADE_TIME_SEC * 1000 + 80);
  }

  private fadeOutMusic(): void {
    if (!this.ctx) {
      this.pauseMusicSources();
      return;
    }
    const now = this.ctx.currentTime;
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0, now + 0.35);
    }

    this.musicFadeTimerId = window.setTimeout(() => {
      this.musicFadeTimerId = null;
      if (this.musicPlaying) return;
      this.pauseMusicSources();
    }, 400);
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

  private releaseCustomAmbient(): void {
    this.customAmbientEl?.pause();
    this.customAmbientSource?.disconnect();
    this.customAmbientSource = null;
    this.customAmbientEl = null;
    if (this.customAmbientUrl) {
      URL.revokeObjectURL(this.customAmbientUrl);
      this.customAmbientUrl = null;
    }
  }

  private ensureProgressLoop(): void {
    if (this.progressTimerId !== null) return;
    this.progressTimerId = window.setInterval(() => {
      if (!this.musicPlaying) return;
      this.emitProgress();
    }, 350);
  }

  private stopProgressLoop(): void {
    if (this.progressTimerId !== null) {
      window.clearInterval(this.progressTimerId);
      this.progressTimerId = null;
    }
  }

  private emitProgress(): void {
    const snap = this.getMusicProgress();
    for (const listener of this.progressListeners) {
      listener(snap);
    }
  }

  private emitEnded(): void {
    for (const listener of this.endedListeners) {
      listener();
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
