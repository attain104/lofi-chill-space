export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Asymmetric natural human breathing curve (inhale 42%, soft exhale 58%) */
export function naturalBreathWave(phase: number): number {
  const u = ((phase % 1) + 1) % 1;
  if (u < 0.42) {
    const t = u / 0.42;
    return 0.5 - 0.5 * Math.cos(t * Math.PI);
  }
  const t = (u - 0.42) / 0.58;
  return 0.5 + 0.5 * Math.cos(t * Math.PI);
}

export class Spring1D {
  value = 0;
  velocity = 0;

  step(target: number, stiffness: number, damping: number, dt: number): number {
    const accel = (target - this.value) * stiffness - this.velocity * damping;
    this.velocity += accel * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}
