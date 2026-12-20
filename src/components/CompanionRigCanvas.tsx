import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { audioEngine } from '../engines/audioEngine';
import {
  CompanionRigEngine,
  estimateRigAssetsMemory,
  hasRigAsset,
  resolveDeskPropState,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type DeskPropSpec,
  type RigActiveBackend,
  type RigDebugOverrides,
  type RigExpressionId,
  type RigHairstyleId,
  type RigHitRect,
  type RigLayerVisibility,
  type RigManifest,
  type RigMotionType,
  type RigParams,
  type RigPoseId,
  type RigRenderMode,
} from '../engines/companionRigTypes';
import { useTimerStore } from '../store';
import {
  getPowerState,
  subscribePowerState,
  type PowerSaveReason,
} from '../utils/powerMode';
import { getVisibilityState, subscribeVisibility } from '../utils/visibility';

export type RigHitTarget = 'lamp' | 'companion' | 'notebook' | 'mug' | 'none';

export interface RigPerfSnapshot {
  fps: number;
  targetFps: number;
  drawMsAvg: number;
  drawMsP95: number;
  bitmapCount: number;
  fallbackImageCount: number;
  estimatedVramMb: number;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  lowPower: boolean;
  powerReason: PowerSaveReason;
  renderMode: RigRenderMode;
  renderBackend: RigActiveBackend;
  meshVertices: number;
  drawCalls: number;
  fallbackActive: boolean;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

function readJsHeapMb(): { usedMb: number | null; limitMb: number | null } {
  if (typeof performance === 'undefined') return { usedMb: null, limitMb: null };
  const mem = (performance as PerformanceWithMemory).memory;
  if (!mem || !Number.isFinite(mem.usedJSHeapSize) || !Number.isFinite(mem.jsHeapSizeLimit)) {
    return { usedMb: null, limitMb: null };
  }
  return {
    usedMb: Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 10) / 10,
    limitMb: Math.round((mem.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10,
  };
}

interface CompanionRigCanvasProps {
  manifest?: RigManifest;
  assets: LoadedRigAssets;
  pose: RigPoseId;
  expression: RigExpressionId;
  hairstyle: RigHairstyleId;
  glassesOn: boolean;
  lampLit: boolean;
  musicPlaying: boolean;
  speaking: boolean;
  isIdle?: boolean;
  renderMode?: RigRenderMode;
  filterCss: string;
  debugOverrides: RigDebugOverrides | null;
  pendingMotion: { id: number; type: RigMotionType; packId?: string } | null;
  deskPropStates?: Record<string, string>;
  unlockedPropIds?: ReadonlySet<string>;
  timerProgress?: number | null;
  snapshotGetterRef?: MutableRefObject<(() => RigParams) | null>;
  onHitTarget: (target: RigHitTarget) => void;
  onHitProp?: (prop: DeskPropSpec) => void;
  onHoverTargetChange?: (target: RigHitTarget) => void;
  onFpsUpdate?: (fps: number) => void;
  onPerfUpdate?: (snapshot: RigPerfSnapshot) => void;
}

function inHitRect(rx: number, ry: number, rect: RigHitRect): boolean {
  return rx >= rect.minX && rx <= rect.maxX && ry >= rect.minY && ry <= rect.maxY;
}

function hitTestDeskPropLayer(
  rx: number,
  ry: number,
  manifest: RigManifest,
  assets: LoadedRigAssets,
  layer: 'front-desk' | 'behind-body',
  unlockedPropIds?: ReadonlySet<string>,
  deskPropStates?: Record<string, string>,
): DeskPropSpec | null {
  const props = manifest.deskProps;
  if (!props || props.length === 0) return null;
  for (let i = props.length - 1; i >= 0; i -= 1) {
    const prop = props[i];
    if (!prop || prop.layer !== layer) continue;
    const isUnlocked = unlockedPropIds
      ? unlockedPropIds.has(prop.id)
      : !prop.unlockMilestoneId;
    if (!isUnlocked) continue;
    const stateKey = resolveDeskPropState(prop, manifest.id, deskPropStates);
    const assetUrl = prop.stateAssets[stateKey] ?? prop.stateAssets[prop.defaultState];
    if (!assetUrl || !hasRigAsset(assets, assetUrl)) continue;
    if (inHitRect(rx, ry, prop.hitRect)) {
      return prop;
    }
  }
  return null;
}

/**
 * Resolve exact logical hit regions from the active manifest so clicks on the lamp,
 * companion, notebook, or mug remain pixel-accurate across theme packs and aspect ratios.
 */
function hitTestCoreRigCoords(
  rx: number,
  ry: number,
  pose: RigPoseId,
  manifest: RigManifest,
  assets: LoadedRigAssets,
  vis: RigLayerVisibility,
): RigHitTarget {
  const regions = manifest.hitRegions ?? XIAOYU_RIG_MANIFEST.hitRegions!;
  if (vis.lamp && inHitRect(rx, ry, regions.lamp)) {
    return 'lamp';
  }
  if ((vis.body || vis.headBase) && inHitRect(rx, ry, regions.companion)) {
    return 'companion';
  }
  if (vis.roomDesk && inHitRect(rx, ry, regions.notebook)) {
    return 'notebook';
  }
  const hasBreakBody = hasRigAsset(assets, manifest.bodies.break);
  const deskMugVisible = vis.mugDesk && !(pose === 'break' && hasBreakBody);
  if (deskMugVisible && inHitRect(rx, ry, regions.mug)) {
    return 'mug';
  }
  return 'none';
}

function resolveHitAtCoords(
  rx: number,
  ry: number,
  pose: RigPoseId,
  manifest: RigManifest,
  assets: LoadedRigAssets,
  vis: RigLayerVisibility,
  unlockedPropIds?: ReadonlySet<string>,
  deskPropStates?: Record<string, string>,
): { target: RigHitTarget; prop: DeskPropSpec | null } {
  if (vis.roomDesk) {
    const frontProp = hitTestDeskPropLayer(
      rx,
      ry,
      manifest,
      assets,
      'front-desk',
      unlockedPropIds,
      deskPropStates,
    );
    if (frontProp) return { target: 'none', prop: frontProp };
  }

  const coreTarget = hitTestCoreRigCoords(rx, ry, pose, manifest, assets, vis);
  if (coreTarget !== 'none') return { target: coreTarget, prop: null };

  if (vis.roomDesk) {
    const backProp = hitTestDeskPropLayer(
      rx,
      ry,
      manifest,
      assets,
      'behind-body',
      unlockedPropIds,
      deskPropStates,
    );
    if (backProp) return { target: 'none', prop: backProp };
  }

  return { target: 'none', prop: null };
}

function buildHitTitles(manifest: RigManifest): Record<RigHitTarget, string | undefined> {
  const name = manifest.characterName || '伙伴';
  const lamp = manifest.lampLabel || '台灯';
  return {
    lamp: `点击开关${lamp}`,
    companion: `和${name}聊两句 / 轻触互动`,
    notebook: `和${name}互动聊聊`,
    mug: '摸摸刚泡好的热饮',
    none: undefined,
  };
}

function buildPropTitle(
  prop: DeskPropSpec,
  packId: string,
  deskPropStates?: Record<string, string>,
): string {
  const stateKey = resolveDeskPropState(prop, packId, deskPropStates);
  const stateLabel = prop.stateLabels?.[stateKey];
  return stateLabel
    ? `${prop.label}（${stateLabel}）· ${prop.description}`
    : `${prop.label} · ${prop.description}`;
}

function readLivePomodoroProgress(): number | null {
  const t = useTimerStore.getState();
  if (
    t.settings.mode !== 'pomodoro' ||
    t.phase !== 'focus' ||
    (t.status !== 'running' && t.status !== 'paused')
  ) {
    return null;
  }
  const total =
    t.plannedDurationSec > 0
      ? t.plannedDurationSec
      : Math.max(60, t.settings.pomodoroMinutes * 60);
  return Math.min(1, Math.max(0, (total - t.remainingSec) / total));
}

export const CompanionRigCanvas = memo(function CompanionRigCanvas({
  manifest = XIAOYU_RIG_MANIFEST,
  assets,
  pose,
  expression,
  hairstyle,
  glassesOn,
  lampLit,
  musicPlaying,
  speaking,
  isIdle = false,
  renderMode = 'classic',
  filterCss,
  debugOverrides,
  pendingMotion,
  deskPropStates,
  unlockedPropIds,
  timerProgress,
  snapshotGetterRef,
  onHitTarget,
  onHitProp,
  onHoverTargetChange,
  onFpsUpdate,
  onPerfUpdate,
}: CompanionRigCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const engineRef = useRef<{ packId: string; engine: CompanionRigEngine } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<RigHitTarget>('none');
  const [hoveredProp, setHoveredProp] = useState<{
    prop: DeskPropSpec;
    screenX: number;
    screenY: number;
  } | null>(null);

  useEffect(() => {
    onHoverTargetChange?.(hoverTarget);
  }, [hoverTarget, onHoverTargetChange]);

  useEffect(() => {
    setHoverTarget('none');
    setHoveredProp(null);
  }, [manifest.id]);

  // Dispose GPU / offscreen engine resources strictly on component unmount
  useEffect(() => {
    return () => {
      engineRef.current?.engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Invalidate cached canvas bounding rect only on viewport resize instead of reading layout every pointermove
  useEffect(() => {
    const invalidate = () => {
      cachedRectRef.current = null;
    };
    window.addEventListener('resize', invalidate, { passive: true });
    return () => window.removeEventListener('resize', invalidate);
  }, []);

  const stateRef = useRef({
    pose,
    expression,
    hairstyle,
    glassesOn,
    lampLit,
    musicPlaying,
    speaking,
    isIdle,
    renderMode,
    debugOverrides,
    deskPropStates,
    unlockedPropIds,
    timerProgress,
    hoveredPropId: hoveredProp?.prop.id ?? null,
  });
  stateRef.current = {
    pose,
    expression,
    hairstyle,
    glassesOn,
    lampLit,
    musicPlaying,
    speaking,
    isIdle,
    renderMode,
    debugOverrides,
    deskPropStates,
    unlockedPropIds,
    timerProgress,
    hoveredPropId: hoveredProp?.prop.id ?? null,
  };

  const pointerRef = useRef({ x: 0, y: 0, active: false, lastMoveMs: 0 });
  const propFlipAtRef = useRef<Record<string, number>>({});
  const reactionRef = useRef(0);
  const lastMotionIdRef = useRef<number>(0);
  const queuedMotionRef = useRef<{ id: number; type: RigMotionType; packId?: string } | null>(null);
  const motionBoostUntilRef = useRef<number>(0);
  const fpsCallbackRef = useRef(onFpsUpdate);
  fpsCallbackRef.current = onFpsUpdate;
  const perfCallbackRef = useRef(onPerfUpdate);
  perfCallbackRef.current = onPerfUpdate;

  // Expose live smoothed rig snapshot for RigDebugPanel JSON export
  useEffect(() => {
    if (!snapshotGetterRef) return;
    snapshotGetterRef.current = () =>
      engineRef.current?.engine.getSnapshotParams() ?? { ...DEFAULT_RIG_PARAMS };
    return () => {
      snapshotGetterRef.current = null;
    };
  }, [snapshotGetterRef]);

  // Trigger one-shot motions from debug viewer or app interactions — queue safely if engine isn't created yet
  useEffect(() => {
    if (!pendingMotion || pendingMotion.id === lastMotionIdRef.current) return;
    lastMotionIdRef.current = pendingMotion.id;
    motionBoostUntilRef.current = performance.now() + 2600;

    const current = engineRef.current;
    if (current && (!pendingMotion.packId || current.packId === pendingMotion.packId)) {
      current.engine.triggerMotion(pendingMotion.type);
      queuedMotionRef.current = null;
    } else {
      queuedMotionRef.current = pendingMotion;
    }

    if (
      (manifest.behaviorProfile?.reactionBlushScale ?? 0) > 0 &&
      (pendingMotion.type === 'nod' ||
        pendingMotion.type === 'hop' ||
        pendingMotion.type === 'subtle_nod')
    ) {
      reactionRef.current = 1;
    }
  }, [pendingMotion, manifest]);

  // Global gentle pointer tracking for natural eye gaze & head 2.5D follow
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      pointerRef.current.x = (e.clientX / w - 0.5) * 2;
      pointerRef.current.y = (e.clientY / h - 0.5) * 2;
      pointerRef.current.active = true;
      pointerRef.current.lastMoveMs = performance.now();
    };
    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
    };
  }, []);

  // Main adaptive simulation & render loop (0fps when hidden/pet-mode, 30fps calm/unfocused, 60fps active)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !assets.ready) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!engineRef.current || engineRef.current.packId !== manifest.id) {
      engineRef.current?.engine.dispose();
      engineRef.current = { packId: manifest.id, engine: new CompanionRigEngine(manifest) };
    }
    const { engine } = engineRef.current;
    // Flush any motion triggered before the engine was initialized or during pack switch
    const queued = queuedMotionRef.current;
    if (queued && (!queued.packId || queued.packId === manifest.id)) {
      engine.triggerMotion(queued.type);
      motionBoostUntilRef.current = performance.now() + 2600;
      queuedMotionRef.current = null;
    }
    const hasHourglassProp = Boolean(
      manifest.deskProps?.some((prop) => prop.ambientEffect === 'hourglass-sand'),
    );

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(mediaQuery?.matches);
    const onMotionPrefChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
    };
    mediaQuery?.addEventListener?.('change', onMotionPrefChange);

    let rafId = 0;
    let disposed = false;
    let visState = getVisibilityState();
    let powerState = getPowerState();
    let lastRenderTs = performance.now();
    let lastLampLit = stateRef.current.lampLit;
    let lampTransitionUntil = 0;
    let lastRenderMode = stateRef.current.renderMode;
    let modeSwitchBoostUntil = 0;
    let fpsFrames = 0;
    let fpsAccum = 0;
    const drawSamplesMs: number[] = [];
    const assetMemEstimate = estimateRigAssetsMemory(assets, manifest);

    const scheduleNext = () => {
      if (disposed || visState.hidden || rafId !== 0) return;
      rafId = window.requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = (now: number) => {
      rafId = 0;
      if (disposed || visState.hidden) return;

      const s = stateRef.current;
      let renderModeFlipped = false;
      if (s.renderMode !== lastRenderMode) {
        lastRenderMode = s.renderMode;
        modeSwitchBoostUntil = now + 500;
        drawSamplesMs.length = 0;
        fpsFrames = 0;
        fpsAccum = 0;
        renderModeFlipped = true;
      }
      if (s.lampLit !== lastLampLit) {
        lastLampLit = s.lampLit;
        lampTransitionUntil = now + 1200;
      }

      const pointerRecentlyMoved =
        pointerRef.current.active && now - pointerRef.current.lastMoveMs < 1800;
      const isHighActivity =
        Boolean(s.debugOverrides?.enabled) ||
        s.speaking ||
        pointerRecentlyMoved ||
        reactionRef.current > 0.01 ||
        now < motionBoostUntilRef.current ||
        now < lampTransitionUntil ||
        now < modeSwitchBoostUntil ||
        s.hoveredPropId !== null ||
        engine.needsHighFramerate();

      // Refresh-rate-friendly gating:
      // - Low-power eco mode: 32ms (~30fps) active / 64ms (~15fps) calm or unfocused (continuous, never frozen)
      // - Normal high activity / blink / motion: 12ms floor (full 60fps on 60Hz, 75fps on 75Hz, 60-72fps on 120/144Hz)
      // - Normal calm / idle / unfocused / reduced-motion: ~30fps power-saving cadence
      const targetIntervalMs = powerState.lowPower
        ? isHighActivity && visState.focused
          ? 32
          : 64
        : prefersReducedMotion || !visState.focused || (s.isIdle && !isHighActivity)
          ? 28
          : isHighActivity
            ? 12
            : 28;
      const targetFps = powerState.lowPower
        ? targetIntervalMs <= 36
          ? 30
          : 15
        : targetIntervalMs <= 16
          ? 60
          : 30;

      const elapsedMs = now - lastRenderTs;
      if (!renderModeFlipped && elapsedMs < targetIntervalMs) {
        scheduleNext();
        return;
      }

      const realElapsedSec = Math.min(1, Math.max(0.001, elapsedMs / 1000));
      const rawDt = Math.min(0.05, realElapsedSec);
      lastRenderTs = now;

      // Sample audio speech RMS ONLY on rendered frames (never on skipped high-Hz rAF ticks)
      const speechLevel = audioEngine.getSpeechLevel();

      // Decay temporary interaction blush impulse
      if (reactionRef.current > 0.001) {
        reactionRef.current = Math.max(0, reactionRef.current - rawDt * 0.45);
      }

      const resolvedTimerProgress =
        s.timerProgress !== undefined
          ? s.timerProgress
          : hasHourglassProp
            ? readLivePomodoroProgress()
            : null;

      const measureDraw = Boolean(perfCallbackRef.current);
      const drawStart = measureDraw ? performance.now() : 0;

      engine.stepAndRender(
        ctx,
        assets,
        {
          pose: s.pose,
          expression: s.expression,
          hairstyle: s.hairstyle,
          glassesOn: s.glassesOn,
          lampLit: s.lampLit,
          musicPlaying: s.musicPlaying,
          speaking: s.speaking,
          speechLevel,
          pointerX: pointerRef.current.x,
          pointerY: pointerRef.current.y,
          pointerActive: pointerRef.current.active,
          reactionBoost: reactionRef.current,
          reducedMotion: prefersReducedMotion,
          lowPower: powerState.lowPower,
          renderMode: s.renderMode,
          deskPropStates: s.deskPropStates,
          unlockedDeskPropIds: s.unlockedPropIds,
          hoveredPropId: s.hoveredPropId,
          propFlipAtMs: propFlipAtRef.current,
          timerProgress: resolvedTimerProgress,
          debug: s.debugOverrides,
        },
        rawDt,
      );

      if (measureDraw) {
        drawSamplesMs.push(Math.max(0, performance.now() - drawStart));
      }

      if (fpsCallbackRef.current || perfCallbackRef.current) {
        fpsFrames += 1;
        fpsAccum += realElapsedSec;
        if (fpsAccum >= 0.45) {
          const measuredFps = Math.round(fpsFrames / fpsAccum);
          fpsCallbackRef.current?.(measuredFps);
          if (perfCallbackRef.current) {
            let drawMsAvg = 0;
            let drawMsP95 = 0;
            if (drawSamplesMs.length > 0) {
              let sum = 0;
              for (const ms of drawSamplesMs) sum += ms;
              drawMsAvg = Math.round((sum / drawSamplesMs.length) * 100) / 100;
              drawSamplesMs.sort((a, b) => a - b);
              const p95Idx = Math.min(
                drawSamplesMs.length - 1,
                Math.floor((drawSamplesMs.length - 1) * 0.95),
              );
              drawMsP95 = Math.round((drawSamplesMs[p95Idx] ?? 0) * 100) / 100;
            }
            const heap = readJsHeapMb();
            const renderStats = engine.getRenderStats();
            perfCallbackRef.current({
              fps: measuredFps,
              targetFps,
              drawMsAvg,
              drawMsP95,
              bitmapCount: assetMemEstimate.bitmapCount,
              fallbackImageCount: assetMemEstimate.fallbackImageCount,
              estimatedVramMb:
                Math.round((assetMemEstimate.estimatedRgbaBytes / (1024 * 1024)) * 10) / 10,
              jsHeapUsedMb: heap.usedMb,
              jsHeapLimitMb: heap.limitMb,
              lowPower: powerState.lowPower,
              powerReason: powerState.reason,
              renderMode: renderStats.requestedMode,
              renderBackend: renderStats.renderBackend,
              meshVertices: renderStats.meshVertices,
              drawCalls: renderStats.drawCalls,
              fallbackActive: renderStats.fallbackActive,
            });
          }
          fpsFrames = 0;
          fpsAccum = 0;
          drawSamplesMs.length = 0;
        }
      }

      scheduleNext();
    };

    const unsubVisibility = subscribeVisibility((nextVis) => {
      const wasHidden = visState.hidden;
      visState = nextVis;
      if (nextVis.hidden) {
        stopLoop();
      } else if (wasHidden) {
        lastRenderTs = performance.now();
        fpsFrames = 0;
        fpsAccum = 0;
        drawSamplesMs.length = 0;
        scheduleNext();
      }
    });

    const unsubPower = subscribePowerState((nextPower) => {
      powerState = nextPower;
    });

    if (!visState.hidden) {
      scheduleNext();
    }

    return () => {
      disposed = true;
      stopLoop();
      unsubVisibility();
      unsubPower();
      mediaQuery?.removeEventListener?.('change', onMotionPrefChange);
    };
  }, [assets, manifest]);

  const toRigPoint = (
    clientX: number,
    clientY: number,
  ): { x: number; y: number; rect: DOMRect } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = cachedRectRef.current ?? canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    cachedRectRef.current = rect;
    const x = ((clientX - rect.left) / rect.width) * manifest.width;
    const y = ((clientY - rect.top) / rect.height) * manifest.height;
    return { x, y, rect };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) {
      setHoverTarget((prev) => (prev === 'none' ? prev : 'none'));
      setHoveredProp((prev) => (prev === null ? prev : null));
      return;
    }
    const vis = debugOverrides?.visibility ?? DEFAULT_LAYER_VISIBILITY;
    const { target, prop } = resolveHitAtCoords(
      pt.x,
      pt.y,
      pose,
      manifest,
      assets,
      vis,
      unlockedPropIds,
      deskPropStates,
    );
    setHoverTarget((prev) => (prev === target ? prev : target));
    if (prop) {
      const cx = Math.round(
        (((prop.hitRect.minX + prop.hitRect.maxX) * 0.5) / manifest.width) * pt.rect.width +
          pt.rect.left,
      );
      const topY = Math.round(
        Math.max(44, (prop.hitRect.minY / manifest.height) * pt.rect.height + pt.rect.top - 8),
      );
      setHoveredProp((prev) =>
        prev && prev.prop.id === prop.id && prev.screenX === cx && prev.screenY === topY
          ? prev
          : { prop, screenX: cx, screenY: topY },
      );
    } else {
      setHoveredProp((prev) => (prev === null ? prev : null));
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) return;
    const vis = debugOverrides?.visibility ?? DEFAULT_LAYER_VISIBILITY;
    const { target, prop } = resolveHitAtCoords(
      pt.x,
      pt.y,
      pose,
      manifest,
      assets,
      vis,
      unlockedPropIds,
      deskPropStates,
    );
    if (prop) {
      if (prop.ambientEffect === 'hourglass-sand') {
        propFlipAtRef.current[prop.id] = Date.now();
        motionBoostUntilRef.current = performance.now() + 1000;
      }
      onHitProp?.(prop);
      return;
    }
    if (target === 'none') return;
    if (target === 'companion') {
      if ((manifest.behaviorProfile?.reactionBlushScale ?? 0) > 0) {
        reactionRef.current = 1;
      }
      motionBoostUntilRef.current = performance.now() + 2600;
      engineRef.current?.engine.triggerMotion(
        manifest.behaviorProfile?.defaultOpenChatMotion ?? 'nod',
      );
    } else if (target === 'mug') {
      motionBoostUntilRef.current = performance.now() + 2400;
      engineRef.current?.engine.triggerMotion('breeze');
    }
    onHitTarget(target);
  };

  const canvasTitle = hoveredProp
    ? buildPropTitle(hoveredProp.prop, manifest.id, deskPropStates)
    : buildHitTitles(manifest)[hoverTarget];

  const hoveredPropStateLabel = hoveredProp
    ? hoveredProp.prop.stateLabels?.[
        resolveDeskPropState(hoveredProp.prop, manifest.id, deskPropStates)
      ]
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[10] pointer-events-none overflow-hidden flex items-end justify-center"
      style={{
        filter: filterCss !== 'none' ? filterCss : undefined,
        transition: 'filter 500ms ease',
      }}
    >
      {/* 16:9 bottom-anchored cover stage: wooden desk stays flush & grounded at every aspect ratio */}
      <canvas
        ref={canvasRef}
        width={manifest.width}
        height={manifest.height}
        title={canvasTitle}
        onPointerMove={handleCanvasMove}
        onPointerLeave={() => {
          setHoverTarget((prev) => (prev === 'none' ? prev : 'none'));
          setHoveredProp((prev) => (prev === null ? prev : null));
        }}
        onClick={handleCanvasClick}
        className={`pointer-events-auto select-none shrink-0 ${
          hoverTarget !== 'none' || hoveredProp ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{
          width: 'max(100vw, calc(100vh * 16 / 9))',
          height: 'max(100vh, calc(100vw * 9 / 16))',
        }}
      />

      {/* Subtle semantic-token hover tooltip above interactive desk props */}
      {hoveredProp && (
        <div
          role="tooltip"
          className="fixed z-[16] pointer-events-none -translate-x-1/2 -translate-y-full rounded-full border border-edge bg-surface/92 px-2.5 py-1 text-[11px] text-ink shadow-cs-1 backdrop-blur-md whitespace-nowrap"
          style={{ left: `${hoveredProp.screenX}px`, top: `${hoveredProp.screenY}px` }}
        >
          <span className="font-medium">{hoveredProp.prop.label}</span>
          {hoveredPropStateLabel && (
            <span className="ml-1.5 text-muted">· {hoveredPropStateLabel}</span>
          )}
        </div>
      )}
    </div>
  );
});
