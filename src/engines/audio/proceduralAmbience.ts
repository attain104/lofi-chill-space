import type { AmbiencePresetId } from '../../types';

export interface ProceduralHandle {
  stop: () => void;
}

export function createNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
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

export function startProceduralPreset(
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
