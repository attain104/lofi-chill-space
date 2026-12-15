import type { BuiltinLofiTrack } from '../config/lofiTracks';

export interface LofiSynthHandle {
  stop: () => void;
  getElapsedSec: () => number;
  seek: (sec: number) => void;
}

export interface LofiSynthOptions {
  initialOffsetSec?: number;
  isLooping?: () => boolean;
  onEnded?: () => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createSoftNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Soft brown/pink warmth
    last = (last + 0.06 * white) / 1.06;
    data[i] = last * 0.45 + (Math.random() < 0.0005 ? (Math.random() - 0.5) * 0.14 : 0);
  }
  return buffer;
}

const vinylNoiseCache = new WeakMap<AudioContext, AudioBuffer>();

function getOrCreateSoftNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
  const existing = vinylNoiseCache.get(ctx);
  if (existing) return existing;
  const created = createSoftNoiseBuffer(ctx, seconds);
  vinylNoiseCache.set(ctx, created);
  return created;
}

/**
 * Pure Web Audio Lo-Fi procedural music generator (React-free).
 * Uses lookahead scheduling on AudioContext.currentTime for jitter-free warm chords,
 * soft melody plucks, and subtle Lo-Fi pulse.
 */
export function startLofiTrackSynth(
  ctx: AudioContext,
  destination: AudioNode,
  track: BuiltinLofiTrack,
  options: LofiSynthOptions = {},
): LofiSynthHandle {
  const stepSec = 60 / track.bpm / 2; // 8th-note grid
  const totalPatternSteps = track.chords.length * 8;
  const checkLoop = () => Boolean(options.isLooping?.());

  let stopped = false;
  let endedFired = false;
  let offsetSec = Math.max(0, Math.min(track.durationSec, options.initialOffsetSec ?? 0));
  let anchorCtxTime = ctx.currentTime;
  let stepCounter = Math.floor(offsetSec / stepSec);
  let nextStepCtxTime = ctx.currentTime + 0.04;

  // Track-level warm chain: [voices] -> warmthFilter -> trackGain -> destination
  const trackGain = ctx.createGain();
  trackGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  trackGain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
  trackGain.connect(destination);

  const warmthFilter = ctx.createBiquadFilter();
  warmthFilter.type = 'lowpass';
  warmthFilter.frequency.value = track.cutoffHz;
  warmthFilter.Q.value = 0.65;
  warmthFilter.connect(trackGain);

  // Subtle tape filter flutter
  const wobbleLfo = ctx.createOscillator();
  const wobbleGain = ctx.createGain();
  wobbleLfo.type = 'sine';
  wobbleLfo.frequency.value = 0.22;
  wobbleGain.gain.value = 45;
  wobbleLfo.connect(wobbleGain);
  wobbleGain.connect(warmthFilter.frequency);
  wobbleLfo.start();

  // Subtle vinyl warmth bed
  const vinylNoise = ctx.createBufferSource();
  const vinylBuffer = getOrCreateSoftNoiseBuffer(ctx, 2.5);
  vinylNoise.buffer = vinylBuffer;
  vinylNoise.loop = true;
  const vinylFilter = ctx.createBiquadFilter();
  vinylFilter.type = 'bandpass';
  vinylFilter.frequency.value = 1650;
  vinylFilter.Q.value = 0.9;
  const vinylGain = ctx.createGain();
  vinylGain.gain.value = 0.022;
  vinylNoise.connect(vinylFilter);
  vinylFilter.connect(vinylGain);
  vinylGain.connect(trackGain);
  vinylNoise.start();

  const triggerVoice = (
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    role: 'chord' | 'melody',
  ) => {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    if (track.waveform === 'pad') {
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc2.detune.value = 5;
    } else if (track.waveform === 'pluck') {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2;
    } else {
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc2.detune.value = -3;
    }

    osc1.frequency.setValueAtTime(freq, startTime);
    if (track.waveform !== 'pluck') {
      osc2.frequency.setValueAtTime(freq, startTime);
    }

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = track.waveform === 'pluck' ? 0.16 : 0.28;

    const attack = track.waveform === 'pad' ? 0.26 : role === 'melody' ? 0.02 : 0.035;
    const stopTime = startTime + duration + 0.08;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(warmthFilter);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        osc2Gain.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  };

  const triggerSoftKick = (startTime: number) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.075, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.2);

    osc.connect(env);
    env.connect(trackGain);
    osc.start(startTime);
    osc.stop(startTime + 0.22);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  };

  const triggerSoftBrush = (startTime: number, accent = false) => {
    const src = ctx.createBufferSource();
    src.buffer = vinylBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2400;
    const env = ctx.createGain();
    const peak = accent ? 0.024 : 0.012;
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

    src.connect(filter);
    filter.connect(env);
    env.connect(trackGain);
    src.start(startTime, Math.random() * 1.2, 0.07);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  };

  const scheduleStep = (step: number, time: number) => {
    const patternStep = ((step % totalPatternSteps) + totalPatternSteps) % totalPatternSteps;
    const barIndex = Math.floor(patternStep / 8);
    const stepInBar = patternStep % 8;

    // Bar downbeat: rolled chord + soft warm sub kick
    if (stepInBar === 0) {
      const chord = track.chords[barIndex] ?? track.chords[0];
      if (chord) {
        const barDur = stepSec * 7.6;
        chord.forEach((midi, idx) => {
          const gain = idx === 0 ? 0.07 : 0.044;
          triggerVoice(midiToFreq(midi), time + idx * 0.024, barDur, gain, 'chord');
        });
      }
      triggerSoftKick(time);
    } else if (stepInBar === 4) {
      // Beat 3 gentle secondary kick / brush
      triggerSoftBrush(time, true);
    } else if (stepInBar === 2 || stepInBar === 6) {
      triggerSoftBrush(time, false);
    }

    // Melody line
    const melodyNote = track.melody[patternStep];
    if (melodyNote !== null && melodyNote !== undefined) {
      const noteDur = stepSec * (track.waveform === 'pad' ? 2.8 : 1.75);
      triggerVoice(midiToFreq(melodyNote), time + 0.008, noteDur, 0.052, 'melody');
    }
  };

  const getElapsedSec = () => {
    const raw = offsetSec + Math.max(0, ctx.currentTime - anchorCtxTime);
    if (checkLoop()) {
      return track.durationSec > 0 ? raw % track.durationSec : raw;
    }
    return Math.min(track.durationSec, raw);
  };

  const MAX_STEPS_PER_TICK = 16;
  const CATCHUP_LAG_THRESHOLD_SEC = 1.0;

  const schedulerId = window.setInterval(() => {
    if (stopped) return;

    const now = ctx.currentTime;
    const elapsed = offsetSec + Math.max(0, now - anchorCtxTime);
    if (elapsed >= track.durationSec) {
      if (checkLoop()) {
        offsetSec = 0;
        anchorCtxTime = now;
        stepCounter = 0;
        nextStepCtxTime = Math.max(nextStepCtxTime, now + 0.04);
      } else {
        if (!endedFired) {
          endedFired = true;
          options.onEnded?.();
        }
        return;
      }
    }

    // O(1) catch-up after background tab throttling or OS sleep: skip stale past steps
    // instead of scheduling thousands of expired oscillators in one burst.
    if (nextStepCtxTime < now - CATCHUP_LAG_THRESHOLD_SEC) {
      const skippedSteps = Math.max(1, Math.floor((now - nextStepCtxTime) / stepSec));
      stepCounter += skippedSteps;
      nextStepCtxTime = now + 0.05;
      try {
        trackGain.gain.cancelScheduledValues(now);
        trackGain.gain.setValueAtTime(0.001, now);
        trackGain.gain.linearRampToValueAtTime(1, now + 0.16);
      } catch {
        // ignore if context closed
      }
    }

    const lookaheadUntil = now + 0.45;
    let scheduled = 0;
    while (nextStepCtxTime < lookaheadUntil && scheduled < MAX_STEPS_PER_TICK) {
      if (nextStepCtxTime >= now - 0.05) {
        scheduleStep(stepCounter, nextStepCtxTime);
      }
      stepCounter += 1;
      nextStepCtxTime += stepSec;
      scheduled += 1;
    }
  }, 150);

  return {
    getElapsedSec,
    seek: (sec: number) => {
      if (stopped) return;
      const clamped = Math.max(0, Math.min(track.durationSec, sec));
      offsetSec = clamped;
      anchorCtxTime = ctx.currentTime;
      stepCounter = Math.floor(clamped / stepSec);
      nextStepCtxTime = ctx.currentTime + 0.04;
      endedFired = false;
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(schedulerId);
      const now = ctx.currentTime;
      try {
        trackGain.gain.cancelScheduledValues(now);
        trackGain.gain.setValueAtTime(trackGain.gain.value, now);
        trackGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      } catch {
        // ignore if context closed
      }
      window.setTimeout(() => {
        try {
          wobbleLfo.stop();
          vinylNoise.stop();
        } catch {
          // already stopped
        }
        wobbleLfo.disconnect();
        wobbleGain.disconnect();
        vinylNoise.disconnect();
        vinylFilter.disconnect();
        vinylGain.disconnect();
        warmthFilter.disconnect();
        trackGain.disconnect();
      }, 260);
    },
  };
}
