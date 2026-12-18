import type { HairStyleAssets, RigParams } from '../companionRigTypes';
import { clamp, Spring1D } from './mathAndSpring';

export interface HairPhysicsOutput {
  bangsSwayX: number;
  bangsSwayRot: number;
  sideLRot: number;
  sideRRot: number;
  backHairX: number;
  backHairRot: number;
}

export class HairPhysicsSimulator {
  // Secondary spring-damper physics states for hair & body inertia
  private bangsSpringX = new Spring1D();
  private bangsSpringRot = new Spring1D();
  private sideLSpringRot = new Spring1D();
  private sideRSpringRot = new Spring1D();
  private backHairSpringX = new Spring1D();
  private backHairSpringRot = new Spring1D();

  // Previous head values for velocity-coupled inertial swing
  private prevHeadX = 0;
  private prevHeadZ = 0;
  private prevBodyX = 0;

  // Intermittent natural window breeze gusts (visible sway followed by calm stillness)
  private breezeCooldown = 3.2;
  private breezeGustAge = 0;
  private breezeGustDuration = 0;
  private breezeGustDir = 1;
  private breezeGustStrength = 0;
  private lastOutput: HairPhysicsOutput = {
    bangsSwayX: 0,
    bangsSwayRot: 0,
    sideLRot: 0,
    sideRRot: 0,
    backHairX: 0,
    backHairRot: 0,
  };

  // Track active hairstyle so switching bun <-> long damps stale spring momentum cleanly
  private lastHairId: string | null = null;

  step(
    dt: number,
    time: number,
    cur: RigParams,
    hairSpec: HairStyleAssets,
    extraBreeze: number,
    manualMode: boolean,
    reducedMotion: boolean,
  ): HairPhysicsOutput {
    if (!Number.isFinite(dt) || dt <= 0) {
      return { ...this.lastOutput };
    }

    if (this.lastHairId !== null && this.lastHairId !== hairSpec.id) {
      // Dampen inherited spring velocity when switching hairstyles so long hair doesn't whip wildly
      this.bangsSpringX.velocity *= 0.25;
      this.bangsSpringRot.velocity *= 0.25;
      this.sideLSpringRot.velocity *= 0.25;
      this.sideRSpringRot.velocity *= 0.25;
      this.backHairSpringX.velocity *= 0.25;
      this.backHairSpringRot.velocity *= 0.25;
    }
    this.lastHairId = hairSpec.id;

    const headVelX = clamp((cur.headX - this.prevHeadX) / dt, -6, 6);
    const headVelZ = clamp((cur.headZ - this.prevHeadZ) / dt, -6, 6);
    const bodyVelX = clamp((cur.bodyX - this.prevBodyX) / dt, -4, 4);
    this.prevHeadX = cur.headX;
    this.prevHeadZ = cur.headZ;
    this.prevBodyX = cur.bodyX;

    // Explicit hairPhysics=0 freeze: zero springs immediately so debug freeze has zero residual sway
    if (cur.hairPhysics <= 0.001) {
      this.bangsSpringX.value = 0;
      this.bangsSpringX.velocity = 0;
      this.bangsSpringRot.value = 0;
      this.bangsSpringRot.velocity = 0;
      this.sideLSpringRot.value = 0;
      this.sideLSpringRot.velocity = 0;
      this.sideRSpringRot.value = 0;
      this.sideRSpringRot.velocity = 0;
      this.backHairSpringX.value = 0;
      this.backHairSpringX.velocity = 0;
      this.backHairSpringRot.value = 0;
      this.backHairSpringRot.velocity = 0;
      this.lastOutput = {
        bangsSwayX: 0,
        bangsSwayRot: 0,
        sideLRot: 0,
        sideRRot: 0,
        backHairX: 0,
        backHairRot: 0,
      };
      return { ...this.lastOutput };
    }

    // Intermittent natural window breeze gusts (smooth bell curve, calm stillness between gusts)
    let intermittentGust = 0;
    if (manualMode || reducedMotion) {
      if (this.breezeGustDuration > 0 || this.breezeGustAge > 0) {
        this.breezeGustDuration = 0;
        this.breezeGustAge = 0;
        this.breezeCooldown = 3.2;
      }
    } else if (this.breezeGustDuration > 0) {
      this.breezeGustAge += dt;
      const u = clamp(this.breezeGustAge / this.breezeGustDuration, 0, 1);
      const env = Math.pow(Math.sin(u * Math.PI), 1.35);
      intermittentGust = env * this.breezeGustStrength * this.breezeGustDir;
      if (u >= 1) {
        this.breezeGustDuration = 0;
        this.breezeCooldown = 4.2 + Math.random() * 5.2;
      }
    } else {
      this.breezeCooldown -= dt;
      if (this.breezeCooldown <= 0) {
        this.breezeGustAge = 0;
        this.breezeGustDuration = 2.2 + Math.random() * 1.6;
        this.breezeGustDir = Math.random() < 0.68 ? 1 : -1;
        this.breezeGustStrength = 0.55 + Math.random() * 0.45;
      }
    }

    const physScale = cur.hairPhysics * hairSpec.swayScale;
    const breezeNow = cur.breeze + extraBreeze;
    const gustWaveA =
      (Math.sin(time * 1.15) * 0.55 + Math.sin(time * 2.1 + 0.8) * 0.45) * breezeNow;
    const gustWaveB =
      (Math.sin(time * 0.98 + 1.1) * 0.6 + Math.cos(time * 1.85) * 0.4) * breezeNow;
    const gustA = gustWaveA + intermittentGust * (0.45 + breezeNow * 1.4);
    const gustB = gustWaveB + intermittentGust * (0.4 + breezeNow * 1.55);

    const k = hairSpec.springStiffness;
    const c = hairSpec.springDamping;

    const targetBangsX = (-headVelX * 2.4 - bodyVelX * 1.1 + gustA * 3.1) * physScale;
    // In Canvas 2D (+y down), positive rotation swings hanging strands LEFT (-x)
    // and negative rotation swings them RIGHT (+x) — keep rotation coherent with swayX & gravity.
    const targetBangsRot =
      (headVelX * 0.022 - headVelZ * 0.032 - cur.headZ * 0.038 - gustA * 0.024) * physScale;
    const targetSideLRot =
      (headVelX * 0.044 - headVelZ * 0.052 - cur.headZ * 0.064 - gustA * 0.058) * physScale;
    const targetSideRRot =
      (headVelX * 0.044 - headVelZ * 0.052 - cur.headZ * 0.064 - gustB * 0.058) * physScale;
    const targetBackX = (-headVelX * 3.1 - bodyVelX * 1.6 + gustB * 4.8) * physScale;
    const targetBackRot =
      (headVelX * 0.024 - headVelZ * 0.036 - cur.headZ * 0.054 - gustB * 0.036) * physScale;

    // Substep springs at <= 1/60s for guaranteed stability across variable refresh rates
    const subSteps = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 60))));
    const subDt = dt / subSteps;
    let bangsSwayX = 0;
    let bangsSwayRot = 0;
    let sideLRot = 0;
    let sideRRot = 0;
    let backHairX = 0;
    let backHairRot = 0;
    for (let s = 0; s < subSteps; s += 1) {
      bangsSwayX = clamp(this.bangsSpringX.step(targetBangsX, k * 1.15, c * 1.0, subDt), -5.5, 5.5);
      bangsSwayRot = clamp(
        this.bangsSpringRot.step(targetBangsRot, k * 1.05, c * 0.96, subDt),
        -0.085,
        0.085,
      );
      sideLRot = clamp(this.sideLSpringRot.step(targetSideLRot, k * 0.84, c * 0.82, subDt), -0.115, 0.115);
      sideRRot = clamp(this.sideRSpringRot.step(targetSideRRot, k * 0.8, c * 0.8, subDt), -0.115, 0.115);
      backHairX = clamp(this.backHairSpringX.step(targetBackX, k * 0.7, c * 0.78, subDt), -6.5, 6.5);
      backHairRot = clamp(
        this.backHairSpringRot.step(targetBackRot, k * 0.68, c * 0.76, subDt),
        -0.095,
        0.095,
      );
    }

    this.lastOutput = {
      bangsSwayX,
      bangsSwayRot,
      sideLRot,
      sideRRot,
      backHairX,
      backHairRot,
    };
    return { ...this.lastOutput };
  }
}
