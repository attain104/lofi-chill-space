import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../engines/audioEngine';
import {
  CompanionRigEngine,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import type {
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigHitRect,
  RigManifest,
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
  pendingMotion: { id: number; type: 'nod' | 'tilt' | 'hop' | 'breeze' } | null;
  onHitTarget: (target: RigHitTarget) => void;
  onHoverTargetChange?: (target: RigHitTarget) => void;
  onFpsUpdate?: (fps: number) => void;
}

function inHitRect(rx: number, ry: number, rect: RigHitRect): boolean {
  return rx >= rect.minX && rx <= rect.maxX && ry >= rect.minY && ry <= rect.maxY;
}

/**
 * Resolve exact logical hit regions from the active manifest so clicks on the lamp,
 * companion, notebook, or mug remain pixel-accurate across theme packs and aspect ratios.
 */
function hitTestRigCoords(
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
  onHitTarget,
  onHoverTargetChange,
  onFpsUpdate,
}: CompanionRigCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<{ packId: string; engine: CompanionRigEngine } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<RigHitTarget>('none');

  useEffect(() => {
    onHoverTargetChange?.(hoverTarget);
  }, [hoverTarget, onHoverTargetChange]);

  const stateRef = useRef({
    pose,
    expression,
    hairstyle,
    glassesOn,
    lampLit,
    musicPlaying,
    speaking,
    debugOverrides,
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
    if (pendingMotion.type === 'nod' || pendingMotion.type === 'hop') {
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

  const toRigPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * manifest.width;
    const y = ((clientY - rect.top) / rect.height) * manifest.height;
    return { x, y };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) {
      setHoverTarget('none');
      return;
    }
    setHoverTarget(hitTestRigCoords(pt.x, pt.y, pose, manifest));
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) return;
    const hit = hitTestRigCoords(pt.x, pt.y, pose, manifest);
    if (hit === 'none') return;
    if (hit === 'companion') {
      reactionRef.current = 1;
      engineRef.current?.engine.triggerMotion('nod');
    } else if (hit === 'mug') {
      engineRef.current?.engine.triggerMotion('breeze');
    }
    onHitTarget(hit);
  };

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
        title={buildHitTitles(manifest)[hoverTarget]}
        onPointerMove={handleCanvasMove}
        onPointerLeave={() => setHoverTarget('none')}
        onClick={handleCanvasClick}
        className={`pointer-events-auto select-none shrink-0 ${
          hoverTarget !== 'none' ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{
          width: 'max(100vw, calc(100vh * 16 / 9))',
          height: 'max(100vh, calc(100vw * 9 / 16))',
        }}
      />
    </div>
  );
}
