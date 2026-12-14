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
  RigPoseId,
} from '../engines/companionRigTypes';

export type RigHitTarget = 'lamp' | 'companion' | 'notebook' | 'mug' | 'none';

interface CompanionRigCanvasProps {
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

/**
 * Resolve exact 1344x756 logical hit regions so clicks on the lamp, Xiaoyu,
 * notebook, or mug remain 100% pixel-accurate regardless of window aspect ratio.
 */
function hitTestRigCoords(rx: number, ry: number, pose: RigPoseId): RigHitTarget {
  // Brass desk lamp on left
  if (rx >= 150 && rx <= 368 && ry >= 360 && ry <= 705) {
    return 'lamp';
  }
  // Xiaoyu head & torso center
  if (rx >= 460 && rx <= 885 && ry >= 85 && ry <= 665) {
    return 'companion';
  }
  // Open notebook in front
  if (rx >= 310 && rx <= 615 && ry >= 640 && ry <= 748) {
    return 'notebook';
  }
  // Ceramic tea mug on right (only when sitting on desk)
  if (pose !== 'break' && rx >= 915 && rx <= 1050 && ry >= 600 && ry <= 725) {
    return 'mug';
  }
  return 'none';
}

const HIT_TITLES: Record<RigHitTarget, string | undefined> = {
  lamp: '点击开关书桌台灯',
  companion: '和小屿聊两句 / 轻触互动',
  notebook: '翻看笔记与小屿聊聊',
  mug: '摸摸刚泡好的热茶',
  none: undefined,
};

export function CompanionRigCanvas({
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
  const engineRef = useRef<CompanionRigEngine | null>(null);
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
    engineRef.current?.triggerMotion(pendingMotion.type);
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

    if (!engineRef.current) {
      engineRef.current = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    }
    const engine = engineRef.current;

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
  }, [assets]);

  const toRigPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * XIAOYU_RIG_MANIFEST.width;
    const y = ((clientY - rect.top) / rect.height) * XIAOYU_RIG_MANIFEST.height;
    return { x, y };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) {
      setHoverTarget('none');
      return;
    }
    setHoverTarget(hitTestRigCoords(pt.x, pt.y, pose));
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toRigPoint(e.clientX, e.clientY);
    if (!pt) return;
    const hit = hitTestRigCoords(pt.x, pt.y, pose);
    if (hit === 'none') return;
    if (hit === 'companion') {
      reactionRef.current = 1;
      engineRef.current?.triggerMotion('nod');
    } else if (hit === 'mug') {
      engineRef.current?.triggerMotion('breeze');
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
        width={XIAOYU_RIG_MANIFEST.width}
        height={XIAOYU_RIG_MANIFEST.height}
        title={HIT_TITLES[hoverTarget]}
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
