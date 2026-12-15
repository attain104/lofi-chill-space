import type { BuiltinLofiTrack } from '../../config/lofiTracks';
import { startLofiTrackSynth, type LofiSynthHandle } from '../lofiSynth';

export type MusicSourceSpec =
  | { kind: 'builtin'; track: BuiltinLofiTrack }
  | { kind: 'custom'; id: string; blob: Blob };

export interface MusicProgressSnapshot {
  currentSec: number;
  durationSec: number | null;
}

export type MusicProgressListener = (snapshot: MusicProgressSnapshot) => void;
export type MusicEndedListener = () => void;

export interface MusicTrackHost {
  getContext: () => AudioContext | null;
  ensureContext: () => AudioContext | null;
  getMusicGain: () => GainNode | null;
  applyTrackGain: (node: GainNode | null, value: number, fadeSec?: number) => void;
  onTrackIdle?: () => void;
}

export class MusicTrackController {
  private readonly host: MusicTrackHost;

  private playing = false;
  private volume = 0.35;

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

  private fadeTimerId: number | null = null;
  private progressTimerId: number | null = null;

  private progressListeners = new Set<MusicProgressListener>();
  private endedListeners = new Set<MusicEndedListener>();

  constructor(host: MusicTrackHost) {
    this.host = host;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  subscribeProgress(listener: MusicProgressListener): () => void {
    this.progressListeners.add(listener);
    listener(this.getProgress());
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  onEnded(listener: MusicEndedListener): () => void {
    this.endedListeners.add(listener);
    return () => {
      this.endedListeners.delete(listener);
    };
  }

  getProgress(): MusicProgressSnapshot {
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

  async setPlaying(playing: boolean): Promise<void> {
    this.playing = playing;
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }

    if (!playing) {
      this.fadeOut();
      this.stopProgressLoop();
      return;
    }

    const ctx = this.host.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.playing) return;

    this.syncPlayback();
    this.host.applyTrackGain(this.host.getMusicGain(), this.volume, 0.35);
    this.ensureProgressLoop();
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.playing) {
      this.host.applyTrackGain(this.host.getMusicGain(), this.volume);
    }
  }

  setTrack(spec: MusicSourceSpec | null, forceRestart = false): void {
    const nextKey = spec
      ? spec.kind === 'builtin'
        ? `builtin:${spec.track.id}`
        : `custom:${spec.id}`
      : null;

    if (!forceRestart && nextKey === this.musicKey) {
      return;
    }

    this.stopSources(true);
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

    if (this.playing) {
      this.syncPlayback();
      this.host.applyTrackGain(this.host.getMusicGain(), this.volume);
      this.ensureProgressLoop();
    }

    this.emitProgress();
  }

  setCustomBlob(blob: Blob | null): void {
    if (!blob) {
      if (this.musicSpec?.kind === 'custom') {
        this.setTrack(null);
      }
      return;
    }
    this.setTrack({ kind: 'custom', id: 'legacy-custom', blob });
  }

  setLoop(loop: boolean): void {
    this.musicLoop = loop;
    if (this.customMusicEl) {
      this.customMusicEl.loop = loop;
    }
  }

  seek(sec: number): void {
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

  dispose(): void {
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    this.stopProgressLoop();
    this.stopSources(true);
  }

  private syncPlayback(): void {
    const ctx = this.host.getContext();
    const musicGain = this.host.getMusicGain();
    if (!ctx || !musicGain || !this.musicSpec || !this.playing) return;

    if (this.musicSpec.kind === 'builtin') {
      if (!this.builtinSynthHandle) {
        const spec = this.musicSpec;
        this.builtinSynthHandle = startLofiTrackSynth(ctx, musicGain, spec.track, {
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
        this.customMusicSource.connect(musicGain);
      }
      this.customMusicEl.loop = this.musicLoop;
      void this.customMusicEl.play().catch(() => {});
    }
  }

  private pauseSources(): void {
    if (this.builtinSynthHandle) {
      this.builtinOffsetSec = this.builtinSynthHandle.getElapsedSec();
      this.builtinSynthHandle.stop();
      this.builtinSynthHandle = null;
    }
    this.customMusicEl?.pause();
  }

  private stopSources(releaseCustom: boolean): void {
    if (this.builtinSynthHandle) {
      this.builtinOffsetSec = this.builtinSynthHandle.getElapsedSec();
      this.builtinSynthHandle.stop();
      this.builtinSynthHandle = null;
    }
    if (releaseCustom) {
      if (this.customMusicEl) {
        this.customMusicEl.pause();
        this.customMusicEl.src = '';
      }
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

  private fadeOut(): void {
    const ctx = this.host.getContext();
    const musicGain = this.host.getMusicGain();
    if (!ctx) {
      this.pauseSources();
      return;
    }
    const now = ctx.currentTime;
    if (musicGain) {
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(musicGain.gain.value, now);
      musicGain.gain.linearRampToValueAtTime(0, now + 0.35);
    }

    this.fadeTimerId = window.setTimeout(() => {
      this.fadeTimerId = null;
      if (this.playing) return;
      this.pauseSources();
      this.host.onTrackIdle?.();
    }, 400);
  }

  private ensureProgressLoop(): void {
    if (this.progressTimerId !== null) return;
    this.progressTimerId = window.setInterval(() => {
      if (!this.playing) return;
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
    const snap = this.getProgress();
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
