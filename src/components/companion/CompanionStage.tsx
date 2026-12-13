import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { CompanionDialogue } from '../../config/companionDialogues';
import type { ThemePalette } from '../../config/themes';
import {
  preloadRigAssets,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../../engines/companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type RigDebugOverrides,
  type RigExpressionId,
  type RigHairstyleId,
  type RigPoseId,
} from '../../engines/companionRigTypes';
import { useSpaceStore } from '../../store';
import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  DeskLampMode,
  SpaceTheme,
  TimerMode,
} from '../../types';
import { CompanionRigCanvas, type RigHitTarget } from '../CompanionRigCanvas';
import { CompanionBubble } from './CompanionBubble';
import { useCompanionDialogue } from './useCompanionDialogue';

const LazyRigDebugPanel = lazy(() => import('../RigDebugPanel'));

export interface CompanionStageProps {
  visible: boolean;
  palette: ThemePalette;
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  deskLampMode: DeskLampMode;
  musicPlaying: boolean;
  isIdle: boolean;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  /** External ephemeral dialogue (e.g., focus start or To-Do completion) */
  whisperEvent: CompanionDialogue | null;
  onToggleLamp: (nextLit: boolean) => void;
  onBreakReply?: () => void;
}

function resolveLampLit(
  mode: DeskLampMode,
  theme: SpaceTheme,
  sceneId: BuiltinBackgroundId,
): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  const hour = new Date().getHours();
  return (
    theme === 'dusk' ||
    theme === 'night' ||
    sceneId === 'starlit-horizon' ||
    sceneId === 'hearth-cabin' ||
    hour >= 19 ||
    hour < 6
  );
}

function readInitialRigDebugFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('rigDebug') === '1';
  } catch {
    return false;
  }
}

export const CompanionStage = memo(function CompanionStage({
  visible,
  palette,
  theme,
  presetId,
  sceneId,
  deskLampMode,
  musicPlaying,
  isIdle,
  timerMode,
  timerStatus,
  timerPhase,
  whisperEvent,
  onToggleLamp,
  onBreakReply,
}: CompanionStageProps) {
  const [assets, setAssets] = useState<LoadedRigAssets>({ images: new Map(), ready: false });
  const hairstyle = useSpaceStore((s) => s.settings.companionHairstyle);
  const glassesOn = useSpaceStore((s) => s.settings.companionGlasses);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);

  // Live2D-style Rig Viewer debug drawer (open via ?rigDebug=1, Ctrl+Shift+L, or subtle pill)
  const [debugOpen, setDebugOpen] = useState<boolean>(readInitialRigDebugFlag);
  const [debugPoseOverride, setDebugPoseOverride] = useState<RigPoseId | null>(null);
  const [debugExprOverride, setDebugExprOverride] = useState<RigExpressionId | null>(null);
  const [debugOverrides, setDebugOverrides] = useState<RigDebugOverrides>(() => ({
    enabled: false,
    autoBlink: true,
    autoBreath: true,
    mouseTracking: true,
    autoTalk: false,
    params: { ...DEFAULT_RIG_PARAMS },
    visibility: { ...DEFAULT_LAYER_VISIBILITY, glasses: true },
  }));
  const [fps, setFps] = useState<number>(60);
  const [pendingMotion, setPendingMotion] = useState<{
    id: number;
    type: 'nod' | 'tilt' | 'hop' | 'breeze';
  } | null>(null);
  const motionSeqRef = useRef<number>(1);

  const triggerMotion = useCallback((type: 'nod' | 'tilt' | 'hop' | 'breeze') => {
    motionSeqRef.current += 1;
    setPendingMotion({ id: motionSeqRef.current, type });
  }, []);

  // Preload all 0px-aligned RGBA WebP rig layers once
  useEffect(() => {
    let active = true;
    void preloadRigAssets(XIAOYU_RIG_MANIFEST).then((loaded) => {
      if (active) setAssets(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcut Ctrl+Shift+L toggles the Live2D-Style Rig Viewer (ignored when hidden)
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setDebugOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  const isBreakActive =
    timerMode === 'pomodoro' &&
    timerPhase === 'break' &&
    (timerStatus === 'running' || timerStatus === 'paused');

  const isDoze = isIdle && timerStatus !== 'running' && !isBreakActive;
  const isFocusRunning = timerStatus === 'running' && !isBreakActive;
  const autoPose: RigPoseId = isBreakActive
    ? 'break'
    : isDoze
      ? 'doze'
      : isFocusRunning
        ? 'focus'
        : 'idle';

  const activePose: RigPoseId = debugOpen && debugPoseOverride ? debugPoseOverride : autoPose;
  const lampLit = resolveLampLit(deskLampMode, theme, sceneId);

  const {
    activeBubble,
    replyText,
    bubbleSticky,
    speaking,
    voiceRuntime,
    handleOpenChat,
    handleChooseReply,
    handleToggleSpeak,
    handleCloseBubble,
  } = useCompanionDialogue({
    visible,
    isBreakActive,
    theme,
    presetId,
    sceneId,
    musicPlaying,
    whisperEvent,
    onTriggerMotion: triggerMotion,
    onBreakReply,
  });

  const autoExpression: RigExpressionId = useMemo(() => {
    if (isDoze) return 'sleepy';
    if (replyText) return 'happy';
    if (activeBubble) return isBreakActive ? 'happy' : 'blush';
    if (isBreakActive) return 'happy';
    return 'calm';
  }, [isDoze, replyText, activeBubble, isBreakActive]);

  const activeExpression: RigExpressionId =
    debugOpen && debugExprOverride ? debugExprOverride : autoExpression;

  const loadedBodyPoses = useMemo(() => {
    const set = new Set<RigPoseId>();
    for (const [poseKey, url] of Object.entries(XIAOYU_RIG_MANIFEST.bodies) as Array<
      [RigPoseId, string]
    >) {
      if (assets.images.has(url)) set.add(poseKey);
    }
    return set;
  }, [assets]);

  const loadedHairstyles = useMemo(() => {
    const set = new Set<RigHairstyleId>();
    for (const [hairKey, spec] of Object.entries(XIAOYU_RIG_MANIFEST.hairstyles) as Array<
      [RigHairstyleId, (typeof XIAOYU_RIG_MANIFEST.hairstyles)[RigHairstyleId]]
    >) {
      if (assets.images.has(spec.back)) set.add(hairKey);
    }
    return set;
  }, [assets]);

  const handleHitTarget = useCallback(
    (target: RigHitTarget) => {
      if (target === 'lamp') {
        onToggleLamp(!lampLit);
      } else if (target === 'companion' || target === 'notebook' || target === 'mug') {
        handleOpenChat();
      }
    },
    [lampLit, onToggleLamp, handleOpenChat],
  );

  if (!visible) return null;

  const companionFilter =
    theme === 'night'
      ? lampLit
        ? 'brightness(0.92) saturate(0.96)'
        : 'brightness(0.74) saturate(0.86)'
      : theme === 'dusk'
        ? lampLit
          ? 'brightness(0.98)'
          : 'brightness(0.85)'
        : 'none';

  return (
    <>
      {/* Full-bleed grounded 16:9 study desk + 2.5D Live2D-style Xiaoyu */}
      <CompanionRigCanvas
        assets={assets}
        pose={activePose}
        expression={activeExpression}
        hairstyle={hairstyle}
        glassesOn={glassesOn}
        lampLit={lampLit}
        musicPlaying={musicPlaying}
        speaking={speaking}
        filterCss={companionFilter}
        debugOverrides={debugOpen ? debugOverrides : null}
        pendingMotion={pendingMotion}
        onHitTarget={handleHitTarget}
        onFpsUpdate={debugOpen ? setFps : undefined}
      />

      {/* Subtle music floating notes near Xiaoyu when Lo-Fi plays */}
      {musicPlaying && activePose !== 'doze' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[12] pointer-events-none select-none overflow-hidden"
        >
          <span
            className="cs-note-float font-serif absolute left-[58.5%] top-[20%] text-base drop-shadow"
            style={{ color: palette.accent, animationDelay: '0s' }}
          >
            ♪
          </span>
          <span
            className="cs-note-float font-serif absolute left-[61.5%] top-[25%] text-xs drop-shadow"
            style={{ color: palette.accent, animationDelay: '1.9s' }}
          >
            ♫
          </span>
        </div>
      )}

      {/* Handwritten Stationery Dialogue Bubble floating cleanly beside Xiaoyu without covering her bun */}
      {activeBubble && (
        <CompanionBubble
          dialogue={activeBubble}
          replyText={replyText}
          bubbleSticky={bubbleSticky}
          isBreakActive={isBreakActive}
          voiceRuntime={voiceRuntime}
          palette={palette}
          onToggleSpeak={handleToggleSpeak}
          onChangeTopic={handleOpenChat}
          onChooseReply={handleChooseReply}
          onClose={handleCloseBubble}
        />
      )}

      {/* Discreet bottom-center pill to open the Live2D-Style Rig Viewer & accessory swap */}
      {!debugOpen && (
        <button
          type="button"
          onClick={() => setDebugOpen(true)}
          title="打开 2.5D 骨骼调参器 / 装扮切换 (Ctrl+Shift+L)"
          className={`hidden sm:inline-flex items-center gap-1.5 fixed bottom-3 left-1/2 -translate-x-1/2 z-[18] rounded-full border px-3 py-1 text-[11px] backdrop-blur-md transition-all duration-300 ${
            isIdle
              ? 'opacity-0 pointer-events-none hover:opacity-90'
              : 'opacity-45 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}cc`,
            borderColor: palette.border,
            color: palette.ink,
          }}
        >
          <SlidersHorizontal className="w-3 h-3" style={{ color: palette.accent }} />
          <span className="font-serif tracking-wide">2.5D 调参 · 装扮</span>
        </button>
      )}

      {/* Live2D-Style Rig Viewer Drawer */}
      {debugOpen && (
        <Suspense fallback={null}>
          <LazyRigDebugPanel
            pose={activePose}
            expression={activeExpression}
            hairstyle={hairstyle}
            glassesOn={glassesOn}
            lampLit={lampLit}
            loadedBodyPoses={loadedBodyPoses}
            loadedHairstyles={loadedHairstyles}
            overrides={debugOverrides}
            fps={fps}
            onChangePose={(nextPose) => setDebugPoseOverride(nextPose)}
            onChangeExpression={(nextExpr) => setDebugExprOverride(nextExpr)}
            onChangeHairstyle={(nextHair) =>
              updateSpaceSettings({ companionHairstyle: nextHair })
            }
            onToggleGlasses={() => {
              updateSpaceSettings({ companionGlasses: !glassesOn });
              setDebugOverrides((ov) => ({
                ...ov,
                visibility: { ...ov.visibility, glasses: true },
              }));
            }}
            onToggleLamp={() => onToggleLamp(!lampLit)}
            onTriggerMotion={triggerMotion}
            onUpdateOverrides={setDebugOverrides}
            onClose={() => {
              setDebugPoseOverride(null);
              setDebugExprOverride(null);
              setDebugOverrides((ov) => ({ ...ov, enabled: false }));
              setDebugOpen(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
});

export default CompanionStage;
