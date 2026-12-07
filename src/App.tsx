import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AchievementToast } from './components/AchievementToast';
import { AmbienceLayer } from './components/AmbienceLayer';
import { AmbiencePopover } from './components/AmbiencePopover';
import { BondLevelToast } from './components/BondLevelToast';
import { CompanionStage } from './components/CompanionStage';
import { CornerClock } from './components/CornerClock';
import { InsightsModal } from './components/InsightsModal';
import { MiniMusicPlayer } from './components/MiniMusicPlayer';
import { ProductivityDrawer, type ProductivityTab } from './components/ProductivityDrawer';
import { ReminderOverlay } from './components/ReminderOverlay';
import { SpaceHudBar } from './components/SpaceHudBar';
import { StoryModal } from './components/StoryModal';
import { TimerPopover } from './components/TimerPopover';
import {
  buildFocusStartDialogue,
  buildTodoDoneDialogue,
  type CompanionDialogue,
} from './config/companionDialogues';
import { getBuiltinTrack, isBuiltinTrackId } from './config/lofiTracks';
import { SPACE_THEMES } from './config/themes';
import { db, getAmbienceAsset, listAllSessions } from './db';
import {
  evaluateAndPersistAchievements,
  type EvaluatedAchievement,
} from './engines/achievementEngine';
import { computeFocusAnalytics, type FocusAnalytics } from './engines/analyticsEngine';
import { audioEngine } from './engines/audioEngine';
import { sessionTracker } from './engines/sessionTracker';
import { useIdleState } from './hooks/useIdleState';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from './store';
import type { SpaceTheme } from './types';
import {
  isDesktopRuntime,
  setCompactWindowMode,
  setWindowAlwaysOnTop,
} from './utils/desktopWindow';

const THEME_ORDER: SpaceTheme[] = ['dusk', 'night', 'paper', 'sage'];

function formatCompactTimer(sec: number, prefix = ''): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${prefix}${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const spaceSettings = useSpaceStore((s) => s.settings);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);

  const timerSettings = useTimerStore((s) => s.settings);
  const timerMode = timerSettings.mode;
  const timerStatus = useTimerStore((s) => s.status);
  const timerPhase = useTimerStore((s) => s.phase);
  const timerElapsedSec = useTimerStore((s) => s.elapsedSec);
  const timerRemainingSec = useTimerStore((s) => s.remainingSec);
  const startTimer = useTimerStore((s) => s.startTimer);
  const pauseTimer = useTimerStore((s) => s.pauseTimer);
  const resumeTimer = useTimerStore((s) => s.resumeTimer);
  const tickTimer = useTimerStore((s) => s.tick);

  const ambienceSettings = useAmbienceStore((s) => s.settings);
  const toggleAmbiencePlaying = useAmbienceStore((s) => s.togglePlaying);
  const refreshMusicTracks = useAmbienceStore((s) => s.refreshMusicTracks);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);

  const loadProductivity = useProductivityStore((s) => s.load);
  const creditFocus = useProductivityStore((s) => s.creditFocus);
  const activeTodoTitle = useProductivityStore((s) =>
    s.activeTodoId ? (s.todos.find((t) => t.id === s.activeTodoId)?.title ?? null) : null,
  );
  const openTodoCount = useProductivityStore(
    (s) => s.todos.filter((t) => !t.completed).length,
  );

  const bondProgress = useBondStore((s) => s.progress);
  const loadBond = useBondStore((s) => s.load);
  const grantBondExp = useBondStore((s) => s.grantExp);
  const syncFocusMinutes = useBondStore((s) => s.syncFocusMinutes);
  const levelUpQueue = useBondStore((s) => s.levelUpQueue);
  const dismissLevelUp = useBondStore((s) => s.dismissLevelUp);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [insightsOpen, setInsightsOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyChapterId, setStoryChapterId] = useState<string | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [ambienceOpen, setAmbienceOpen] = useState(false);
  const [productivityOpen, setProductivityOpen] = useState(false);
  const [productivityTab, setProductivityTab] = useState<ProductivityTab>('todos');

  const [analytics, setAnalytics] = useState<FocusAnalytics | null>(null);
  const [achievements, setAchievements] = useState<EvaluatedAchievement[]>([]);
  const [toastQueue, setToastQueue] = useState<EvaluatedAchievement[]>([]);
  const [companionWhisper, setCompanionWhisper] = useState<CompanionDialogue | null>(null);
  const [windowPinned, setWindowPinned] = useState(false);
  const [windowCompact, setWindowCompact] = useState(false);
  const lastEvaluatedFlushRef = useRef<number | null>(null);
  const isDesktop = useMemo(() => isDesktopRuntime(), []);

  const unreadStoryCount = useMemo(() => {
    const read = new Set(bondProgress.readChapters ?? []);
    return bondProgress.unlockedChapters.filter((id) => !read.has(id)).length;
  }, [bondProgress.unlockedChapters, bondProgress.readChapters]);

  const palette = SPACE_THEMES[spaceSettings.theme];
  const isIdle = useIdleState(
    spaceSettings.idleFadeSeconds,
    insightsOpen || storyOpen || timerOpen || ambienceOpen,
  );

  const closeAllPanels = useCallback(() => {
    setInsightsOpen(false);
    setStoryOpen(false);
    setTimerOpen(false);
    setAmbienceOpen(false);
  }, []);

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--cs-selection-bg', palette.selectionBg);
    root.setProperty('--cs-scrollbar-thumb', `${palette.muted}38`);
    root.setProperty('--cs-scrollbar-thumb-hover', `${palette.muted}70`);
    root.setProperty('--cs-accent', palette.accent);
  }, [palette.selectionBg, palette.muted, palette.accent]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement
      ) {
        activeEl.blur();
        return;
      }
      if (insightsOpen || storyOpen || timerOpen || ambienceOpen) {
        closeAllPanels();
      } else {
        setProductivityOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeAllPanels, insightsOpen, storyOpen, timerOpen, ambienceOpen]);

  // Initialize IndexedDB & start companion session
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        await db.open();
        if (!active) return;
        const existingSessions = await listAllSessions();
        if (!active) return;
        await Promise.all([
          loadProductivity(),
          refreshMusicTracks(),
          loadBond(existingSessions),
        ]);
        if (!active) return;
        sessionTracker.startSession(timerMode, ambienceSettings.builtinImageId);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : '本地数据库初始化失败');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Sync active window scene with sessionTracker
  useEffect(() => {
    sessionTracker.setSceneId(ambienceSettings.builtinImageId);
  }, [ambienceSettings.builtinImageId]);

  // Sync audioEngine preset, volumes, and play state
  useEffect(() => {
    audioEngine.setPreset(ambienceSettings.presetId);
  }, [ambienceSettings.presetId]);

  useEffect(() => {
    audioEngine.setVolumes({
      ambientVolume: ambienceSettings.ambientVolume,
      musicVolume: ambienceSettings.musicVolume,
      speechVolume: ambienceSettings.speechVolume,
      duckingRatio: ambienceSettings.duckingRatio,
    });
  }, [
    ambienceSettings.ambientVolume,
    ambienceSettings.musicVolume,
    ambienceSettings.speechVolume,
    ambienceSettings.duckingRatio,
  ]);

  useEffect(() => {
    void audioEngine.setPlaying(ambienceSettings.isPlaying);
  }, [ambienceSettings.isPlaying]);

  useEffect(() => {
    let active = true;
    async function loadCustomAmbient() {
      if (!ambienceSettings.customAmbientAssetId) {
        audioEngine.setCustomAmbientBlob(null);
        return;
      }
      const asset = await getAmbienceAsset(ambienceSettings.customAmbientAssetId);
      if (active) {
        audioEngine.setCustomAmbientBlob(asset?.blob ?? null);
      }
    }
    void loadCustomAmbient();
    return () => {
      active = false;
    };
  }, [ambienceSettings.customAmbientAssetId]);

  useEffect(() => {
    let active = true;
    async function loadSelectedMusic() {
      const trackId = ambienceSettings.musicTrackId;
      if (!trackId) {
        audioEngine.setMusicTrack(null);
        return;
      }

      if (isBuiltinTrackId(trackId)) {
        const builtin = getBuiltinTrack(trackId);
        if (builtin) {
          audioEngine.setMusicTrack({ kind: 'builtin', track: builtin });
          return;
        }
      }

      const asset = await getAmbienceAsset(trackId);
      if (!active) return;
      if (asset?.blob) {
        audioEngine.setMusicTrack({ kind: 'custom', id: asset.id, blob: asset.blob });
      } else {
        const fallback = getBuiltinTrack('warm-rhodes');
        audioEngine.setMusicTrack(fallback ? { kind: 'builtin', track: fallback } : null);
      }
    }
    void loadSelectedMusic();
    return () => {
      active = false;
    };
  }, [ambienceSettings.musicTrackId]);

  useEffect(() => {
    audioEngine.setMusicPaused(ambienceSettings.musicPaused);
  }, [ambienceSettings.musicPaused]);

  useEffect(() => {
    audioEngine.setMusicLoop(ambienceSettings.musicRepeatMode === 'single');
  }, [ambienceSettings.musicRepeatMode]);

  useEffect(() => {
    return audioEngine.onMusicEnded(() => {
      nextMusicTrack(true);
    });
  }, [nextMusicTrack]);

  // Throttled user activity ping
  useEffect(() => {
    let lastPing = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastPing < 4000) return;
      lastPing = now;
      sessionTracker.recordInteraction();
    };

    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });

    return () => {
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pointerdown', onActivity);
    };
  }, []);

  // Drive 1s Pomodoro / Stopwatch tick (and credit focus time to the active To-Do)
  useEffect(() => {
    if (timerStatus !== 'running') return;
    const id = window.setInterval(() => {
      const t = useTimerStore.getState();
      const isFocusing =
        t.status === 'running' &&
        (t.settings.mode === 'stopwatch' ||
          (t.settings.mode === 'pomodoro' && t.phase === 'focus'));
      if (isFocusing) creditFocus(1);
      tickTimer();
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerStatus, tickTimer, creditFocus]);

  // Pomodoro completion → credit a 🍅 to the active To-Do; flush focus time when timer stops
  useEffect(() => {
    return useTimerStore.subscribe((state, prev) => {
      const productivity = useProductivityStore.getState();
      if (
        (prev.status === 'idle' || prev.status === 'completed') &&
        state.status === 'running' &&
        state.phase === 'focus'
      ) {
        const activeTitle = productivity.activeTodoId
          ? (productivity.todos.find((t) => t.id === productivity.activeTodoId)?.title ?? null)
          : null;
        setCompanionWhisper(buildFocusStartDialogue(activeTitle));
      }
      if (
        prev.status === 'running' &&
        state.status === 'completed' &&
        state.phase === 'focus' &&
        state.settings.mode === 'pomodoro'
      ) {
        void productivity.creditPomodoro();
        const expGain = Math.max(15, Math.round(state.settings.pomodoroMinutes * 1.5));
        void grantBondExp(expGain, { isPomodoro: true });
      }
      if (
        state.settings.mode === 'stopwatch' &&
        !prev.goalTriggered &&
        state.goalTriggered
      ) {
        void grantBondExp(25, { isPomodoro: true });
      }
      if (prev.status === 'running' && state.status !== 'running') {
        void productivity.flushFocus();
      }
    });
  }, [grantBondExp]);

  // Companion cheer & small EXP reward when completing a To-Do item
  useEffect(() => {
    return useProductivityStore.subscribe((state, prev) => {
      if (!prev.loaded || !state.loaded) return;
      const newlyDone = state.todos.find((t) => {
        if (!t.completed) return false;
        const old = prev.todos.find((p) => p.id === t.id);
        return old && !old.completed;
      });
      if (newlyDone) {
        setCompanionWhisper(buildTodoDoneDialogue(newlyDone.title));
        void grantBondExp(8);
      }
    });
  }, [grantBondExp]);

  // Persist pending To-Do focus time & memo drafts when leaving / hiding the page
  useEffect(() => {
    const flushAll = () => {
      const productivity = useProductivityStore.getState();
      void productivity.flushFocus();
      void productivity.flushMemos();
    };
    const onVisibility = () => {
      if (document.hidden) flushAll();
    };
    window.addEventListener('beforeunload', flushAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushAll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const refreshInsights = useCallback(async () => {
    const persistedSessions = await listAllSessions();
    const active = sessionTracker.getSnapshot().activeSession;
    const mergedSessions = [...persistedSessions];

    if (active && active.durationSec >= 1) {
      const idx = mergedSessions.findIndex((s) => s.sessionId === active.sessionId);
      if (idx >= 0) {
        mergedSessions[idx] = active;
      } else {
        mergedSessions.unshift(active);
      }
    }

    const nextAnalytics = computeFocusAnalytics(mergedSessions);
    const { evaluated, newlyUnlocked } = await evaluateAndPersistAchievements({
      sessions: mergedSessions,
    });

    setAnalytics(nextAnalytics);
    setAchievements(evaluated);
    void syncFocusMinutes(nextAnalytics.totalDurationSec);
    if (newlyUnlocked.length > 0) {
      setToastQueue((prev) => [...prev, ...newlyUnlocked]);
    }
  }, [syncFocusMinutes]);

  useEffect(() => {
    return sessionTracker.subscribe((snap) => {
      if (snap.lastFlushedAt && snap.lastFlushedAt !== lastEvaluatedFlushRef.current) {
        lastEvaluatedFlushRef.current = snap.lastFlushedAt;
        void refreshInsights();
      }
    });
  }, [refreshInsights]);

  useEffect(() => {
    if (!loading) {
      void refreshInsights();
    }
  }, [loading, refreshInsights]);

  const activeTimerLabel =
    timerMode !== 'passive' && (timerStatus === 'running' || timerStatus === 'paused')
      ? timerMode === 'pomodoro'
        ? formatCompactTimer(timerRemainingSec)
        : formatCompactTimer(timerElapsedSec, '+')
      : null;

  const timerProgressRatio = useMemo(() => {
    if (timerMode === 'pomodoro') {
      const totalSec =
        (timerPhase === 'focus'
          ? timerSettings.pomodoroMinutes
          : timerSettings.breakMinutes) * 60;
      if (totalSec <= 0) return 0;
      return timerStatus === 'idle'
        ? 0
        : Math.min(1, Math.max(0, 1 - timerRemainingSec / totalSec));
    }
    if (timerMode === 'stopwatch' && timerSettings.stopwatchGoalMinutes > 0) {
      return Math.min(
        1,
        Math.max(0, timerElapsedSec / (timerSettings.stopwatchGoalMinutes * 60)),
      );
    }
    return timerStatus === 'running' ? (timerElapsedSec % 60) / 60 : 0;
  }, [
    timerMode,
    timerPhase,
    timerStatus,
    timerElapsedSec,
    timerRemainingSec,
    timerSettings.pomodoroMinutes,
    timerSettings.breakMinutes,
    timerSettings.stopwatchGoalMinutes,
  ]);

  const handleQuickToggleTimer = useCallback(() => {
    if (timerStatus === 'running') {
      pauseTimer();
    } else if (timerStatus === 'paused') {
      resumeTimer();
    } else {
      startTimer();
    }
  }, [timerStatus, pauseTimer, resumeTimer, startTimer]);

  const handleCycleTheme = useCallback(() => {
    const idx = THEME_ORDER.indexOf(spaceSettings.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length] ?? 'dusk';
    updateSpaceSettings({ theme: next });
  }, [spaceSettings.theme, updateSpaceSettings]);

  if (loading) {
    return (
      <div
        className="h-screen w-full flex items-center justify-center text-sm font-sans"
        style={{ backgroundColor: palette.bg, color: palette.muted }}
      >
        正在连线窗前自习空间…
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="h-screen w-full flex items-center justify-center p-6 text-sm font-sans"
        style={{ backgroundColor: palette.bg, color: palette.ink }}
      >
        {error}
      </div>
    );
  }

  return (
    <div
      className="relative h-screen w-full overflow-hidden select-none"
      style={{ backgroundColor: palette.bg }}
    >
      {/* Full-bleed Window & Companion Stage */}
      <AmbienceLayer settings={ambienceSettings} palette={palette} />

      <CompanionStage
        visible={spaceSettings.companionVisible}
        palette={palette}
        theme={spaceSettings.theme}
        presetId={ambienceSettings.presetId}
        sceneId={ambienceSettings.builtinImageId}
        deskLampMode={spaceSettings.deskLampMode}
        musicPlaying={ambienceSettings.isPlaying && !ambienceSettings.musicPaused}
        isIdle={isIdle}
        timerMode={timerMode}
        timerStatus={timerStatus}
        timerPhase={timerPhase}
        whisperEvent={companionWhisper}
        onToggleLamp={(nextLit) =>
          updateSpaceSettings({ deskLampMode: nextLit ? 'on' : 'off' })
        }
        onBreakReply={() => void grantBondExp(5)}
      />

      <SpaceHudBar
        isIdle={isIdle}
        theme={spaceSettings.theme}
        timerMode={timerMode}
        timerStatus={timerStatus}
        timerLabel={activeTimerLabel}
        ambienceActive={ambienceSettings.isPlaying}
        ambienceOpen={ambienceOpen}
        timerOpen={timerOpen}
        palette={palette}
        onQuickToggleAudio={toggleAmbiencePlaying}
        onCycleTheme={handleCycleTheme}
        onToggleAmbience={() => {
          const next = !ambienceOpen;
          closeAllPanels();
          setAmbienceOpen(next);
        }}
        onToggleTimer={() => {
          const next = !timerOpen;
          closeAllPanels();
          setTimerOpen(next);
        }}
        onOpenInsights={() => {
          closeAllPanels();
          void refreshInsights();
          setInsightsOpen(true);
        }}
        productivityOpen={productivityOpen}
        openTodoCount={openTodoCount}
        onToggleProductivity={() => {
          closeAllPanels();
          setProductivityOpen((v) => !v);
        }}
        companionVisible={spaceSettings.companionVisible}
        onToggleCompanion={() =>
          updateSpaceSettings({ companionVisible: !spaceSettings.companionVisible })
        }
        bondLevel={bondProgress.bondLevel}
        unreadStoryCount={unreadStoryCount}
        onOpenStory={() => {
          closeAllPanels();
          setStoryChapterId(null);
          setStoryOpen(true);
        }}
        isDesktop={isDesktop}
        windowPinned={windowPinned}
        windowCompact={windowCompact}
        onToggleWindowPin={() => {
          const next = !windowPinned;
          setWindowPinned(next);
          void setWindowAlwaysOnTop(next);
        }}
        onToggleWindowCompact={() => {
          const next = !windowCompact;
          setWindowCompact(next);
          void setCompactWindowMode(next);
        }}
      />

      <CornerClock
        position={spaceSettings.clockPosition}
        visible={spaceSettings.clockVisible}
        isIdle={isIdle}
        palette={palette}
        timerMode={timerMode}
        timerStatus={timerStatus}
        timerPhase={timerPhase}
        timerProgressRatio={timerProgressRatio}
        standbyLabel={
          timerMode === 'pomodoro'
            ? formatCompactTimer(timerSettings.pomodoroMinutes * 60)
            : '00:00'
        }
        activeTimerLabel={activeTimerLabel}
        focusTaskTitle={timerMode !== 'passive' ? activeTodoTitle : null}
        onQuickToggleTimer={handleQuickToggleTimer}
        onOpenTimerPanel={() => {
          closeAllPanels();
          setTimerOpen(true);
        }}
        onOpenFocusTask={() => {
          closeAllPanels();
          setProductivityTab('todos');
          setProductivityOpen(true);
        }}
      />

      <MiniMusicPlayer
        palette={palette}
        isIdle={isIdle}
        clockPosition={spaceSettings.clockPosition}
        onOpenPlaylist={() => {
          closeAllPanels();
          setAmbienceOpen(true);
        }}
      />

      {productivityOpen && (
        <ProductivityDrawer
          palette={palette}
          isIdle={isIdle}
          tab={productivityTab}
          onTabChange={setProductivityTab}
          onClose={() => setProductivityOpen(false)}
        />
      )}

      {ambienceOpen && (
        <AmbiencePopover palette={palette} onClose={() => setAmbienceOpen(false)} />
      )}

      {timerOpen && <TimerPopover palette={palette} onClose={() => setTimerOpen(false)} />}

      {insightsOpen && analytics && (
        <InsightsModal
          analytics={analytics}
          achievements={achievements}
          palette={palette}
          onClose={() => setInsightsOpen(false)}
        />
      )}

      {storyOpen && (
        <StoryModal
          palette={palette}
          initialChapterId={storyChapterId}
          onClose={() => {
            setStoryOpen(false);
            setStoryChapterId(null);
          }}
        />
      )}

      <BondLevelToast
        notice={levelUpQueue[0] ?? null}
        palette={palette}
        onReadChapter={(chapterId) => {
          closeAllPanels();
          setStoryChapterId(chapterId ?? null);
          setStoryOpen(true);
        }}
        onDismiss={dismissLevelUp}
      />

      <AchievementToast
        achievement={toastQueue[0] ?? null}
        palette={palette}
        onDismiss={() => setToastQueue((prev) => prev.slice(1))}
      />

      <ReminderOverlay palette={palette} />
    </div>
  );
}
