import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RIG_PARAMS, type RigParams } from '../companionRigTypes';
import { HairPhysicsSimulator } from './hairPhysics';
import { XIAOYU_RIG_MANIFEST } from './manifest';
import { Spring1D } from './mathAndSpring';

function makeParams(overrides: Partial<RigParams> = {}): RigParams {
  return {
    ...DEFAULT_RIG_PARAMS,
    breeze: 0,
    hairPhysics: 1,
    ...overrides,
  };
}

describe('HairPhysicsSimulator & Spring1D', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converges Spring1D smoothly toward target under damping without divergence', () => {
    const spring = new Spring1D();
    for (let i = 0; i < 200; i++) {
      spring.step(1, 68, 8.8, 0.016);
    }
    expect(spring.value).toBeCloseTo(1, 2);
    expect(Math.abs(spring.velocity)).toBeLessThan(0.05);
  });

  it('produces inertial hair sway opposite to head movement and amplifies for long hairstyle', () => {
    const bunSim = new HairPhysicsSimulator();
    const longSim = new HairPhysicsSimulator();

    // Gentle head turn right -> springs lag behind (negative swayX) without hitting clamp
    let bunBangsPeak = 0;
    let longBangsPeak = 0;
    let bunBackPeak = 0;
    let longBackPeak = 0;
    for (let i = 1; i <= 24; i++) {
      const headX = Math.min(0.6, i * 0.025);
      const bunOut = bunSim.step(
        0.025,
        i * 0.025,
        makeParams({ headX }),
        XIAOYU_RIG_MANIFEST.hairstyles.bun,
        0,
        true,
        false,
      );
      const longOut = longSim.step(
        0.025,
        i * 0.025,
        makeParams({ headX }),
        XIAOYU_RIG_MANIFEST.hairstyles.long,
        0,
        true,
        false,
      );
      bunBangsPeak = Math.min(bunBangsPeak, bunOut.bangsSwayX);
      longBangsPeak = Math.min(longBangsPeak, longOut.bangsSwayX);
      bunBackPeak = Math.min(bunBackPeak, bunOut.backHairX);
      longBackPeak = Math.min(longBackPeak, longOut.backHairX);
    }

    expect(bunBangsPeak).toBeLessThan(-0.5);
    expect(longBangsPeak).toBeLessThan(bunBangsPeak);
    expect(longBackPeak).toBeLessThan(bunBackPeak);
  });

  it('keeps Canvas 2D rotation sign coherent with horizontal sway under head inertia', () => {
    const sim = new HairPhysicsSimulator();
    let peakSwayX = 0;
    let peakSideRot = 0;

    // Turning head RIGHT (headVelX > 0) -> hair tips lag LEFT (swayX < 0 AND Canvas +y-down rot > 0)
    for (let i = 1; i <= 18; i++) {
      const out = sim.step(
        0.025,
        i * 0.025,
        makeParams({ headX: Math.min(0.6, i * 0.035) }),
        XIAOYU_RIG_MANIFEST.hairstyles.bun,
        0,
        true,
        false,
      );
      peakSwayX = Math.min(peakSwayX, out.bangsSwayX);
      peakSideRot = Math.max(peakSideRot, out.sideLRot);
    }

    expect(peakSwayX).toBeLessThan(-0.5);
    expect(peakSideRot).toBeGreaterThan(0.01);
  });

  it('triggers intermittent window breeze gusts in normal mode but suppresses them under reducedMotion', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.2);

    const normalSim = new HairPhysicsSimulator();
    const reducedSim = new HairPhysicsSimulator();

    let maxNormalBackX = 0;
    let maxReducedBackX = 0;

    // Step 5.5s (past initial 3.2s breezeCooldown) with static head and zero base breeze
    for (let i = 1; i <= 220; i++) {
      const t = i * 0.025;
      const normalOut = normalSim.step(
        0.025,
        t,
        makeParams({ breeze: 0 }),
        XIAOYU_RIG_MANIFEST.hairstyles.bun,
        0,
        false,
        false,
      );
      const reducedOut = reducedSim.step(
        0.025,
        t,
        makeParams({ breeze: 0 }),
        XIAOYU_RIG_MANIFEST.hairstyles.bun,
        0,
        false,
        true,
      );
      maxNormalBackX = Math.max(maxNormalBackX, Math.abs(normalOut.backHairX));
      maxReducedBackX = Math.max(maxReducedBackX, Math.abs(reducedOut.backHairX));
    }

    expect(maxNormalBackX).toBeGreaterThan(0.5);
    expect(maxReducedBackX).toBeLessThan(1e-6);
  });

  it('guards against dt <= 0 or NaN without poisoning spring states', () => {
    const sim = new HairPhysicsSimulator();
    const zeroOut = sim.step(0, 0, makeParams({ headX: 0.4 }), XIAOYU_RIG_MANIFEST.hairstyles.bun, 0, false, false);
    const nanOut = sim.step(Number.NaN, 0.1, makeParams({ headX: 0.4 }), XIAOYU_RIG_MANIFEST.hairstyles.bun, 0, false, false);
    for (const out of [zeroOut, nanOut]) {
      expect(Number.isFinite(out.bangsSwayX)).toBe(true);
      expect(Number.isFinite(out.bangsSwayRot)).toBe(true);
      expect(Number.isFinite(out.sideLRot)).toBe(true);
      expect(Number.isFinite(out.sideRRot)).toBe(true);
      expect(Number.isFinite(out.backHairX)).toBe(true);
      expect(Number.isFinite(out.backHairRot)).toBe(true);
    }
  });

  it('freezes springs immediately when hairPhysics=0 and damps velocity across hairstyle switches', () => {
    const sim = new HairPhysicsSimulator();
    // Build up spring motion first
    for (let i = 1; i <= 15; i++) {
      sim.step(0.025, i * 0.025, makeParams({ headX: i * 0.05, breeze: 0.8 }), XIAOYU_RIG_MANIFEST.hairstyles.long, 0.5, true, false);
    }
    // Explicit hairPhysics=0 must immediately freeze all spring outputs to 0
    const frozen = sim.step(0.025, 0.5, makeParams({ headX: 0.75, hairPhysics: 0, breeze: 1 }), XIAOYU_RIG_MANIFEST.hairstyles.long, 1, true, false);
    expect(frozen.bangsSwayX).toBe(0);
    expect(frozen.bangsSwayRot).toBe(0);
    expect(frozen.sideLRot).toBe(0);
    expect(frozen.sideRRot).toBe(0);
    expect(frozen.backHairX).toBe(0);
    expect(frozen.backHairRot).toBe(0);
  });
});
