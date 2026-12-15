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

  step(
    dt: number,
    time: number,
    cur: RigParams,
    hairSpec: HairStyleAssets,
    extraBreeze: number,
    manualMode: boolean,
    reducedMotion: boolean,
  ): HairPhysicsOutput {
    const headVelX = clamp((cur.headX - this.prevHeadX) / dt, -6, 6);
    const headVelZ = clamp((cur.headZ - this.prevHeadZ) / dt, -6, 6);
    const bodyVelX = clamp((cur.bodyX - this.prevBodyX) / dt, -4, 4);
    this.prevHeadX = cur.headX;
    this.prevHeadZ = cur.headZ;
    this.prevBodyX = cur.bodyX;

    // Intermittent natural window breeze gusts (smooth bell curve, calm stillness between gusts)
    let intermittentGust = 0;
    if (!manualMode && !reducedMotion) {
      if (this.breezeGustDuration > 0) {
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

    const bangsSwayX = clamp(
      this.bangsSpringX.step(
        (-headVelX * 2.4 - bodyVelX * 1.1 + gustA * 3.1) * physScale,
        k * 1.15,
        c * 1.0,
        dt,
      ),
      -5.5,
      5.5,
    );
    // In Canvas 2D (+y down), positive rotation swings hanging strands LEFT (-x)
    // and negative rotation swings them RIGHT (+x) — keep rotation coherent with swayX & gravity.
    const bangsSwayRot = clamp(
      this.bangsSpringRot.step(
        (headVelX * 0.022 - headVelZ * 0.032 - cur.headZ * 0.038 - gustA * 0.024) * physScale,
        k * 1.05,
        c * 0.96,
        dt,
      ),
      -0.085,
      0.085,
    );
    const sideLRot = clamp(
      this.sideLSpringRot.step(
        (headVelX * 0.044 - headVelZ * 0.052 - cur.headZ * 0.064 - gustA * 0.058) * physScale,
        k * 0.84,
        c * 0.82,
        dt,
      ),
      -0.14,
      0.14,
    );
    const sideRRot = clamp(
      this.sideRSpringRot.step(
        (headVelX * 0.044 - headVelZ * 0.052 - cur.headZ * 0.064 - gustB * 0.058) * physScale,
        k * 0.8,
        c * 0.8,
        dt,
      ),
      -0.14,
      0.14,
    );
    const backHairX = clamp(
      this.backHairSpringX.step(
        (-headVelX * 3.1 - bodyVelX * 1.6 + gustB * 4.8) * physScale,
        k * 0.7,
        c * 0.78,
        dt,
      ),
      -6.5,
      6.5,
    );
    const backHairRot = clamp(
      this.backHairSpringRot.step(
        (headVelX * 0.024 - headVelZ * 0.036 - cur.headZ * 0.054 - gustB * 0.036) * physScale,
        k * 0.68,
        c * 0.76,
        dt,
      ),
      -0.095,
      0.095,
    );

    return {
      bangsSwayX,
      bangsSwayRot,
      sideLRot,
      sideRRot,
      backHairX,
      backHairRot,
    };
  }
}
