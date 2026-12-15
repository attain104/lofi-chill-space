import type { AmbiencePresetId } from '../types';
import { AmbientTrackController } from './audio/ambientTrackController';
import {
  MusicTrackController,
  type MusicEndedListener,
  type MusicProgressListener,
  type MusicProgressSnapshot,
  type MusicSourceSpec,
} from './audio/musicTrackController';
import { SpeechTrackController } from './audio/speechTrackController';

export type { MusicProgressSnapshot, MusicSourceSpec };

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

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
  private speechAnalyser: AnalyserNode | null = null;
  private speechTimeData: Uint8Array<ArrayBuffer> | null = null;
  private duckingGain: GainNode | null = null;

  private duckingRatio = 0.3;
  private duckAmbient = true;
  private isDucked = false;
  private idleSuspendTimerId: number | null = null;

  private readonly ambientTrack: AmbientTrackController;
  private readonly musicTrack: MusicTrackController;
  private readonly speechTrack: SpeechTrackController;

  constructor() {
    this.ambientTrack = new AmbientTrackController({
      getContext: () => this.ctx,
      ensureContext: () => this.ensureContext(),
      getAmbientGain: () => this.ambientGain,
      applyTrackGain: (node, value, fadeSec) => this.applyTrackGain(node, value, fadeSec),
      onTrackIdle: () => this.scheduleIdleSuspend(),
    });

    this.musicTrack = new MusicTrackController({
      getContext: () => this.ctx,
      ensureContext: () => this.ensureContext(),
      getMusicGain: () => this.musicGain,
      applyTrackGain: (node, value, fadeSec) => this.applyTrackGain(node, value, fadeSec),
      onTrackIdle: () => this.scheduleIdleSuspend(),
    });

    this.speechTrack = new SpeechTrackController({
      ensureContext: () => this.ensureContext(),
      getSpeechGain: () => this.speechGain,
      getSpeechAnalyser: () => this.speechAnalyser,
      getSpeechTimeData: () => this.speechTimeData,
      applyTrackGain: (node, value, fadeSec) => this.applyTrackGain(node, value, fadeSec),
      setDucking: (active) => this.setDucking(active),
      onTrackIdle: () => this.scheduleIdleSuspend(),
    });
  }

  private cancelIdleSuspend(): void {
    if (this.idleSuspendTimerId !== null) {
      window.clearTimeout(this.idleSuspendTimerId);
      this.idleSuspendTimerId = null;
    }
  }

  private isAnyTrackActive(): boolean {
    return (
      this.ambientTrack.isPlaying() ||
      this.musicTrack.isPlaying() ||
      this.speechTrack.isActive()
    );
  }

  /**
   * Suspends the Web Audio graph shortly after all tracks become idle so the OS
   * audio thread (WASAPI on Windows) can release hardware/CPU sleep states.
   */
  private scheduleIdleSuspend(): void {
    this.cancelIdleSuspend();
    if (!this.ctx || this.isAnyTrackActive()) return;
    this.idleSuspendTimerId = window.setTimeout(() => {
      this.idleSuspendTimerId = null;
      if (
        !this.ctx ||
        this.isAnyTrackActive() ||
        this.ctx.state !== 'running' ||
        typeof this.ctx.suspend !== 'function'
      ) {
        return;
      }
      void this.ctx.suspend().catch(() => {});
    }, 1200);
  }

  private ensureContext(): AudioContext | null {
    this.cancelIdleSuspend();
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
    const speechAnalyser = ctx.createAnalyser();
    speechAnalyser.fftSize = 256;
    speechAnalyser.smoothingTimeConstant = 0.35;

    masterGain.gain.value = 1;
    duckingGain.gain.value = this.isDucked ? this.duckingRatio : 1;
    ambientGain.gain.value = 0;
    musicGain.gain.value = 0;
    speechGain.gain.value = this.speechTrack.getVolume();

    ambientGain.connect(this.duckAmbient ? duckingGain : masterGain);
    musicGain.connect(duckingGain);
    duckingGain.connect(masterGain);
    speechGain.connect(speechAnalyser);
    speechAnalyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.duckingGain = duckingGain;
    this.ambientGain = ambientGain;
    this.musicGain = musicGain;
    this.speechGain = speechGain;
    this.speechAnalyser = speechAnalyser;
    this.speechTimeData = new Uint8Array(new ArrayBuffer(speechAnalyser.fftSize));

    return ctx;
  }

  subscribeMusicProgress(listener: MusicProgressListener): () => void {
    return this.musicTrack.subscribeProgress(listener);
  }

  onMusicEnded(listener: MusicEndedListener): () => void {
    return this.musicTrack.onEnded(listener);
  }

  getMusicProgress(): MusicProgressSnapshot {
    return this.musicTrack.getProgress();
  }

  async setAmbientPlaying(playing: boolean): Promise<void> {
    if (playing) this.cancelIdleSuspend();
    await this.ambientTrack.setPlaying(playing);
  }

  async setMusicPlaying(playing: boolean): Promise<void> {
    if (playing) this.cancelIdleSuspend();
    await this.musicTrack.setPlaying(playing);
  }

  /** Convenience master toggle kept for compatibility */
  async setPlaying(playing: boolean): Promise<void> {
    await Promise.all([this.setAmbientPlaying(playing), this.setMusicPlaying(playing)]);
  }

  setPreset(presetId: AmbiencePresetId): void {
    this.ambientTrack.setPreset(presetId);
  }

  setVolumes(volumes: {
    ambientVolume?: number;
    musicVolume?: number;
    speechVolume?: number;
    duckingRatio?: number;
    duckAmbient?: boolean;
  }): void {
    if (typeof volumes.ambientVolume === 'number') {
      this.ambientTrack.setVolume(volumes.ambientVolume);
    }
    if (typeof volumes.musicVolume === 'number') {
      this.musicTrack.setVolume(volumes.musicVolume);
    }
    if (typeof volumes.speechVolume === 'number') {
      this.speechTrack.setVolume(volumes.speechVolume);
    }
    if (typeof volumes.duckingRatio === 'number') {
      this.duckingRatio = clamp01(volumes.duckingRatio);
      if (this.isDucked) {
        this.applyTrackGain(this.duckingGain, this.duckingRatio);
      }
    }
    if (typeof volumes.duckAmbient === 'boolean') {
      this.setDuckAmbient(volumes.duckAmbient);
    }
  }

  /**
   * Controls whether ambient natural soundscape ducks alongside Lo-Fi music during speech.
   * Setting false keeps rain / fireplace steady while softly dipping only Lo-Fi music.
   */
  setDuckAmbient(duck: boolean): void {
    if (this.duckAmbient === duck) return;
    this.duckAmbient = duck;
    if (!this.ambientGain || !this.duckingGain || !this.masterGain) return;
    try {
      this.ambientGain.disconnect();
    } catch {
      // ignore
    }
    this.ambientGain.connect(duck ? this.duckingGain : this.masterGain);
  }

  setCustomAmbientBlob(blob: Blob | null): void {
    this.ambientTrack.setCustomBlob(blob);
  }

  setMusicTrack(spec: MusicSourceSpec | null, forceRestart = false): void {
    this.musicTrack.setTrack(spec, forceRestart);
  }

  setCustomMusicBlob(blob: Blob | null): void {
    this.musicTrack.setCustomBlob(blob);
  }

  setMusicLoop(loop: boolean): void {
    this.musicTrack.setLoop(loop);
  }

  seekMusic(sec: number): void {
    this.musicTrack.seek(sec);
  }

  /**
   * Attaches a companion voice / story audio element to the dedicated speech track.
   */
  attachSpeechElement(audio: HTMLAudioElement | null): void {
    this.speechTrack.attachElement(audio);
  }

  /**
   * Plays an AI-synthesized voice audio Blob through the dedicated speech track,
   * automatically applying speechVolume, smooth Audio Ducking, and live AnalyserNode
   * amplitude metering for real-time 2.5D lip-sync!
   */
  async playSpeechBlob(blob: Blob, onEnded?: () => void): Promise<void> {
    await this.speechTrack.playBlob(blob, onEnded);
  }

  /** Stops any currently playing AI speech track and restores ambient/music ducking. */
  stopSpeech(): void {
    this.speechTrack.stop();
  }

  /**
   * Returns instantaneous normalized speech RMS amplitude (0..1) while AI voice audio
   * is playing, or null when no Web Audio speech buffer is active.
   */
  getSpeechLevel(): number | null {
    return this.speechTrack.getSpeechLevel();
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
    if (
      (!this.ambientTrack.isPlaying() && !this.musicTrack.isPlaying()) ||
      !this.ctx ||
      !this.masterGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const g = this.masterGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.42, now + 0.6);
    g.linearRampToValueAtTime(1.0, now + 2.2);
  }

  dispose(): void {
    this.cancelIdleSuspend();
    this.ambientTrack.dispose();
    this.musicTrack.dispose();
    this.speechTrack.dispose();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private applyTrackGain(node: GainNode | null, value: number, fadeSec = 0.25): void {
    if (!this.ctx || !node) return;
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(clamp01(value), now + fadeSec);
  }
}

export const audioEngine = new AudioEngine();
