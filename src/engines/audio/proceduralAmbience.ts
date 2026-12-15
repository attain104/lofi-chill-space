import type { AmbiencePresetId } from '../../types';

export interface ProceduralHandle {
  stop: () => void;
}

export function createNoiseBuffer(
  ctx: AudioContext,
  seconds = 6,
  texture: Exclude<AmbiencePresetId, 'none'> = 'rain',
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const channels = 2;
  const buffer = ctx.createBuffer(channels, length, sampleRate);
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.35), Math.floor(length / 4));

  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    // Slightly decorrelated pink-ish noise per channel for gentle stereo width
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let crackleEnv = 0;
    let dropEnv = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      let sample = (b0 + b1 + b2 + white * 0.1848) * 0.075;

      if (texture === 'rain') {
        // Occasional soft window raindrop micro-impulses
        if (Math.random() < 0.00018) {
          dropEnv = 0.035 + Math.random() * 0.03;
        }
        if (dropEnv > 0.0005) {
          sample += white * dropEnv;
          dropEnv *= 0.985;
        }
      } else if (texture === 'fireplace') {
        // Gentle sparse warm hearth crackles
        if (Math.random() < 0.00009) {
          crackleEnv = 0.065 + Math.random() * 0.06;
        }
        if (crackleEnv > 0.0005) {
          sample += white * crackleEnv;
          crackleEnv *= 0.94;
        }
      }

      data[i] = sample;
    }

    // Equal-power loop seam crossfade so 6-second buffer loops seamlessly with zero clicks
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const blended = data[tailIdx]! * (1 - t) + data[i]! * t;
      data[tailIdx] = blended;
    }
  }

  return buffer;
}

const noiseBufferCache = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

function getCachedNoiseBuffer(
  ctx: AudioContext,
  seconds: number,
  texture: Exclude<AmbiencePresetId, 'none'>,
): AudioBuffer {
  let ctxCache = noiseBufferCache.get(ctx);
  if (!ctxCache) {
    ctxCache = new Map();
    noiseBufferCache.set(ctx, ctxCache);
  }
  const key = `${texture}:${seconds}`;
  const existing = ctxCache.get(key);
  if (existing) return existing;
  const created = createNoiseBuffer(ctx, seconds, texture);
  ctxCache.set(key, created);
  return created;
}

export function startProceduralPreset(
  ctx: AudioContext,
  destination: AudioNode,
  preset: Exclude<AmbiencePresetId, 'none'>,
): ProceduralHandle {
  const source = ctx.createBufferSource();
  source.buffer = getCachedNoiseBuffer(ctx, 6, preset);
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
