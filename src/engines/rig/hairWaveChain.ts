import type { HairStyleAssets, RigParams } from '../companionRigTypes';
import type { HairPhysicsOutput } from './hairPhysics';
import { clamp, Spring1D } from './mathAndSpring';

export interface HairStrandWaveState {
  /** Root rotation inherited from base spring (rad) */
  rootRot: number;
  /** Mid-strand secondary angular bend lagging behind root (rad, bounded) */
  midBend: number;
  /** Hair tip horizontal lag displacement (px, bounded) */
  tipLag: number;
  /** Continuous traveling breeze wave phase (rad) */
  wavePhase: number;
  /** Subtle breeze ripple amplitude along length (px, bounded) */
  waveAmp: number;
}

export interface HairWaveChainOutput {
  back: HairStrandWaveState;
  bangs: HairStrandWaveState;
  sideLeft: HairStrandWaveState;
  sideRight: HairStrandWaveState;
}

export const HAIR_WAVE_REDUCED_MOTION_SCALE = 0.45;
export const HAIR_WAVE_STYLE_SWITCH_DAMPING = 0.25;

const MAX_FRAME_DT = 0.08;
const MAX_SUB_STEPS = 4;
const TARGET_SUB_DT = 1 / 60;
const MAX_PHASE_WRAP = Math.PI * 2 * 1024;
const FREEZE_PHYSICS_EPSILON = 0.001;

type HairStrandKey = keyof HairWaveChainOutput;

interface StrandChainConfig {
  midStiffnessScale: number;
  midDampingScale: number;
  tipStiffnessScale: number;
  tipDampingScale: number;
  midRootFollow: number;
  midInertiaLag: number;
  midGravityCoupling: number;
  midBreezeCoupling: number;
  tipLeverPx: number;
  tipMidLeverPx: number;
  tipSwayCoupling: number;
  tipInertiaLagPx: number;
  tipBreezePx: number;
  waveBaseSpeed: number;
  waveBreezeSpeed: number;
  harmonicRate: number;
  phaseOffset: number;
  waveBreezeGain: number;
  waveMotionGain: number;
  maxMidBend: number;
  maxTipLag: number;
  maxWaveAmp: number;
}

const LONG_STRAND_CONFIGS: Record<HairStrandKey, StrandChainConfig> = {
  back: {
    midStiffnessScale: 0.56,
    midDampingScale: 0.72,
    tipStiffnessScale: 0.42,
    tipDampingScale: 0.68,
    midRootFollow: 1.08,
    midInertiaLag: 0.022,
    midGravityCoupling: 0.032,
    midBreezeCoupling: 0.012,
    tipLeverPx: 72,
    tipMidLeverPx: 58,
    tipSwayCoupling: 0.76,
    tipInertiaLagPx: 1.35,
    tipBreezePx: 1.25,
    waveBaseSpeed: 1.75,
    waveBreezeSpeed: 2.35,
    harmonicRate: 0.15,
    phaseOffset: 0,
    waveBreezeGain: 2.95,
    waveMotionGain: 0.95,
    maxMidBend: 0.135,
    maxTipLag: 14.0,
    maxWaveAmp: 4.5,
  },
  sideLeft: {
    midStiffnessScale: 0.64,
    midDampingScale: 0.74,
    tipStiffnessScale: 0.48,
    tipDampingScale: 0.7,
    midRootFollow: 0.96,
    midInertiaLag: 0.02,
    midGravityCoupling: 0.028,
    midBreezeCoupling: 0.011,
    tipLeverPx: 58,
    tipMidLeverPx: 44,
    tipSwayCoupling: 0.5,
    tipInertiaLagPx: 1.15,
    tipBreezePx: 1.05,
    waveBaseSpeed: 1.95,
    waveBreezeSpeed: 2.55,
    harmonicRate: 0.32,
    phaseOffset: 1.1,
    waveBreezeGain: 2.45,
    waveMotionGain: 0.82,
    maxMidBend: 0.12,
    maxTipLag: 11.5,
    maxWaveAmp: 3.8,
  },
  sideRight: {
    midStiffnessScale: 0.6,
    midDampingScale: 0.72,
    tipStiffnessScale: 0.45,
    tipDampingScale: 0.68,
    midRootFollow: 0.96,
    midInertiaLag: 0.021,
    midGravityCoupling: 0.028,
    midBreezeCoupling: 0.011,
    tipLeverPx: 58,
    tipMidLeverPx: 44,
    tipSwayCoupling: 0.5,
    tipInertiaLagPx: 1.15,
    tipBreezePx: 1.05,
    waveBaseSpeed: 1.88,
    waveBreezeSpeed: 2.45,
    harmonicRate: 0.24,
    phaseOffset: 2.05,
    waveBreezeGain: 2.45,
    waveMotionGain: 0.82,
    maxMidBend: 0.12,
    maxTipLag: 11.5,
    maxWaveAmp: 3.8,
  },
  bangs: {
    midStiffnessScale: 0.88,
    midDampingScale: 0.86,
    tipStiffnessScale: 0.74,
    tipDampingScale: 0.82,
    midRootFollow: 0.72,
    midInertiaLag: 0.012,
    midGravityCoupling: 0.016,
    midBreezeCoupling: 0.006,
    tipLeverPx: 24,
    tipMidLeverPx: 18,
    tipSwayCoupling: 0.34,
    tipInertiaLagPx: 0.42,
    tipBreezePx: 0.45,
    waveBaseSpeed: 2.35,
    waveBreezeSpeed: 2.8,
    harmonicRate: 0.48,
    phaseOffset: 0.55,
    waveBreezeGain: 1.08,
    waveMotionGain: 0.42,
    maxMidBend: 0.062,
    maxTipLag: 3.5,
    maxWaveAmp: 1.6,
  },
};

const BUN_STRAND_CONFIGS: Record<HairStrandKey, StrandChainConfig> = {
  back: {
    midStiffnessScale: 0.85,
    midDampingScale: 0.86,
    tipStiffnessScale: 0.72,
    tipDampingScale: 0.82,
    midRootFollow: 0.7,
    midInertiaLag: 0.012,
    midGravityCoupling: 0.016,
    midBreezeCoupling: 0.006,
    tipLeverPx: 24,
    tipMidLeverPx: 18,
    tipSwayCoupling: 0.32,
    tipInertiaLagPx: 0.4,
    tipBreezePx: 0.4,
    waveBaseSpeed: 2.15,
    waveBreezeSpeed: 2.6,
    harmonicRate: 0.2,
    phaseOffset: 0,
    waveBreezeGain: 1.05,
    waveMotionGain: 0.38,
    maxMidBend: 0.058,
    maxTipLag: 3.5,
    maxWaveAmp: 1.5,
  },
  sideLeft: {
    midStiffnessScale: 0.82,
    midDampingScale: 0.84,
    tipStiffnessScale: 0.7,
    tipDampingScale: 0.8,
    midRootFollow: 0.74,
    midInertiaLag: 0.014,
    midGravityCoupling: 0.018,
    midBreezeCoupling: 0.007,
    tipLeverPx: 26,
    tipMidLeverPx: 20,
    tipSwayCoupling: 0.34,
    tipInertiaLagPx: 0.44,
    tipBreezePx: 0.45,
    waveBaseSpeed: 2.25,
    waveBreezeSpeed: 2.75,
    harmonicRate: 0.35,
    phaseOffset: 1.1,
    waveBreezeGain: 1.15,
    waveMotionGain: 0.44,
    maxMidBend: 0.064,
    maxTipLag: 3.5,
    maxWaveAmp: 1.6,
  },
  sideRight: {
    midStiffnessScale: 0.79,
    midDampingScale: 0.82,
    tipStiffnessScale: 0.68,
    tipDampingScale: 0.78,
    midRootFollow: 0.74,
    midInertiaLag: 0.014,
    midGravityCoupling: 0.018,
    midBreezeCoupling: 0.007,
    tipLeverPx: 26,
    tipMidLeverPx: 20,
    tipSwayCoupling: 0.34,
    tipInertiaLagPx: 0.44,
    tipBreezePx: 0.45,
    waveBaseSpeed: 2.18,
    waveBreezeSpeed: 2.68,
    harmonicRate: 0.28,
    phaseOffset: 2.05,
    waveBreezeGain: 1.15,
    waveMotionGain: 0.44,
    maxMidBend: 0.064,
    maxTipLag: 3.5,
    maxWaveAmp: 1.6,
  },
  bangs: {
    midStiffnessScale: 0.92,
    midDampingScale: 0.88,
    tipStiffnessScale: 0.78,
    tipDampingScale: 0.84,
    midRootFollow: 0.66,
    midInertiaLag: 0.01,
    midGravityCoupling: 0.014,
    midBreezeCoupling: 0.005,
    tipLeverPx: 21,
    tipMidLeverPx: 16,
    tipSwayCoupling: 0.3,
    tipInertiaLagPx: 0.36,
    tipBreezePx: 0.35,
    waveBaseSpeed: 2.4,
    waveBreezeSpeed: 2.85,
    harmonicRate: 0.5,
    phaseOffset: 0.55,
    waveBreezeGain: 0.95,
    waveMotionGain: 0.36,
    maxMidBend: 0.052,
    maxTipLag: 3.0,
    maxWaveAmp: 1.4,
  },
};

const STRAND_KEYS: readonly HairStrandKey[] = ['back', 'bangs', 'sideLeft', 'sideRight'];

interface StrandChainInternal {
  midSpring: Spring1D;
  tipSpring: Spring1D;
  prevRootRot: number;
  wavePhase: number;
  waveAmp: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function createStrandInternal(): StrandChainInternal {
  return {
    midSpring: new Spring1D(),
    tipSpring: new Spring1D(),
    prevRootRot: 0,
    wavePhase: 0,
    waveAmp: 0,
  };
}

function createZeroStrandState(wavePhase = 0): HairStrandWaveState {
  return {
    rootRot: 0,
    midBend: 0,
    tipLag: 0,
    wavePhase,
    waveAmp: 0,
  };
}

export function createZeroHairWaveChainOutput(): HairWaveChainOutput {
  return {
    back: createZeroStrandState(),
    bangs: createZeroStrandState(),
    sideLeft: createZeroStrandState(),
    sideRight: createZeroStrandState(),
  };
}

function cloneWaveOutput(out: HairWaveChainOutput): HairWaveChainOutput {
  return {
    back: { ...out.back },
    bangs: { ...out.bangs },
    sideLeft: { ...out.sideLeft },
    sideRight: { ...out.sideRight },
  };
}

/**
 * Lightweight secondary multi-node hair chain simulator.
 *
 * Couples onto the base root `HairPhysicsOutput` to synthesize:
 * - delayed mid-segment angular bend (`midBend`, S-curve inflection & follow-through)
 * - horizontal tip lag displacement (`tipLag`, px, coherent with Canvas 2D +y-down sign)
 * - continuous traveling breeze wave (`wavePhase`, `waveAmp`)
 *
 * Shared by both Track A (Canvas 2D multi-strip bend) and Track B (WebGL2 GPU wave mesh).
 */
export class HairWaveChainSimulator {
  private readonly strands: Record<HairStrandKey, StrandChainInternal> = {
    back: createStrandInternal(),
    bangs: createStrandInternal(),
    sideLeft: createStrandInternal(),
    sideRight: createStrandInternal(),
  };

  private lastHairId: string | null = null;
  private lastOutput: HairWaveChainOutput = createZeroHairWaveChainOutput();

  reset(): void {
    for (const key of STRAND_KEYS) {
      const s = this.strands[key];
      s.midSpring.value = 0;
      s.midSpring.velocity = 0;
      s.tipSpring.value = 0;
      s.tipSpring.velocity = 0;
      s.prevRootRot = 0;
      s.wavePhase = 0;
      s.waveAmp = 0;
    }
    this.lastHairId = null;
    this.lastOutput = createZeroHairWaveChainOutput();
  }

  step(
    dt: number,
    time: number,
    rootPhysics: HairPhysicsOutput,
    cur: RigParams,
    hairSpec: HairStyleAssets,
    reducedMotion = false,
    extraBreeze = 0,
  ): HairWaveChainOutput {
    if (!Number.isFinite(dt) || dt <= 0) {
      return cloneWaveOutput(this.lastOutput);
    }

    const configs = hairSpec.id === 'long' ? LONG_STRAND_CONFIGS : BUN_STRAND_CONFIGS;

    // Dampen stale chain momentum when switching hairstyles (bun <-> long)
    if (this.lastHairId !== null && this.lastHairId !== hairSpec.id) {
      for (const key of STRAND_KEYS) {
        const s = this.strands[key];
        const cfg = configs[key];
        s.midSpring.velocity *= HAIR_WAVE_STYLE_SWITCH_DAMPING;
        s.tipSpring.velocity *= HAIR_WAVE_STYLE_SWITCH_DAMPING;
        s.midSpring.value = clamp(s.midSpring.value, -cfg.maxMidBend, cfg.maxMidBend);
        s.tipSpring.value = clamp(s.tipSpring.value, -cfg.maxTipLag, cfg.maxTipLag);
        s.waveAmp = clamp(s.waveAmp, 0, cfg.maxWaveAmp);
      }
    }
    this.lastHairId = hairSpec.id;

    const hairPhysicsMult = finiteOr(cur.hairPhysics, 0);

    // Explicit debug freeze invariant: zero all secondary springs & outputs immediately
    if (hairPhysicsMult <= FREEZE_PHYSICS_EPSILON) {
      for (const key of STRAND_KEYS) {
        const s = this.strands[key];
        s.midSpring.value = 0;
        s.midSpring.velocity = 0;
        s.tipSpring.value = 0;
        s.tipSpring.velocity = 0;
        s.prevRootRot = 0;
        s.waveAmp = 0;
      }
      this.lastOutput = {
        back: createZeroStrandState(this.strands.back.wavePhase + configs.back.phaseOffset),
        bangs: createZeroStrandState(this.strands.bangs.wavePhase + configs.bangs.phaseOffset),
        sideLeft: createZeroStrandState(
          this.strands.sideLeft.wavePhase + configs.sideLeft.phaseOffset,
        ),
        sideRight: createZeroStrandState(
          this.strands.sideRight.wavePhase + configs.sideRight.phaseOffset,
        ),
      };
      return cloneWaveOutput(this.lastOutput);
    }

    const safeTime = finiteOr(time, 0);
    const clampedDt = Math.min(dt, MAX_FRAME_DT);
    const subSteps = Math.min(MAX_SUB_STEPS, Math.max(1, Math.ceil(clampedDt / TARGET_SUB_DT)));
    const subDt = clampedDt / subSteps;

    const baseK = clamp(finiteOr(hairSpec.springStiffness, 56), 16, 120);
    const baseC = clamp(finiteOr(hairSpec.springDamping, 7.6), 3, 18);
    const swayScale = clamp(finiteOr(hairSpec.swayScale, 1), 0.25, 2.0);
    const physScale = clamp(hairPhysicsMult, 0, 2) * swayScale;
    const headZ = clamp(finiteOr(cur.headZ, 0), -1.5, 1.5);
    const breezeLevel = clamp(
      Math.max(0, finiteOr(cur.breeze, 0)) + Math.max(0, finiteOr(extraBreeze, 0)),
      0,
      1.5,
    );

    const rootRots: Record<HairStrandKey, number> = {
      back: finiteOr(rootPhysics.backHairRot, 0),
      bangs: finiteOr(rootPhysics.bangsSwayRot, 0),
      sideLeft: finiteOr(rootPhysics.sideLRot, 0),
      sideRight: finiteOr(rootPhysics.sideRRot, 0),
    };
    const rootSways: Record<HairStrandKey, number> = {
      back: finiteOr(rootPhysics.backHairX, 0),
      bangs: finiteOr(rootPhysics.bangsSwayX, 0),
      sideLeft: finiteOr(rootPhysics.bangsSwayX, 0) * 0.65,
      sideRight: finiteOr(rootPhysics.bangsSwayX, 0) * 0.65,
    };

    const motionScale = reducedMotion ? HAIR_WAVE_REDUCED_MOTION_SCALE : 1;
    const waveSpeedScale = reducedMotion ? 0.65 : 1;
    const ampAlpha = 1 - Math.exp(-7.5 * clampedDt);

    const nextOutput = createZeroHairWaveChainOutput();

    for (const key of STRAND_KEYS) {
      const s = this.strands[key];
      const cfg = configs[key];
      const rootRot = rootRots[key];
      const rootSwayX = rootSways[key];

      const rootAngVel = clamp((rootRot - s.prevRootRot) / clampedDt, -4, 4);
      s.prevRootRot = rootRot;

      const breezeHarmonic =
        Math.sin(safeTime * (1.8 + cfg.harmonicRate) + cfg.phaseOffset) * 0.62 +
        Math.sin(safeTime * (3.1 + cfg.harmonicRate * 0.7) + cfg.phaseOffset * 1.7) * 0.38;
      const breezeSignal = breezeHarmonic * breezeLevel * physScale;

      const targetMidBend = clamp(
        rootRot * cfg.midRootFollow -
          rootAngVel * cfg.midInertiaLag -
          headZ * cfg.midGravityCoupling * physScale -
          breezeSignal * cfg.midBreezeCoupling,
        -cfg.maxMidBend,
        cfg.maxMidBend,
      );

      const kMid = clamp(baseK * cfg.midStiffnessScale, 8, 90);
      const cMid = clamp(baseC * cfg.midDampingScale, 2.5, 16);
      const kTip = clamp(baseK * cfg.tipStiffnessScale, 6, 75);
      const cTip = clamp(baseC * cfg.tipDampingScale, 2.2, 14);

      let midVal = 0;
      let tipVal = 0;
      for (let stepIdx = 0; stepIdx < subSteps; stepIdx += 1) {
        midVal = clamp(
          s.midSpring.step(targetMidBend, kMid, cMid, subDt),
          -cfg.maxMidBend,
          cfg.maxMidBend,
        );
        const midVel = clamp(s.midSpring.velocity, -6, 6);

        // Coherent with Canvas 2D (+y down): positive rotation swings hanging tips LEFT (-x)
        const targetTipLag = clamp(
          -(rootRot * cfg.tipLeverPx + midVal * cfg.tipMidLeverPx) +
            rootSwayX * cfg.tipSwayCoupling +
            midVel * cfg.tipInertiaLagPx +
            breezeSignal * cfg.tipBreezePx,
          -cfg.maxTipLag,
          cfg.maxTipLag,
        );

        tipVal = clamp(
          s.tipSpring.step(targetTipLag, kTip, cTip, subDt),
          -cfg.maxTipLag,
          cfg.maxTipLag,
        );

        s.midSpring.value = clamp(
          finiteOr(s.midSpring.value, 0),
          -cfg.maxMidBend * 1.25,
          cfg.maxMidBend * 1.25,
        );
        s.tipSpring.value = clamp(
          finiteOr(s.tipSpring.value, 0),
          -cfg.maxTipLag * 1.25,
          cfg.maxTipLag * 1.25,
        );
      }

      const waveSpeed = cfg.waveBaseSpeed + breezeLevel * cfg.waveBreezeSpeed;
      s.wavePhase += waveSpeed * waveSpeedScale * clampedDt;
      if (s.wavePhase >= MAX_PHASE_WRAP) {
        s.wavePhase -= MAX_PHASE_WRAP;
      }

      const motionEnergy = clamp(
        Math.abs(rootAngVel) * 0.35 +
          Math.abs(rootRot) * 2.2 +
          Math.abs(s.tipSpring.velocity) * 0.03,
        0,
        1.5,
      );
      const rawWaveAmp = clamp(
        (breezeLevel * cfg.waveBreezeGain + motionEnergy * cfg.waveMotionGain) *
          Math.min(1.4, physScale),
        0,
        cfg.maxWaveAmp,
      );
      s.waveAmp = clamp(s.waveAmp + (rawWaveAmp - s.waveAmp) * ampAlpha, 0, cfg.maxWaveAmp);

      nextOutput[key] = {
        rootRot,
        midBend: midVal * motionScale,
        tipLag: tipVal * motionScale,
        wavePhase: s.wavePhase + cfg.phaseOffset,
        waveAmp: s.waveAmp * motionScale,
      };
    }

    this.lastOutput = nextOutput;
    return cloneWaveOutput(this.lastOutput);
  }
}
