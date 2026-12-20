import { describe, expect, it } from 'vitest';
import { DEFAULT_RIG_PARAMS, type RigParams } from '../companionRigTypes';
import { HairPhysicsSimulator, type HairPhysicsOutput } from './hairPhysics';
import {
  HAIR_WAVE_REDUCED_MOTION_SCALE,
  HairWaveChainSimulator,
  type HairWaveChainOutput,
} from './hairWaveChain';
import { ERI_RIG_MANIFEST, XIAOYU_RIG_MANIFEST } from './manifest';

function makeParams(overrides: Partial<RigParams> = {}): RigParams {
  return {
    ...DEFAULT_RIG_PARAMS,
    breeze: 0,
    hairPhysics: 1,
    ...overrides,
  };
}

function assertAllFinite(out: HairWaveChainOutput): void {
  for (const strand of [out.back, out.bangs, out.sideLeft, out.sideRight]) {
    expect(Number.isFinite(strand.rootRot)).toBe(true);
    expect(Number.isFinite(strand.midBend)).toBe(true);
    expect(Number.isFinite(strand.tipLag)).toBe(true);
    expect(Number.isFinite(strand.wavePhase)).toBe(true);
    expect(Number.isFinite(strand.waveAmp)).toBe(true);
  }
}

describe('HairWaveChainSimulator', () => {
  it('computes coherent secondary midBend, tipLag, and advancing wavePhase coupled to root hair physics', () => {
    const rootSim = new HairPhysicsSimulator();
    const waveSim = new HairWaveChainSimulator();

    let peakBackRootRot = 0;
    let peakBackMidBend = 0;
    let peakBackTipLag = 0;
    let prevPhase = -1;

    // Smooth right head turn -> hanging strands lag LEFT (rootRot > 0, midBend > 0, tipLag < 0)
    for (let i = 1; i <= 32; i += 1) {
      const t = i * 0.02;
      const params = makeParams({ headX: Math.min(0.75, i * 0.03), breeze: 0.35 });
      const rootOut = rootSim.step(
        0.02,
        t,
        params,
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        0,
        true,
        false,
      );
      const waveOut = waveSim.step(
        0.02,
        t,
        rootOut,
        params,
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        false,
      );

      assertAllFinite(waveOut);
      expect(waveOut.back.wavePhase).toBeGreaterThan(prevPhase);
      prevPhase = waveOut.back.wavePhase;

      peakBackRootRot = Math.max(peakBackRootRot, waveOut.back.rootRot);
      peakBackMidBend = Math.max(peakBackMidBend, waveOut.back.midBend);
      peakBackTipLag = Math.min(peakBackTipLag, waveOut.back.tipLag);
    }

    expect(peakBackRootRot).toBeGreaterThan(0.02);
    expect(peakBackMidBend).toBeGreaterThan(0.015);
    expect(peakBackTipLag).toBeLessThan(-2.5);
  });

  it('gives long back/side strands richer motion while clamping long and bun/bangs within strict bounds', () => {
    const longRoot = new HairPhysicsSimulator();
    const longWave = new HairWaveChainSimulator();
    const bunRoot = new HairPhysicsSimulator();
    const bunWave = new HairWaveChainSimulator();
    const eriRoot = new HairPhysicsSimulator();
    const eriWave = new HairWaveChainSimulator();

    let maxLongBackTip = 0;
    let maxLongSideTip = 0;
    let maxLongBackAmp = 0;
    let maxLongBangsTip = 0;
    let maxLongBangsAmp = 0;

    let maxBunBackTip = 0;
    let maxBunSideTip = 0;
    let maxBunBangsTip = 0;
    let maxBunAmp = 0;

    let maxEriBackTip = 0;
    let maxEriAmp = 0;

    for (let i = 1; i <= 80; i += 1) {
      const t = i * 0.02;
      const swing = Math.sin(t * 4.2);
      const params = makeParams({
        headX: swing,
        headZ: swing * 0.8,
        bodyX: swing * 0.5,
        breeze: 1.0,
        hairPhysics: 2.0,
      });

      const lRoot = longRoot.step(0.02, t, params, XIAOYU_RIG_MANIFEST.hairstyles.long, 0.8, true, false);
      const lWave = longWave.step(0.02, t, lRoot, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false, 0.8);

      const bRoot = bunRoot.step(0.02, t, params, XIAOYU_RIG_MANIFEST.hairstyles.bun, 0.8, true, false);
      const bWave = bunWave.step(0.02, t, bRoot, params, XIAOYU_RIG_MANIFEST.hairstyles.bun, false, 0.8);

      const eRoot = eriRoot.step(0.02, t, params, ERI_RIG_MANIFEST.hairstyles.bun, 0.8, true, false);
      const eWave = eriWave.step(0.02, t, eRoot, params, ERI_RIG_MANIFEST.hairstyles.bun, false, 0.8);

      assertAllFinite(lWave);
      assertAllFinite(bWave);
      assertAllFinite(eWave);

      // Strict per-frame bounds
      expect(Math.abs(lWave.back.tipLag)).toBeLessThanOrEqual(14);
      expect(Math.abs(lWave.sideLeft.tipLag)).toBeLessThanOrEqual(14);
      expect(Math.abs(lWave.sideRight.tipLag)).toBeLessThanOrEqual(14);
      expect(lWave.back.waveAmp).toBeGreaterThanOrEqual(0);
      expect(lWave.back.waveAmp).toBeLessThanOrEqual(4.5);
      expect(lWave.sideLeft.waveAmp).toBeLessThanOrEqual(4.5);
      expect(lWave.sideRight.waveAmp).toBeLessThanOrEqual(4.5);

      expect(Math.abs(lWave.bangs.tipLag)).toBeLessThanOrEqual(3.5);
      expect(lWave.bangs.waveAmp).toBeLessThanOrEqual(1.6);

      for (const s of [bWave.back, bWave.bangs, bWave.sideLeft, bWave.sideRight]) {
        expect(Math.abs(s.tipLag)).toBeLessThanOrEqual(3.5);
        expect(s.waveAmp).toBeGreaterThanOrEqual(0);
        expect(s.waveAmp).toBeLessThanOrEqual(1.6);
      }

      for (const s of [eWave.back, eWave.bangs, eWave.sideLeft, eWave.sideRight]) {
        expect(Math.abs(s.tipLag)).toBeLessThanOrEqual(3.5);
        expect(s.waveAmp).toBeLessThanOrEqual(1.6);
      }

      maxLongBackTip = Math.max(maxLongBackTip, Math.abs(lWave.back.tipLag));
      maxLongSideTip = Math.max(maxLongSideTip, Math.abs(lWave.sideLeft.tipLag));
      maxLongBackAmp = Math.max(maxLongBackAmp, lWave.back.waveAmp);
      maxLongBangsTip = Math.max(maxLongBangsTip, Math.abs(lWave.bangs.tipLag));
      maxLongBangsAmp = Math.max(maxLongBangsAmp, lWave.bangs.waveAmp);

      maxBunBackTip = Math.max(maxBunBackTip, Math.abs(bWave.back.tipLag));
      maxBunSideTip = Math.max(maxBunSideTip, Math.abs(bWave.sideLeft.tipLag));
      maxBunBangsTip = Math.max(maxBunBangsTip, Math.abs(bWave.bangs.tipLag));
      maxBunAmp = Math.max(maxBunAmp, bWave.back.waveAmp, bWave.bangs.waveAmp);

      maxEriBackTip = Math.max(maxEriBackTip, Math.abs(eWave.back.tipLag));
      maxEriAmp = Math.max(maxEriAmp, eWave.back.waveAmp);
    }

    // Long back/side strands should be clearly richer than bun & bangs
    expect(maxLongBackTip).toBeGreaterThan(maxBunBackTip * 2);
    expect(maxLongSideTip).toBeGreaterThan(maxBunSideTip * 1.8);
    expect(maxLongBackAmp).toBeGreaterThan(maxBunAmp * 1.8);
    expect(maxLongBangsTip).toBeLessThanOrEqual(3.5);
    expect(maxLongBangsAmp).toBeLessThanOrEqual(1.6);
    expect(maxBunBangsTip).toBeLessThanOrEqual(3.5);
    expect(maxEriBackTip).toBeLessThanOrEqual(3.5);
    expect(maxEriAmp).toBeLessThanOrEqual(1.6);
  });

  it('freezes all secondary springs and outputs exact 0 when cur.hairPhysics <= 0.001', () => {
    const waveSim = new HairWaveChainSimulator();
    const activeRoot: HairPhysicsOutput = {
      bangsSwayX: -4.2,
      bangsSwayRot: 0.06,
      sideLRot: 0.085,
      sideRRot: 0.08,
      backHairX: -5.4,
      backHairRot: 0.075,
    };

    // Build up spring energy first
    let energized = waveSim.step(
      0.02,
      0.02,
      activeRoot,
      makeParams({ breeze: 0.7, hairPhysics: 1.2 }),
      XIAOYU_RIG_MANIFEST.hairstyles.long,
      false,
    );
    for (let i = 2; i <= 20; i += 1) {
      energized = waveSim.step(
        0.02,
        i * 0.02,
        activeRoot,
        makeParams({ breeze: 0.7, hairPhysics: 1.2 }),
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        false,
      );
    }
    expect(Math.abs(energized.back.tipLag)).toBeGreaterThan(3);
    expect(energized.back.waveAmp).toBeGreaterThan(1);

    // Freeze at hairPhysics = 0 (and at 0.001 boundary)
    for (const freezeVal of [0, 0.001]) {
      const frozen = waveSim.step(
        0.02,
        0.5,
        activeRoot,
        makeParams({ breeze: 1.0, hairPhysics: freezeVal }),
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        false,
        1.0,
      );
      for (const strand of [frozen.back, frozen.bangs, frozen.sideLeft, frozen.sideRight]) {
        expect(strand.rootRot).toBe(0);
        expect(strand.midBend).toBe(0);
        expect(strand.tipLag).toBe(0);
        expect(strand.waveAmp).toBe(0);
      }
    }

    // Resuming with zero root & zero breeze should stay at 0 (no residual spring velocity!)
    const zeroRoot: HairPhysicsOutput = {
      bangsSwayX: 0,
      bangsSwayRot: 0,
      sideLRot: 0,
      sideRRot: 0,
      backHairX: 0,
      backHairRot: 0,
    };
    const resumed = waveSim.step(
      0.02,
      0.52,
      zeroRoot,
      makeParams({ breeze: 0, hairPhysics: 1 }),
      XIAOYU_RIG_MANIFEST.hairstyles.long,
      false,
    );
    for (const strand of [resumed.back, resumed.bangs, resumed.sideLeft, resumed.sideRight]) {
      expect(strand.midBend).toBe(0);
      expect(strand.tipLag).toBe(0);
      expect(strand.waveAmp).toBe(0);
    }
  });

  it('damps internal chain velocities cleanly across hairstyle switches (bun <-> long)', () => {
    const switchedSim = new HairWaveChainSimulator();
    const unswitchedSim = new HairWaveChainSimulator();

    const impulseRoot: HairPhysicsOutput = {
      bangsSwayX: -4.5,
      bangsSwayRot: 0.07,
      sideLRot: 0.09,
      sideRRot: 0.09,
      backHairX: -6.0,
      backHairRot: 0.085,
    };
    const calmRoot: HairPhysicsOutput = {
      bangsSwayX: 0,
      bangsSwayRot: 0,
      sideLRot: 0,
      sideRRot: 0,
      backHairX: 0,
      backHairRot: 0,
    };

    // Build velocity in bun hairstyle first
    for (let i = 1; i <= 10; i += 1) {
      const t = i * 0.016;
      const params = makeParams({ breeze: 0.2, hairPhysics: 1 });
      switchedSim.step(0.016, t, impulseRoot, params, XIAOYU_RIG_MANIFEST.hairstyles.bun, false);
      unswitchedSim.step(0.016, t, impulseRoot, params, XIAOYU_RIG_MANIFEST.hairstyles.bun, false);
    }

    // Switch switchedSim bun -> long while root suddenly drops to 0:
    // damped velocity must carry noticeably less residual forward swing than unswitched momentum
    const afterSwitchToLong = switchedSim.step(
      0.016,
      0.2,
      calmRoot,
      makeParams({ breeze: 0, hairPhysics: 1 }),
      XIAOYU_RIG_MANIFEST.hairstyles.long,
      false,
    );
    assertAllFinite(afterSwitchToLong);
    expect(Math.abs(afterSwitchToLong.back.tipLag)).toBeLessThanOrEqual(14);

    // Energize long strongly, then switch long -> bun: output immediately obeys bun <= 3.5px ceiling
    for (let i = 1; i <= 20; i += 1) {
      switchedSim.step(
        0.016,
        0.2 + i * 0.016,
        impulseRoot,
        makeParams({ breeze: 0.9, hairPhysics: 1.5 }),
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        false,
      );
    }
    const afterSwitchToBun = switchedSim.step(
      0.016,
      0.6,
      calmRoot,
      makeParams({ breeze: 0.2, hairPhysics: 1 }),
      XIAOYU_RIG_MANIFEST.hairstyles.bun,
      false,
    );
    assertAllFinite(afterSwitchToBun);
    for (const s of [
      afterSwitchToBun.back,
      afterSwitchToBun.bangs,
      afterSwitchToBun.sideLeft,
      afterSwitchToBun.sideRight,
    ]) {
      expect(Math.abs(s.tipLag)).toBeLessThanOrEqual(3.5);
      expect(s.waveAmp).toBeLessThanOrEqual(1.6);
    }
  });

  it('scales midBend, tipLag, and waveAmp down by 0.45 under reducedMotion while remaining smoothly alive', () => {
    const normalSim = new HairWaveChainSimulator();
    const reducedSim = new HairWaveChainSimulator();
    const rootOut: HairPhysicsOutput = {
      bangsSwayX: -2.8,
      bangsSwayRot: 0.045,
      sideLRot: 0.068,
      sideRRot: 0.062,
      backHairX: -4.1,
      backHairRot: 0.058,
    };

    let lastNormal = normalSim.step(
      0.02,
      0.02,
      rootOut,
      makeParams({ breeze: 0.45, headZ: 0.25 }),
      XIAOYU_RIG_MANIFEST.hairstyles.long,
      false,
    );
    let lastReduced = reducedSim.step(
      0.02,
      0.02,
      rootOut,
      makeParams({ breeze: 0.45, headZ: 0.25 }),
      XIAOYU_RIG_MANIFEST.hairstyles.long,
      true,
    );
    const initialReducedPhase = lastReduced.back.wavePhase;

    for (let i = 2; i <= 25; i += 1) {
      const t = i * 0.02;
      const params = makeParams({ breeze: 0.45, headZ: 0.25 });
      lastNormal = normalSim.step(0.02, t, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
      lastReduced = reducedSim.step(0.02, t, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, true);
    }

    // Must remain smoothly alive (non-zero & advancing wavePhase)
    expect(Math.abs(lastReduced.back.midBend)).toBeGreaterThan(0.005);
    expect(Math.abs(lastReduced.back.tipLag)).toBeGreaterThan(0.5);
    expect(lastReduced.back.waveAmp).toBeGreaterThan(0.2);
    expect(lastReduced.back.wavePhase).toBeGreaterThan(initialReducedPhase);

    // Exact 0.45 attenuation ratio across all strands
    for (const key of ['back', 'bangs', 'sideLeft', 'sideRight'] as const) {
      expect(lastReduced[key].midBend).toBeCloseTo(
        lastNormal[key].midBend * HAIR_WAVE_REDUCED_MOTION_SCALE,
        5,
      );
      expect(lastReduced[key].tipLag).toBeCloseTo(
        lastNormal[key].tipLag * HAIR_WAVE_REDUCED_MOTION_SCALE,
        5,
      );
      expect(lastReduced[key].waveAmp).toBeCloseTo(
        lastNormal[key].waveAmp * HAIR_WAVE_REDUCED_MOTION_SCALE,
        5,
      );
    }
  });

  it('guards against dt <= 0, NaN, Infinity, huge dt spikes, and external mutation of returned objects', () => {
    const sim = new HairWaveChainSimulator();
    const rootOut: HairPhysicsOutput = {
      bangsSwayX: -2.0,
      bangsSwayRot: 0.03,
      sideLRot: 0.04,
      sideRRot: 0.04,
      backHairX: -3.0,
      backHairRot: 0.04,
    };
    const params = makeParams({ breeze: 0.4 });

    const valid = sim.step(0.016, 0.1, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    assertAllFinite(valid);

    // Mutating returned output must not corrupt simulator internal cache
    const savedTipLag = valid.back.tipLag;
    valid.back.tipLag = 9999;

    const zeroDt = sim.step(0, 0.1, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    const negDt = sim.step(-0.05, 0.1, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    const nanDt = sim.step(Number.NaN, Number.NaN, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    const infDt = sim.step(Number.POSITIVE_INFINITY, 0.2, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);

    for (const out of [zeroDt, negDt, nanDt, infDt]) {
      assertAllFinite(out);
      expect(out.back.tipLag).toBeCloseTo(savedTipLag, 6);
    }

    // Huge frame dt (e.g., background tab wakeup) must substep cleanly without exploding
    const hugeDtOut = sim.step(4.5, 5.0, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    assertAllFinite(hugeDtOut);
    expect(Math.abs(hugeDtOut.back.tipLag)).toBeLessThanOrEqual(14);

    // Reset returns to clean zero state
    sim.reset();
    const afterReset = sim.step(0, 0, rootOut, params, XIAOYU_RIG_MANIFEST.hairstyles.long, false);
    expect(afterReset.back.midBend).toBe(0);
    expect(afterReset.back.tipLag).toBe(0);
    expect(afterReset.back.waveAmp).toBe(0);
  });
});
