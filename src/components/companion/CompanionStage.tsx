import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { CompanionDialogue } from '../../config/companionDialogues';
import type { ThemePalette } from '../../config/themes';
import {
  getRigManifest,
  listRigPacks,
  preloadRigAssets,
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
import { Button } from '../ui';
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
  debugOpen: boolean;
  onDebugOpenChange: (open: boolean) => void;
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
  debugOpen,
  onDebugOpenChange,
  onToggleLamp,
  onBreakReply,
}: CompanionStageProps) {
  const [assets, setAssets] = useState<LoadedRigAssets>({ images: new Map(), ready: false });
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const hairstyle = useSpaceStore((s) => s.settings.companionHairstyle);
  const glassesOn = useSpaceStore((s) => s.settings.companionGlasses);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);
  const activeManifest = useMemo(() => getRigManifest(companionPack), [companionPack]);
  const availablePacks = useMemo(() => listRigPacks(), []);

  // Contextual hover tag ("✎ 装扮") shown after hovering Xiaoyu for 600ms
  const [hoverTarget, setHoverTarget] = useState<RigHitTarget>('none');
  const [dressTagHovered, setDressTagHovered] = useState(false);
  const [dressTagVisible, setDressTagVisible] = useState(false);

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

  // Preload all 0px-aligned RGBA WebP rig layers for the active companion theme pack
  useEffect(() => {
    let active = true;
    void preloadRigAssets(activeManifest).then((loaded) => {
      if (active) setAssets(loaded);
    });
    return () => {
      active = false;
    };
  }, [activeManifest]);

  // Keyboard shortcut Ctrl+Shift+L toggles the Live2D-Style Rig Viewer
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        onDebugOpenChange(!debugOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, debugOpen, onDebugOpenChange]);

  // Show contextual "✎ 装扮" tag after hovering Xiaoyu for 600ms
  useEffect(() => {
    if (debugOpen || !visible) {
      setDressTagVisible(false);
      return;
    }
    if (hoverTarget === 'companion') {
      const id = window.setTimeout(() => setDressTagVisible(true), 600);
      return () => window.clearTimeout(id);
    }
    if (!dressTagHovered) {
      const id = window.setTimeout(() => setDressTagVisible(false), 180);
      return () => window.clearTimeout(id);
    }
  }, [hoverTarget, dressTagHovered, debugOpen, visible]);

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
    const poseKeys: RigPoseId[] = ['idle', 'focus', 'break', 'doze'];
    for (const poseKey of poseKeys) {
      if (assets.images.has(activeManifest.bodies[poseKey])) set.add(poseKey);
    }
    return set;
  }, [assets, activeManifest]);

  const loadedHairstyles = useMemo(() => {
    const set = new Set<RigHairstyleId>();
    for (const [hairKey, spec] of Object.entries(activeManifest.hairstyles) as Array<
      [RigHairstyleId, (typeof activeManifest.hairstyles)[RigHairstyleId]]
    >) {
      if (spec && assets.images.has(spec.back)) set.add(hairKey);
    }
    return set;
  }, [assets, activeManifest]);

  const handleSelectPack = useCallback(
    (nextPackId: string) => {
      const nextManifest = getRigManifest(nextPackId);
      const currentVoice = useSpaceStore.getState().settings.voice;
      const shouldSyncDefaultVoice =
        currentVoice.provider === 'edge' &&
        nextManifest.recommendedEdgeVoice &&
        (currentVoice.edgeVoice === 'zh-CN-XiaoyiNeural' ||
          currentVoice.edgeVoice === 'zh-CN-XiaoxiaoNeural');
      updateSpaceSettings({
        companionPack: nextPackId,
        ...(shouldSyncDefaultVoice
          ? { voice: { ...currentVoice, edgeVoice: nextManifest.recommendedEdgeVoice! } }
          : {}),
      });
    },
    [updateSpaceSettings],
  );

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
      {/* Full-bleed grounded 16:9 study desk + 2.5D Live2D-style Companion */}
      <CompanionRigCanvas
        manifest={activeManifest}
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
        onHoverTargetChange={setHoverTarget}
        onFpsUpdate={debugOpen ? setFps : undefined}
      />

      {/* Subtle music floating notes near Xiaoyu when Lo-Fi plays */}
      {musicPlaying && activePose !== 'doze' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[12] pointer-events-none select-none overflow-hidden"
        >
          <span
            className="cs-note-float font-serif absolute left-[58.5%] top-[20%] text-base drop-shadow text-accent-ink"
            style={{ animationDelay: '0s' }}
          >
            ♪
          </span>
          <span
            className="cs-note-float font-serif absolute left-[61.5%] top-[25%] text-xs drop-shadow text-accent-ink"
            style={{ animationDelay: '1.9s' }}
          >
            ♫
          </span>
        </div>
      )}

      {/* Handwritten Stationery Dialogue Bubble floating cleanly beside Xiaoyu */}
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

      {/* Contextual Hover Tag ("✎ 装扮") beside Xiaoyu after 600ms hover (SPEC §3.1) */}
      {!debugOpen && dressTagVisible && (
        <div
          className="fixed left-[60%] top-[62%] z-[18] cs-panel-enter"
          onMouseEnter={() => setDressTagHovered(true)}
          onMouseLeave={() => setDressTagHovered(false)}
        >
          <Button
            variant="tonal"
            size="xs"
            leading={Pencil}
            onClick={() => {
              setDressTagHovered(false);
              setDressTagVisible(false);
              onDebugOpenChange(true);
            }}
            title="打开 2.5D 调参 · 装扮 (Ctrl+Shift+L)"
            className="rounded-full backdrop-blur-md shadow-cs-1 font-serif"
          >
            装扮
          </Button>
        </div>
      )}

      {/* Live2D-Style Rig Viewer Drawer */}
      {debugOpen && (
        <Suspense fallback={null}>
          <LazyRigDebugPanel
            manifest={activeManifest}
            packId={activeManifest.id}
            availablePacks={availablePacks}
            onChangePack={handleSelectPack}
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
              onDebugOpenChange(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
});

export default CompanionStage;
