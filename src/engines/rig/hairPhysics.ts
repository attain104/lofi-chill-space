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
    const bangsSwayRot = this.bangsSpringRot.step(
      (-headVelZ * 0.036 - cur.headZ * 0.044 + gustA * 0.028) * physScale,
      k * 1.05,
      c * 0.96,
      dt,
    );
    const sideLRot = this.sideLSpringRot.step(
      (-headVelX * 0.052 - headVelZ * 0.058 - cur.headZ * 0.072 + gustA * 0.068) * physScale,
      k * 0.84,
      c * 0.82,
      dt,
    );
    const sideRRot = this.sideRSpringRot.step(
      (-headVelX * 0.052 - headVelZ * 0.058 - cur.headZ * 0.072 + gustB * 0.068) * physScale,
      k * 0.8,
      c * 0.8,
      dt,
    );
    const backHairX = this.backHairSpringX.step(
      (-headVelX * 3.1 - bodyVelX * 1.6 + gustB * 4.8) * physScale,
      k * 0.7,
      c * 0.78,
      dt,
    );
    const backHairRot = this.backHairSpringRot.step(
      (-headVelZ * 0.04 - cur.headZ * 0.062 + gustB * 0.046) * physScale,
      k * 0.68,
      c * 0.76,
      dt,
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
