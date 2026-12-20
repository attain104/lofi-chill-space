import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectManifestUrls,
  CompanionRigEngine,
  ERI_RIG_MANIFEST,
  ERI_RIG_MOTION_ENVELOPE,
  getRigManifest,
  isDeskPropUnlocked,
  listRigPacks,
  resolveCompanionPackScene,
  resolveDeskPropState,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type RigHitRect,
  type RigManifest,
} from './companionRigTypes';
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
    XIAOYU_RIG_MANIFEST.hairstyles.bun.sideLeft!,
    XIAOYU_RIG_MANIFEST.hairstyles.bun.sideRight!,
    XIAOYU_RIG_MANIFEST.hairstyles.long.back,
    XIAOYU_RIG_MANIFEST.hairstyles.long.bangs,
    XIAOYU_RIG_MANIFEST.hairstyles.long.sideLeft!,
    XIAOYU_RIG_MANIFEST.hairstyles.long.sideRight!,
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

    // Grounded 2.5D depth parallax: bangs sit subtly ahead of back hair without floating-wig detachment
    const leftDepthSep = left.bangsPt.x - left.backPt.x;
    const rightDepthSep = right.bangsPt.x - right.backPt.x;
    expect(rightDepthSep - leftDepthSep).toBeGreaterThan(6);
    expect(rightDepthSep - leftDepthSep).toBeLessThan(15);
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
      // Measure bangs tips (115px below top crown anchor) so root-anchored shear sway is captured
      const bangsPt = applyPoint(
        bangsDraw.matrix,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.x,
        XIAOYU_RIG_MANIFEST.hairstyles.bun.bangsPivot.y + 115,
      );
      headXs.push(headPt.x);
      bangsRelativeXs.push(bangsPt.x - headPt.x);
    }

    const span = (vals: number[]) => Math.max(...vals) - Math.min(...vals);
    expect(span(headXs)).toBeGreaterThan(2.5);
    expect(span(bangsRelativeXs)).toBeGreaterThan(1.5);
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

  it('maps counterpart scenes cleanly when switching between Xiaoyu and Eri packs', () => {
    expect(resolveCompanionPackScene('window-rain', 'eri')).toBe('urban-neon-rain');
    expect(resolveCompanionPackScene('sakura-dusk', 'eri')).toBe('cinema-dusk-rooftop');
    expect(resolveCompanionPackScene('misty-hills', 'eri')).toBe('dawn-metro-bay');
    expect(resolveCompanionPackScene('starlit-horizon', 'eri')).toBe('midnight-snow-tower');
    // Already urban or minimal solid background -> preserve choice
    expect(resolveCompanionPackScene('cinema-dusk-rooftop', 'eri')).toBeNull();
    expect(resolveCompanionPackScene('none', 'eri')).toBeNull();

    // Switching back to Xiaoyu respects unlocked pastoral scenes
    expect(resolveCompanionPackScene('urban-neon-rain', 'xiaoyu')).toBe('window-rain');
    expect(resolveCompanionPackScene('cinema-dusk-rooftop', 'xiaoyu', ['window-rain'])).toBe(
      'misty-hills',
    );
    expect(
      resolveCompanionPackScene('cinema-dusk-rooftop', 'xiaoyu', ['window-rain', 'sakura-dusk']),
    ).toBe('sakura-dusk');
    expect(resolveCompanionPackScene('midnight-snow-tower', 'xiaoyu', ['starlit-horizon'])).toBe(
      'starlit-horizon',
    );
    expect(resolveCompanionPackScene('window-rain', 'xiaoyu')).toBeNull();

    // Right-side Eri mushroom lamp radiates inward toward desk center
    const gradCalls: number[][] = [];
    const { ctx } = createTrackingContext();
    (ctx as unknown as { createRadialGradient: (...args: number[]) => unknown }).createRadialGradient =
      (...args: number[]) => {
        gradCalls.push(args);
        return { addColorStop: () => {} };
      };
    const eriAssets: LoadedRigAssets = { images: new Map(), ready: true };
    const eriEngine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    eriEngine.stepAndRender(ctx, eriAssets, baseState({ pose: 'idle', lampLit: true }), 0.025);
    const lampCall = gradCalls.find((args) => args[0] === ERI_RIG_MANIFEST.pivots.lampBulb.x);
    expect(lampCall).toBeDefined();
    expect(lampCall![3]).toBeLessThan(lampCall![0]!);
  });

  it('enforces Eri safe jaw/collar motionEnvelope across extreme angles and couples dozeHand to head', () => {
    const createFullManifestAssets = (manifest: RigManifest): LoadedRigAssets => {
      const images = new Map<string, HTMLImageElement>();
      for (const url of collectManifestUrls(manifest)) {
        images.set(url, { __url: url } as unknown as HTMLImageElement);
      }
      return { images, ready: true };
    };

    const eriAssets = createFullManifestAssets(ERI_RIG_MANIFEST);
    const { ctx, draws, resetDraws } = createTrackingContext();
    const neck = ERI_RIG_MANIFEST.pivots.neck;

    // 1) Sweep extreme manual head/body sliders and verify strict envelope bounds + zero NaN
    for (const hx of [-1, 0, 1]) {
      for (const hy of [-1, 0, 1]) {
        for (const hz of [-1, 0, 1]) {
          const engine = new CompanionRigEngine(ERI_RIG_MANIFEST);
          for (let i = 0; i < 45; i++) {
            resetDraws();
            engine.stepAndRender(
              ctx,
              eriAssets,
              baseState({
                pose: 'idle',
                debug: {
                  enabled: true,
                  autoBlink: false,
                  autoBreath: false,
                  mouseTracking: false,
                  autoTalk: false,
                  params: {
                    ...DEFAULT_RIG_PARAMS,
                    headX: hx,
                    headY: hy,
                    headZ: hz,
                    bodyX: 0,
                    bodyZ: 0,
                    breath: 0.5,
                  },
                  visibility: { ...DEFAULT_LAYER_VISIBILITY },
                },
              }),
              0.025,
            );
          }

          for (const d of draws) {
            expect(d.matrix.every((v) => Number.isFinite(v))).toBe(true);
          }
          const headDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.head.sclera)!;
          expect(headDraw).toBeDefined();
          const movedNeck = applyPoint(headDraw.matrix, neck.x, neck.y);
          const dx = movedNeck.x - neck.x;
          const dy = movedNeck.y - neck.y;
          const rotRad = Math.atan2(headDraw.matrix[1], headDraw.matrix[0]);

          expect(Math.abs(dx)).toBeLessThanOrEqual(ERI_RIG_MOTION_ENVELOPE.maxHeadShiftX + 0.05);
          if (hy < 0) {
            // Looking up must barely lift the jaw so Eri's baked chin line / collar never exposes a gap
            expect(dy).toBeGreaterThanOrEqual(
              -(
                ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY *
                (ERI_RIG_MOTION_ENVELOPE.headPitchUpScale ?? 1)
              ) - 0.05,
            );
            expect(Math.abs(dy)).toBeLessThan(1.0);
          } else {
            expect(Math.abs(dy)).toBeLessThanOrEqual(ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY + 0.05);
          }
          expect(Math.abs(rotRad)).toBeLessThanOrEqual(ERI_RIG_MOTION_ENVELOPE.maxHeadRotRad + 0.005);
        }
      }
    }

    // 2) Doze pose: foreground dozeHand follows head shift via dozeHandHeadFollowX/Y after head sclera
    const dozeEngine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    for (let i = 0; i < 45; i++) {
      resetDraws();
      dozeEngine.stepAndRender(
        ctx,
        eriAssets,
        baseState({
          pose: 'doze',
          debug: {
            enabled: true,
            autoBlink: false,
            autoBreath: false,
            mouseTracking: false,
            autoTalk: false,
            params: { ...DEFAULT_RIG_PARAMS, headX: 1, headY: 1, headZ: 0, breath: 0.5 },
            visibility: { ...DEFAULT_LAYER_VISIBILITY },
          },
        }),
        0.025,
      );
    }
    const headIdx = draws.findIndex((d) => d.url === ERI_RIG_MANIFEST.head.sclera);
    const handIdx = draws.findIndex((d) => d.url === ERI_RIG_MANIFEST.foregroundArms!.dozeHand);
    expect(headIdx).toBeGreaterThan(-1);
    expect(handIdx).toBeGreaterThan(headIdx);

    const handDraw = draws[handIdx]!;
    expect(handDraw.matrix[4]).toBeCloseTo(
      ERI_RIG_MOTION_ENVELOPE.maxHeadShiftX * ERI_RIG_MOTION_ENVELOPE.dozeHandHeadFollowX!,
      1,
    );
    expect(handDraw.matrix[5]).toBeCloseTo(
      ERI_RIG_MOTION_ENVELOPE.maxHeadShiftY * ERI_RIG_MOTION_ENVELOPE.dozeHandHeadFollowY!,
      1,
    );
  });

  it('renders 0px cool/think/smirk expression patches and foreground adjustGlasses arm cleanly', () => {
    const eriImages = new Map<string, HTMLImageElement>();
    for (const url of collectManifestUrls(ERI_RIG_MANIFEST)) {
      eriImages.set(url, { __url: url } as unknown as HTMLImageElement);
    }
    const eriAssets: LoadedRigAssets = { images: eriImages, ready: true };
    const { ctx, draws, resetDraws } = createTrackingContext();

    // Verify cool / think / smirk expression patches register at exact 0px relative to head-sclera
    const engine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    for (const [expression, expectedUrls] of [
      ['cool', [ERI_RIG_MANIFEST.head.eyeCool!]],
      ['think', [ERI_RIG_MANIFEST.head.eyeThink!, ERI_RIG_MANIFEST.head.mouthFlat!]],
      ['smirk', [ERI_RIG_MANIFEST.head.eyeCool!, ERI_RIG_MANIFEST.head.mouthSmirk!]],
    ] as const) {
      resetDraws();
      engine.stepAndRender(
        ctx,
        eriAssets,
        baseState({ pose: 'idle', expression, speaking: false }),
        0.025,
      );
      const sclera = draws.find((d) => d.url === ERI_RIG_MANIFEST.head.sclera)!;
      expect(sclera).toBeDefined();
      for (const patchUrl of expectedUrls) {
        const patch = draws.find((d) => d.url === patchUrl);
        expect(patch).toBeDefined();
        expect(patch!.matrix).toEqual(sclera.matrix);
      }
    }

    // Fallback: when eyeCool is missing, cool expression falls back cleanly to opaque aperture eyeHalf (zero 0.32 ghosting)
    const noCoolImages = new Map(eriImages);
    noCoolImages.delete(ERI_RIG_MANIFEST.head.eyeCool!);
    resetDraws();
    engine.stepAndRender(
      ctx,
      { images: noCoolImages, ready: true },
      baseState({ pose: 'idle', expression: 'cool', speaking: false }),
      0.025,
    );
    const halfFallback = draws.find((d) => d.url === ERI_RIG_MANIFEST.head.eyeHalf);
    expect(halfFallback).toBeDefined();
    expect(halfFallback!.alpha).toBe(1);

    // adjust_glasses uses clean split body-idle-base + foreground arm-adjust-glasses (rendered AFTER glasses & bangs)
    // and NEVER draws body-idle alongside arm-adjust-glasses (zero 3rd-arm invariant!)
    engine.triggerMotion('adjust_glasses');
    let sawSplitIdleBase = false;
    let sawRaisedAdjustArm = false;
    let sawGlassesLift = false;
    for (let i = 0; i < 60; i++) {
      resetDraws();
      engine.stepAndRender(
        ctx,
        eriAssets,
        baseState({ pose: 'idle', expression: 'cool', glassesOn: true }),
        0.025,
      );
      const fullIdleDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.bodies.idle);
      const idleBaseDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.bodies.idleBase);
      const adjustArmDraw = draws.find(
        (d) => d.url === ERI_RIG_MANIFEST.foregroundArms!.adjustGlasses,
      );
      const glassesDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.accessories.glasses);
      const scleraDraw = draws.find((d) => d.url === ERI_RIG_MANIFEST.head.sclera);

      if (adjustArmDraw) {
        sawRaisedAdjustArm = true;
        // CRITICAL 0-third-arm invariant: body-idle must NEVER coexist with arm-adjust-glasses!
        expect(fullIdleDraw).toBeUndefined();
        expect(idleBaseDraw).toBeDefined();
        sawSplitIdleBase = true;
        // Raised arm must render AFTER glasses & bangs
        const armIdx = draws.indexOf(adjustArmDraw);
        const glassesIdx = glassesDraw ? draws.indexOf(glassesDraw) : -1;
        const bangsIdx = draws.findIndex((d) => d.url === ERI_RIG_MANIFEST.hairstyles.bun.bangs);
        expect(armIdx).toBeGreaterThan(glassesIdx);
        expect(armIdx).toBeGreaterThan(bangsIdx);
      }
      if (glassesDraw && scleraDraw && glassesDraw.matrix[5] < scleraDraw.matrix[5] - 0.5) {
        sawGlassesLift = true;
      }
    }
    expect(sawSplitIdleBase).toBe(true);
    expect(sawRaisedAdjustArm).toBe(true);
    expect(sawGlassesLift).toBe(true);

    // Missing eyeClosed asset must NOT suppress open irises/eyeRim (prevents blank sclera sockets)
    const noClosedImages = new Map(eriImages);
    noClosedImages.delete(ERI_RIG_MANIFEST.head.eyeClosed);
    resetDraws();
    engine.stepAndRender(
      ctx,
      { images: noClosedImages, ready: true },
      baseState({ pose: 'doze', expression: 'sleepy', speaking: false }),
      0.025,
    );
    expect(draws.find((d) => d.url === ERI_RIG_MANIFEST.head.irises)).toBeDefined();
    expect(draws.find((d) => d.url === ERI_RIG_MANIFEST.head.eyeRim)).toBeDefined();

    // Xiaoyu clips sideLeft in BOTH bun and long hairstyles when in doze pose (tucks behind raised wrist/forearm)
    const xyEngine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const xyAssets = createMockAssets();
    for (const hair of ['bun', 'long'] as const) {
      resetDraws();
      xyEngine.stepAndRender(ctx, xyAssets, baseState({ pose: 'doze', hairstyle: hair }), 0.025);
      const sideLUrl = XIAOYU_RIG_MANIFEST.hairstyles[hair].sideLeft!;
      const sideLDraw = draws.find((d) => d.url === sideLUrl);
      expect(sideLDraw).toBeDefined();
      expect(sideLDraw!.clipRects).toHaveLength(1);
      expect(sideLDraw!.clipRects[0]!.h).toBe(XIAOYU_RIG_MANIFEST.dozeSideHairClipY);
    }

    // Happy expression suppresses open irises/eyeRim underneath and renders opaque eyeHappy
    resetDraws();
    engine.stepAndRender(
      ctx,
      eriAssets,
      baseState({ pose: 'idle', expression: 'happy', speaking: false }),
      0.025,
    );
    expect(draws.find((d) => d.url === ERI_RIG_MANIFEST.head.eyeHappy)?.alpha).toBe(1);
    expect(draws.find((d) => d.url === ERI_RIG_MANIFEST.head.irises)).toBeUndefined();
    expect(draws.find((d) => d.url === ERI_RIG_MANIFEST.head.eyeRim)).toBeUndefined();
  });

  it('registers 16 non-overlapping desk props, filters by milestone unlocks, and cycles prop states on render', () => {
    const rectsOverlap = (a: RigHitRect, b: RigHitRect) =>
      a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;

    for (const manifest of [XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST]) {
      const props = manifest.deskProps ?? [];
      expect(props).toHaveLength(8);
      const urls = collectManifestUrls(manifest);

      const coreRects = Object.values(manifest.hitRegions!);
      for (let i = 0; i < props.length; i += 1) {
        const p = props[i]!;
        for (const assetUrl of Object.values(p.stateAssets)) {
          expect(urls).toContain(assetUrl);
        }
        // Must not overlap lamp / companion / notebook / mug
        for (const core of coreRects) {
          expect(rectsOverlap(p.hitRect, core)).toBe(false);
        }
        // Must not overlap any sibling desk prop
        for (let j = i + 1; j < props.length; j += 1) {
          expect(rectsOverlap(p.hitRect, props[j]!.hitRect)).toBe(false);
        }
      }
    }

    // Unlock gating check
    const candle = XIAOYU_RIG_MANIFEST.deskProps!.find((p) => p.id === 'candle')!;
    const calendar = XIAOYU_RIG_MANIFEST.deskProps!.find((p) => p.id === 'calendar')!;
    expect(isDeskPropUnlocked(calendar, 'xiaoyu', [], [])).toBe(true);
    expect(isDeskPropUnlocked(candle, 'xiaoyu', [], [])).toBe(false);
    expect(isDeskPropUnlocked(candle, 'xiaoyu', ['m-01h'], [])).toBe(true);
    expect(isDeskPropUnlocked(candle, 'xiaoyu', [], ['xiaoyu:candle'])).toBe(true);
    expect(isDeskPropUnlocked(candle, 'xiaoyu', [], [], true)).toBe(true);

    // State resolution & cycling check
    expect(resolveDeskPropState(candle, 'xiaoyu', {})).toBe('on');
    expect(resolveDeskPropState(candle, 'xiaoyu', { 'xiaoyu:candle': 'off' })).toBe('off');
    expect(resolveDeskPropState(candle, 'xiaoyu', { 'xiaoyu:candle': 'invalid' })).toBe('on');

    // Layer z-order & state asset switching inside renderRigHierarchy
    const images = new Map<string, HTMLImageElement>();
    for (const url of collectManifestUrls(XIAOYU_RIG_MANIFEST)) {
      images.set(url, { __url: url } as unknown as HTMLImageElement);
    }
    const assets: LoadedRigAssets = { images, ready: true };
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    const { ctx, draws, resetDraws } = createTrackingContext();

    // Only default props unlocked -> calendar (behind-body) draws before body; candle does not draw
    resetDraws();
    engine.stepAndRender(
      ctx,
      assets,
      baseState({ pose: 'idle', unlockedDeskPropIds: new Set(['calendar', 'cat']) }),
      0.025,
    );
    const calIdx = draws.findIndex((d) => d.url === '/art/props/xiaoyu/calendar.webp');
    const bodyIdx = draws.findIndex((d) => d.url === XIAOYU_RIG_MANIFEST.bodies.idle);
    expect(calIdx).toBeGreaterThan(-1);
    expect(calIdx).toBeLessThan(bodyIdx);
    expect(draws.find((d) => d.url === '/art/props/xiaoyu/candle-on.webp')).toBeUndefined();

    // Unlock candle and toggle between on/off -> front-desk prop draws AFTER body
    resetDraws();
    engine.stepAndRender(
      ctx,
      assets,
      baseState({
        pose: 'idle',
        unlockedDeskPropIds: new Set(['calendar', 'candle']),
        deskPropStates: { 'xiaoyu:candle': 'off' },
      }),
      0.025,
    );
    const bodyIdx2 = draws.findIndex((d) => d.url === XIAOYU_RIG_MANIFEST.bodies.idle);
    const candleOffIdx = draws.findIndex((d) => d.url === '/art/props/xiaoyu/candle-off.webp');
    expect(candleOffIdx).toBeGreaterThan(bodyIdx2);
    expect(draws.find((d) => d.url === '/art/props/xiaoyu/candle-on.webp')).toBeUndefined();
  });

  it('prevents doze wrist detachment, keeps sleeping mouth closed, honors manual eyeOpen on happy, and pins adjust_glasses elbow', () => {
    // 1) Both characters lock doze wrist translation to 0px so palm never detaches from body-doze
    expect(XIAOYU_RIG_MANIFEST.motionEnvelope?.dozeHandHeadFollowX).toBe(0);
    expect(XIAOYU_RIG_MANIFEST.motionEnvelope?.dozeHandHeadFollowY).toBe(0);
    expect(ERI_RIG_MANIFEST.motionEnvelope?.dozeHandHeadFollowX).toBe(0);
    expect(ERI_RIG_MANIFEST.motionEnvelope?.dozeHandHeadFollowY).toBe(0);

    // 2) Xiaoyu side-hair roots sit near true scalp roots (prevents temple detachment during sway)
    expect(XIAOYU_RIG_MANIFEST.hairstyles.bun.sideLeftPivot!.y).toBeLessThanOrEqual(192);
    expect(XIAOYU_RIG_MANIFEST.hairstyles.long.sideLeftPivot!.y).toBeLessThanOrEqual(160);
    expect(XIAOYU_RIG_MANIFEST.hairstyles.long.sideRightPivot!.y).toBeLessThanOrEqual(160);

    const { ctx, draws, resetDraws } = createTrackingContext();
    const xyImages = new Map<string, HTMLImageElement>();
    for (const url of collectManifestUrls(XIAOYU_RIG_MANIFEST)) {
      xyImages.set(url, { __url: url } as unknown as HTMLImageElement);
    }
    const xyAssets: LoadedRigAssets = { images: xyImages, ready: true };
    const xyEngine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);

    // 3) Autonomous doze suppresses wide-open happy/surprised mouth overlays while asleep
    for (let i = 0; i < 30; i += 1) {
      resetDraws();
      xyEngine.stepAndRender(
        ctx,
        xyAssets,
        baseState({ pose: 'doze', expression: 'happy', speaking: false }),
        0.025,
      );
    }
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.mouthHappy)).toBeUndefined();
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.mouthSurprised)).toBeUndefined();

    // 4) Manual debug mode allows eyeOpen slider (0.5) to render eyeHalf even when expression='happy',
    //    while keeping eyeHappy active when eyeOpen stays high (>= 0.72)
    for (let i = 0; i < 20; i += 1) {
      resetDraws();
      xyEngine.stepAndRender(
        ctx,
        xyAssets,
        baseState({
          pose: 'idle',
          expression: 'happy',
          debug: {
            enabled: true,
            autoBlink: false,
            autoBreath: false,
            mouseTracking: false,
            autoTalk: false,
            showGuides: false,
            params: { ...DEFAULT_RIG_PARAMS, eyeOpenL: 0.5, eyeOpenR: 0.5 },
            visibility: { ...DEFAULT_LAYER_VISIBILITY },
          },
        }),
        0.025,
      );
    }
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.eyeHalf)).toBeDefined();
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.eyeHappy)).toBeUndefined();

    for (let i = 0; i < 20; i += 1) {
      resetDraws();
      xyEngine.stepAndRender(
        ctx,
        xyAssets,
        baseState({
          pose: 'idle',
          expression: 'happy',
          debug: {
            enabled: true,
            autoBlink: false,
            autoBreath: false,
            mouseTracking: false,
            autoTalk: false,
            showGuides: false,
            params: { ...DEFAULT_RIG_PARAMS, eyeOpenL: 0.9, eyeOpenR: 0.9 },
            visibility: { ...DEFAULT_LAYER_VISIBILITY },
          },
        }),
        0.025,
      );
    }
    expect(draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.eyeHappy)).toBeDefined();

    // 5) Eri adjust_glasses separates resting-arm lift from raised-arm entry (no simultaneous opaque double-arms)
    //    and pins the elbow without downward detachment
    const eriImages = new Map<string, HTMLImageElement>();
    for (const url of collectManifestUrls(ERI_RIG_MANIFEST)) {
      eriImages.set(url, { __url: url } as unknown as HTMLImageElement);
    }
    const eriAssets: LoadedRigAssets = { images: eriImages, ready: true };
    const eriEngine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    const elbow = ERI_RIG_MANIFEST.foregroundArms!.adjustGlassesPivot!;
    eriEngine.triggerMotion('adjust_glasses');
    for (let i = 0; i < 65; i += 1) {
      resetDraws();
      eriEngine.stepAndRender(
        ctx,
        eriAssets,
        baseState({ pose: 'idle', expression: 'cool', glassesOn: true }),
        0.025,
      );
      const restArm = draws.find((d) => d.url === ERI_RIG_MANIFEST.foregroundArms!.idleRightArm);
      const raisedArm = draws.find((d) => d.url === ERI_RIG_MANIFEST.foregroundArms!.adjustGlasses);
      if (restArm && raisedArm) {
        // Brief handoff only; never two simultaneously high-alpha arms
        expect(Math.min(restArm.alpha, raisedArm.alpha)).toBeLessThan(0.35);
      }
      if (raisedArm) {
        const elbowWorld = applyPoint(raisedArm.matrix, elbow.x, elbow.y);
        // Elbow stays tightly pinned near body elbow (never drops +14px downward!)
        expect(Math.abs(elbowWorld.y - elbow.y)).toBeLessThan(8);
      }
    }
  });

  it('supports live 3-way renderMode hot-switching (classic, canvas-enhanced, webgl-mesh fallback) with telemetry & dispose', () => {
    const { ctx, draws, resetDraws } = createTrackingContext();
    const xyImages = new Map<string, HTMLImageElement>();
    for (const url of collectManifestUrls(XIAOYU_RIG_MANIFEST)) {
      xyImages.set(url, { __url: url } as unknown as HTMLImageElement);
    }
    const xyAssets: LoadedRigAssets = { images: xyImages, ready: true };
    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);

    // 1) Classic baseline
    resetDraws();
    engine.stepAndRender(
      ctx,
      xyAssets,
      baseState({ pose: 'idle', hairstyle: 'long', lampLit: true, renderMode: 'classic' }),
      0.025,
    );
    const classicStats = engine.getRenderStats();
    expect(classicStats.requestedMode).toBe('classic');
    expect(classicStats.renderBackend).toBe('canvas-2d-classic');
    expect(classicStats.fallbackActive).toBe(false);
    expect(classicStats.drawCalls).toBeGreaterThan(0);

    // 2) Track A: Canvas 2D Enhanced (multi-strip hair + jaw shadow + eye micro details + lamp rim)
    resetDraws();
    engine.stepAndRender(
      ctx,
      xyAssets,
      baseState({ pose: 'idle', hairstyle: 'long', lampLit: true, renderMode: 'canvas-enhanced' }),
      0.025,
    );
    const enhancedStats = engine.getRenderStats();
    expect(enhancedStats.requestedMode).toBe('canvas-enhanced');
    expect(enhancedStats.renderBackend).toBe('canvas-2d-enhanced');
    expect(enhancedStats.fallbackActive).toBe(false);
    expect(enhancedStats.drawCalls).toBeGreaterThan(classicStats.drawCalls);
    // 0px facial feature registration remains exact in Track A
    const scleraDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.sclera);
    const eyeRimDraw = draws.find((d) => d.url === XIAOYU_RIG_MANIFEST.head.eyeRim);
    expect(scleraDraw).toBeDefined();
    expect(eyeRimDraw).toBeDefined();
    expect(scleraDraw!.matrix).toEqual(eyeRimDraw!.matrix);

    // 3) Track B: WebGL2 mesh gracefully falls back in jsdom mock context without throwing
    resetDraws();
    engine.stepAndRender(
      ctx,
      xyAssets,
      baseState({ pose: 'idle', hairstyle: 'long', lampLit: true, renderMode: 'webgl-mesh' }),
      0.025,
    );
    const webglFallbackStats = engine.getRenderStats();
    expect(webglFallbackStats.requestedMode).toBe('webgl-mesh');
    expect(webglFallbackStats.fallbackActive).toBe(true);
    expect(webglFallbackStats.renderBackend).toBe('canvas-2d-enhanced');

    // Clean disposal should never throw
    expect(() => engine.dispose()).not.toThrow();
  });
});
