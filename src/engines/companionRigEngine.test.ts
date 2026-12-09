import { describe, expect, it } from 'vitest';
import {
  CompanionRigEngine,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './companionRigEngine';
import { DEFAULT_LAYER_VISIBILITY, DEFAULT_RIG_PARAMS } from './companionRigTypes';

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

function applyPoint(m: Matrix2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

interface DrawRecord {
  url: string;
  matrix: Matrix2D;
}

function createTrackingContext() {
  let current: Matrix2D = [1, 0, 0, 1, 0, 0];
  const stack: Matrix2D[] = [];
  const draws: DrawRecord[] = [];

  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    clearRect: () => {},
    fillRect: () => {},
    beginPath: () => {},
    ellipse: () => {},
    arc: () => {},
    clip: () => {},
    fill: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
    save: () => {
      stack.push([...current] as Matrix2D);
    },
    restore: () => {
      current = stack.pop() ?? [1, 0, 0, 1, 0, 0];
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
    drawImage: (img: { __url?: string }) => {
      draws.push({ url: img.__url ?? '', matrix: [...current] as Matrix2D });
    },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    draws,
    resetDraws: () => {
      draws.length = 0;
    },
  };
}

function createMockAssets(): LoadedRigAssets {
  const urls = [
    XIAOYU_RIG_MANIFEST.staticLayers.roomDesk,
    XIAOYU_RIG_MANIFEST.staticLayers.lampOn,
    XIAOYU_RIG_MANIFEST.staticLayers.lampOff,
    XIAOYU_RIG_MANIFEST.staticLayers.mugDesk,
    XIAOYU_RIG_MANIFEST.bodies.idle,
    XIAOYU_RIG_MANIFEST.bodies.focus,
    XIAOYU_RIG_MANIFEST.bodies.break,
    XIAOYU_RIG_MANIFEST.bodies.doze,
    XIAOYU_RIG_MANIFEST.head.base,
    XIAOYU_RIG_MANIFEST.head.sclera,
    XIAOYU_RIG_MANIFEST.head.irises,
    XIAOYU_RIG_MANIFEST.head.eyeRim,
    XIAOYU_RIG_MANIFEST.hairstyles.bun.back,
    XIAOYU_RIG_MANIFEST.hairstyles.bun.bangs,
    XIAOYU_RIG_MANIFEST.hairstyles.bun.sideLeft,
    XIAOYU_RIG_MANIFEST.hairstyles.bun.sideRight,
  ];
  const images = new Map<string, HTMLImageElement>();
  for (const url of urls) {
    images.set(url, { __url: url } as unknown as HTMLImageElement);
  }
  return { images, ready: true };
}

function baseState(overrides: Partial<CompanionRuntimeState> = {}): CompanionRuntimeState {
  return {
    pose: 'focus',
    expression: 'calm',
    hairstyle: 'bun',
    glassesOn: false,
    lampLit: true,
    musicPlaying: true,
    speaking: false,
    speechLevel: null,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    reactionBoost: 0,
    debug: null,
    ...overrides,
  };
}

describe('CompanionRigEngine natural calm motion', () => {
  it('keeps head and body completely steady in focus pose even with music playing and moving cursor', () => {
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx, draws, resetDraws } = createTrackingContext();

    // Warm up into settled focus posture (~3 seconds)
    for (let i = 0; i < 120; i++) {
      engine.stepAndRender(ctx, assets, baseState(), 0.025);
    }

    const headXs: number[] = [];
    const headYs: number[] = [];
    const headZs: number[] = [];
    const deskAnchorXs: number[] = [];
    const deskAnchorYs: number[] = [];
    const neckYs: number[] = [];
    const headScaleYs: number[] = [];

    // Simulate 6 seconds (>1 full breath cycle) while music plays and user moves pointer across screen
    for (let i = 0; i < 240; i++) {
      resetDraws();
      const t = i * 0.025;
      engine.stepAndRender(
        ctx,
        assets,
        baseState({
          musicPlaying: true,
          pointerActive: true,
          pointerX: Math.sin(t * 2.1),
          pointerY: Math.cos(t * 1.7),
        }),
        0.025,
      );

      const snap = engine.getSnapshotParams();
      expect(snap.bodyX).toBe(0);
      expect(snap.bodyZ).toBe(0);
      expect(snap.writingMotion).toBe(0);
      headXs.push(snap.headX);
      headYs.push(snap.headY);
      headZs.push(snap.headZ);

      const bodyDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.bodies.focus);
      const headDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.sclera);
      expect(bodyDraw).toBeDefined();
      expect(headDraw).toBeDefined();

      // Desk contact point (elbows/forearms) must remain pinned at 0px lift and 0px horizontal jitter
      const deskPt = applyPoint(
        bodyDraw!.matrix,
        XIAOYU_RIG_MANIFEST.pivots.torso.x,
        XIAOYU_RIG_MANIFEST.pivots.torso.y,
      );
      deskAnchorXs.push(deskPt.x);
      deskAnchorYs.push(deskPt.y);

      const neckPt = applyPoint(
        bodyDraw!.matrix,
        XIAOYU_RIG_MANIFEST.pivots.neck.x,
        XIAOYU_RIG_MANIFEST.pivots.neck.y,
      );
      neckYs.push(neckPt.y);

      // Head vertical scale should remain rigid (unaffected by chest breathing stretch)
      const headVertLen = Math.hypot(headDraw!.matrix[2], headDraw!.matrix[3]);
      headScaleYs.push(headVertLen);
    }

    const span = (vals: number[]) => Math.max(...vals) - Math.min(...vals);

    // Zero rhythmic head oscillation during focused writing
    expect(span(headXs)).toBeLessThan(0.001);
    expect(span(headYs)).toBeLessThan(0.001);
    expect(span(headZs)).toBeLessThan(0.001);

    // Zero desk lift or whole-torso writing jitter
    expect(span(deskAnchorXs)).toBeLessThan(0.001);
    expect(span(deskAnchorYs)).toBeLessThan(0.001);

    // Gentle, natural chest breathing at neck (~1.33px peak-to-peak, well under 2.2px)
    const neckBreathSpan = span(neckYs);
    expect(neckBreathSpan).toBeGreaterThan(0.8);
    expect(neckBreathSpan).toBeLessThan(2.2);

    // Skull proportions stay constant across the breath cycle (no face squash/stretch)
    expect(span(headScaleYs)).toBeLessThan(0.001);
  });

  it('never rocks or slides torso horizontally in idle/break when music plays', () => {
    for (const pose of ['idle', 'break'] as const) {
      const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
      const assets = createMockAssets();
      const { ctx } = createTrackingContext();

      const headYsWithMusic: number[] = [];
      const engineQuiet = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
      const headYsQuiet: number[] = [];

      for (let i = 0; i < 160; i++) {
        engine.stepAndRender(ctx, assets, baseState({ pose, musicPlaying: true }), 0.025);
        engineQuiet.stepAndRender(ctx, assets, baseState({ pose, musicPlaying: false }), 0.025);
        const sMusic = engine.getSnapshotParams();
        const sQuiet = engineQuiet.getSnapshotParams();

        expect(sMusic.bodyX).toBe(0);
        expect(sMusic.bodyZ).toBe(0);
        headYsWithMusic.push(sMusic.headY);
        headYsQuiet.push(sQuiet.headY);
      }

      // Music must not add vertical bobblehead nodding to headY
      for (let i = 0; i < headYsWithMusic.length; i++) {
        expect(Math.abs(headYsWithMusic[i]! - headYsQuiet[i]!)).toBeLessThan(1e-6);
      }
    }
  });

  it('preserves manual debug overrides in RigDebugPanel mode', () => {
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx } = createTrackingContext();

    for (let i = 0; i < 60; i++) {
      engine.stepAndRender(
        ctx,
        assets,
        baseState({
          pose: 'focus',
          debug: {
            enabled: true,
            autoBlink: false,
            autoBreath: false,
            mouseTracking: false,
            autoTalk: false,
            params: { ...DEFAULT_RIG_PARAMS, bodyX: 0.5, bodyZ: -0.4, headX: 0.3 },
            visibility: { ...DEFAULT_LAYER_VISIBILITY },
          },
        }),
        0.025,
      );
    }

    const snap = engine.getSnapshotParams();
    expect(snap.bodyX).toBeCloseTo(0.5, 2);
    expect(snap.bodyZ).toBeCloseTo(-0.4, 2);
    expect(snap.headX).toBeCloseTo(0.3, 2);
  });
});
