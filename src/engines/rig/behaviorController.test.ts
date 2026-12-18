import { afterEach, describe, expect, it, vi } from 'vitest';
import { RigBehaviorController } from './behaviorController';
import {
  DEFAULT_WARM_BEHAVIOR_PROFILE,
  ERI_COOL_BEHAVIOR_PROFILE,
  type CompanionRuntimeState,
} from './manifest';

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

    // Calm idle triggers autonomous blink past initial 2.8s timer and genuinely hits full eye closure (< 0.1) at 60Hz!
    const fresh = new RigBehaviorController();
    let minEyeOpen = 1;
    for (let i = 1; i <= 240; i++) {
      const out = fresh.step(1 / 60, i / 60, makeState({ pose: 'idle', expression: 'calm' }));
      minEyeOpen = Math.min(minEyeOpen, out.params.eyeOpenL);
    }
    expect(minEyeOpen).toBeLessThan(0.1);

    // Happy smiling expression keeps eyes serenely closed-crescent without blinking into eyeHalf
    const happyCtrl = new RigBehaviorController();
    let minHappyEye = 1;
    for (let i = 1; i <= 260; i++) {
      const out = happyCtrl.step(1 / 60, i / 60, makeState({ pose: 'idle', expression: 'happy' }));
      minHappyEye = Math.min(minHappyEye, out.params.eyeOpenL);
    }
    expect(minHappyEye).toBe(1);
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

  it('produces desk-grounded hopOffsetY and extraBreeze from one-shot triggerMotion impulses', () => {
    const ctrl = new RigBehaviorController();

    ctrl.triggerMotion('hop');
    let minHopY = 0;
    for (let i = 1; i <= 30; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState());
      minHopY = Math.min(minHopY, out.hopOffsetY);
    }
    expect(minHopY).toBeLessThan(-2);
    expect(minHopY).toBeGreaterThan(-4);

    // Doze pose suppresses disruptive one-shot gestures so head stays nestled in hand
    ctrl.triggerMotion('hop');
    for (let i = 31; i <= 50; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState({ pose: 'doze' }));
      expect(out.hopOffsetY).toBe(0);
    }

    ctrl.triggerMotion('breeze');
    let maxExtraBreeze = 0;
    for (let i = 51; i <= 145; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState());
      maxExtraBreeze = Math.max(maxExtraBreeze, out.extraBreeze);
    }
    expect(maxExtraBreeze).toBeGreaterThan(1.2);
  });

  it('isolates Eri cool/rational persona: zero blush in idle/focus/speaking, hop blocked, restrained tilt & sway', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const eriCtrl = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);

    // 1) Strictly 0 blush across idle, focus, calm, cool, think, smirk, and normal speaking
    for (const scenario of [
      { pose: 'idle' as const, expression: 'calm' as const, speaking: false },
      { pose: 'focus' as const, expression: 'calm' as const, speaking: false },
      { pose: 'idle' as const, expression: 'cool' as const, speaking: false },
      { pose: 'idle' as const, expression: 'think' as const, speaking: false },
      { pose: 'idle' as const, expression: 'smirk' as const, speaking: false },
      { pose: 'idle' as const, expression: 'calm' as const, speaking: true },
    ]) {
      for (let i = 1; i <= 20; i++) {
        const out = eriCtrl.step(0.025, i * 0.025, makeState(scenario));
        expect(out.params.blush).toBe(0);
      }
    }

    // Even forced blush + reactionBoost stays strictly capped at blushMax (0.25)
    for (let i = 1; i <= 40; i++) {
      const out = eriCtrl.step(
        0.025,
        i * 0.025,
        makeState({ expression: 'blush', reactionBoost: 1 }),
      );
      expect(out.params.blush).toBeLessThanOrEqual(ERI_COOL_BEHAVIOR_PROFILE.blushMax + 1e-6);
    }

    // 2) Hop is completely suppressed on Eri (hopOffsetY stays 0 and converts into subtle_nod)
    const hopCtrl = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);
    hopCtrl.triggerMotion('hop');
    let maxAbsHopY = 0;
    let maxSubtleNodY = 0;
    for (let i = 1; i <= 40; i++) {
      const out = hopCtrl.step(0.025, i * 0.025, makeState());
      maxAbsHopY = Math.max(maxAbsHopY, Math.abs(out.hopOffsetY));
      maxSubtleNodY = Math.max(maxSubtleNodY, out.params.headY);
    }
    expect(maxAbsHopY).toBe(0);
    expect(maxSubtleNodY).toBeGreaterThan(0.15);

    // 3) Restrained pointer follow & music sway compared to Xiaoyu warm profile
    const warmCtrl = new RigBehaviorController(DEFAULT_WARM_BEHAVIOR_PROFILE);
    const coolCtrl = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);
    for (let i = 1; i <= 50; i++) {
      warmCtrl.step(
        0.025,
        i * 0.025,
        makeState({ pose: 'idle', pointerActive: true, pointerX: 0.9, musicPlaying: true }),
      );
      coolCtrl.step(
        0.025,
        i * 0.025,
        makeState({ pose: 'idle', pointerActive: true, pointerX: 0.9, musicPlaying: true }),
      );
    }
    expect(Math.abs(coolCtrl.getSnapshotParams().headX)).toBeLessThan(
      Math.abs(warmCtrl.getSnapshotParams().headX) * 0.72,
    );
    expect(Math.abs(coolCtrl.getSnapshotParams().headZ)).toBeLessThan(
      Math.abs(warmCtrl.getSnapshotParams().headZ) * 0.55,
    );
  });

  it('executes subtle_nod, glance_away, and adjust_glasses motions cleanly', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const ctrl = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);

    // glance_away shifts gazeX laterally
    ctrl.triggerMotion('glance_away');
    let maxGazeX = 0;
    for (let i = 1; i <= 70; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState());
      maxGazeX = Math.max(maxGazeX, out.params.gazeX);
    }
    expect(maxGazeX).toBeGreaterThan(0.5);

    // adjust_glasses falls back gracefully to subtle_nod when glassesOn is false
    ctrl.triggerMotion('adjust_glasses');
    for (let i = 71; i <= 130; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState({ glassesOn: false }));
      expect(out.adjustGlassesWeight).toBe(0);
    }

    // adjust_glasses produces smooth 0..1 adjustGlassesWeight, monotonic glintProgress, and glassesLiftY when idle + glassesOn
    ctrl.triggerMotion('adjust_glasses');
    let maxWeight = 0;
    let finalWeight = 1;
    let minGlassesLiftY = 0;
    let lastGlintProgress = -1;
    let maxGlintAlpha = 0;
    for (let i = 131; i <= 200; i++) {
      const out = ctrl.step(0.025, i * 0.025, makeState({ pose: 'idle', glassesOn: true }));
      maxWeight = Math.max(maxWeight, out.adjustGlassesWeight);
      finalWeight = out.adjustGlassesWeight;
      minGlassesLiftY = Math.min(minGlassesLiftY, out.glassesLiftY);
      maxGlintAlpha = Math.max(maxGlintAlpha, out.glintAlpha);
      if (out.glintAlpha > 0) {
        expect(out.glintProgress).toBeGreaterThanOrEqual(lastGlintProgress);
        lastGlintProgress = out.glintProgress;
      }
    }
    expect(maxWeight).toBeGreaterThan(0.85);
    expect(finalWeight).toBe(0);
    expect(minGlassesLiftY).toBeLessThan(-1);
    expect(maxGlintAlpha).toBeGreaterThan(0.3);

    // Mid-motion glasses removal aborts cleanly without ever resurrecting if glassesOn turns back true
    ctrl.triggerMotion('adjust_glasses');
    for (let i = 1; i <= 20; i++) {
      ctrl.step(0.025, 10 + i * 0.025, makeState({ pose: 'idle', glassesOn: true }));
    }
    // Toggle glasses off -> smoothly fades to 0
    for (let i = 21; i <= 35; i++) {
      ctrl.step(0.025, 10 + i * 0.025, makeState({ pose: 'idle', glassesOn: false }));
    }
    const afterReenable = ctrl.step(0.025, 11, makeState({ pose: 'idle', glassesOn: true }));
    expect(afterReenable.adjustGlassesArmWeight).toBe(0);

    // Break pose suppresses raised-arm adjust_glasses (hands hold tea mug), and doze cancels active motions + lip-sync
    ctrl.triggerMotion('adjust_glasses');
    for (let i = 1; i <= 30; i++) {
      const out = ctrl.step(0.025, 20 + i * 0.025, makeState({ pose: 'break', glassesOn: true }));
      expect(out.adjustGlassesArmWeight).toBe(0);
    }

    ctrl.triggerMotion('adjust_glasses');
    ctrl.step(0.025, 30, makeState({ pose: 'idle', glassesOn: true }));
    // Enter doze -> immediately clears active motion & silences speaking mouth
    const dozeOut = ctrl.step(0.025, 30.025, makeState({ pose: 'doze', glassesOn: true, speaking: true, speechLevel: 0.9 }));
    expect(dozeOut.adjustGlassesArmWeight).toBe(0);
    expect(dozeOut.talkVowel).toBe('closed');
    expect(dozeOut.activeMotion).toBe('none');
    // Waking back to idle must NOT resurrect the cancelled adjust_glasses motion mid-way
    const wakeOut = ctrl.step(0.025, 30.05, makeState({ pose: 'idle', glassesOn: true }));
    expect(wakeOut.adjustGlassesArmWeight).toBe(0);
    expect(wakeOut.activeMotion).toBe('none');

    // Eri strict 0 blush invariant even with reactionBoost = 1 during cool/smirk/calm
    const eriZeroBlush = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);
    for (let i = 1; i <= 20; i++) {
      const out = eriZeroBlush.step(
        0.025,
        i * 0.025,
        makeState({ pose: 'idle', expression: 'cool', reactionBoost: 1 }),
      );
      expect(out.params.blush).toBe(0);
    }
  });
});
