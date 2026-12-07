/**
 * Pure Web Audio API gentle acoustic chime for timer notifications.
 * Produces a soft harmonic singing-bowl decay with zero external audio assets.
 */
export function playGentleChime(variant: 'gentle' | 'strict' = 'gentle'): void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const partials =
      variant === 'gentle'
        ? [
            { freq: 528, gain: 0.08, duration: 2.2 },
            { freq: 792, gain: 0.03, duration: 1.6 },
          ]
        : [
            { freq: 528, gain: 0.13, duration: 2.4 },
            { freq: 660, gain: 0.08, duration: 2.0 },
            { freq: 1056, gain: 0.04, duration: 1.5 },
          ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);

      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(p.gain, now + 0.04);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + p.duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + p.duration + 0.05);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 3000);
  } catch {
    // Ignore autoplay-policy restrictions silently
  }
}
