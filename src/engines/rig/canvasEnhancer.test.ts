import { describe, expect, it } from 'vitest';
import { DEFAULT_RIG_PARAMS, type RigManifest, type RigParams } from '../companionRigTypes';
import {
  computeHairWaveStripOffset,
  computeTwoBoneArmKinematics,
  createEnhancerScratchCache,
  drawBendingHairLayer,
  renderBangsForeheadShadow,
  renderDynamicJawShadow,
  renderEyeMicroDetails,
  renderLampCharacterRim,
  type HairWaveStripParams,
} from './canvasEnhancer';
import { RIG_LAYER_BOUNDS } from './layerBounds';
import { ERI_RIG_MANIFEST, XIAOYU_RIG_MANIFEST, type TrimmedRigBitmap } from './manifest';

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

function parseRgbaAlpha(color: string): number {
  const match = /rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.eE+-]+)\s*\)/.exec(color);
  return match ? Number(match[1]) : Number.NaN;
}

interface DrawImageRecord {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  alpha: number;
  compositeOp: string;
  matrix: Matrix2D;
}

interface ArcFillRecord {
  worldX: number;
  worldY: number;
  localX: number;
  localY: number;
  r: number;
  fillStyle: string | { stops: Array<{ offset: number; color: string }> };
  alpha: number;
  compositeOp: string;
  matrix: Matrix2D;
}

interface EllipseClipRecord {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

function createDetailedMockContext() {
  let current: Matrix2D = [1, 0, 0, 1, 0, 0];
  let pendingArc: { x: number; y: number; r: number } | null = null;
  let pendingEllipses: EllipseClipRecord[] = [];
  const stack: Array<{
    matrix: Matrix2D;
    globalAlpha: number;
    globalCompositeOperation: string;
  }> = [];

  const drawImages: DrawImageRecord[] = [];
  const arcFills: ArcFillRecord[] = [];
  const clippedEllipses: EllipseClipRecord[] = [];
  let totalOps = 0;

  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '' as string | { stops: Array<{ offset: number; color: string }> },
    save: () => {
      totalOps += 1;
      stack.push({
        matrix: [...current] as Matrix2D,
        globalAlpha: ctx.globalAlpha,
        globalCompositeOperation: ctx.globalCompositeOperation,
      });
    },
    restore: () => {
      totalOps += 1;
      const prev = stack.pop();
      current = prev?.matrix ?? [1, 0, 0, 1, 0, 0];
      ctx.globalAlpha = prev?.globalAlpha ?? 1;
      ctx.globalCompositeOperation = prev?.globalCompositeOperation ?? 'source-over';
    },
    translate: (x: number, y: number) => {
      totalOps += 1;
      current = multiplyMatrix(current, [1, 0, 0, 1, x, y]);
    },
    rotate: (rad: number) => {
      totalOps += 1;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      current = multiplyMatrix(current, [cos, sin, -sin, cos, 0, 0]);
    },
    scale: (sx: number, sy: number) => {
      totalOps += 1;
      current = multiplyMatrix(current, [sx, 0, 0, sy, 0, 0]);
    },
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      totalOps += 1;
      current = multiplyMatrix(current, [a, b, c, d, e, f]);
    },
    beginPath: () => {
      totalOps += 1;
      pendingArc = null;
      pendingEllipses = [];
    },
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      totalOps += 1;
      pendingEllipses.push({ x, y, rx, ry });
    },
    arc: (x: number, y: number, r: number) => {
      totalOps += 1;
      pendingArc = { x, y, r };
    },
    clip: () => {
      totalOps += 1;
      clippedEllipses.push(...pendingEllipses);
      pendingEllipses = [];
    },
    fill: () => {
      totalOps += 1;
      if (pendingArc) {
        const world = applyPoint(current, pendingArc.x, pendingArc.y);
        arcFills.push({
          worldX: world.x,
          worldY: world.y,
          localX: pendingArc.x,
          localY: pendingArc.y,
          r: pendingArc.r,
          fillStyle: ctx.fillStyle,
          alpha: ctx.globalAlpha,
          compositeOp: ctx.globalCompositeOperation,
          matrix: [...current] as Matrix2D,
        });
      }
    },
    clearRect: () => {
      totalOps += 1;
    },
    fillRect: () => {
      totalOps += 1;
    },
    createRadialGradient: () => {
      totalOps += 1;
      const stops: Array<{ offset: number; color: string }> = [];
      return {
        stops,
        addColorStop: (offset: number, color: string) => {
          stops.push({ offset, color });
        },
      };
    },
    drawImage: (
      _img: unknown,
      sx: number,
      sy: number,
      sw?: number,
      sh?: number,
      dx?: number,
      dy?: number,
      dw?: number,
      dh?: number,
    ) => {
      totalOps += 1;
      drawImages.push({
        sx,
        sy,
        sw: sw ?? 0,
        sh: sh ?? 0,
        dx: dx ?? sx,
        dy: dy ?? sy,
        dw: dw ?? sw ?? 0,
        dh: dh ?? sh ?? 0,
        alpha: ctx.globalAlpha,
        compositeOp: ctx.globalCompositeOperation,
        matrix: [...current] as Matrix2D,
      });
    },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    drawImages,
    arcFills,
    clippedEllipses,
    getStackDepth: () => stack.length,
    getTotalOps: () => totalOps,
    getCompositeOp: () => ctx.globalCompositeOperation,
    getGlobalAlpha: () => ctx.globalAlpha,
  };
}

function makeParams(overrides: Partial<RigParams> = {}): RigParams {
  return {
    ...DEFAULT_RIG_PARAMS,
    ...overrides,
  };
}

describe('canvasEnhancer — HairWaveStripParams & drawBendingHairLayer', () => {
  const longBackBound = RIG_LAYER_BOUNDS[XIAOYU_RIG_MANIFEST.hairstyles.long.back]!;
  const longBackPivot = XIAOYU_RIG_MANIFEST.hairstyles.long.backPivot;
  const mockImg = { naturalWidth: 1344, naturalHeight: 756 } as unknown as HTMLImageElement;

  it('safely returns null from createEnhancerScratchCache when 2D canvas is unavailable', () => {
    const cache = createEnhancerScratchCache(1344, 756);
    // In jsdom without native canvas package, getContext('2d') returns null -> safely null
    if (cache !== null) {
      expect(cache.width).toBe(1344);
      expect(cache.height).toBe(756);
      expect(cache.ctx).toBeTruthy();
    } else {
      expect(cache).toBeNull();
    }
  });

  it('keeps scalp root strictly anchored at 0px drift at t = 0 even with strong tip lag & wind wave', () => {
    const wave: HairWaveStripParams = {
      rootRot: 0,
      midBend: 0.08,
      tipLag: 12,
      wavePhase: 1.35,
      waveAmp: 4.5,
      strips: 6,
    };

    expect(computeHairWaveStripOffset(0, wave)).toEqual({ dx: 0, bendRot: 0 });

    const mock = createDetailedMockContext();
    const drawn = drawBendingHairLayer({
      ctx: mock.ctx,
      img: mockImg,
      bound: longBackBound,
      canvasW: 1344,
      canvasH: 756,
      pivot: longBackPivot,
      wave,
    });

    expect(drawn).toBe(6);
    expect(mock.drawImages).toHaveLength(6);
    expect(mock.getStackDepth()).toBe(0);

    // Strip 0 (t = 0) MUST have exact identity transform -> 0px drift everywhere on the root strip
    const rootStrip = mock.drawImages[0]!;
    expect(rootStrip.matrix).toEqual([1, 0, 0, 1, 0, 0]);
    expect(applyPoint(rootStrip.matrix, longBackPivot.x, longBackPivot.y)).toEqual(longBackPivot);

    // Lower tip strip (i = 5) clearly displaces horizontally relative to root
    const tipStrip = mock.drawImages[5]!;
    const tipMapped = applyPoint(tipStrip.matrix, longBackPivot.x, tipStrip.dy);
    expect(Math.abs(tipMapped.x - longBackPivot.x)).toBeGreaterThan(2);

    // Even with non-zero rootRot, the scalp pivot point itself stays at 0px drift on strip 0
    const rotatedMock = createDetailedMockContext();
    drawBendingHairLayer({
      ctx: rotatedMock.ctx,
      img: mockImg,
      bound: longBackBound,
      canvasW: 1344,
      canvasH: 756,
      pivot: longBackPivot,
      wave: { ...wave, rootRot: 0.07 },
    });
    const rotRootPivot = applyPoint(
      rotatedMock.drawImages[0]!.matrix,
      longBackPivot.x,
      longBackPivot.y,
    );
    expect(rotRootPivot.x).toBeCloseTo(longBackPivot.x, 6);
    expect(rotRootPivot.y).toBeCloseTo(longBackPivot.y, 6);
  });

  it('respects default 6 strips, caps at 8 strips, maintains 1.5px strip overlap, and emits zero NaN', () => {
    const wave: HairWaveStripParams = {
      rootRot: -0.04,
      midBend: 0.05,
      tipLag: -7,
      wavePhase: 0.7,
      waveAmp: 2.5,
      strips: 14, // should cap at 8
    };

    const mock = createDetailedMockContext();
    const drawn = drawBendingHairLayer({
      ctx: mock.ctx,
      img: mockImg,
      bound: longBackBound,
      canvasW: 1344,
      canvasH: 756,
      pivot: longBackPivot,
      wave,
    });

    expect(drawn).toBe(8);
    expect(mock.drawImages).toHaveLength(8);

    // Verify 1.5px overlap between every pair of adjacent strips and strict source clamping
    for (let i = 0; i < mock.drawImages.length; i += 1) {
      const s = mock.drawImages[i]!;
      expect(Number.isFinite(s.sx)).toBe(true);
      expect(Number.isFinite(s.sy)).toBe(true);
      expect(Number.isFinite(s.sw)).toBe(true);
      expect(Number.isFinite(s.sh)).toBe(true);
      expect(Number.isFinite(s.dx)).toBe(true);
      expect(Number.isFinite(s.dy)).toBe(true);
      expect(Number.isFinite(s.dw)).toBe(true);
      expect(Number.isFinite(s.dh)).toBe(true);
      expect(s.matrix.every((v) => Number.isFinite(v))).toBe(true);

      expect(s.dy).toBeGreaterThanOrEqual(longBackBound.y - 1e-6);
      expect(s.dy + s.dh).toBeLessThanOrEqual(longBackBound.y + longBackBound.h + 1e-6);

      if (i > 0) {
        const prev = mock.drawImages[i - 1]!;
        const overlap = prev.dy + prev.dh - s.dy;
        expect(overlap).toBeCloseTo(1.5, 4);
      }
    }

    // Also test NaN resilience and TrimmedRigBitmap path
    const nanMock = createDetailedMockContext();
    const mockTrimmed: TrimmedRigBitmap = {
      bitmap: { width: longBackBound.w, height: longBackBound.h } as ImageBitmap,
      x: longBackBound.x,
      y: longBackBound.y,
      w: longBackBound.w,
      h: longBackBound.h,
    };
    const nanDrawn = drawBendingHairLayer({
      ctx: nanMock.ctx,
      trimmedBitmap: mockTrimmed,
      canvasW: 1344,
      canvasH: 756,
      pivot: { x: Number.NaN, y: Number.POSITIVE_INFINITY },
      wave: {
        rootRot: Number.NaN,
        midBend: Number.NaN,
        tipLag: Number.POSITIVE_INFINITY,
        wavePhase: Number.NaN,
        waveAmp: Number.NaN,
        strips: Number.NaN,
      },
    });
    expect(nanDrawn).toBe(6);
    for (const rec of nanMock.drawImages) {
      expect(rec.matrix.every((v) => Number.isFinite(v))).toBe(true);
      expect(Number.isFinite(rec.sy) && Number.isFinite(rec.sh)).toBe(true);
    }
  });

  it('smoothly tapers strip alpha across softFadeStartY..softFadeEndY and culls strips past cutoff', () => {
    // longBackBound spans y = 115 .. 668 (height 553, 8 strips of ~69.1px each)
    const mock = createDetailedMockContext();
    const drawn = drawBendingHairLayer({
      ctx: mock.ctx,
      img: mockImg,
      bound: longBackBound,
      canvasW: 1344,
      canvasH: 756,
      pivot: longBackPivot,
      wave: {
        rootRot: 0,
        midBend: 0.03,
        tipLag: 4,
        wavePhase: 0.4,
        waveAmp: 1.5,
        strips: 8,
        softFadeStartY: 360,
        softFadeEndY: 560,
      },
      alpha: 1,
    });

    // Strips starting past y = 560 are skipped, so drawn < 8
    expect(drawn).toBeGreaterThan(3);
    expect(drawn).toBeLessThan(8);

    // Top strips above 360 stay at full alpha = 1
    expect(mock.drawImages[0]!.alpha).toBeCloseTo(1, 5);
    expect(mock.drawImages[1]!.alpha).toBeCloseTo(1, 5);

    // Alphas are monotonically non-increasing and strictly tapered below 1 in the fade zone
    for (let i = 1; i < mock.drawImages.length; i += 1) {
      expect(mock.drawImages[i]!.alpha).toBeLessThanOrEqual(mock.drawImages[i - 1]!.alpha + 1e-6);
    }
    const lastDrawn = mock.drawImages[mock.drawImages.length - 1]!;
    expect(lastDrawn.alpha).toBeLessThan(0.95);
    expect(lastDrawn.alpha).toBeGreaterThan(0);
    expect(mock.getStackDepth()).toBe(0);
  });

  it('uses offscreen scratch destination-in linear gradient when backed by a real canvas element', () => {
    const mainMock = createDetailedMockContext();
    const scratchMock = createDetailedMockContext();
    const linearGradients: Array<{
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      stops: Array<{ offset: number; color: string }>;
    }> = [];
    const scratchCompositeOps: string[] = [];

    // Attach a real jsdom HTMLCanvasElement so isRealCanvasContext(ctx) returns true
    const hostCanvas = document.createElement('canvas');
    (mainMock.ctx as unknown as { canvas: HTMLCanvasElement }).canvas = hostCanvas;

    const scratchCanvasEl = document.createElement('canvas');
    scratchCanvasEl.width = 1344;
    scratchCanvasEl.height = 756;
    const origFillRect = scratchMock.ctx.fillRect;
    (scratchMock.ctx as unknown as Record<string, unknown>).createLinearGradient = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
    ) => {
      const grad = {
        x0,
        y0,
        x1,
        y1,
        stops: [] as Array<{ offset: number; color: string }>,
        addColorStop(offset: number, color: string) {
          this.stops.push({ offset, color });
        },
      };
      linearGradients.push(grad);
      return grad;
    };
    scratchMock.ctx.fillRect = (x: number, y: number, w: number, h: number) => {
      scratchCompositeOps.push(scratchMock.getCompositeOp());
      origFillRect.call(scratchMock.ctx, x, y, w, h);
    };

    const drawn = drawBendingHairLayer({
      ctx: mainMock.ctx,
      img: mockImg,
      bound: longBackBound,
      canvasW: 1344,
      canvasH: 756,
      pivot: longBackPivot,
      wave: {
        rootRot: 0.02,
        midBend: 0.04,
        tipLag: 6,
        wavePhase: 0.5,
        waveAmp: 2,
        strips: 6,
        softFadeStartY: 600,
        softFadeEndY: 642,
      },
      alpha: 0.9,
      scratchCanvas: {
        canvas: scratchCanvasEl,
        ctx: scratchMock.ctx,
        width: 1344,
        height: 756,
      },
    });

    expect(drawn).toBe(6);
    // All 6 strips rendered to scratch canvas, masked via destination-in, then single blit to main ctx
    expect(scratchMock.drawImages).toHaveLength(6);
    expect(linearGradients).toHaveLength(1);
    expect(linearGradients[0]!.y0).toBe(600);
    expect(linearGradients[0]!.y1).toBe(642);
    expect(scratchCompositeOps).toContain('destination-in');
    expect(scratchMock.getStackDepth()).toBe(0);
    expect(mainMock.drawImages).toHaveLength(1);
    expect(mainMock.drawImages[0]!.alpha).toBeCloseTo(0.9, 5);
    expect(mainMock.getStackDepth()).toBe(0);
  });
});

describe('canvasEnhancer — renderDynamicJawShadow', () => {
  function sampleJawShadow(manifest: RigManifest, cur: RigParams, breathDelta = 0) {
    const mock = createDetailedMockContext();
    renderDynamicJawShadow(mock.ctx, manifest, cur, breathDelta, false);
    expect(mock.getStackDepth()).toBe(0);
    expect(mock.arcFills).toHaveLength(1);
    const fill = mock.arcFills[0]!;
    const stops = typeof fill.fillStyle === 'object' ? fill.fillStyle.stops : [];
    const peakAlpha = stops.length > 0 ? parseRgbaAlpha(stops[0]!.color) : 0;
    return { fill, peakAlpha, color: stops[0]?.color ?? '' };
  }

  it('tracks cur.headX * 5 and cur.headY * 3.5 cleanly below neck pivot', () => {
    const neutral = sampleJawShadow(XIAOYU_RIG_MANIFEST, makeParams({ headX: 0, headY: 0 }));
    const shifted = sampleJawShadow(XIAOYU_RIG_MANIFEST, makeParams({ headX: 0.8, headY: 0.6 }));

    expect(shifted.fill.worldX - neutral.fill.worldX).toBeCloseTo(0.8 * 5, 4);
    expect(shifted.fill.worldY - neutral.fill.worldY).toBeCloseTo(0.6 * 3.5, 4);
    expect(neutral.fill.worldY).toBeGreaterThan(XIAOYU_RIG_MANIFEST.pivots.neck.y);
  });

  it('enforces warm (<= 0.19) vs cool-rational Eri (<= 0.15) bounds and softens when looking up', () => {
    const xiaoyuDown = sampleJawShadow(XIAOYU_RIG_MANIFEST, makeParams({ headY: 1 }));
    const xiaoyuNeutral = sampleJawShadow(XIAOYU_RIG_MANIFEST, makeParams({ headY: 0 }));
    const xiaoyuUp = sampleJawShadow(XIAOYU_RIG_MANIFEST, makeParams({ headY: -1 }));

    expect(xiaoyuDown.peakAlpha).toBeLessThanOrEqual(0.19 + 1e-6);
    expect(xiaoyuDown.peakAlpha).toBeGreaterThan(xiaoyuNeutral.peakAlpha);
    expect(xiaoyuUp.peakAlpha).toBeLessThan(xiaoyuNeutral.peakAlpha * 0.65);

    const eriDown = sampleJawShadow(ERI_RIG_MANIFEST, makeParams({ headY: 1 }));
    const eriNeutral = sampleJawShadow(ERI_RIG_MANIFEST, makeParams({ headY: 0 }));
    const eriUp = sampleJawShadow(ERI_RIG_MANIFEST, makeParams({ headY: -1 }));

    expect(eriDown.peakAlpha).toBeLessThanOrEqual(0.15 + 1e-6);
    expect(eriNeutral.peakAlpha).toBeLessThan(xiaoyuNeutral.peakAlpha);
    // Eri looking up softens even further so her white collar stays clean
    expect(eriUp.peakAlpha).toBeLessThan(eriNeutral.peakAlpha * 0.45);
    expect(eriUp.peakAlpha).toBeLessThan(0.06);
  });
});

describe('canvasEnhancer — renderEyeMicroDetails', () => {
  it('skips completely when eyeClosedActive or eyeHappyActive is true', () => {
    const closedMock = createDetailedMockContext();
    renderEyeMicroDetails(
      closedMock.ctx,
      XIAOYU_RIG_MANIFEST,
      makeParams({ eyeOpenL: 0.1, eyeOpenR: 0.1 }),
      1,
      true,
      false,
      false,
    );
    expect(closedMock.getTotalOps()).toBe(0);

    const happyMock = createDetailedMockContext();
    renderEyeMicroDetails(
      happyMock.ctx,
      ERI_RIG_MANIFEST,
      makeParams({ eyeOpenL: 1, eyeOpenR: 1 }),
      1,
      false,
      true,
      false,
    );
    expect(happyMock.getTotalOps()).toBe(0);
  });

  it('places lamp reflection on LEFT side for Xiaoyu and RIGHT side for Eri, moving with gaze * 0.85', () => {
    const gazeCur = makeParams({ eyeOpenL: 1, eyeOpenR: 1, gazeX: 0.6, gazeY: -0.5 });

    // Xiaoyu: lampBulb.x (300) < headCenter.x (671) => lamp side is LEFT (-1)
    const xyMock = createDetailedMockContext();
    renderEyeMicroDetails(xyMock.ctx, XIAOYU_RIG_MANIFEST, gazeCur, 1, false, false, false);
    expect(xyMock.getStackDepth()).toBe(0);
    expect(xyMock.getCompositeOp()).toBe('source-over');
    expect(xyMock.clippedEllipses).toHaveLength(2);
    // Full open (1.0 > 0.98) -> 0 eyelid shadows, 2 primary + 2 lamp dots = 4 screen arcs
    expect(xyMock.arcFills).toHaveLength(4);

    const xyGazeDx = gazeCur.gazeX * XIAOYU_RIG_MANIFEST.eyeSocketRadii.maxGazeX * 0.85;
    const xyLeftIrisX = XIAOYU_RIG_MANIFEST.pivots.leftEye.x + xyGazeDx;
    const xyRightIrisX = XIAOYU_RIG_MANIFEST.pivots.rightEye.x + xyGazeDx;
    // Order per eye: [leftPrimary, leftLamp, rightPrimary, rightLamp]
    expect(xyMock.arcFills[1]!.worldX).toBeLessThan(xyLeftIrisX);
    expect(xyMock.arcFills[3]!.worldX).toBeLessThan(xyRightIrisX);

    // Eri: lampBulb.x (1184) > headCenter.x (671) => lamp side is RIGHT (+1)
    const eriMock = createDetailedMockContext();
    renderEyeMicroDetails(eriMock.ctx, ERI_RIG_MANIFEST, gazeCur, 1, false, false, false);
    expect(eriMock.arcFills).toHaveLength(4);

    const eriGazeDx = gazeCur.gazeX * ERI_RIG_MANIFEST.eyeSocketRadii.maxGazeX * 0.85;
    const eriLeftIrisX = ERI_RIG_MANIFEST.pivots.leftEye.x + eriGazeDx;
    const eriRightIrisX = ERI_RIG_MANIFEST.pivots.rightEye.x + eriGazeDx;
    expect(eriMock.arcFills[1]!.worldX).toBeGreaterThan(eriLeftIrisX);
    expect(eriMock.arcFills[3]!.worldX).toBeGreaterThan(eriRightIrisX);

    // Lamp off (lampFade = 0) omits secondary lamp dots (only 2 primary catchlights)
    const lampOffMock = createDetailedMockContext();
    renderEyeMicroDetails(lampOffMock.ctx, XIAOYU_RIG_MANIFEST, gazeCur, 0, false, false, false);
    expect(lampOffMock.arcFills).toHaveLength(2);

    // Secondary lamp dot alpha scales proportionally with lampFade
    const halfLampMock = createDetailedMockContext();
    renderEyeMicroDetails(halfLampMock.ctx, XIAOYU_RIG_MANIFEST, gazeCur, 0.5, false, false, false);
    const fullLampAlpha = parseRgbaAlpha(String(xyMock.arcFills[1]!.fillStyle));
    const halfLampAlpha = parseRgbaAlpha(String(halfLampMock.arcFills[1]!.fillStyle));
    expect(halfLampAlpha).toBeCloseTo(fullLampAlpha * 0.5, 5);
  });

  it('smoothly descends and deepens the continuous upper-eyelid shadow as avgEyeOpen drops in [0.24, 0.98]', () => {
    const sampleLidShadow = (open: number) => {
      const mock = createDetailedMockContext();
      renderEyeMicroDetails(
        mock.ctx,
        XIAOYU_RIG_MANIFEST,
        makeParams({ eyeOpenL: open, eyeOpenR: open }),
        0,
        false,
        false,
        false,
      );
      // Eyelid shadows are the radial-gradient fills (object fillStyle) drawn before catchlights
      const lidFills = mock.arcFills.filter((f) => typeof f.fillStyle === 'object');
      expect(lidFills).toHaveLength(2);
      const first = lidFills[0]!;
      const stops = (first.fillStyle as { stops: Array<{ offset: number; color: string }> }).stops;
      return {
        cy: first.worldY,
        alpha: parseRgbaAlpha(stops[0]!.color),
      };
    };

    const almostOpen = sampleLidShadow(0.92);
    const halfOpen = sampleLidShadow(0.6);
    const sleepy = sampleLidShadow(0.3);

    // Descending vertically (worldY increases) and deepening (alpha increases) smoothly
    expect(halfOpen.cy).toBeGreaterThan(almostOpen.cy);
    expect(sleepy.cy).toBeGreaterThan(halfOpen.cy);
    expect(halfOpen.alpha).toBeGreaterThan(almostOpen.alpha);
    expect(sleepy.alpha).toBeGreaterThan(halfOpen.alpha);
  });
});

describe('canvasEnhancer — renderLampCharacterRim', () => {
  it('skips completely when lampFade <= 0.02', () => {
    for (const lampFade of [0, 0.01, 0.02, -0.5, Number.NaN]) {
      const mock = createDetailedMockContext();
      renderLampCharacterRim(mock.ctx, XIAOYU_RIG_MANIFEST, lampFade, makeParams(), false);
      expect(mock.getTotalOps()).toBe(0);
    }
  });

  it('draws soft screen-blended rim on the lamp-facing side with alpha strictly <= 0.14 * lampFade', () => {
    const lampFade = 0.8;

    // Xiaoyu: lamp on LEFT
    const xyMock = createDetailedMockContext();
    renderLampCharacterRim(
      xyMock.ctx,
      XIAOYU_RIG_MANIFEST,
      lampFade,
      makeParams({ headX: -1 }),
      false,
    );
    expect(xyMock.getStackDepth()).toBe(0);
    expect(xyMock.getCompositeOp()).toBe('source-over');
    expect(xyMock.arcFills.length).toBeGreaterThanOrEqual(1);
    for (const fill of xyMock.arcFills) {
      expect(fill.compositeOp).toBe('screen');
      expect(fill.worldX).toBeLessThan(XIAOYU_RIG_MANIFEST.pivots.headCenter.x);
      const stops = (fill.fillStyle as { stops: Array<{ offset: number; color: string }> }).stops;
      expect(parseRgbaAlpha(stops[0]!.color)).toBeLessThanOrEqual(0.14 * lampFade + 1e-6);
    }

    // Eri: lamp on RIGHT
    const eriMock = createDetailedMockContext();
    renderLampCharacterRim(
      eriMock.ctx,
      ERI_RIG_MANIFEST,
      lampFade,
      makeParams({ headX: 1 }),
      false,
    );
    expect(eriMock.getStackDepth()).toBe(0);
    expect(eriMock.getCompositeOp()).toBe('source-over');
    expect(eriMock.arcFills.length).toBeGreaterThanOrEqual(1);
    for (const fill of eriMock.arcFills) {
      expect(fill.compositeOp).toBe('screen');
      expect(fill.worldX).toBeGreaterThan(ERI_RIG_MANIFEST.pivots.headCenter.x);
      const stops = (fill.fillStyle as { stops: Array<{ offset: number; color: string }> }).stops;
      expect(parseRgbaAlpha(stops[0]!.color)).toBeLessThanOrEqual(0.14 * lampFade + 1e-6);
    }
  });
});

describe('canvasEnhancer — computeTwoBoneArmKinematics', () => {
  const elbow = ERI_RIG_MANIFEST.foregroundArms!.adjustGlassesPivot!;
  const restTip = ERI_RIG_MANIFEST.foregroundArms!.adjustGlassesTipAnchor!;
  const bridgeTip = ERI_RIG_MANIFEST.foregroundArms!.glassesBridgeAnchor!;

  it('keeps elbowShift strictly bounded (<= 1.5px Euclidean & per-axis) even for extreme targets', () => {
    const extremeTargets = [
      bridgeTip,
      { x: bridgeTip.x + 120, y: bridgeTip.y - 90 },
      { x: bridgeTip.x - 200, y: bridgeTip.y + 150 },
      { x: elbow.x, y: elbow.y },
    ];

    for (const target of extremeTargets) {
      for (let l = 0; l <= 10; l += 1) {
        for (let c = 0; c <= 10; c += 2) {
          const res = computeTwoBoneArmKinematics(elbow, restTip, target, l / 10, c / 10);
          expect(Math.abs(res.elbowShiftX)).toBeLessThanOrEqual(1.5 + 1e-6);
          expect(Math.abs(res.elbowShiftY)).toBeLessThanOrEqual(1.5 + 1e-6);
          expect(Math.hypot(res.elbowShiftX, res.elbowShiftY)).toBeLessThanOrEqual(1.5 + 1e-6);
          expect(Math.abs(res.tipDx)).toBeLessThanOrEqual(5 + 1e-6);
          expect(Math.abs(res.tipDy)).toBeLessThanOrEqual(5 + 1e-6);
          expect(Number.isFinite(res.rotRad)).toBe(true);
        }
      }
    }
  });

  it('follows a smooth S-curve easing in rotRad and converges accurately onto the nose bridge', () => {
    const samples: number[] = [];
    for (let i = 0; i <= 10; i += 1) {
      const res = computeTwoBoneArmKinematics(elbow, restTip, bridgeTip, i / 10, 0);
      samples.push(res.rotRad);
    }

    // Strictly monotonic increase from lowered resting swing toward glasses bridge
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]!).toBeGreaterThan(samples[i - 1]!);
    }

    // S-curve signature: middle delta (0.4 -> 0.5) is larger than start (0 -> 0.1) & end (0.9 -> 1.0)
    const startDelta = samples[1]! - samples[0]!;
    const midDelta = samples[5]! - samples[4]!;
    const endDelta = samples[10]! - samples[9]!;
    expect(midDelta).toBeGreaterThan(startDelta * 2);
    expect(midDelta).toBeGreaterThan(endDelta * 2);

    // At full lift + full contact, rotated tip + elbowShift + tipOffset lands cleanly on bridgeTip
    const full = computeTwoBoneArmKinematics(elbow, restTip, bridgeTip, 1, 1);
    const cosR = Math.cos(full.rotRad);
    const sinR = Math.sin(full.rotRad);
    const vx = restTip.x - elbow.x;
    const vy = restTip.y - elbow.y;
    const solvedTipX = elbow.x + vx * cosR - vy * sinR + full.elbowShiftX + full.tipDx;
    const solvedTipY = elbow.y + vx * sinR + vy * cosR + full.elbowShiftY + full.tipDy;

    expect(solvedTipX).toBeCloseTo(bridgeTip.x, 3);
    expect(solvedTipY).toBeCloseTo(bridgeTip.y, 3);

    // Degenerate / NaN inputs remain completely finite
    const deg = computeTwoBoneArmKinematics(
      elbow,
      elbow,
      { x: Number.NaN, y: Number.NaN },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(Number.isFinite(deg.rotRad)).toBe(true);
    expect(Number.isFinite(deg.tipDx)).toBe(true);
    expect(Number.isFinite(deg.tipDy)).toBe(true);
    expect(Number.isFinite(deg.elbowShiftX)).toBe(true);
    expect(Number.isFinite(deg.elbowShiftY)).toBe(true);
  });

  it('locks crown strip offsets to 0px within crownLockRatio and renders forehead bangs cast shadow', () => {
    const wave: HairWaveStripParams = {
      rootRot: 0,
      midBend: 0.08,
      tipLag: 8,
      wavePhase: 1.1,
      waveAmp: 3.2,
      crownLockRatio: 0.44,
    };
    expect(computeHairWaveStripOffset(0.0, wave)).toEqual({ dx: 0, bendRot: 0 });
    expect(computeHairWaveStripOffset(0.42, wave)).toEqual({ dx: 0, bendRot: 0 });
    const tip = computeHairWaveStripOffset(1.0, wave);
    expect(Math.abs(tip.dx)).toBeGreaterThan(1);

    const mock = createDetailedMockContext();
    renderBangsForeheadShadow(mock.ctx, XIAOYU_RIG_MANIFEST, 3.0, 1.0, false);
    expect(mock.arcFills.length).toBe(1);
    const shadowFill = mock.arcFills[0]!;
    expect(shadowFill.worldY).toBeLessThan(XIAOYU_RIG_MANIFEST.pivots.leftEye.y);
  });
});
