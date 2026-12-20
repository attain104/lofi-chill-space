import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AchievementToast } from './components/AchievementToast';
import { AmbienceLayer } from './components/AmbienceLayer';
import { BondLevelToast } from './components/BondLevelToast';
import { CompanionStage } from './components/companion/CompanionStage';
import { CornerClock } from './components/CornerClock';
import { MiniMusicPlayer } from './components/MiniMusicPlayer';
import { SpaceHudBar } from './components/SpaceHudBar';
import { ToastHost } from './components/ui';
import { buildReturnGreetingDialogue } from './config/companionDialogues';
import { listAllSessions } from './db';
import { attachGlobalPluginBridge, pluginHost } from './engines/pluginHost';
import { registerQuickTranslatePlugin } from './engines/plugins/quickTranslatePlugin';
import { voiceEngine } from './engines/voiceEngine';
import { useAppBootstrap } from './hooks/useAppBootstrap';
import { useAutoSaveSnapshots } from './hooks/saveService';
import { useAudioSync } from './hooks/useAudioSync';
import { useDesktopWindowSync } from './hooks/useDesktopWindowSync';
import { useIdleState } from './hooks/useIdleState';
import { useInsightsSync } from './hooks/useInsightsSync';
import { usePanelNavigation } from './hooks/usePanelNavigation';
import { useTimerOrchestrator } from './hooks/useTimerOrchestrator';
import { useWeatherThemeSync } from './hooks/useWeatherThemeSync';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from './store';
import { setPowerSavePreference } from './utils/powerMode';

const LazyProductivityDrawer = lazy(
  () => import('./components/productivity/ProductivityDrawer'),
);
const LazyAmbiencePopover = lazy(() => import('./components/ambience/AmbiencePopover'));
const LazySpaceSettingsPopover = lazy(
  () => import('./components/settings/SpaceSettingsPopover'),
);
const LazyInsightsModal = lazy(() => import('./components/InsightsModal'));
const LazyStoryModal = lazy(() => import('./components/StoryModal'));
const LazyQuickTranslateModal = lazy(() => import('./components/QuickTranslateModal'));
const LazyTimerPopover = lazy(() => import('./components/TimerPopover'));
const LazyReminderOverlay = lazy(() => import('./components/ReminderOverlay'));

function readInitialRigDebugFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('rigDebug') === '1';
  } catch {
    return false;
  }
}

const ONBOARDING_DISMISSED_KEY = 'chillspace-onboarding-dismissed';

function readInitialOnboardingDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(ONBOARDING_DISMISSED_KEY) === '1';
  } catch {
    return true;
  }
}

export default function App() {
  const spaceSettings = useSpaceStore((s) => s.settings);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);

  const timerMode = useTimerStore((s) => s.settings.mode);
  const timerStatus = useTimerStore((s) => s.status);
  const timerPhase = useTimerStore((s) => s.phase);
  const awayCheck = useTimerStore((s) => s.awayCheck);
  const hasReminderOverlay = useTimerStore((s) => Boolean(s.activeReminder || s.awayCheck));

  const ambienceSettings = useAmbienceStore((s) => s.settings);
  const toggleAllAudio = useAmbienceStore((s) => s.toggleAllAudio);

  const loadProductivity = useProductivityStore((s) => s.load);
  const diaries = useProductivityStore((s) => s.diaries);
  const activeTodoTitle = useProductivityStore((s) =>
    s.activeTodoId ? (s.todos.find((t) => t.id === s.activeTodoId)?.title ?? null) : null,
  );
  const openTodoCount = useProductivityStore((s) =>
    s.todos.reduce((n, t) => n + (t.completed ? 0 : 1), 0),
  );

  const bondProgress = useBondStore((s) => s.progress);
  const loadBond = useBondStore((s) => s.load);
  const grantBondExp = useBondStore((s) => s.grantExp);
  const levelUpQueue = useBondStore((s) => s.levelUpQueue);
  const dismissLevelUp = useBondStore((s) => s.dismissLevelUp);

  const [rigDebugOpen, setRigDebugOpen] = useState<boolean>(readInitialRigDebugFlag);
  const [pendingFocusNote, setPendingFocusNote] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(
    readInitialOnboardingDismissed,
  );
  const dismissOnboarding = useCallback(() => {
    setOnboardingDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const { loading, error, consumeInitialSessions } = useAppBootstrap();
  useAutoSaveSnapshots(!loading && !error);
  const {
    palette,
    weather,
    weatherLoading,
    weatherError,
    weatherBadge,
    syncWeatherAtmosphere,
  } = useWeatherThemeSync();
  useAudioSync();
  const {
    analytics,
    achievements,
    todayPomodoros,
    toastQueue,
    dismissAchievementToast,
    refreshInsights,
  } = useInsightsSync(loading, consumeInitialSessions);
  const { companionWhisper, pushExternalWhisper, handleQuickToggleTimer, handleResolveAwayCheck } =
    useTimerOrchestrator({ todayPomodoros });
  const {
    isDesktop,
    isCompactLayout,
    windowPinned,
    windowCompact,
    handleToggleWindowPin,
    handleToggleWindowCompact,
    handleEnterPetMode,
  } = useDesktopWindowSync();

  const handleInsightsRefresh = useCallback(() => {
    void refreshInsights();
  }, [refreshInsights]);

  const nav = usePanelNavigation({
    isCompactLayout,
    onOpenInsightsRefresh: handleInsightsRefresh,
  });

  const handleRigDebugChange = useCallback((open: boolean) => {
    if (open) nav.closeAllPanels();
    setRigDebugOpen(open);
  }, [nav]);


  const unreadStoryCount = useMemo(() => {
    const read = new Set(bondProgress.readChapters ?? []);
    const allUnlocked = new Set([
      ...bondProgress.unlockedChapters,
      ...(bondProgress.unlockedHiddenChapters ?? []),
    ]);
    let count = 0;
    for (const id of allUnlocked) {
      if (!read.has(id)) count += 1;
    }
    return count;
  }, [bondProgress.unlockedChapters, bondProgress.unlockedHiddenChapters, bondProgress.readChapters]);

  const hasAnyPanelOpen = nav.hasOverlayOpen || nav.productivityOpen || rigDebugOpen;
  const effectiveIdleSeconds =
    spaceSettings.idleFadeSeconds > 0 && isCompactLayout
      ? Math.min(spaceSettings.idleFadeSeconds, 3.5)
      : spaceSettings.idleFadeSeconds;
  const isIdle = useIdleState(
    effectiveIdleSeconds,
    hasAnyPanelOpen || spaceSettings.idleFadeSeconds <= 0,
  );

  const prevThemeRef = useRef(spaceSettings.theme);
  useEffect(() => {
    const root = document.documentElement;
    const themeChanged = prevThemeRef.current !== spaceSettings.theme;
    prevThemeRef.current = spaceSettings.theme;
    if (themeChanged) {
      root.classList.add('cs-theme-switching');
    }
    root.dataset.theme = spaceSettings.theme;
    root.dataset.compact = String(isCompactLayout);
    if (themeChanged) {
      void root.offsetHeight;
      const rafId = window.requestAnimationFrame(() => {
        root.classList.remove('cs-theme-switching');
      });
      return () => {
        window.cancelAnimationFrame(rafId);
        root.classList.remove('cs-theme-switching');
      };
    }
  }, [spaceSettings.theme, isCompactLayout]);

  useEffect(() => {
    document.documentElement.dataset.idle = String(isIdle);
  }, [isIdle]);

  useEffect(() => {
    setPowerSavePreference(spaceSettings.powerSaveMode ?? 'auto');
  }, [spaceSettings.powerSaveMode]);

  // Attach forward-compatible Plugin Host bridge & scene-change events
  useEffect(() => {
    attachGlobalPluginBridge();
    pluginHost.setActionBridge({
      getContext: () => {
        const s = useSpaceStore.getState().settings;
        const a = useAmbienceStore.getState().settings;
        const t = useTimerStore.getState();
        const p = useProductivityStore.getState();
        const b = useBondStore.getState().progress;
        const todoTitle = p.activeTodoId
          ? (p.todos.find((item) => item.id === p.activeTodoId)?.title ?? null)
          : null;
        return {
          companionPack: s.companionPack ?? 'xiaoyu',
          sceneId: a.builtinImageId,
          timerMode: t.settings.mode,
          timerStatus: t.status,
          timerPhase: t.phase,
          remainingSec: t.remainingSec,
          elapsedSec: t.elapsedSec,
          activeTodoTitle: todoTitle,
          todayFocusSec: analytics?.todayDurationSec ?? 0,
          bondLevel: b.bondLevel,
        };
      },
      pushBubble: ({ tag, text }) => {
        pushExternalWhisper({
          id: `plugin-${Date.now()}`,
          tag: tag || '扩展插件',
          text,
        });
      },
      speak: async (text, emotion) => {
        const s = useSpaceStore.getState().settings;
        await voiceEngine.speak(text, s.voice, {
          force: true,
          packId: s.companionPack ?? 'xiaoyu',
          emotion,
        });
      },
      addTodo: async (title) => {
        await useProductivityStore.getState().addTodo(title);
      },
      addSchedule: async (item) => {
        await useProductivityStore.getState().addSchedule(item);
      },
    });
  }, [analytics?.todayDurationSec, pushExternalWhisper]);

  useEffect(() => {
    pluginHost.emit('scene:change', { sceneId: ambienceSettings.builtinImageId });
  }, [ambienceSettings.builtinImageId]);

  const quickTranslateEnabled = spaceSettings.quickTranslateEnabled !== false;
  useEffect(() => {
    if (!quickTranslateEnabled) return;
    return registerQuickTranslatePlugin(nav.handleToggleTranslate);
  }, [quickTranslateEnabled, nav.handleToggleTranslate]);

  // Leave & return time-continuity greeting (records lastActiveAt softly, never guilts)
  const returnGreetingCheckedRef = useRef(false);
  useEffect(() => {
    if (loading || error) return;
    if (!returnGreetingCheckedRef.current) {
      returnGreetingCheckedRef.current = true;
      const now = Date.now();
      const prevActiveAt = useSpaceStore.getState().settings.lastActiveAt;
      if (typeof prevActiveAt === 'number' && prevActiveAt > 0) {
        const awayMs = now - prevActiveAt;
        const greeting = buildReturnGreetingDialogue(
          awayMs,
          useSpaceStore.getState().settings.companionPack ?? 'xiaoyu',
          activeTodoTitle,
        );
        if (greeting) {
          pushExternalWhisper(greeting);
        }
      }
      updateSpaceSettings({ lastActiveAt: now });
    }

    const onVisibility = () => {
      const now = Date.now();
      if (document.hidden) {
        updateSpaceSettings({ lastActiveAt: now });
        return;
      }
      const prevActiveAt = useSpaceStore.getState().settings.lastActiveAt;
      if (typeof prevActiveAt === 'number' && prevActiveAt > 0) {
        const awayMs = now - prevActiveAt;
        const greeting = buildReturnGreetingDialogue(
          awayMs,
          useSpaceStore.getState().settings.companionPack ?? 'xiaoyu',
          activeTodoTitle,
        );
        if (greeting) {
          pushExternalWhisper(greeting);
        }
      }
      updateSpaceSettings({ lastActiveAt: now });
    };
    const onBeforeUnload = () => {
      updateSpaceSettings({ lastActiveAt: Date.now() });
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [loading, error, activeTodoTitle, pushExternalWhisper, updateSpaceSettings]);

  // Safe global keyboard shortcuts (Space: timer, M: mute audio, T: productivity drawer, Alt+D: translate plugin)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (
        quickTranslateEnabled &&
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key === 'd' || e.key === 'D')
      ) {
        e.preventDefault();
        nav.handleToggleTranslate();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        activeEl instanceof HTMLButtonElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable)
      ) {
        return;
      }
      if (nav.hasOverlayOpen || rigDebugOpen || awayCheck) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleQuickToggleTimer();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleAllAudio();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        nav.handleToggleProductivity();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    quickTranslateEnabled,
    nav.hasOverlayOpen,
    nav.handleToggleProductivity,
    nav.handleToggleTranslate,
    rigDebugOpen,
    awayCheck,
    handleQuickToggleTimer,
    toggleAllAudio,
  ]);

  const handleToggleLamp = useCallback(
    (nextLit: boolean) => {
      updateSpaceSettings({ deskLampMode: nextLit ? 'on' : 'off' });
    },
    [updateSpaceSettings],
  );

  const handleBreakReply = useCallback(() => {
    void grantBondExp(5);
  }, [grantBondExp]);

  const handleRefreshWeather = useCallback(
    (city: string) => {
      void syncWeatherAtmosphere(city, true);
    },
    [syncWeatherAtmosphere],
  );

  const handleDataRestored = useCallback(async () => {
    const sessions = await listAllSessions();
    await Promise.all([loadProductivity(), loadBond(sessions)]);
    await refreshInsights({ preloadedSessions: sessions });
  }, [loadProductivity, loadBond, refreshInsights]);

  useEffect(() => {
    const onFocusNote = () => setPendingFocusNote(true);
    window.addEventListener('chillspace:focus-note', onFocusNote);
    return () => window.removeEventListener('chillspace:focus-note', onFocusNote);
  }, []);

  const handleAutoFocusNoteHandled = useCallback(() => {
    setPendingFocusNote(false);
  }, []);

  // Silently warm up frequently used panels during idle time after first paint (never RigDebugPanel)
  useEffect(() => {
    if (loading || error) return;
    const prefetch = () => {
      void import('./components/productivity/ProductivityDrawer');
      void import('./components/ambience/AmbiencePopover');
      void import('./components/TimerPopover');
    };
    let idleId: number | null = null;
    const timerId = window.setTimeout(() => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(prefetch, { timeout: 2000 });
      } else {
        prefetch();
      }
    }, 2000);
    return () => {
      window.clearTimeout(timerId);
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [loading, error]);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center text-sm font-sans bg-bg text-muted">
        正在连线窗前自习空间…
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen w-full flex items-center justify-center p-6 text-sm font-sans bg-bg text-ink">
        {error}
      </div>
    );
  }

  const activeLevelUp = levelUpQueue[0] ?? null;
  const activeAchievement = toastQueue[0] ?? null;
  const hasNoticeToast = Boolean(activeLevelUp || activeAchievement);
  const hasRightPanelOpen =
    nav.settingsOpen ||
    nav.ambienceOpen ||
    nav.timerOpen ||
    nav.translateOpen ||
    nav.productivityOpen;
  const showFirstRunHint =
    !onboardingDismissed &&
    !isCompactLayout &&
    !hasRightPanelOpen &&
    !nav.storyOpen &&
    !nav.insightsOpen &&
    !rigDebugOpen &&
    (analytics?.totalDurationSec ?? 0) === 0 &&
    openTodoCount === 0 &&
    timerStatus === 'idle';

  return (
    <div className="relative h-screen w-full overflow-hidden select-none bg-bg">
      {/* Full-bleed Window & Companion Stage */}
      <AmbienceLayer settings={ambienceSettings} palette={palette} />

      <CompanionStage
        visible={spaceSettings.companionVisible || rigDebugOpen}
        palette={palette}
        theme={spaceSettings.theme}
        presetId={ambienceSettings.presetId}
        sceneId={ambienceSettings.builtinImageId}
        deskLampMode={spaceSettings.deskLampMode}
        musicPlaying={ambienceSettings.musicPlaying}
        isIdle={isIdle}
        timerMode={timerMode}
        timerStatus={timerStatus}
        timerPhase={timerPhase}
        whisperEvent={companionWhisper}
        todayPomodoros={todayPomodoros}
        weatherLabel={weather ? `${weather.conditionLabel} ${weather.temperatureC}°` : null}
        debugOpen={rigDebugOpen}
        rightPanelOpen={hasRightPanelOpen}
        onDebugOpenChange={handleRigDebugChange}
        onToggleLamp={handleToggleLamp}
        onBreakReply={handleBreakReply}
        onOpenStoryChapter={nav.handleReadStoryChapter}
        onOpenSettings={nav.handleToggleSettings}
      />

      <SpaceHudBar
        isCompact={isCompactLayout}
        ambientPlaying={ambienceSettings.ambientPlaying}
        musicPlaying={ambienceSettings.musicPlaying}
        timerRunning={timerStatus === 'running'}
        ambienceOpen={nav.ambienceOpen}
        settingsOpen={nav.settingsOpen}
        insightsOpen={nav.insightsOpen}
        storyOpen={nav.storyOpen}
        timerOpen={nav.timerOpen}
        translateOpen={nav.translateOpen}
        rigDebugOpen={rigDebugOpen}
        weather={weather}
        weatherLoading={weatherLoading}
        weatherBadge={weatherBadge}
        palette={palette}
        onQuickToggleAudio={toggleAllAudio}
        onToggleAmbience={nav.handleToggleAmbience}
        onToggleSettings={nav.handleToggleSettings}
        onOpenInsights={nav.handleOpenInsights}
        onOpenTimerPanel={nav.handleOpenTimerPanel}
        onToggleTranslate={quickTranslateEnabled ? nav.handleToggleTranslate : undefined}
        onToggleRigDebug={() => handleRigDebugChange(!rigDebugOpen)}
        productivityOpen={nav.productivityOpen}
        openTodoCount={openTodoCount}
        onToggleProductivity={nav.handleToggleProductivity}
        bondLevel={bondProgress.bondLevel}
        unreadStoryCount={unreadStoryCount}
        onOpenStory={nav.handleOpenStory}
        isDesktop={isDesktop}
        windowPinned={windowPinned}
        windowCompact={windowCompact}
        onToggleWindowPin={handleToggleWindowPin}
        onToggleWindowCompact={handleToggleWindowCompact}
        onEnterPetMode={handleEnterPetMode}
      />

      {/* Symmetric Desk Object Plates (auto-adapt to 56px desktop / 44px circular compact) */}
      <MiniMusicPlayer
        palette={palette}
        clockPosition={spaceSettings.clockPosition}
        onOpenPlaylist={nav.handleOpenPlaylist}
      />

      <CornerClock
        position={spaceSettings.clockPosition}
        visible={spaceSettings.clockVisible}
        palette={palette}
        focusTaskTitle={timerMode !== 'passive' ? activeTodoTitle : null}
        todayPomodoros={todayPomodoros}
        onQuickToggleTimer={handleQuickToggleTimer}
        onOpenTimerPanel={nav.handleOpenTimerPanel}
        onOpenFocusTask={nav.handleOpenFocusTask}
      />

      {nav.productivityOpen && (
        <Suspense fallback={null}>
          <LazyProductivityDrawer
            palette={palette}
            tab={nav.productivityTab}
            diaryDate={nav.diaryDate}
            todayFocusSec={analytics?.todayDurationSec ?? 0}
            activeSceneId={ambienceSettings.builtinImageId}
            weatherLabel={weather ? `${weather.conditionLabel} ${weather.temperatureC}°` : null}
            onTabChange={nav.setProductivityTab}
            onDiaryDateChange={nav.setDiaryDate}
            onClose={nav.handleCloseProductivity}
          />
        </Suspense>
      )}

      {nav.ambienceOpen && (
        <Suspense fallback={null}>
          <LazyAmbiencePopover
            palette={palette}
            initialTab={nav.ambienceTab}
            onClose={nav.handleCloseAmbience}
          />
        </Suspense>
      )}

      {nav.settingsOpen && (
        <Suspense fallback={null}>
          <LazySpaceSettingsPopover
            palette={palette}
            weather={weather}
            weatherLoading={weatherLoading}
            weatherError={weatherError}
            isDesktop={isDesktop}
            onOpenRigDebug={() => handleRigDebugChange(true)}
            onEnterPetMode={() => {
              nav.handleCloseSettings();
              void handleEnterPetMode();
            }}
            onRefreshWeather={handleRefreshWeather}
            onDataRestored={handleDataRestored}
            onClose={nav.handleCloseSettings}
          />
        </Suspense>
      )}

      {nav.timerOpen && (
        <Suspense fallback={null}>
          <LazyTimerPopover
            palette={palette}
            todayPomodoros={todayPomodoros}
            onClose={nav.handleCloseTimerPanel}
          />
        </Suspense>
      )}

      {nav.insightsOpen && analytics && (
        <Suspense fallback={null}>
          <LazyInsightsModal
            analytics={analytics}
            achievements={achievements}
            diaries={diaries}
            palette={palette}
            onOpenDiaryDate={nav.handleOpenDiaryDate}
            onClose={nav.handleCloseInsights}
          />
        </Suspense>
      )}

      {nav.storyOpen && (
        <Suspense fallback={null}>
          <LazyStoryModal
            palette={palette}
            initialChapterId={nav.storyChapterId}
            onClose={nav.handleCloseStory}
          />
        </Suspense>
      )}

      {nav.translateOpen && (
        <Suspense fallback={null}>
          <LazyQuickTranslateModal
            palette={palette}
            onOpenSettings={nav.handleToggleSettings}
            onClose={nav.handleCloseTranslate}
          />
        </Suspense>
      )}

      {/* Top-Center Notice Lane (max 2 stacked toasts: Bond Level + Achievement) */}
      {hasNoticeToast && (
        <ToastHost lane="notice">
          <BondLevelToast
            notice={activeLevelUp}
            palette={palette}
            onReadChapter={nav.handleReadStoryChapter}
            onDismiss={dismissLevelUp}
          />
          <AchievementToast
            achievement={activeAchievement}
            palette={palette}
            onDismiss={dismissAchievementToast}
          />
        </ToastHost>
      )}

      {/* Lightweight one-time first-run onboarding pill (disappears automatically on interaction or dismissal) */}
      {showFirstRunHint && (
        <div className="hidden md:flex fixed inset-x-0 bottom-5 z-[18] justify-center pointer-events-none px-4">
          <div
            role="status"
            aria-label="窗前空间新手提示"
            className="cs-panel-enter pointer-events-auto flex items-center gap-2.5 rounded-full border border-edge bg-surface/90 px-3.5 py-1.5 text-[11px] text-ink shadow-cs-1 backdrop-blur-md"
          >
            <span className="text-muted">
              轻触伙伴或桌面小物可互动 · 右上角切换声景与双角色 ·{' '}
              <kbd className="font-mono text-[10px] text-accent-ink">Alt+D</kbd> 随时译词
            </span>
            <button
              type="button"
              onClick={dismissOnboarding}
              className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium bg-selected text-accent-ink hover:bg-hover transition-colors"
            >
              知道了
            </button>
          </div>
        </div>
      )}

      {hasReminderOverlay && (
        <Suspense fallback={null}>
          <LazyReminderOverlay
            palette={palette}
            autoFocusNote={pendingFocusNote}
            onAutoFocusNoteHandled={handleAutoFocusNoteHandled}
            onResolveAwayCheck={handleResolveAwayCheck}
          />
        </Suspense>
      )}
    </div>
  );
}
