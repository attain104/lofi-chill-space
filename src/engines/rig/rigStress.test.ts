import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectManifestUrls,
  CompanionRigEngine,
  ERI_COOL_BEHAVIOR_PROFILE,
  ERI_RIG_MANIFEST,
  ERI_RIG_MOTION_ENVELOPE,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from '../companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type RigExpressionId,
  type RigHitRect,
  type RigManifest,
  type RigMotionType,
  type RigParams,
  type RigPoseId,
} from '../companionRigTypes';
import { RigBehaviorController } from './behaviorController';
import { HairPhysicsSimulator, type HairPhysicsOutput } from './hairPhysics';
import { Spring1D } from './mathAndSpring';
import { renderRigHierarchy } from './rigRenderer';

type Matrix2D = [number, number, number, number, number, number];

function multiplyMatrix(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

function invertMatrix(m: Matrix2D): Matrix2D {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    return [Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN];
  }
  const invDet = 1 / det;
  return [
    d * invDet,
    -b * invDet,
    -c * invDet,
    a * invDet,
    (c * f - d * e) * invDet,
    (b * e - a * f) * invDet,
  ];
}

function applyPoint(m: Matrix2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function maxMatrixDiff(m1: Matrix2D, m2: Matrix2D): number {
  let maxDiff = 0;
  for (let i = 0; i < 6; i += 1) {
    const diff = Math.abs(m1[i]! - m2[i]!);
    if (diff > maxDiff) maxDiff = diff;
  }
  return maxDiff;
}

function isFiniteMatrix(m: Matrix2D): boolean {
  return (
    Number.isFinite(m[0]) &&
    Number.isFinite(m[1]) &&
    Number.isFinite(m[2]) &&
    Number.isFinite(m[3]) &&
    Number.isFinite(m[4]) &&
    Number.isFinite(m[5])
  );
}

function areParamsFinite(params: RigParams): boolean {
  return (
    Number.isFinite(params.headX) &&
    Number.isFinite(params.headY) &&
    Number.isFinite(params.headZ) &&
    Number.isFinite(params.eyeOpenL) &&
    Number.isFinite(params.eyeOpenR) &&
    Number.isFinite(params.gazeX) &&
    Number.isFinite(params.gazeY) &&
    Number.isFinite(params.mouthOpen) &&
    Number.isFinite(params.blush) &&
    Number.isFinite(params.bodyX) &&
    Number.isFinite(params.bodyZ) &&
    Number.isFinite(params.breath) &&
    Number.isFinite(params.hairPhysics) &&
    Number.isFinite(params.breeze) &&
    Number.isFinite(params.writingMotion)
  );
}

function rectsOverlap(a: RigHitRect, b: RigHitRect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

/** Deterministic Mulberry32 PRNG for reproducible soak stress runs */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ClipRectRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  matrix: Matrix2D;
}

interface DrawRecord {
  url: string;
  alpha: number;
  matrix: Matrix2D;
  clipRects: ClipRectRecord[];
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

interface MockImageLike {
  __url: string;
  naturalWidth: number;
  naturalHeight: number;
}

function createTrackingContext() {
  let current: Matrix2D = [1, 0, 0, 1, 0, 0];
  let activeClips: ClipRectRecord[] = [];
  let pendingRect: ClipRectRecord | null = null;
  const stack: Array<{ matrix: Matrix2D; clips: ClipRectRecord[] }> = [];
  const draws: DrawRecord[] = [];
  let gradientCount = 0;

  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    clearRect: () => {},
    fillRect: () => {},
    beginPath: () => {
      pendingRect = null;
    },
    rect: (x: number, y: number, w: number, h: number) => {
      pendingRect = { x, y, w, h, matrix: [...current] as Matrix2D };
    },
    ellipse: () => {},
    arc: () => {},
    clip: () => {
      if (pendingRect) {
        activeClips = [...activeClips, pendingRect];
        pendingRect = null;
      }
    },
    fill: () => {},
    createRadialGradient: (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => {
      gradientCount += 1;
      if (
        !Number.isFinite(x0) ||
        !Number.isFinite(y0) ||
        !Number.isFinite(r0) ||
        !Number.isFinite(x1) ||
        !Number.isFinite(y1) ||
        !Number.isFinite(r1)
      ) {
        throw new Error(`Non-finite radial gradient args: ${x0},${y0},${r0},${x1},${y1},${r1}`);
      }
      return { addColorStop: () => {} };
    },
    save: () => {
      stack.push({ matrix: [...current] as Matrix2D, clips: [...activeClips] });
    },
    restore: () => {
      const prev = stack.pop();
      current = prev?.matrix ?? [1, 0, 0, 1, 0, 0];
      activeClips = prev?.clips ?? [];
    },
    translate: (x: number, y: number) => {
      current = multiplyMatrix(current, [1, 0, 0, 1, x, y]);
    },
    rotate: (rad: number) => {
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      current = multiplyMatrix(current, [cos, sin, -sin, cos, 0, 0]);
    },
    scale: (sx: number, sy: number) => {
      current = multiplyMatrix(current, [sx, 0, 0, sy, 0, 0]);
    },
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      current = multiplyMatrix(current, [a, b, c, d, e, f]);
    },
    drawImage: (
      img: MockImageLike,
      dx = 0,
      dy = 0,
      dw = 1344,
      dh = 756,
    ) => {
      draws.push({
        url: img.__url ?? '',
        alpha: ctx.globalAlpha,
        matrix: [...current] as Matrix2D,
        clipRects: [...activeClips],
        dx,
        dy,
        dw,
        dh,
      });
    },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    draws,
    getGradientCount: () => gradientCount,
    resetFrame: () => {
      draws.length = 0;
      gradientCount = 0;
      current = [1, 0, 0, 1, 0, 0];
      activeClips = [];
      pendingRect = null;
      stack.length = 0;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

function createFullManifestAssets(manifest: RigManifest): LoadedRigAssets {
  const images = new Map<string, HTMLImageElement>();
  for (const url of collectManifestUrls(manifest)) {
    const isProp = url.includes('/art/props/');
    const mockImg: MockImageLike = {
      __url: url,
      naturalWidth: isProp ? 360 : manifest.width,
      naturalHeight: isProp ? 300 : manifest.height,
    };
    images.set(url, mockImg as unknown as HTMLImageElement);
  }
  return { images, ready: true };
}

function makeRuntimeState(overrides: Partial<CompanionRuntimeState> = {}): CompanionRuntimeState {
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
    deskPropStates: {},
    unlockedDeskPropIds: undefined,
    hoveredPropId: null,
    debug: null,
    ...overrides,
  };
}

const ALL_POSES: readonly RigPoseId[] = ['idle', 'focus', 'break', 'doze'];
const ALL_EXPRESSIONS: readonly RigExpressionId[] = [
  'calm',
  'happy',
  'sleepy',
  'surprised',
  'blush',
  'cool',
  'think',
  'smirk',
];
const ALL_MOTIONS: readonly RigMotionType[] = [
  'nod',
  'tilt',
  'hop',
  'breeze',
  'subtle_nod',
  'glance_away',
  'adjust_glasses',
];
const EXTREME_AXIS: readonly number[] = [-1, 0, 1];
const BODY_Z_SWEEP: readonly number[] = [-0.3, 0, 0.3];

describe('2.5D Rig Exhaustive Stress Suite (Xiaoyu + Eri)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('passes exhaustive 10,368-combo matrix sweep per character (20,736 total) with zero NaN, 0px facial lock & desk back-hair clip', () => {
    const manifests: readonly RigManifest[] = [XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST];
    const zeroHairPhysics: HairPhysicsOutput = {
      bangsSwayX: 0,
      bangsSwayRot: 0,
      sideLRot: 0,
      sideRRot: 0,
      backHairX: 0,
      backHairRot: 0,
    };

    let totalCombinations = 0;

    for (const manifest of manifests) {
      const assets = createFullManifestAssets(manifest);
      const { ctx, draws, resetFrame } = createTrackingContext();

      // Build exact set of 0px-locked facial feature URLs for this manifest
      const lockedFeatureUrls = new Set<string>(
        [
          manifest.head.eyeRim,
          manifest.head.eyeHalf,
          manifest.head.eyeClosed,
          manifest.head.eyeHappy,
          manifest.head.eyeCool,
          manifest.head.eyeThink,
          manifest.head.mouthMid,
          manifest.head.mouthHappy,
          manifest.head.mouthTalk,
          manifest.head.mouthSurprised,
          manifest.head.mouthSmirk,
          manifest.head.mouthFlat,
        ].filter((u): u is string => Boolean(u)),
      );

      const hairstyles = Object.keys(manifest.hairstyles) as Array<keyof typeof manifest.hairstyles>;
      const allPropIds = new Set((manifest.deskProps ?? []).map((p) => p.id));

      for (const pose of ALL_POSES) {
        for (const expression of ALL_EXPRESSIONS) {
          for (const headX of EXTREME_AXIS) {
            for (const headY of EXTREME_AXIS) {
              for (const headZ of EXTREME_AXIS) {
                for (const bodyZ of BODY_Z_SWEEP) {
                  for (const glassesOn of [false, true] as const) {
                    for (const mouthOpen of [0, 1] as const) {
                      totalCombinations += 1;
                      resetFrame();

                      const hairKey = hairstyles[totalCombinations % hairstyles.length] ?? 'bun';
                      const hairSpec = manifest.hairstyles[hairKey] ?? manifest.hairstyles.bun;
                      const eyeOpen = pose === 'doze' ? 0 : expression === 'sleepy' ? 0.46 : 1;

                      const cur: RigParams = {
                        ...DEFAULT_RIG_PARAMS,
                        headX,
                        headY,
                        headZ,
                        bodyZ,
                        gazeX: headX,
                        gazeY: headY,
                        eyeOpenL: eyeOpen,
                        eyeOpenR: eyeOpen,
                        mouthOpen,
                        blush: expression === 'blush' ? 0.25 : 0,
                        breath: mouthOpen === 1 ? 0.9 : 0.1,
                      };

                      expect(areParamsFinite(cur)).toBe(true);

                      const state = makeRuntimeState({
                        pose,
                        expression,
                        hairstyle: hairKey,
                        glassesOn,
                        lampLit: true,
                        unlockedDeskPropIds: allPropIds,
                      });

                      renderRigHierarchy({
                        ctx,
                        manifest,
                        assets,
                        state,
                        cur,
                        hairSpec,
                        hairPhysics: zeroHairPhysics,
                        talkVowel: mouthOpen === 1 ? 'a' : 'closed',
                        hopOffsetY: 0,
                        adjustGlassesWeight: expression === 'think' && glassesOn ? 0.75 : 0,
                        time: 1.25,
                        lampFade: 1,
                        manualMode: true,
                        vis: DEFAULT_LAYER_VISIBILITY,
                      });

                      // 1) Zero NaN/Infinity in every draw call's matrix, alpha, and rect
                      let scleraDraw: DrawRecord | undefined;
                      let backHairDraw: DrawRecord | undefined;
                      let glassesDraw: DrawRecord | undefined;

                      for (let i = 0; i < draws.length; i += 1) {
                        const d = draws[i]!;
                        if (
                          !isFiniteMatrix(d.matrix) ||
                          !Number.isFinite(d.alpha) ||
                          !Number.isFinite(d.dx) ||
                          !Number.isFinite(d.dy) ||
                          !Number.isFinite(d.dw) ||
                          !Number.isFinite(d.dh)
                        ) {
                          throw new Error(
                            `Non-finite draw for ${manifest.id} ${pose}/${expression} (${headX},${headY},${headZ}) url=${d.url}`,
                          );
                        }
                        if (d.url === manifest.head.sclera) scleraDraw = d;
                        if (d.url === hairSpec.back) backHairDraw = d;
                        if (d.url === manifest.accessories.glasses) glassesDraw = d;
                      }

                      expect(scleraDraw).toBeDefined();
                      expect(backHairDraw).toBeDefined();

                      // 2) Exact 0px facial feature registration relative to head-sclera
                      const scleraMat = scleraDraw!.matrix;
                      for (let i = 0; i < draws.length; i += 1) {
                        const d = draws[i]!;
                        if (lockedFeatureUrls.has(d.url)) {
                          const drift = maxMatrixDiff(d.matrix, scleraMat);
                          if (drift !== 0) {
                            throw new Error(
                              `Facial feature drift (${drift}) on ${manifest.id} ${d.url} in ${pose}/${expression}`,
                            );
                          }
                        }
                      }

                      // Glasses render iff glassesOn and stay 0px-locked to head-sclera (zero nose-bridge slide)
                      if (glassesOn) {
                        expect(glassesDraw).toBeDefined();
                        expect(maxMatrixDiff(glassesDraw!.matrix, scleraMat)).toBeLessThan(1e-9);
                      } else {
                        expect(glassesDraw).toBeUndefined();
                      }

                      // 3) Back hair strictly clipped at manifest.deskBackEdgeY in identity canvas space
                      const clips = backHairDraw!.clipRects;
                      expect(clips).toHaveLength(1);
                      const clip = clips[0]!;
                      expect(clip.x).toBe(0);
                      expect(clip.y).toBe(0);
                      expect(clip.w).toBe(manifest.width);
                      expect(clip.h).toBe(manifest.deskBackEdgeY);
                      expect(maxMatrixDiff(clip.matrix, [1, 0, 0, 1, 0, 0])).toBe(0);
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    // 2 manifests × (4 × 8 × 3 × 3 × 3 × 3 × 2 × 2 = 10,368) = 20,736 combinations
    expect(totalCombinations).toBe(20736);
  });

  it('survives 10,000-frame continuous soak (~2.8h @60fps) per pack with lag spikes, rapid switches & bounded springs', () => {
    const rng = createSeededRandom(20261215);
    vi.spyOn(Math, 'random').mockImplementation(rng);

    for (const manifest of [XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST]) {
      const engine = new CompanionRigEngine(manifest);
      const assets = createFullManifestAssets(manifest);
      const { ctx, draws, getGradientCount, resetFrame } = createTrackingContext();
      const hairSim = new HairPhysicsSimulator();
      const rawSpring = new Spring1D();

      const hairstyles = Object.keys(manifest.hairstyles) as Array<keyof typeof manifest.hairstyles>;
      const allPropIds = new Set((manifest.deskProps ?? []).map((p) => p.id));

      let currentPose: RigPoseId = 'idle';
      let currentExpression: RigExpressionId = 'calm';
      let currentHair: 'bun' | 'long' = 'bun';
      let glassesOn = false;
      let lampLit = true;
      let musicPlaying = false;
      let speaking = false;
      let simTime = 0;

      let maxAbsBangsX = 0;
      let maxAbsBackHairX = 0;
      let maxAbsSideRot = 0;
      let maxAbsSpringVel = 0;
      let maxGradientsPerFrame = 0;

      for (let frame = 0; frame < 10_000; frame += 1) {
        // Variable frame delta including regular 60fps, 30fps, micro steps, and severe lag spikes (0.25s - 1.0s)
        let rawDt: number;
        const r = frame % 125;
        if (r === 17) {
          rawDt = 0.25;
        } else if (r === 73) {
          rawDt = 0.5;
        } else if (r === 111) {
          rawDt = 0.0002;
        } else if (r % 9 === 0) {
          rawDt = 0.0333;
        } else {
          rawDt = 1 / 60;
        }

        const clampedDt = Math.max(0.001, Math.min(0.05, rawDt));
        simTime += clampedDt;

        // Rapid pose / expression / toggle transitions
        if (frame % 47 === 0) {
          currentPose = ALL_POSES[Math.floor(rng() * ALL_POSES.length)]!;
        }
        if (frame % 31 === 0) {
          currentExpression = ALL_EXPRESSIONS[Math.floor(rng() * ALL_EXPRESSIONS.length)]!;
        }
        if (frame % 89 === 0 && hairstyles.length > 1) {
          currentHair = currentHair === 'bun' ? 'long' : 'bun';
        }
        if (frame % 67 === 0) glassesOn = !glassesOn;
        if (frame % 113 === 0) lampLit = !lampLit;
        if (frame % 97 === 0) musicPlaying = !musicPlaying;
        if (frame % 43 === 0) speaking = !speaking;

        // Periodic one-shot motions spanning all 7 motion types
        if (frame % 53 === 0) {
          const motion = ALL_MOTIONS[(frame / 53) % ALL_MOTIONS.length]!;
          engine.triggerMotion(motion);
        }

        // Random pointer sweeps (including occasional out-of-range spikes to verify clamping)
        const pointerActive = frame % 19 !== 0;
        const pointerX = Math.sin(frame * 0.13) * 1.15 + (rng() - 0.5) * 0.4;
        const pointerY = Math.cos(frame * 0.09) * 1.15 + (rng() - 0.5) * 0.4;
        const speechLevel = speaking
          ? Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin(frame * 0.27) + (rng() - 0.5) * 0.35))
          : null;

        resetFrame();
        engine.stepAndRender(
          ctx,
          assets,
          makeRuntimeState({
            pose: currentPose,
            expression: currentExpression,
            hairstyle: currentHair,
            glassesOn,
            lampLit,
            musicPlaying,
            speaking,
            speechLevel,
            pointerX,
            pointerY,
            pointerActive,
            reactionBoost: frame % 71 === 0 ? 1 : 0,
            reducedMotion: frame % 250 > 220,
            unlockedDeskPropIds: allPropIds,
          }),
          rawDt,
        );

        const snap = engine.getSnapshotParams();
        if (!areParamsFinite(snap)) {
          throw new Error(`Non-finite snapshot params on ${manifest.id} frame ${frame}`);
        }
        expect(Math.abs(snap.headX)).toBeLessThanOrEqual(1.0001);
        expect(Math.abs(snap.headY)).toBeLessThanOrEqual(1.0001);
        expect(Math.abs(snap.headZ)).toBeLessThanOrEqual(1.0001);
        expect(Math.abs(snap.gazeX)).toBeLessThanOrEqual(1.0001);
        expect(Math.abs(snap.gazeY)).toBeLessThanOrEqual(1.0001);
        expect(snap.eyeOpenL).toBeGreaterThanOrEqual(-0.0001);
        expect(snap.eyeOpenL).toBeLessThanOrEqual(1.0001);
        expect(snap.eyeOpenR).toBeGreaterThanOrEqual(-0.0001);
        expect(snap.eyeOpenR).toBeLessThanOrEqual(1.0001);
        expect(snap.mouthOpen).toBeGreaterThanOrEqual(-0.0001);
        expect(snap.mouthOpen).toBeLessThanOrEqual(1.0001);
        expect(snap.blush).toBeGreaterThanOrEqual(-0.0001);
        expect(snap.blush).toBeLessThanOrEqual(1.0001);
        expect(snap.breath).toBeGreaterThanOrEqual(-0.0001);
        expect(snap.breath).toBeLessThanOrEqual(1.0001);

        for (let i = 0; i < draws.length; i += 1) {
          const d = draws[i]!;
          if (!isFiniteMatrix(d.matrix) || !Number.isFinite(d.alpha)) {
            throw new Error(`Non-finite draw matrix on ${manifest.id} frame ${frame} url=${d.url}`);
          }
        }

        // Parallel hair physics + Spring1D velocity/displacement boundedness check
        const hairSpec = manifest.hairstyles[currentHair] ?? manifest.hairstyles.bun;
        const hp = hairSim.step(
          clampedDt,
          simTime,
          snap,
          hairSpec,
          frame % 53 === 0 ? 1.35 : 0,
          false,
          false,
        );
        expect(Number.isFinite(hp.bangsSwayX)).toBe(true);
        expect(Number.isFinite(hp.bangsSwayRot)).toBe(true);
        expect(Number.isFinite(hp.sideLRot)).toBe(true);
        expect(Number.isFinite(hp.sideRRot)).toBe(true);
        expect(Number.isFinite(hp.backHairX)).toBe(true);
        expect(Number.isFinite(hp.backHairRot)).toBe(true);

        maxAbsBangsX = Math.max(maxAbsBangsX, Math.abs(hp.bangsSwayX));
        maxAbsBackHairX = Math.max(maxAbsBackHairX, Math.abs(hp.backHairX));
        maxAbsSideRot = Math.max(maxAbsSideRot, Math.abs(hp.sideLRot), Math.abs(hp.sideRRot));

        const springTarget = (snap.headX * 4 + Math.sin(simTime * 3.1) * 2) * hairSpec.swayScale;
        const springVal = rawSpring.step(
          springTarget,
          hairSpec.springStiffness,
          hairSpec.springDamping,
          clampedDt,
        );
        expect(Number.isFinite(springVal)).toBe(true);
        expect(Number.isFinite(rawSpring.velocity)).toBe(true);
        expect(Math.abs(springVal)).toBeLessThan(30);
        maxAbsSpringVel = Math.max(maxAbsSpringVel, Math.abs(rawSpring.velocity));

        // Verify atmosphere steamPuffs never grow unboundedly across 10,000 frames
        maxGradientsPerFrame = Math.max(maxGradientsPerFrame, getGradientCount());
      }

      expect(maxAbsBangsX).toBeLessThanOrEqual(5.5 + 1e-9);
      expect(maxAbsBackHairX).toBeLessThanOrEqual(6.5 + 1e-9);
      expect(maxAbsSideRot).toBeLessThanOrEqual(0.14 + 1e-9);
      expect(maxAbsSpringVel).toBeLessThan(200);
      // Bounded gradients per frame proves steamPuffs & prop ambient effects do not leak particles
      expect(maxGradientsPerFrame).toBeLessThan(40);
    }
  });

  it('enforces Eri cool/rational persona invariants across 2,000 frames (zero blush, zero hop, strict motion envelope)', () => {
    const rng = createSeededRandom(909090);
    vi.spyOn(Math, 'random').mockImplementation(rng);

    const engine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    const behaviorProbe = new RigBehaviorController(ERI_COOL_BEHAVIOR_PROFILE);
    const assets = createFullManifestAssets(ERI_RIG_MANIFEST);
    const { ctx, draws, resetFrame } = createTrackingContext();

    const eriPoses: readonly RigPoseId[] = ['idle', 'focus', 'break'];
    const eriExpressions: readonly RigExpressionId[] = ['calm', 'cool', 'think', 'smirk'];
    const neck = ERI_RIG_MANIFEST.pivots.neck;

    let maxObservedHeadShiftX = 0;
    let maxObservedHeadShiftDownY = 0;
    let maxObservedHeadShiftUpY = 0;
    let maxObservedHeadRotRad = 0;
    let hopTriggerCount = 0;

    for (let frame = 0; frame < 2_000; frame += 1) {
      const dt = 0.025;
      const t = (frame + 1) * dt;
      const pose = eriPoses[Math.floor(frame / 180) % eriPoses.length]!;
      const expression = eriExpressions[Math.floor(frame / 110) % eriExpressions.length]!;
      const speaking = frame % 160 < 55;
      const musicPlaying = frame % 240 < 150;
      const pointerActive = frame % 120 < 95;
      const pointerX = Math.sin(t * 1.9);
      const pointerY = Math.cos(t * 1.3) * -1; // heavily exercises upward gaze/pitch too

      // Periodically simulate clicks & motions including explicit 'hop' triggers
      if (frame % 45 === 0) {
        const motion: RigMotionType =
          frame % 90 === 0 ? 'hop' : ALL_MOTIONS[(frame / 45) % ALL_MOTIONS.length]!;
        if (motion === 'hop') hopTriggerCount += 1;
        engine.triggerMotion(motion);
        behaviorProbe.triggerMotion(motion);
      }

      const state = makeRuntimeState({
        pose,
        expression,
        glassesOn: frame % 300 < 200,
        lampLit: true,
        musicPlaying,
        speaking,
        speechLevel: speaking ? 0.4 + 0.4 * Math.sin(t * 11) : null,
        pointerX,
        pointerY,
        pointerActive,
        reactionBoost: 0,
      });

      // 1) Direct BehaviorController check: blush === 0 and hopOffsetY === 0 on every frame
      const stepOut = behaviorProbe.step(dt, t, state);
      expect(stepOut.params.blush).toBe(0);
      expect(stepOut.hopOffsetY).toBe(0);

      // 2) Full Engine render check: zero blush & exact head shift/rotation inside ERI_RIG_MOTION_ENVELOPE
      resetFrame();
      engine.stepAndRender(ctx, assets, state, dt);
      const snap = engine.getSnapshotParams();
      expect(snap.blush).toBe(0);

      const bodyDraw =
        pose === 'focus'
          ? draws.find((d) => d.url === ERI_RIG_MANIFEST.bodies.focusBase)
          : pose === 'idle'
            ? draws.find(
                (d) =>
                  d.url === ERI_RIG_MANIFEST.bodies.idle ||
                  d.url === ERI_RIG_MANIFEST.bodies.idleBase,
              )
            : draws.find((d) => d.url === ERI_RIG_MANIFEST.bodies[pose]);
      const headDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.head.sclera);
      expect(bodyDraw).toBeDefined();
      expect(headDraw).toBeDefined();

      // Hard invariant: full body-idle and raised arm-adjust-glasses must NEVER coexist in the same frame!
      const hasFullIdle = draws.some((d) => d.url === ERI_RIG_MANIFEST.bodies.idle);
      const hasRaisedArm = draws.some(
        (d) => d.url === ERI_RIG_MANIFEST.foregroundArms!.adjustGlasses,
      );
      expect(hasFullIdle && hasRaisedArm).toBe(false);

      // Local head transform relative to body bone: M_rel = inv(M_body) * M_head
      const relMat = multiplyMatrix(invertMatrix(bodyDraw!.matrix), headDraw!.matrix);
      const shiftedNeck = applyPoint(relMat, neck.x, neck.y);
      const localHeadShiftX = shiftedNeck.x - neck.x;
      const localHeadShiftY = shiftedNeck.y - neck.y;

      // Recover exact local head rotation (compensating tiny ~0.5% inverse chest breath scale)
      const breathDelta = snap.breath - 0.5;
      const breathAmp = pose === 'focus' ? 0.0085 : 0.0115;
      const bodyScaleY = 1 + breathDelta * breathAmp;
      const bodyScaleX = 1 - breathDelta * (breathAmp * 0.28);
      const localHeadRotRad = Math.atan2(relMat[1] * bodyScaleY, relMat[0] * bodyScaleX);

      maxObservedHeadShiftX = Math.max(maxObservedHeadShiftX, Math.abs(localHeadShiftX));
      if (localHeadShiftY >= 0) {
        maxObservedHeadShiftDownY = Math.max(maxObservedHeadShiftDownY, localHeadShiftY);
      } else {
        maxObservedHeadShiftUpY = Math.max(maxObservedHeadShiftUpY, -localHeadShiftY);
      }
      maxObservedHeadRotRad = Math.max(maxObservedHeadRotRad, Math.abs(localHeadRotRad));

      expect(Math.abs(localHeadShiftX)).toBeLessThanOrEqual(
        ERI_RIG_MOTION_ENVELOPE.maxHeadShiftX + 1e-4,
      );
      expect(localHeadShiftY).toBeLessThanOrEqual(ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY + 1e-4);
      expect(localHeadShiftY).toBeGreaterThanOrEqual(
        -(
          ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY *
          (ERI_RIG_MOTION_ENVELOPE.headPitchUpScale ?? 1)
        ) - 1e-4,
      );
      expect(Math.abs(localHeadRotRad)).toBeLessThanOrEqual(
        ERI_RIG_MOTION_ENVELOPE.maxHeadRotRad + 1e-4,
      );
    }

    expect(hopTriggerCount).toBeGreaterThanOrEqual(20);
    // Sanity: Eri actually moved smoothly within her restrained envelope (not frozen!)
    expect(maxObservedHeadShiftX).toBeGreaterThan(0.5);
    expect(maxObservedHeadRotRad).toBeGreaterThan(0.01);
    expect(maxObservedHeadShiftUpY).toBeLessThanOrEqual(
      ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY * (ERI_RIG_MOTION_ENVELOPE.headPitchUpScale ?? 1) +
        1e-4,
    );
    expect(maxObservedHeadShiftDownY).toBeLessThanOrEqual(
      ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY + 1e-4,
    );
  });

  it('verifies all 16 desk props exist on disk, never overlap hitRects, and render cleanly across all states & hover toggles', async () => {
    // Dynamically import node:fs / node:path / node:url without requiring @types/node in tsconfig.app.json
    const fsModuleName: string = 'node:fs';
    const pathModuleName: string = 'node:path';
    const urlModuleName: string = 'node:url';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as unknown as {
      existsSync: (filePath: string) => boolean;
      statSync: (filePath: string) => { size: number };
    };
    const pathMod = (await import(/* @vite-ignore */ pathModuleName)) as unknown as {
      dirname: (p: string) => string;
      resolve: (...segments: string[]) => string;
    };
    const urlMod = (await import(/* @vite-ignore */ urlModuleName)) as unknown as {
      fileURLToPath: (u: string) => string;
    };
    const repoPublicDir = pathMod.resolve(
      pathMod.dirname(urlMod.fileURLToPath(import.meta.url)),
      '..',
      '..',
      '..',
      'public',
    );
    const toDiskPath = (assetUrl: string) =>
      pathMod.resolve(repoPublicDir, assetUrl.replace(/^\/+/, ''));

    let totalPropsVerified = 0;

    for (const manifest of [XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST]) {
      const props = manifest.deskProps ?? [];
      expect(props).toHaveLength(8);
      totalPropsVerified += props.length;

      // 1) Verify every manifest asset URL (including all 16 desk props & alternate states) exists on disk
      for (const url of collectManifestUrls(manifest)) {
        const diskPath = toDiskPath(url);
        expect(fsMod.existsSync(diskPath), `Missing asset on disk: ${url} (${diskPath})`).toBe(true);
        expect(fsMod.statSync(diskPath).size, `Empty asset file: ${url}`).toBeGreaterThan(0);
      }

      // 2) Verify every prop hitRect & drawRect lies inside 1344x756 and never overlaps siblings or core regions
      const coreRegions = Object.entries(manifest.hitRegions ?? {});
      for (let i = 0; i < props.length; i += 1) {
        const prop = props[i]!;
        expect(prop.stateOrder.length).toBeGreaterThanOrEqual(1);
        expect(prop.stateOrder).toContain(prop.defaultState);

        for (const rect of [prop.hitRect, prop.drawRect].filter((r): r is RigHitRect => Boolean(r))) {
          expect(rect.minX).toBeGreaterThanOrEqual(0);
          expect(rect.minY).toBeGreaterThanOrEqual(0);
          expect(rect.maxX).toBeLessThanOrEqual(manifest.width);
          expect(rect.maxY).toBeLessThanOrEqual(manifest.height);
          expect(rect.maxX).toBeGreaterThan(rect.minX);
          expect(rect.maxY).toBeGreaterThan(rect.minY);
        }

        for (const [coreName, coreRect] of coreRegions) {
          expect(
            rectsOverlap(prop.hitRect, coreRect),
            `${manifest.id}:${prop.id} hitRect overlaps core:${coreName}`,
          ).toBe(false);
        }
        for (let j = i + 1; j < props.length; j += 1) {
          const sibling = props[j]!;
          expect(
            rectsOverlap(prop.hitRect, sibling.hitRect),
            `${manifest.id}:${prop.id} hitRect overlaps sibling ${sibling.id}`,
          ).toBe(false);
        }

        // Verify every state in stateOrder exists under public/art/props/...
        for (const stateKey of prop.stateOrder) {
          const assetUrl = prop.stateAssets[stateKey];
          expect(assetUrl, `Missing stateAssets entry for ${manifest.id}:${prop.id}[${stateKey}]`).toBeDefined();
          expect(assetUrl!.startsWith(`/art/props/${manifest.id}/`)).toBe(true);
          const diskPath = toDiskPath(assetUrl!);
          expect(fsMod.existsSync(diskPath), `Missing prop WebP on disk: ${assetUrl}`).toBe(true);
        }
      }

      // 3) Render every prop across every state in stateOrder, hovered & unhovered, verifying zero exceptions & exact z-order
      const assets = createFullManifestAssets(manifest);
      const engine = new CompanionRigEngine(manifest);
      const { ctx, draws, resetFrame } = createTrackingContext();
      const allPropIds = new Set(props.map((p) => p.id));

      for (const prop of props) {
        for (const stateKey of prop.stateOrder) {
          for (const hovered of [false, true] as const) {
            resetFrame();
            const deskPropStates: Record<string, string> = {
              [`${manifest.id}:${prop.id}`]: stateKey,
            };

            engine.stepAndRender(
              ctx,
              assets,
              makeRuntimeState({
                pose: 'idle',
                expression: manifest.id === 'eri' ? 'cool' : 'calm',
                musicPlaying: true,
                lampLit: true,
                unlockedDeskPropIds: allPropIds,
                deskPropStates,
                hoveredPropId: hovered ? prop.id : null,
              }),
              0.025,
            );

            const expectedUrl = prop.stateAssets[stateKey]!;
            const propDrawIdx = draws.findIndex((d) => d.url === expectedUrl);
            const bodyDrawIdx = draws.findIndex((d) => d.url === manifest.bodies.idle);

            expect(propDrawIdx, `Prop ${manifest.id}:${prop.id}[${stateKey}] was not drawn`).toBeGreaterThan(-1);
            expect(bodyDrawIdx).toBeGreaterThan(-1);

            if (prop.layer === 'behind-body') {
              expect(propDrawIdx).toBeLessThan(bodyDrawIdx);
            } else {
              expect(propDrawIdx).toBeGreaterThan(bodyDrawIdx);
            }

            const propDraw = draws[propDrawIdx]!;
            expect(isFiniteMatrix(propDraw.matrix)).toBe(true);
            expect(propDraw.dw).toBeGreaterThan(0);
            expect(propDraw.dh).toBeGreaterThan(0);
          }
        }
      }
    }

    expect(totalPropsVerified).toBe(16);
  });
});
