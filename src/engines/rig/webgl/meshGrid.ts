import { clamp, smoothstep } from '../mathAndSpring';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Offset2D {
  readonly dx: number;
  readonly dy: number;
}

export interface RibcageWarpResult extends Point2D, Offset2D {}

export interface GridMeshData {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  readonly cols: number;
  readonly rows: number;
  readonly vertexCount: number;
  readonly indexCount: number;
}

export type MeshPresetId =
  | 'rigid'
  | 'headSphere'
  | 'hairWave'
  | 'bodyBreath'
  | 'armBend'
  | 'glasses';

/**
 * Shared math constants mirrored bit-for-bit in `shaders.ts` so unit-tested CPU
 * invariants match the GPU vertex shader deformers identically.
 */
export const HEAD_SPHERE_RADIUS = 190;
export const HEAD_SPHERE_Z_FALLOFF = 2.2;
export const HEAD_SPHERE_Z_PIVOT = 0.65;
export const HEAD_SPHERE_CAM_DIST = 3.2;
export const HEAD_SPHERE_MAX_YAW_RAD = 0.14;
export const HEAD_SPHERE_MAX_PITCH_RAD = 0.11;

export const RIBCAGE_DESK_MARGIN_PX = 8;
export const RIBCAGE_DESK_FEATHER_PX = 90;
export const RIBCAGE_SIGMA_X = 115;
export const RIBCAGE_SIGMA_Y = 92;
export const RIBCAGE_EXPAND_X_PX = 5.2;
export const RIBCAGE_LIFT_Y_PX = 4.2;

const DEFORM_PI = 3.14159265;

function cleanZero(v: number): number {
  return v === 0 ? 0 : v;
}

/**
 * Builds a subdivided 2D grid of unit UV vertices `(u, v) ∈ [0, 1] × [0, 1]`
 * with triangle indices ready for WebGL `ELEMENT_ARRAY_BUFFER` drawing.
 */
export function createGridMeshData(cols: number, rows: number): GridMeshData {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const stride = safeCols + 1;
  const vertexCount = stride * (safeRows + 1);
  const indexCount = safeCols * safeRows * 6;

  const positions = new Float32Array(vertexCount * 2);
  let p = 0;
  for (let r = 0; r <= safeRows; r += 1) {
    const v = r / safeRows;
    for (let c = 0; c <= safeCols; c += 1) {
      positions[p] = c / safeCols;
      positions[p + 1] = v;
      p += 2;
    }
  }

  const indices = new Uint16Array(indexCount);
  let idx = 0;
  for (let r = 0; r < safeRows; r += 1) {
    for (let c = 0; c < safeCols; c += 1) {
      const i00 = r * stride + c;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      indices[idx] = i00;
      indices[idx + 1] = i10;
      indices[idx + 2] = i01;
      indices[idx + 3] = i10;
      indices[idx + 4] = i11;
      indices[idx + 5] = i01;
      idx += 6;
    }
  }

  return {
    positions,
    indices,
    cols: safeCols,
    rows: safeRows,
    vertexCount,
    indexCount,
  };
}

export const RIGID_QUAD: GridMeshData = createGridMeshData(1, 1);
export const HEAD_SPHERE_GRID: GridMeshData = createGridMeshData(12, 12);
export const HAIR_WAVE_GRID: GridMeshData = createGridMeshData(10, 14);
export const BODY_BREATH_GRID: GridMeshData = createGridMeshData(10, 10);
export const ARM_BEND_GRID: GridMeshData = createGridMeshData(8, 10);
export const GLASSES_GRID: GridMeshData = createGridMeshData(8, 6);

export const MESH_GRID_PRESETS: Readonly<Record<MeshPresetId, GridMeshData>> = {
  rigid: RIGID_QUAD,
  headSphere: HEAD_SPHERE_GRID,
  hairWave: HAIR_WAVE_GRID,
  bodyBreath: BODY_BREATH_GRID,
  armBend: ARM_BEND_GRID,
  glasses: GLASSES_GRID,
};

/**
 * Projects a head-local pixel coordinate `(x, y)` onto a smooth 3D facial dome of radius `R ≈ 190px`
 * centered at `headCenter`, rotating in 3D yaw (`headX`) and pitch (`headY`) with perspective
 * foreshortening.
 *
 * CRITICAL INVARIANT: Because `head-sclera`, `irises`, `eye-rim`, and every eye/mouth patch
 * evaluate this exact pure function with the same `(headCenter, headX, headY, strength)`,
 * coincident coordinates remain mathematically 0px locked across the entire curved 3D face.
 */
export function evaluateSphericalHeadWarp(
  x: number,
  y: number,
  headCenter: Point2D,
  headX: number,
  headY: number,
  strength = 1,
  radius = HEAD_SPHERE_RADIUS,
): Point2D {
  if (strength === 0 || (headX === 0 && headY === 0)) {
    return { x, y };
  }

  const safeRadius = Math.max(1, radius);
  const nx = (x - headCenter.x) / safeRadius;
  const ny = (y - headCenter.y) / safeRadius;
  const r2 = nx * nx + ny * ny;

  // Smooth C-infinity dome height (equals 1 at nose center, cushions cleanly without NaN at edges)
  const nz = 1 / Math.sqrt(1 + HEAD_SPHERE_Z_FALLOFF * r2);
  const z0 = nz - HEAD_SPHERE_Z_PIVOT;

  const yaw = headX * HEAD_SPHERE_MAX_YAW_RAD * strength;
  const pitch = headY * HEAD_SPHERE_MAX_PITCH_RAD * strength;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  // 1) 3D yaw rotation around vertical Y axis (+headX turns front face toward +x)
  const x1 = nx * cosY + z0 * sinY;
  const z1 = -nx * sinY + z0 * cosY;

  // 2) 3D pitch rotation around horizontal X axis (+headY tilts front face toward +y)
  const y2 = ny * cosP + z1 * sinP;
  const z2 = -ny * sinP + z1 * cosP;

  // 3) Soft perspective foreshortening normalized so neutral (yaw=0, pitch=0) has exact 1.0 scale
  const denom = Math.max(0.5, HEAD_SPHERE_CAM_DIST - z2);
  const persp = (HEAD_SPHERE_CAM_DIST - z0) / denom;

  return {
    x: headCenter.x + x1 * persp * safeRadius,
    y: headCenter.y + y2 * persp * safeRadius,
  };
}

/**
 * Evaluates continuous S-curve horizontal wave & quadratic root-anchored hair sway.
 *
 * CRITICAL INVARIANT: `v = 0` (crown / root edge) ALWAYS produces exact `(0, 0)` displacement
 * so hair roots never detach from the skull.
 */
export function evaluateHairWaveWarp(
  u: number,
  v: number,
  tipLagX: number,
  waveAmp: number,
  wavePhase: number,
  midBendRad: number,
  crownLockV = 0,
  strandFreq = 0,
): Offset2D {
  const vc = clamp(v, 0, 1);
  if (vc <= 0) {
    return { dx: 0, dy: 0 };
  }

  // Smooth crown lock: hair roots & scalp cap stay fused to the skull up to `crownLockV`,
  // then smoothly release into flexible hanging tips (eliminates stiff wig-cap sliding).
  const lock = clamp(crownLockV, 0, 0.85);
  const flex = lock > 0.001 ? clamp((vc - lock) / (1 - lock), 0, 1) : vc;
  if (flex <= 0) {
    return { dx: 0, dy: 0 };
  }

  const v2 = flex * flex;
  const vPow14 = Math.pow(flex, 1.4);
  const strandPhase = strandFreq > 0.001 ? u * strandFreq : 0;
  const waveX = Math.sin(wavePhase + flex * DEFORM_PI + strandPhase) * waveAmp * vPow14;
  // Subtle multi-strand flutter harmonic so neighboring bangs/strands breathe independently
  const microStrandX =
    strandFreq > 0.001
      ? Math.sin(wavePhase * 1.45 + u * strandFreq * 1.7 + flex * 2.1) * waveAmp * 0.28 * v2
      : 0;
  const sinBend = Math.sin(midBendRad);
  const bendX = -sinBend * 95 * v2;
  const dx = tipLagX * v2 + waveX + microStrandX + bendX;

  // Subtle arc-length conservation lift + lateral edge tilt when strands bend
  const archLiftY = -Math.min(10, dx * dx * 0.008) * flex;
  const edgeTiltY = (u - 0.5) * sinBend * 28 * v2;
  const dy = archLiftY + edgeTiltY;

  return {
    dx: cleanZero(dx),
    dy: cleanZero(dy),
  };
}

/**
 * Evaluates smooth Gaussian ribcage chest expansion & subtle inhale lift around the upper torso.
 *
 * CRITICAL INVARIANT: Strictly clamps displacement to exact `(0, 0)` whenever `y >= deskEdgeY - 8`
 * so resting elbows and forearms remain 100% grounded on the wooden tabletop.
 */
export function evaluateRibcageBreathWarp(
  x: number,
  y: number,
  torsoPivot: Point2D,
  breathDelta: number,
  chestCenterY: number,
  deskEdgeY: number,
): RibcageWarpResult {
  const anchorY = deskEdgeY - RIBCAGE_DESK_MARGIN_PX;
  if (y >= anchorY || breathDelta === 0) {
    return { x, y, dx: 0, dy: 0 };
  }

  const deskMask = smoothstep(0, RIBCAGE_DESK_FEATHER_PX, anchorY - y);
  const rx = (x - torsoPivot.x) / RIBCAGE_SIGMA_X;
  const ry = (y - chestCenterY) / RIBCAGE_SIGMA_Y;
  const gauss = Math.exp(-0.5 * (rx * rx + ry * ry));
  const weight = gauss * deskMask * breathDelta;

  const dx = cleanZero(rx * weight * RIBCAGE_EXPAND_X_PX);
  const dy = cleanZero(-weight * RIBCAGE_LIFT_Y_PX);

  return {
    x: x + dx,
    y: y + dy,
    dx,
    dy,
  };
}

/**
 * Evaluates smooth forearm curvature pinned at the elbow end (`v = 1`).
 *
 * CRITICAL INVARIANT: `v = 1` (elbow anchor) ALWAYS yields exact `(0, 0)` displacement so the
 * sleeve/elbow joint never tears during `adjust_glasses` or cursive focus writing.
 */
export function evaluateArmBendWarp(
  u: number,
  v: number,
  bendRad: number,
  archPx: number,
): Offset2D {
  const t = 1 - clamp(v, 0, 1);
  if (t <= 0) {
    return { dx: 0, dy: 0 };
  }

  const t2 = t * t;
  const arch = Math.sin(t * DEFORM_PI) * archPx;
  const sinB = Math.sin(bendRad);
  const cosB = Math.cos(bendRad);

  const dx = sinB * 48 * t2 + arch;
  const dy = (1 - cosB) * 32 * t2 + (u - 0.5) * sinB * 16 * t2 - arch * 0.22;

  return {
    dx: cleanZero(dx),
    dy: cleanZero(dy),
  };
}
