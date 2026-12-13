import { afterEach, describe, expect, it, vi } from 'vitest';
import { RigBehaviorController } from './behaviorController';
import type { CompanionRuntimeState } from './manifest';

function makeState(overrides: Partial<CompanionRuntimeState> = {}): CompanionRuntimeState {
  return {
    pose: 'idle',
    expression: 'calm',
    hairstyle: 'bun',
    glassesOn: false,
    lampLit: true,
    musicPlaying: false,
    speaking: false,
    speechLevel: null,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    reactionBoost: 0,
    reducedMotion: false,
    debug: null,
    ...overrides,
  };
}

describe('RigBehaviorController (blink, lip-sync & motion impulses)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes eyes fully in doze pose, half-closes in sleepy expression, and executes autonomous blink cycle', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const ctrl = new RigBehaviorController();

    // Doze pose closes eyes
    for (let i = 1; i <= 40; i++) {
      ctrl.step(0.025, i * 0.025, makeState({ pose: 'doze' }));
    }
    expect(ctrl.getSnapshotParams().eyeOpenL).toBeLessThan(0.05);

    // Sleepy expression settles near 0.46
    for (let i = 41; i <= 100; i++) {
      ctrl.step(0.025, i * 0.025, makeState({ pose: 'idle', expression: 'sleepy' }));
    }
    expect(ctrl.getSnapshotParams().eyeOpenL).toBeCloseTo(0.46, 1);

    // Calm idle triggers autonomous blink past initial 2.8s timer
    const fresh = new RigBehaviorController();
    let minEyeOpen = 1;
    for (let i = 1; i <= 140; i++) {
      const out = fresh.step(0.025, i * 0.025, makeState({ pose: 'idle', expression: 'calm' }));
      minEyeOpen = Math.min(minEyeOpen, out.params.eyeOpenL);
    }
    expect(minEyeOpen).toBeLessThan(0.5);
  });

  it('maps Web Audio speech RMS levels to debounced vowels and closes cleanly on silence', () => {
    const ctrl = new RigBehaviorController();

    // High RMS -> 'a' vowel
    let lastOut = ctrl.step(0.05, 0.05, makeState({ speaking: true, speechLevel: 0.8 }));
    for (let i = 2; i <= 8; i++) {
      lastOut = ctrl.step(0.05, i * 0.05, makeState({ speaking: true, speechLevel: 0.8 }));
    }
    expect(lastOut.talkVowel).toBe('a');
    expect(lastOut.params.mouthOpen).toBeGreaterThan(0.7);

    // Silence -> returns to 'closed'
    for (let i = 9; i <= 30; i++) {
      lastOut = ctrl.step(0.05, i * 0.05, makeState({ speaking: true, speechLevel: 0 }));
    }
    expect(lastOut.talkVowel).toBe('closed');
    expect(lastOut.params.mouthOpen).toBeLessThan(0.05);
  });

  it('runs procedural multi-vowel lip-sync when speaking without live audio and resets when stopped', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    const ctrl = new RigBehaviorController();
    const seenVowels = new Set<string>();

    for (let i = 1; i <= 40; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState({ speaking: true, speechLevel: null }));
      seenVowels.add(out.talkVowel);
    }
    expect(seenVowels.size).toBeGreaterThanOrEqual(2);
    expect(seenVowels.has('mid')).toBe(true);

    const stopped = ctrl.step(0.025, 1.05, makeState({ speaking: false, speechLevel: null }));
    expect(stopped.talkVowel).toBe('closed');
  });

  it('produces transient hopOffsetY and extraBreeze from one-shot triggerMotion impulses', () => {
    const ctrl = new RigBehaviorController();

    ctrl.triggerMotion('hop');
    let minHopY = 0;
    for (let i = 1; i <= 30; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState());
      minHopY = Math.min(minHopY, out.hopOffsetY);
    }
    expect(minHopY).toBeLessThan(-5);

    ctrl.triggerMotion('breeze');
    let maxExtraBreeze = 0;
    for (let i = 31; i <= 125; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState());
      maxExtraBreeze = Math.max(maxExtraBreeze, out.extraBreeze);
    }
    expect(maxExtraBreeze).toBeGreaterThan(1.2);
  });
});
