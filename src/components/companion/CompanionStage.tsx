import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, Pencil, X } from 'lucide-react';
import type { CompanionDialogue } from '../../config/companionDialogues';
import { STORY_KEEPSAKES } from '../../config/milestones';
import type { ThemePalette } from '../../config/themes';
import {
  getRigManifest,
  hasRigAsset,
  isDeskPropUnlocked,
  listRigPacks,
  preloadRigAssets,
  releaseRigAssets,
  resolveCompanionPackScene,
  resolveDeskPropState,
  type LoadedRigAssets,
} from '../../engines/companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type DeskPropSpec,
  type RigDebugOverrides,
  type RigExpressionId,
  type RigHairstyleId,
  type RigMotionType,
  type RigParams,
  type RigPoseId,
} from '../../engines/companionRigTypes';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
} from '../../store';
import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  DeskLampMode,
  SpaceTheme,
  TimerMode,
} from '../../types';
import { toLocalDateKey } from '../../utils/date';
import {
  CompanionRigCanvas,
  type RigHitTarget,
  type RigPerfSnapshot,
} from '../CompanionRigCanvas';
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
  todayPomodoros?: number;
  weatherLabel?: string | null;
  debugOpen: boolean;
  onDebugOpenChange: (open: boolean) => void;
  onToggleLamp: (nextLit: boolean) => void;
  onBreakReply?: () => void;
  onOpenStoryChapter?: (chapterId: string) => void;
  /** True when a right-anchored popover/drawer is open so CompanionBubble dodges cleanly to the left */
  rightPanelOpen?: boolean;
  onOpenSettings?: () => void;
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
    sceneId === 'urban-neon-rain' ||
    sceneId === 'midnight-snow-tower' ||
    sceneId === 'summer-fireworks-town' ||
    sceneId === 'blue-hour-harbor' ||
    sceneId === 'midnight-film-skyline' ||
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
  todayPomodoros = 0,
  weatherLabel = null,
  debugOpen,
  onDebugOpenChange,
  onToggleLamp,
  onBreakReply,
  onOpenStoryChapter,
  rightPanelOpen = false,
  onOpenSettings,
}: CompanionStageProps) {
  const developerMode = useSpaceStore((s) => Boolean(s.settings.developerMode));
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const hairstyle = useSpaceStore((s) => s.settings.companionHairstyle);
  const glassesOn = useSpaceStore((s) => s.settings.companionGlasses);
  const rigRenderMode = useSpaceStore((s) => s.settings.rigRenderMode ?? 'classic');
  const deskPropStates = useSpaceStore((s) => s.settings.deskPropStates);
  const aiEnabled = useSpaceStore((s) => Boolean(s.settings.ai?.enabled));
  const hiddenStoryKeepsakes = useSpaceStore((s) => s.settings.hiddenStoryKeepsakes ?? []);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);
  const setDeskPropState = useSpaceStore((s) => s.setDeskPropState);
  const unlockedMilestones = useBondStore((s) => s.progress.unlockedMilestones);
  const unlockedProps = useBondStore((s) => s.progress.unlockedProps);
  const readChapters = useBondStore((s) => s.progress.readChapters);
  const activeManifest = useMemo(() => getRigManifest(companionPack), [companionPack]);
  const [renderedPack, setRenderedPack] = useState<{
    manifest: ReturnType<typeof getRigManifest>;
    assets: LoadedRigAssets;
  }>(() => ({ manifest: activeManifest, assets: { images: new Map(), ready: false } }));
  const assets = renderedPack.assets;
  const canvasManifest = renderedPack.manifest;
  const availablePacks = useMemo(() => listRigPacks(), []);

  // Contextual hover tag ("✎ 装扮") shown after hovering companion for 600ms
  const [hoverTarget, setHoverTarget] = useState<RigHitTarget>('none');
  const [dressTagHovered, setDressTagHovered] = useState(false);
  const [dressTagVisible, setDressTagVisible] = useState(false);

  const [debugPoseOverride, setDebugPoseOverride] = useState<RigPoseId | null>(null);
  const [debugExprOverride, setDebugExprOverride] = useState<RigExpressionId | null>(null);
  const [debugPreviewAllProps, setDebugPreviewAllProps] = useState(false);
  const [debugOverrides, setDebugOverrides] = useState<RigDebugOverrides>(() => ({
    enabled: false,
    autoBlink: true,
    autoBreath: true,
    mouseTracking: true,
    autoTalk: false,
    showGuides: false,
    params: {
      ...DEFAULT_RIG_PARAMS,
      blush: activeManifest.behaviorProfile?.idleBlush ?? DEFAULT_RIG_PARAMS.blush,
    },
    visibility: { ...DEFAULT_LAYER_VISIBILITY, glasses: true },
  }));
  const [fps, setFps] = useState<number>(60);
  const [perfMetrics, setPerfMetrics] = useState<RigPerfSnapshot | null>(null);
  const [pendingMotion, setPendingMotion] = useState<{
    id: number;
    type: RigMotionType;
    packId: string;
  } | null>(null);
  const liveParamsGetterRef = useRef<(() => RigParams) | null>(null);
  const motionSeqRef = useRef<number>(1);
  const propLineIdxRef = useRef<Record<string, number>>({});
  const suppressNextWhisperMotionRef = useRef(false);
  const propExprTimerRef = useRef<number | null>(null);
  const [propExprOverride, setPropExprOverride] = useState<RigExpressionId | null>(null);
  const [aiExprOverride, setAiExprOverride] = useState<RigExpressionId | null>(null);
  const [mergedWhisperEvent, setMergedWhisperEvent] = useState<CompanionDialogue | null>(
    whisperEvent,
  );

  useEffect(() => {
    if (whisperEvent) {
      suppressNextWhisperMotionRef.current = false;
      setMergedWhisperEvent(whisperEvent);
    }
  }, [whisperEvent]);

  useEffect(() => {
    if (propExprTimerRef.current !== null) {
      window.clearTimeout(propExprTimerRef.current);
      propExprTimerRef.current = null;
    }
    setPropExprOverride(null);
    setAiExprOverride(null);
    setMergedWhisperEvent(null);
    // Keep manual debug baseline blush aligned with the active character persona (0 for Eri)
    const defaultBlush = canvasManifest.behaviorProfile?.idleBlush ?? DEFAULT_RIG_PARAMS.blush;
    setDebugOverrides((prev) =>
      prev.enabled
        ? prev
        : {
            ...prev,
            params: { ...prev.params, blush: defaultBlush },
          },
    );
  }, [canvasManifest.id, canvasManifest.behaviorProfile?.idleBlush]);

  useEffect(() => {
    return () => {
      if (propExprTimerRef.current !== null) {
        window.clearTimeout(propExprTimerRef.current);
      }
    };
  }, []);

  const triggerMotion = useCallback(
    (type: RigMotionType) => {
      motionSeqRef.current += 1;
      setPendingMotion({ id: motionSeqRef.current, type, packId: canvasManifest.id });
    },
    [canvasManifest.id],
  );

  const handleDialogueMotion = useCallback(
    (type: RigMotionType) => {
      if (suppressNextWhisperMotionRef.current) {
        suppressNextWhisperMotionRef.current = false;
        return;
      }
      const profile = canvasManifest.behaviorProfile;
      if (type === 'nod' && profile?.defaultReplyMotion) {
        triggerMotion(profile.defaultReplyMotion);
        return;
      }
      if (type === 'hop' && profile?.defaultCheerMotion) {
        triggerMotion(profile.defaultCheerMotion);
        return;
      }
      triggerMotion(type);
    },
    [canvasManifest, triggerMotion],
  );

  // Preload all 0px-aligned RGBA WebP rig layers for the active companion theme pack
  // and commit `{ manifest, assets }` atomically ONLY when minimum required assets are ready
  // so a transient load failure preserves the healthy current pack instead of freezing the stage.
  const loadedAssetsRef = useRef<LoadedRigAssets | null>(null);
  useEffect(() => {
    let active = true;
    void preloadRigAssets(activeManifest).then((loaded) => {
      if (!active) {
        releaseRigAssets(loaded);
        return;
      }
      const prev = loadedAssetsRef.current;
      if (!loaded.ready && prev?.ready) {
        releaseRigAssets(loaded);
        return;
      }
      loadedAssetsRef.current = loaded;
      setRenderedPack({ manifest: activeManifest, assets: loaded });
      if (prev && prev !== loaded) {
        // Release old GPU ImageBitmaps on next animation frame after the new render loop takes over
        const oldAssets = prev;
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => releaseRigAssets(oldAssets));
        } else {
          releaseRigAssets(oldAssets);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [activeManifest]);

  useEffect(() => {
    return () => {
      if (loadedAssetsRef.current) {
        releaseRigAssets(loadedAssetsRef.current);
        loadedAssetsRef.current = null;
      }
    };
  }, []);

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

  // Show contextual "✎ 装扮" tag after hovering companion for 600ms
  useEffect(() => {
    if (!developerMode || debugOpen || !visible) {
      setDressTagHovered(false);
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
  }, [hoverTarget, dressTagHovered, debugOpen, visible, developerMode]);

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
    aiThinking,
    voiceRuntime,
    handleOpenChat,
    handleChooseReply,
    handleSendUserMessage,
    handleToggleSpeak,
    handleCloseBubble,
  } = useCompanionDialogue({
    visible,
    packId: canvasManifest.id,
    isBreakActive,
    theme,
    presetId,
    sceneId,
    musicPlaying,
    todayPomodoros,
    weatherLabel,
    whisperEvent: mergedWhisperEvent,
    onTriggerMotion: handleDialogueMotion,
    onAiExpression: setAiExprOverride,
    onBreakReply,
  });

  const handleCompleteSchedule = useCallback(
    (scheduleId: string) => {
      void useProductivityStore.getState().markScheduleDoneToday(scheduleId, toLocalDateKey());
      handleCloseBubble();
    },
    [handleCloseBubble],
  );

  const handleSnoozeSchedule = useCallback(
    (scheduleId: string, minutes: number) => {
      void useProductivityStore.getState().snoozeSchedule(scheduleId, minutes);
      handleCloseBubble();
      setMergedWhisperEvent({
        id: `snooze-ack-${Date.now()}`,
        tag: '已推迟提醒',
        text:
          canvasManifest.id === 'eri'
            ? `收到，${minutes} 分钟后再叫你一次。`
            : `好呀，那我 ${minutes} 分钟后再轻声提醒你哦。`,
        voiceMode: 'silent',
      });
    },
    [handleCloseBubble, canvasManifest.id],
  );

  const visibleKeepsakes = useMemo(() => {
    const readSet = new Set(readChapters ?? []);
    const hiddenSet = new Set(hiddenStoryKeepsakes);
    return STORY_KEEPSAKES.filter(
      (k) =>
        (k.packId === canvasManifest.id || k.packId === 'shared') &&
        readSet.has(k.chapterId) &&
        !hiddenSet.has(k.id),
    ).slice(-3);
  }, [canvasManifest.id, readChapters, hiddenStoryKeepsakes]);

  const handleHideKeepsake = useCallback(
    (keepsakeId: string) => {
      const next = Array.from(new Set([...hiddenStoryKeepsakes, keepsakeId]));
      updateSpaceSettings({ hiddenStoryKeepsakes: next });
    },
    [hiddenStoryKeepsakes, updateSpaceSettings],
  );

  const autoExpression: RigExpressionId = useMemo(() => {
    if (isDoze) return 'sleepy';
    if (propExprOverride) return propExprOverride;
    if (aiExprOverride && activeBubble) return aiExprOverride;
    const profile = canvasManifest.behaviorProfile;
    if (replyText) return profile?.defaultReplyExpression ?? 'happy';
    if (activeBubble) {
      return isBreakActive
        ? (profile?.defaultBreakExpression ?? 'happy')
        : (profile?.defaultChatExpression ?? 'blush');
    }
    if (isBreakActive) return profile?.defaultBreakExpression ?? 'happy';
    return 'calm';
  }, [isDoze, propExprOverride, aiExprOverride, canvasManifest, replyText, activeBubble, isBreakActive]);

  const activeExpression: RigExpressionId =
    debugOpen && debugExprOverride ? debugExprOverride : autoExpression;

  const unlockedPropIds = useMemo(() => {
    const set = new Set<string>();
    const unlockAll = debugOpen && debugPreviewAllProps;
    for (const prop of canvasManifest.deskProps ?? []) {
      if (
        isDeskPropUnlocked(
          prop,
          canvasManifest.id,
          unlockedMilestones,
          unlockedProps,
          unlockAll,
        )
      ) {
        set.add(prop.id);
      }
    }
    return set;
  }, [canvasManifest, unlockedMilestones, unlockedProps, debugOpen, debugPreviewAllProps]);

  const loadedPropIds = useMemo(() => {
    const set = new Set<string>();
    for (const prop of canvasManifest.deskProps ?? []) {
      const stateKey = resolveDeskPropState(prop, canvasManifest.id, deskPropStates);
      const url = prop.stateAssets[stateKey] ?? prop.stateAssets[prop.defaultState];
      if (url && hasRigAsset(assets, url)) {
        set.add(prop.id);
      }
    }
    return set;
  }, [canvasManifest, deskPropStates, assets]);

  const loadedBodyPoses = useMemo(() => {
    const set = new Set<RigPoseId>();
    const poseKeys: RigPoseId[] = ['idle', 'focus', 'break', 'doze'];
    for (const poseKey of poseKeys) {
      if (hasRigAsset(assets, canvasManifest.bodies[poseKey])) set.add(poseKey);
    }
    return set;
  }, [assets, canvasManifest]);

  const loadedHairstyles = useMemo(() => {
    const set = new Set<RigHairstyleId>();
    for (const [hairKey, spec] of Object.entries(canvasManifest.hairstyles) as Array<
      [RigHairstyleId, (typeof canvasManifest.hairstyles)[RigHairstyleId]]
    >) {
      if (spec && hasRigAsset(assets, spec.back)) set.add(hairKey);
    }
    return set;
  }, [assets, canvasManifest]);

  const handleSelectPack = useCallback(
    (nextPackId: string) => {
      updateSpaceSettings({
        companionPack: nextPackId,
      });
      const amb = useAmbienceStore.getState();
      if (!amb.settings.customImageAssetId) {
        const unlocked = useBondStore.getState().progress.unlockedScenes;
        const recommendedScene = resolveCompanionPackScene(
          amb.settings.builtinImageId,
          nextPackId,
          unlocked,
        );
        if (recommendedScene) {
          amb.updateSettings({ builtinImageId: recommendedScene });
        }
      }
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

  const handleHitProp = useCallback(
    (prop: DeskPropSpec) => {
      const currentKey = resolveDeskPropState(prop, canvasManifest.id, deskPropStates);
      const order = prop.stateOrder.length > 0 ? prop.stateOrder : [prop.defaultState];
      const curIdx = order.indexOf(currentKey);
      const nextKey = order[(curIdx + 1) % order.length] ?? prop.defaultState;

      if (order.length > 1) {
        setDeskPropState(canvasManifest.id, prop.id, nextKey);
      }

      const clickMotion =
        prop.motionOnClick ?? canvasManifest.behaviorProfile?.defaultReplyMotion ?? 'nod';
      triggerMotion(clickMotion);

      if (prop.expressionOnClick) {
        if (propExprTimerRef.current !== null) {
          window.clearTimeout(propExprTimerRef.current);
        }
        setPropExprOverride(prop.expressionOnClick);
        propExprTimerRef.current = window.setTimeout(() => {
          setPropExprOverride(null);
          propExprTimerRef.current = null;
        }, 3600);
      }

      const resolvedStateKey = prop.interactionLines?.[nextKey] ? nextKey : prop.defaultState;
      const lines = prop.interactionLines?.[resolvedStateKey];
      if (lines && lines.length > 0) {
        const lineKey = `${canvasManifest.id}:${prop.id}:${resolvedStateKey}`;
        const nextLineIdx = propLineIdxRef.current[lineKey] ?? 0;
        propLineIdxRef.current[lineKey] = (nextLineIdx + 1) % lines.length;
        const text = lines[nextLineIdx]!;
        suppressNextWhisperMotionRef.current = true;
        setMergedWhisperEvent({
          id: `prop-${canvasManifest.id}-${prop.id}-${resolvedStateKey}-${Date.now()}`,
          audioClipId: `prop-${prop.id}-${resolvedStateKey}-${nextLineIdx}`,
          tag: prop.label,
          text,
        });
      }
    },
    [canvasManifest, deskPropStates, setDeskPropState, triggerMotion],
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
        manifest={canvasManifest}
        assets={assets}
        pose={activePose}
        expression={activeExpression}
        hairstyle={hairstyle}
        glassesOn={glassesOn}
        lampLit={lampLit}
        musicPlaying={musicPlaying}
        speaking={speaking}
        isIdle={isIdle}
        renderMode={rigRenderMode}
        filterCss={companionFilter}
        debugOverrides={debugOpen ? debugOverrides : null}
        pendingMotion={pendingMotion}
        deskPropStates={deskPropStates}
        unlockedPropIds={unlockedPropIds}
        snapshotGetterRef={liveParamsGetterRef}
        onHitTarget={handleHitTarget}
        onHitProp={handleHitProp}
        onHoverTargetChange={setHoverTarget}
        onFpsUpdate={debugOpen ? setFps : undefined}
        onPerfUpdate={debugOpen ? setPerfMetrics : undefined}
      />

      {/* Subtle music floating notes near companion when Lo-Fi plays */}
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

      {/* Handwritten Stationery Dialogue Bubble floating cleanly beside companion */}
      {activeBubble && (
        <CompanionBubble
          companionName={canvasManifest.characterName}
          dialogue={activeBubble}
          replyText={replyText}
          bubbleSticky={bubbleSticky}
          isBreakActive={isBreakActive}
          voiceRuntime={voiceRuntime}
          palette={palette}
          onToggleSpeak={handleToggleSpeak}
          onChangeTopic={handleOpenChat}
          onChooseReply={handleChooseReply}
          onCompleteSchedule={handleCompleteSchedule}
          onSnoozeSchedule={handleSnoozeSchedule}
          aiEnabled={aiEnabled}
          aiThinking={aiThinking}
          rightPanelOpen={rightPanelOpen}
          onOpenSettings={onOpenSettings}
          onSendMessage={handleSendUserMessage}
          onClose={handleCloseBubble}
        />
      )}

      {/* Subtle Story Keepsake Badges along bottom-center (click to revisit milestone chapter) */}
      {!debugOpen && !isIdle && visibleKeepsakes.length > 0 && onOpenStoryChapter && (
        <div
          aria-label="已读故事书桌留痕"
          className="hidden md:flex fixed bottom-5 left-1/2 -translate-x-1/2 z-[15] items-center gap-1.5"
        >
          {visibleKeepsakes.map((k) => (
            <div
              key={k.id}
              className="group cs-surface cs-surface--capsule flex items-center gap-1 pl-2.5 pr-1.5 py-1 text-[11px] text-ink/90 hover:border-accent/60 transition-colors"
              title={`${k.milestoneLabel} · ${k.title}：「${k.quote}」（点击重温本章）`}
            >
              <button
                type="button"
                onClick={() => onOpenStoryChapter(k.chapterId)}
                className="inline-flex items-center gap-1 text-left"
              >
                <BookMarked className="w-3 h-3 text-accent-ink shrink-0" strokeWidth={1.75} />
                <span className="font-serif">{k.title}</span>
              </button>
              <button
                type="button"
                aria-label={`隐藏留痕 ${k.title}`}
                title="从桌面隐藏此留痕"
                onClick={() => handleHideKeepsake(k.id)}
                className="opacity-0 group-hover:opacity-80 hover:opacity-100 rounded-full p-0.5 text-muted hover:text-ink transition-opacity"
              >
                <X className="w-2.5 h-2.5" strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Contextual Hover Tag ("✎ 装扮") beside companion after 600ms hover (SPEC §3.1) */}
      {developerMode && !debugOpen && dressTagVisible && (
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
            manifest={canvasManifest}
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
            deskPropStates={deskPropStates}
            unlockedPropIds={unlockedPropIds}
            loadedPropIds={loadedPropIds}
            previewAllProps={debugPreviewAllProps}
            onTogglePreviewAllProps={() => setDebugPreviewAllProps((prev) => !prev)}
            onInteractProp={handleHitProp}
            overrides={debugOverrides}
            fps={fps}
            perfMetrics={perfMetrics}
            getLiveParams={() => liveParamsGetterRef.current?.() ?? debugOverrides.params}
            onChangePose={(nextPose) => setDebugPoseOverride(nextPose)}
            onChangeExpression={(nextExpr) => setDebugExprOverride(nextExpr)}
            onChangeHairstyle={(nextHair) =>
              updateSpaceSettings({ companionHairstyle: nextHair })
            }
            renderMode={rigRenderMode}
            onChangeRenderMode={(nextMode) =>
              updateSpaceSettings({ rigRenderMode: nextMode })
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
              setDebugPreviewAllProps(false);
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
