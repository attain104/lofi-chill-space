import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectManifestUrls,
  CompanionRigEngine,
  getRigManifest,
  listRigPacks,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './companionRigEngine';
import { DEFAULT_LAYER_VISIBILITY, DEFAULT_RIG_PARAMS } from './companionRigTypes';
import { DESK_BACK_EDGE_Y } from './rig/rigRenderer';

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
}

function createTrackingContext() {
  let current: Matrix2D = [1, 0, 0, 1, 0, 0];
  let activeClips: ClipRectRecord[] = [];
  let pendingRect: ClipRectRecord | null = null;
  const stack: Array<{ matrix: Matrix2D; clips: ClipRectRecord[] }> = [];
  const draws: DrawRecord[] = [];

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
    createRadialGradient: () => ({ addColorStop: () => {} }),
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
    drawImage: (img: { __url?: string }) => {
      draws.push({
        url: img.__url ?? '',
        alpha: ctx.globalAlpha,
        matrix: [...current] as Matrix2D,
        clipRects: [...activeClips],
      });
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
    XIAOYU_RIG_MANIFEST.hairstyles.long.back,
    XIAOYU_RIG_MANIFEST.hairstyles.long.bangs,
    XIAOYU_RIG_MANIFEST.hairstyles.long.sideLeft,
    XIAOYU_RIG_MANIFEST.hairstyles.long.sideRight,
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
    reducedMotion: false,
    debug: null,
    ...overrides,
  };
}

describe('CompanionRigEngine expressive 2.5D motion & calm focus stability', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps head and body rock-steady in focus pose even with music playing and moving cursor', () => {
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

    // Clearly visible yet calm chest breathing at neck (~2.5px peak-to-peak, far below old 10.5px heave)
    const neckBreathSpan = span(neckYs);
    expect(neckBreathSpan).toBeGreaterThan(1.8);
    expect(neckBreathSpan).toBeLessThan(3.4);

    // Skull proportions stay constant across the breath cycle (no face squash/stretch)
    expect(span(headScaleYs)).toBeLessThan(0.001);
  });

  it('delivers unmistakable 2.5D head turn, hair depth parallax & grounded shoulder follow in idle pose', () => {
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx, draws, resetDraws } = createTrackingContext();

    const measureAtPointer = (px: number, py: number) => {
      for (let i = 0; i < 45; i++) {
        resetDraws();
        engine.stepAndRender(
          ctx,
          assets,
          baseState({
            pose: 'idle',
            musicPlaying: false,
            pointerActive: true,
            pointerX: px,
            pointerY: py,
          }),
          0.025,
        );
      }
      const bodyDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.bodies.idle)!;
      const headDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.sclera)!;
      const bangsDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.hairstyles.bun.bangs)!;
      const backDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.hairstyles.bun.back)!;

      const deskPt = applyPoint(
        bodyDraw.matrix,
        XIAOYU_RIG_MANIFEST.pivots.torso.x,
        XIAOYU_RIG_MANIFEST.pivots.torso.y,
      );
      const headPt = applyPoint(
        headDraw.matrix,
        XIAOYU_RIG_MANIFEST.pivots.headCenter.x,
        XIAOYU_RIG_MANIFEST.pivots.headCenter.y,
      );
      const bangsPt = applyPoint(
        bangsDraw.matrix,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.x,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.y,
      );
      const backPt = applyPoint(
        backDraw.matrix,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.backPivot.x,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.backPivot.y,
      );
      return { snap: engine.getSnapshotParams(), deskPt, headPt, bangsPt, backPt };
    };

    const left = measureAtPointer(-0.95, -0.5);
    const right = measureAtPointer(0.95, 0.5);

    // Head visibly turns & tilts across left-to-right cursor sweep
    expect(right.headPt.x - left.headPt.x).toBeGreaterThan(10);
    expect(right.snap.headZ - left.snap.headZ).toBeGreaterThan(0.5);
    // Shoulders subtly lean with gaze while elbows stay pinned to desk
    expect(right.snap.bodyZ - left.snap.bodyZ).toBeGreaterThan(0.2);
    expect(Math.abs(right.deskPt.x - left.deskPt.x)).toBeLessThan(0.001);
    expect(Math.abs(right.deskPt.y - left.deskPt.y)).toBeLessThan(0.001);

    // True 2.5D depth parallax: bangs travel further forward than back hair moves backward
    const leftDepthSep = left.bangsPt.x - left.backPt.x;
    const rightDepthSep = right.bangsPt.x - right.backPt.x;
    expect(rightDepthSep - leftDepthSep).toBeGreaterThan(18);
  });

  it('stays naturally alive in idle without mouse input via organic glances & intermittent breeze', () => {
    // Deterministic random sequence that triggers window glance + breeze gust
    const seq = [0.1, 0.2, 0.6, 0.5, 0.4, 0.8, 0.3, 0.7];
    let idx = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => seq[idx++ % seq.length]!);

    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx, draws, resetDraws } = createTrackingContext();

    const headXs: number[] = [];
    const bangsRelativeXs: number[] = [];

    // Run 8 seconds with no mouse movement at all
    for (let i = 0; i < 320; i++) {
      resetDraws();
      engine.stepAndRender(
        ctx,
        assets,
        baseState({ pose: 'idle', pointerActive: false, musicPlaying: false }),
        0.025,
      );
      const headDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.sclera)!;
      const bangsDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.hairstyles.bun.bangs)!;
      const headPt = applyPoint(
        headDraw.matrix,
        XIAOYU_RIG_MANIFEST.pivots.headCenter.x,
        XIAOYU_RIG_MANIFEST.pivots.headCenter.y,
      );
      const bangsPt = applyPoint(
        bangsDraw.matrix,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.x,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.y,
      );
      headXs.push(headPt.x);
      bangsRelativeXs.push(bangsPt.x - headPt.x);
    }

    const span = (vals: number[]) => Math.max(...vals) - Math.min(...vals);
    expect(span(headXs)).toBeGreaterThan(2.5);
    expect(span(bangsRelativeXs)).toBeGreaterThan(2.0);
  });

  it('never adds vertical bobblehead nodding or horizontal torso sliding from music in idle/break', () => {
    for (const pose of ['idle', 'break'] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(0.45);
      const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
      const engineQuiet = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
      const assets = createMockAssets();
      const { ctx } = createTrackingContext();

      for (let i = 0; i < 160; i++) {
        engine.stepAndRender(ctx, assets, baseState({ pose, musicPlaying: true }), 0.025);
        engineQuiet.stepAndRender(ctx, assets, baseState({ pose, musicPlaying: false }), 0.025);
        const sMusic = engine.getSnapshotParams();
        const sQuiet = engineQuiet.getSnapshotParams();

        expect(sMusic.bodyX).toBe(0);
        expect(Math.abs(sMusic.bodyZ - sQuiet.bodyZ)).toBeLessThan(1e-6);
        expect(Math.abs(sMusic.headY - sQuiet.headY)).toBeLessThan(1e-6);
      }
    }
  });

  it('stays responsive instead of freezing when reducedMotion is enabled', () => {
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx } = createTrackingContext();

    for (let i = 0; i < 40; i++) {
      engine.stepAndRender(
        ctx,
        assets,
        baseState({ pose: 'idle', pointerActive: true, pointerX: 0.9, reducedMotion: true }),
        0.025,
      );
    }
    const snap = engine.getSnapshotParams();
    expect(snap.headX).toBeGreaterThan(0.2);
    expect(snap.gazeX).toBeGreaterThan(0.35);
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

  it('clips back hair in canvas space at the desk back-edge so long hair never bleeds onto the tabletop', () => {
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const assets = createMockAssets();
    const { ctx, draws, resetDraws } = createTrackingContext();

    for (const pose of ['focus', 'doze', 'idle', 'break'] as const) {
      resetDraws();
      engine.stepAndRender(
        ctx,
        assets,
        baseState({ pose, hairstyle: 'long', pointerActive: true, pointerX: 0.6, pointerY: -0.8 }),
        0.025,
      );

      const backHairDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.hairstyles.long.back);
      const bodyDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.bodies[pose]);

      expect(backHairDraw).toBeDefined();
      expect(bodyDraw).toBeDefined();

      // Back hair MUST be clipped at exact canvas-space desk edge (identity matrix)
      expect(backHairDraw!.clipRects).toEqual([
        {
          x: 0,
          y: 0,
          w: XIAOYU_RIG_MANIFEST.width,
          h: DESK_BACK_EDGE_Y,
          matrix: [1, 0, 0, 1, 0, 0],
        },
      ]);

      // Body / hands / forearms rest on top of the desk and must NOT inherit the desk clip
      expect(bodyDraw!.clipRects).toEqual([]);
    }

    // When roomDesk is hidden in RigDebugPanel for raw layer inspection, back hair is unclipped
    resetDraws();
    engine.stepAndRender(
      ctx,
      assets,
      baseState({
        pose: 'focus',
        hairstyle: 'long',
        debug: {
          enabled: true,
          autoBlink: false,
          autoBreath: false,
          mouseTracking: false,
          autoTalk: false,
          params: { ...DEFAULT_RIG_PARAMS },
          visibility: { ...DEFAULT_LAYER_VISIBILITY, roomDesk: false },
        },
      }),
      0.025,
    );
    const rawBackHairDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.hairstyles.long.back);
    expect(rawBackHairDraw?.clipRects).toEqual([]);
  });

  it('supports P2 relit desk cross-fade, animated focus pen hand, foreground doze palm, and multi-pack registry', () => {
    const urls = collectManifestUrls(XIAOYU_RIG_MANIFEST);
    expect(urls).toContain(XIAOYU_RIG_MANIFEST.staticLayers.roomDeskLit);
    expect(urls).toContain(XIAOYU_RIG_MANIFEST.bodies.focusBase);
    expect(urls).toContain(XIAOYU_RIG_MANIFEST.foregroundArms?.focusPen);
    expect(urls).toContain(XIAOYU_RIG_MANIFEST.foregroundArms?.dozeHand);
    expect(getRigManifest('xiaoyu').id).toBe('xiaoyu');
    expect(getRigManifest('unknown-pack').id).toBe('xiaoyu');
    expect(listRigPacks().length).toBeGreaterThanOrEqual(1);

    const assets = createMockAssets();
    for (const extraUrl of [
      XIAOYU_RIG_MANIFEST.staticLayers.roomDeskLit!,
      XIAOYU_RIG_MANIFEST.bodies.focusBase!,
      XIAOYU_RIG_MANIFEST.foregroundArms!.focusPen!,
      XIAOYU_RIG_MANIFEST.foregroundArms!.dozeHand!,
    ]) {
      assets.images.set(extraUrl, { __url: extraUrl } as unknown as HTMLImageElement);
    }

    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const { ctx, draws, resetDraws } = createTrackingContext();

    // 1) Focus pose uses focusBase + animated focusPen that subtly moves across writing frames
    const penXs: number[] = [];
    for (let i = 0; i < 60; i++) {
      resetDraws();
      engine.stepAndRender(ctx, assets, baseState({ pose: 'focus', lampLit: true }), 0.04);
      const baseDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.bodies.focusBase);
      const penDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.foregroundArms!.focusPen);
      const litDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.staticLayers.roomDeskLit);
      expect(baseDraw).toBeDefined();
      expect(penDraw).toBeDefined();
      expect(litDraw?.alpha).toBeCloseTo(1, 2);
      const penPt = applyPoint(
        penDraw!.matrix,
        XIAOYU_RIG_MANIFEST.foregroundArms!.focusPenPivot!.x,
        XIAOYU_RIG_MANIFEST.foregroundArms!.focusPenPivot!.y,
      );
      penXs.push(penPt.x);
    }
    const penSpan = Math.max(...penXs) - Math.min(...penXs);
    expect(penSpan).toBeGreaterThan(1.5);
    expect(penSpan).toBeLessThan(6.5);

    // 2) Toggling lampLit off smoothly fades roomDeskLit down to 0
    for (let i = 0; i < 40; i++) {
      resetDraws();
      engine.stepAndRender(ctx, assets, baseState({ pose: 'idle', lampLit: false }), 0.05);
    }
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.staticLayers.roomDeskLit)).toBeUndefined();

    // 3) Doze pose draws foreground dozeHand AFTER head sclera (preventing jaw from clipping palm)
    resetDraws();
    engine.stepAndRender(ctx, assets, baseState({ pose: 'doze', lampLit: true }), 0.025);
    const headIdx = draws.findIndex((d) => d.url === XIAOYU_RIG_MANIFEST.head.sclera);
    const dozeHandIdx = draws.findIndex(
      (d) => d.url === XIAOYU_RIG_MANIFEST.foregroundArms!.dozeHand,
    );
    expect(headIdx).toBeGreaterThan(-1);
    expect(dozeHandIdx).toBeGreaterThan(headIdx);
  });
});
