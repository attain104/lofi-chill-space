import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../engines/audioEngine';
import {
  CompanionRigEngine,
  resolveDeskPropState,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import type {
  DeskPropSpec,
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigHitRect,
  RigManifest,
  RigMotionType,
  RigPoseId,
} from '../engines/companionRigTypes';

export type RigHitTarget = 'lamp' | 'companion' | 'notebook' | 'mug' | 'none';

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
  filterCss: string;
  debugOverrides: RigDebugOverrides | null;
  pendingMotion: { id: number; type: RigMotionType } | null;
  deskPropStates?: Record<string, string>;
  unlockedPropIds?: ReadonlySet<string>;
  onHitTarget: (target: RigHitTarget) => void;
  onHitProp?: (prop: DeskPropSpec) => void;
  onHoverTargetChange?: (target: RigHitTarget) => void;
  onFpsUpdate?: (fps: number) => void;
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
    if (!assetUrl || !assets.images.has(assetUrl)) continue;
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
): RigHitTarget {
  const regions = manifest.hitRegions ?? XIAOYU_RIG_MANIFEST.hitRegions!;
  if (inHitRect(rx, ry, regions.lamp)) {
    return 'lamp';
  }
  if (inHitRect(rx, ry, regions.companion)) {
    return 'companion';
  }
  if (inHitRect(rx, ry, regions.notebook)) {
    return 'notebook';
  }
  if (pose !== 'break' && inHitRect(rx, ry, regions.mug)) {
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
  unlockedPropIds?: ReadonlySet<string>,
  deskPropStates?: Record<string, string>,
): { target: RigHitTarget; prop: DeskPropSpec | null } {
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

  const coreTarget = hitTestCoreRigCoords(rx, ry, pose, manifest);
  if (coreTarget !== 'none') return { target: coreTarget, prop: null };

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

export function CompanionRigCanvas({
  manifest = XIAOYU_RIG_MANIFEST,
  assets,
  pose,
  expression,
  hairstyle,
  glassesOn,
  lampLit,
  musicPlaying,
  speaking,
  filterCss,
  debugOverrides,
  pendingMotion,
  deskPropStates,
  unlockedPropIds,
  onHitTarget,
  onHitProp,
  onHoverTargetChange,
  onFpsUpdate,
}: CompanionRigCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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

  const stateRef = useRef({
    pose,
    expression,
    hairstyle,
    glassesOn,
    lampLit,
    musicPlaying,
    speaking,
    debugOverrides,
    deskPropStates,
    unlockedPropIds,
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
    debugOverrides,
    deskPropStates,
    unlockedPropIds,
    hoveredPropId: hoveredProp?.prop.id ?? null,
  };

  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const reactionRef = useRef(0);
  const lastMotionIdRef = useRef<number>(0);
  const fpsCallbackRef = useRef(onFpsUpdate);
  fpsCallbackRef.current = onFpsUpdate;

  // Trigger one-shot motions from debug viewer or app interactions
  useEffect(() => {
    if (!pendingMotion || pendingMotion.id === lastMotionIdRef.current) return;
    lastMotionIdRef.current = pendingMotion.id;
    engineRef.current?.engine.triggerMotion(pendingMotion.type);
    if (
      pendingMotion.type === 'nod' ||
      pendingMotion.type === 'hop' ||
      pendingMotion.type === 'subtle_nod'
    ) {
      reactionRef.current = 1;
    }
  }, [pendingMotion]);

  // Global gentle pointer tracking for natural eye gaze & head 2.5D follow
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      pointerRef.current.x = (e.clientX / w - 0.5) * 2;
      pointerRef.current.y = (e.clientY / h - 0.5) * 2;
      pointerRef.current.active = true;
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

  // Main 60-144 FPS simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !assets.ready) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!engineRef.current || engineRef.current.packId !== manifest.id) {
      engineRef.current = { packId: manifest.id, engine: new CompanionRigEngine(manifest) };
    }
    const { engine } = engineRef.current;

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
    let lastTs = performance.now();
    let fpsFrames = 0;
    let fpsAccum = 0;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      // Decay temporary interaction blush impulse
      if (reactionRef.current > 0.001) {
        reactionRef.current = Math.max(0, reactionRef.current - rawDt * 0.45);
      }

      const s = stateRef.current;
      const speechLevel = audioEngine.getSpeechLevel();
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
          deskPropStates: s.deskPropStates,
          unlockedDeskPropIds: s.unlockedPropIds,
          hoveredPropId: s.hoveredPropId,
          debug: s.debugOverrides,
        },
        rawDt,
      );

      fpsFrames += 1;
      fpsAccum += rawDt;
      if (fpsAccum >= 0.45) {
        fpsCallbackRef.current?.(Math.round(fpsFrames / fpsAccum));
        fpsFrames = 0;
        fpsAccum = 0;
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      mediaQuery?.removeEventListener?.('change', onMotionPrefChange);
    };
  }, [assets, manifest]);

  const toRigPoint = (
    clientX: number,
    clientY: number,
  ): { x: number; y: number; rect: DOMRect } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * manifest.width;
    const y = ((clientY - rect.top) / rect.height) * manifest.height;
    return { x, y, rect };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) {
      setHoverTarget('none');
      setHoveredProp(null);
      return;
    }
    const { target, prop } = resolveHitAtCoords(
      pt.x,
      pt.y,
      pose,
      manifest,
      assets,
      unlockedPropIds,
      deskPropStates,
    );
    setHoverTarget(target);
    if (prop) {
      const cx = ((prop.hitRect.minX + prop.hitRect.maxX) * 0.5 / manifest.width) * pt.rect.width + pt.rect.left;
      const topY = (prop.hitRect.minY / manifest.height) * pt.rect.height + pt.rect.top;
      setHoveredProp({ prop, screenX: cx, screenY: Math.max(44, topY - 8) });
    } else {
      setHoveredProp(null);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) return;
    const { target, prop } = resolveHitAtCoords(
      pt.x,
      pt.y,
      pose,
      manifest,
      assets,
      unlockedPropIds,
      deskPropStates,
    );
    if (prop) {
      onHitProp?.(prop);
      return;
    }
    if (target === 'none') return;
    if (target === 'companion') {
      reactionRef.current = 1;
      engineRef.current?.engine.triggerMotion(
        manifest.behaviorProfile?.defaultOpenChatMotion ?? 'nod',
      );
    } else if (target === 'mug') {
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
      style={{ filter: filterCss, transition: 'filter 500ms ease' }}
    >
      {/* 16:9 bottom-anchored cover stage: wooden desk stays flush & grounded at every aspect ratio */}
      <canvas
        ref={canvasRef}
        width={manifest.width}
        height={manifest.height}
        title={canvasTitle}
        onPointerMove={handleCanvasMove}
        onPointerLeave={() => {
          setHoverTarget('none');
          setHoveredProp(null);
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
}
