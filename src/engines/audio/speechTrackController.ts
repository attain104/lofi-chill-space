export interface SpeechTrackHost {
  ensureContext: () => AudioContext | null;
  getSpeechGain: () => GainNode | null;
  getSpeechAnalyser: () => AnalyserNode | null;
  getSpeechTimeData: () => Uint8Array<ArrayBuffer> | null;
  applyTrackGain: (node: GainNode | null, value: number, fadeSec?: number) => void;
  setDucking: (active: boolean) => void;
  onTrackIdle?: () => void;
}

export class SpeechTrackController {
  private readonly host: SpeechTrackHost;

  private speechVolume = 0.9;
  private speechActive = false;
  private speechPending = false;
  private speechPlaySeq = 0;
  private speechBufferSource: AudioBufferSourceNode | null = null;
  private speechPlaybackEl: HTMLAudioElement | null = null;
  private speechPlaybackUrl: string | null = null;
  private speechSource: MediaElementAudioSourceNode | null = null;

  constructor(host: SpeechTrackHost) {
    this.host = host;
  }

  isActive(): boolean {
    return this.speechActive || this.speechPending;
  }

  getVolume(): number {
    return this.speechVolume;
  }

  setVolume(volume: number): void {
    this.speechVolume = Math.min(1, Math.max(0, volume));
    this.host.applyTrackGain(this.host.getSpeechGain(), this.speechVolume);
  }

  /**
   * Attaches a companion voice / story audio element to the dedicated speech track.
   */
  attachElement(audio: HTMLAudioElement | null): void {
    if (this.speechSource) {
      this.speechSource.disconnect();
      this.speechSource = null;
    }

    if (!audio) return;
    const ctx = this.host.ensureContext();
    const speechGain = this.host.getSpeechGain();
    if (!ctx || !speechGain) return;

    this.speechSource = ctx.createMediaElementSource(audio);
    this.speechSource.connect(speechGain);
  }

  /**
   * Plays an AI-synthesized voice audio Blob through the dedicated speech track,
   * automatically applying speechVolume, smooth Audio Ducking, and live AnalyserNode
   * amplitude metering for real-time 2.5D lip-sync!
   */
  async playBlob(blob: Blob, onEnded?: () => void): Promise<void> {
    this.stop();
    const mySeq = ++this.speechPlaySeq;
    const ctx = this.host.ensureContext();
    const speechGain = this.host.getSpeechGain();
    if (!ctx || !speechGain) {
      // Headless / jsdom fallback via HTMLAudioElement
      const url = URL.createObjectURL(blob);
      const el = new Audio(url);
      el.volume = this.speechVolume;
      this.speechPlaybackEl = el;
      this.speechPlaybackUrl = url;
      this.speechActive = true;
      this.host.setDucking(true);
      el.onended = () => {
        if (this.speechPlaybackEl === el && mySeq === this.speechPlaySeq) {
          this.stop();
          onEnded?.();
        }
      };
      el.onerror = () => {
        if (this.speechPlaybackEl === el && mySeq === this.speechPlaySeq) {
          this.stop();
          onEnded?.();
        }
      };
      try {
        await el.play();
      } catch (err) {
        if (mySeq === this.speechPlaySeq) {
          this.stop();
        }
        throw err;
      }
      return;
    }

    this.speechPending = true;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (mySeq !== this.speechPlaySeq) return;

      const arrayBuf = await blob.arrayBuffer();
      if (mySeq !== this.speechPlaySeq) return;
      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (mySeq !== this.speechPlaySeq) return;

      // Re-verify context wasn't suspended while decodeAudioData was awaiting
      this.host.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (mySeq !== this.speechPlaySeq) return;

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(speechGain);
      this.speechBufferSource = src;
      this.speechPending = false;
      this.speechActive = true;
      this.host.setDucking(true);

      src.onended = () => {
        if (this.speechBufferSource === src && mySeq === this.speechPlaySeq) {
          this.speechBufferSource = null;
          this.speechActive = false;
          try {
            src.disconnect();
          } catch {
            // ignore
          }
          this.host.setDucking(false);
          this.host.onTrackIdle?.();
          onEnded?.();
        }
      };
      src.start(0);
    } catch {
      if (mySeq !== this.speechPlaySeq) return;
      // Fallback to HTMLAudioElement if decodeAudioData cannot parse a container format.
      // Keep el.volume at 1 because speechGain already applies speechVolume (avoid volume^2 attenuation).
      const url = URL.createObjectURL(blob);
      const el = new Audio(url);
      el.volume = 1;
      this.speechPlaybackEl = el;
      this.speechPlaybackUrl = url;
      this.attachElement(el);
      this.speechPending = false;
      this.speechActive = true;
      this.host.setDucking(true);
      el.onended = () => {
        if (this.speechPlaybackEl === el && mySeq === this.speechPlaySeq) {
          this.stop();
          onEnded?.();
        }
      };
      el.onerror = () => {
        if (this.speechPlaybackEl === el && mySeq === this.speechPlaySeq) {
          this.stop();
          onEnded?.();
        }
      };
      try {
        await el.play();
      } catch (err) {
        if (mySeq === this.speechPlaySeq) {
          this.stop();
        }
        throw err;
      }
    } finally {
      if (mySeq === this.speechPlaySeq) {
        this.speechPending = false;
        if (!this.speechActive) {
          this.host.onTrackIdle?.();
        }
      }
    }
  }

  /** Stops any currently playing AI speech track and restores ambient/music ducking. */
  stop(): void {
    this.speechPlaySeq += 1;
    const wasBusy = this.speechActive || this.speechPending;
    this.speechPending = false;
    if (this.speechBufferSource) {
      const src = this.speechBufferSource;
      this.speechBufferSource = null;
      src.onended = null;
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.speechPlaybackEl) {
      const el = this.speechPlaybackEl;
      this.speechPlaybackEl = null;
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.src = '';
    }
    if (this.speechPlaybackUrl) {
      URL.revokeObjectURL(this.speechPlaybackUrl);
      this.speechPlaybackUrl = null;
    }
    if (this.speechSource) {
      try {
        this.speechSource.disconnect();
      } catch {
        // ignore
      }
      this.speechSource = null;
    }
    if (this.speechActive) {
      this.speechActive = false;
      this.host.setDucking(false);
    }
    if (wasBusy) {
      this.host.onTrackIdle?.();
    }
  }

  /**
   * Returns instantaneous normalized speech RMS amplitude (0..1) while AI voice audio
   * is playing, or null when no Web Audio speech buffer is active.
   */
  getSpeechLevel(): number | null {
    const speechAnalyser = this.host.getSpeechAnalyser();
    const speechTimeData = this.host.getSpeechTimeData();
    if (!this.speechActive || !speechAnalyser || !speechTimeData) {
      return null;
    }
    speechAnalyser.getByteTimeDomainData(speechTimeData);
    let sumSq = 0;
    const n = speechTimeData.length;
    for (let i = 0; i < n; i++) {
      const centered = (speechTimeData[i]! - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / n);
    // Normalize typical speech RMS (~0.02..0.22) cleanly onto 0..1
    return Math.min(1, Math.max(0, rms * 4.2));
  }

  dispose(): void {
    this.stop();
    if (this.speechSource) {
      this.speechSource.disconnect();
      this.speechSource = null;
    }
  }
}
